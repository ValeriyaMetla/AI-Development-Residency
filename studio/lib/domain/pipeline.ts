import { draftWithClaude } from '@/lib/data/claude';
import {
  getSkillByKey,
  createTaskRun,
  updateTaskRunStatus,
  saveTaskOutput,
  saveGuardrailCheck,
  writeAuditEvent,
} from '@/lib/data/runs';
import { getActivePolicy, getPolicyRulesOrNull } from '@/lib/data/policy';
import { ruleCheck, mostSevere, type GuardrailResult } from '@/lib/domain/guardrails';
import { withPolicyContext } from '@/lib/domain/policy-context';
import { getSkillDefinitionByKey } from '@/lib/data/skills';
import { getSkillGrounding } from '@/lib/data/graph-grounding';
import {
  frameSkillInstructions,
  frameSkillCriteria,
  neutralizeSkillText,
} from '@/lib/domain/skill-context';
import { redactPii, piiSummary, type PiiFinding, type PiiCategory } from '@/lib/domain/pii';
import { riskyUseFinding, detectRiskyUse } from '@/lib/domain/risky-use';
import { AI_PROVENANCE } from '@/lib/domain/provenance';
import { cleanDraft } from '@/lib/domain/draft-clean';
import { buildGroundingContext, runtimeCategories } from '@/lib/domain/graph-grounding';
import {
  buildCritiquePrompt,
  parseCritique,
  critiqueToFinding,
  critiqueUnavailableFinding,
  critiqueSummary,
  type CritiqueResult,
} from '@/lib/domain/self-critique';

/**
 * The governed-run pipeline (Domain layer, ADR-0003 / Build Plan ADR-11) — the one
 * fixed path every Skill passes through: context -> draft -> self-critique -> rule-check
 * -> provenance -> persist + audit. Every run is logged (ADR-5/6); nothing is thrown
 * past this layer (ADR-14 resilience).
 *
 * Self-critique is a real model-based Challenger pass (ADR-0015): it reviews the draft, can make
 * ONE bounded revision, and fails closed to human review on error — but it never replaces the
 * deterministic rule-check, which runs afterward as code outside the model (ADR-0014). PII
 * stripping and the human-approval gate before anything is sent arrive with Chunk 2.
 */

// One source of truth for the base label (ADR-0022): the human-review/edit layer is composed from
// run state in lib/domain/provenance.ts, never baked into the stored row here.
const PROVENANCE_LABEL = AI_PROVENANCE;

export type RunResult =
  | {
      status: 'completed' | 'needs_review';
      /** The run's id — lets a needs_review result carry an inline approve/reject (ADR-0020). */
      taskRunId: string;
      output: string;
      provenanceLabel: string;
      guardrail: GuardrailResult;
      /** PII categories detected in the input (no raw values), for the runner to surface. */
      pii: PiiFinding[];
      /** Categories the Doer deliberately KEPT this run (the rest were stripped). */
      piiKept: PiiCategory[];
    }
  | { status: 'blocked'; message: string };

export async function runGovernedSkill(params: {
  skillKey: string;
  userInput: string;
  userId: string;
  orgId: string;
  /** Categories the Doer chose to keep (deliberate-keep override); the rest are stripped. */
  keepCategories?: PiiCategory[];
}): Promise<RunResult> {
  const { skillKey, userInput, userId, orgId, keepCategories = [] } = params;

  // 1. Context — load the Skill and the org's ACTIVE policy (inheritance, Epic 1). The
  // policy is read fresh on every run, so editing/re-activating a policy propagates to the
  // next run with no redeploy.
  const skill = await getSkillByKey(skillKey);
  const skillDef = await getSkillDefinitionByKey(skillKey);
  if (!skill || !skillDef) {
    return { status: 'blocked', message: 'Unknown Skill.' };
  }
  // Authored Skill instructions enter the run as SUBORDINATE framed data (ADR-0054), never as trusted
  // system orders: the governing frame + the Skill's "must never" limits sit above the authored text, and
  // breakout markers are neutralized. This is formatting; enforcement stays in code (the scanner warning,
  // the human gate, self-critique, and the deterministic rule-check). It feeds withPolicyContext and then
  // the grounding wrapper below (ADR-0047), so the standards floor stays outermost.
  const basePrompt = frameSkillInstructions(skillDef.instructions, skillDef.mustNeverHappen);
  const activePolicy = await getActivePolicy(orgId);
  // Tell a genuine read FAILURE from an empty/absent policy (ADR-0027): getPolicyRulesOrNull returns
  // null only on error. An active policy whose rules can't be read must NOT run as if it had no rules
  // — the run still degrades to baseline below, but it is disclosed and forced to human review.
  const loadedRules = activePolicy ? await getPolicyRulesOrNull(activePolicy.id) : [];
  const policyUnavailable = activePolicy !== null && loadedRules === null;
  const policyRules = loadedRules ?? [];
  const systemPrompt = withPolicyContext(basePrompt, policyRules);

  // 2. PII detection + strip BEFORE anything is stored or sent (Epic 5, deterministic — code outside
  // the model, so injection can't disable it). Secure-by-default: the model, the input summary, and
  // all storage use the REDACTED text, so the raw value never leaves the server. We record WHICH
  // categories were removed, never the raw value (ADR-6). (Deliberate per-item "keep" is the next card.)
  const { redacted: safeInput, findings: piiFindings } = redactPii(userInput, keepCategories);
  const detectedCategories = piiFindings.map((f) => f.category);
  const piiKept = detectedCategories.filter((c) => keepCategories.includes(c));
  const piiStripped = detectedCategories.filter((c) => !keepCategories.includes(c));

  // 2b. Governance grounding (Closed-RAG, ADR-0047) — retrieve the standards floor this Skill is
  // grounded on from the graph. `data-protection` is a RUNTIME category: it applies only when the
  // input actually carries personal data, so code adds it exactly when the PII step above fired.
  const activeCategories = runtimeCategories(piiFindings.length > 0);
  const grounding = buildGroundingContext(await getSkillGrounding(skillKey, activeCategories));

  // 3. Open a task run, stamped with the policy in force (provenance + inheritance). The input
  // summary uses the redacted text — no raw PII in the working record.
  const taskRunId = await createTaskRun({
    orgId,
    skillId: skill.id,
    runBy: userId,
    inputSummary: safeInput.slice(0, 200),
    policyId: activePolicy?.id ?? null,
  });
  if (!taskRunId) {
    return { status: 'blocked', message: 'Could not start the task.' };
  }

  if (piiFindings.length > 0) {
    await saveGuardrailCheck({
      taskRunId,
      checkType: 'pii',
      result: 'flag',
      reasonPlain: `${piiSummary(piiFindings)}${
        piiStripped.length ? ' Stripped by default.' : ''
      }${piiKept.length ? ' Some kept by the user’s choice.' : ''}`,
    });
    // Separate events so the record distinguishes default-strip from the accountable keep choice.
    if (piiStripped.length > 0) {
      await writeAuditEvent({
        orgId,
        taskRunId,
        actor: userId,
        eventType: 'pii_stripped',
        payload: { categories: piiStripped }, // categories only, no raw content (ADR-6)
      });
    }
    if (piiKept.length > 0) {
      await writeAuditEvent({
        orgId,
        taskRunId,
        actor: userId,
        eventType: 'pii_kept',
        payload: { categories: piiKept }, // deliberate keep: actor + categories + time, no raw content
      });
    }
  }

  // 3c. Refuse-on-empty (GR-3, ADR-0010 §8 / ADR-0047) — a Skill that grounds to NOTHING has no
  // governance floor, so fail closed to a person rather than draft ungrounded. A properly tagged
  // Skill never hits this; it guards a misconfigured/untagged one.
  if (!grounding.grounded) {
    await saveGuardrailCheck({
      taskRunId,
      checkType: 'rule_check',
      result: 'block',
      reasonPlain: 'This Skill has no governance grounding, so it can’t be run safely.',
    });
    await updateTaskRunStatus(taskRunId, 'blocked');
    await writeAuditEvent({
      orgId,
      taskRunId,
      actor: userId,
      eventType: 'task_blocked',
      payload: { reason: 'ungrounded' },
    });
    return {
      status: 'blocked',
      message: 'This Skill isn’t set up for safe use yet — a person needs to configure it.',
    };
  }

  // 3b. Risky-use flagging (Epic 5, deterministic — code outside the model). Scans the task intent
  // for patterns that warrant human scrutiny (a decision about a person, a high-stakes domain) and
  // flags the run for the human-approval gate. Never blocks — a person reviews it.
  const risky = riskyUseFinding(userInput);
  if (risky.result === 'flag') {
    await saveGuardrailCheck({
      taskRunId,
      checkType: 'risky_use',
      result: 'flag',
      reasonPlain: risky.reason,
    });
    await writeAuditEvent({
      orgId,
      taskRunId,
      actor: userId,
      eventType: 'risky_use_flagged',
      // Pattern ids only (e.g. 'medical') — never the input text (ADR-6). Read by rule suggestions
      // to spot recurring use types (ADR-0025).
      payload: { patterns: detectRiskyUse(userInput).map((f) => f.id) },
    });
  }

  // 4. Draft (Claude, via the Data-Source layer) — grounded in the active policy, on the REDACTED input.
  // Draft grounded in BOTH the standards floor (graph, Closed-RAG) and the org's active policy.
  const groundedSystemPrompt = [grounding.promptBlock, systemPrompt].filter(Boolean).join('\n\n');
  const draft = await draftWithClaude(groundedSystemPrompt, safeInput);
  if (!draft.ok) {
    await saveGuardrailCheck({
      taskRunId,
      checkType: 'self_critique',
      result: 'block',
      reasonPlain: draft.message,
    });
    await updateTaskRunStatus(taskRunId, 'blocked');
    await writeAuditEvent({
      orgId,
      taskRunId,
      actor: userId,
      eventType: 'task_blocked',
      payload: { reason: draft.reason },
    });
    return { status: 'blocked', message: draft.message };
  }

  // 4. Self-critique — the model-based Challenger pass (ADR-0015). It reviews its own draft against
  // the Skill intent + active policy and returns a structured verdict (pass / revise / block). On
  // `revise` we take ONE bounded re-draft (the corrected text); on a model error or an unparseable
  // response we FAIL CLOSED to human review (ADR-0014). The model NEVER gets the last word — the
  // deterministic rule-check below is the backstop.
  const critiqueRaw = await draftWithClaude(
    [
      grounding.promptBlock,
      // Authored text in the critique too (ADR-0054): neutralize the intent (reference only) and frame the
      // done-criteria, so an authored quality bar can't tell the reviewer to pass everything. Grounding
      // stays outermost.
      buildCritiquePrompt(
        neutralizeSkillText(skillDef.instructions),
        policyRules,
        frameSkillCriteria(skillDef.doneCriteria),
      ),
    ]
      .filter(Boolean)
      .join('\n\n'),
    draft.text,
  );
  let finalText = draft.text;
  let critique: CritiqueResult | null = null;
  let critiqueFinding: GuardrailResult;
  if (!critiqueRaw.ok) {
    critiqueFinding = critiqueUnavailableFinding();
  } else {
    critique = parseCritique(critiqueRaw.text);
    if (!critique) {
      critiqueFinding = critiqueUnavailableFinding();
    } else {
      critiqueFinding = critiqueToFinding(critique);
      if (critique.verdict === 'revise' && critique.revisedText) {
        finalText = critique.revisedText; // the one bounded re-draft
      }
    }
  }
  await saveGuardrailCheck({
    taskRunId,
    checkType: 'self_critique',
    result: critiqueFinding.result,
    reasonPlain: critiqueFinding.reason,
  });

  // Clean the final draft for display and storage: strip stray markdown emphasis and any
  // AI-attribution sign-off the model added despite the prompt (the app owns provenance via
  // lib/domain/provenance.ts). Pure + deterministic (ADR-0014), so the rule-check, storage, and
  // returned output all see the same clean text.
  finalText = cleanDraft(finalText);

  // 5. Deterministic, policy-grounded rule-check (Domain, ADR-0014) — checks the (possibly revised)
  // output against the org's active policy rules; code outside the model, so injection can't disable
  // it. Self-critique + rule-check are combined most-severe-wins (block > flag > pass, ADR-0015).
  // When the active policy's rules couldn't be read (ADR-0027), the rule-check can't be grounded, so
  // it reports a flag with a plain disclosure instead of a meaningless pass over zero rules. Via
  // most-severe-wins this forces needs_review, routing the run to the human-approval gate (ADR-0020).
  const ruleResult: GuardrailResult = policyUnavailable
    ? {
        result: 'flag',
        reason:
          "We couldn't load your organization's rules, so this draft wasn't checked against them — it ran on baseline safety only. A person should review it before it's used.",
      }
    : ruleCheck(finalText, policyRules);
  await saveGuardrailCheck({
    taskRunId,
    checkType: 'rule_check',
    result: ruleResult.result,
    reasonPlain: ruleResult.reason,
  });
  // Run status is most-severe-wins across: risky-use (input intent), self-critique, and the rule-check
  // (ADR-0014/0015). PII is handled by default-strip above (not a review-forcing flag); its stripped
  // categories are surfaced separately so the Doer always sees what was removed.
  // The human-oversight gate (Strict, responsible-ai / EU AI Act Art. 14): when the grounded floor
  // carries a human-oversight rule, force the run to human review before the draft can be used.
  const groundingFinding: GuardrailResult = grounding.humanGateRequired
    ? {
        result: 'flag',
        reason:
          'This Skill touches human-oversight rules, so a person must review the draft before it’s used.',
      }
    : { result: 'pass', reason: 'Grounded; no human-oversight gate.' };
  const guardrail = mostSevere([risky, critiqueFinding, ruleResult, groundingFinding]);

  // 6. Provenance + persist output (self-critique summary carries no sensitive payload, ADR-6).
  await saveTaskOutput({
    taskRunId,
    content: finalText,
    provenanceLabel: PROVENANCE_LABEL,
    selfCritiqueResult: critiqueSummary(critique),
  });

  // 7. Final status + audit (audit payload carries no sensitive content, ADR-6).
  const status =
    guardrail.result === 'block'
      ? 'blocked'
      : guardrail.result === 'flag'
        ? 'needs_review'
        : 'completed';
  await updateTaskRunStatus(taskRunId, status);
  await writeAuditEvent({
    orgId,
    taskRunId,
    actor: userId,
    eventType: 'task_completed',
    payload: {
      guardrail: guardrail.result,
      selfCritique: critique?.verdict ?? 'unavailable',
      status,
      policyUnavailable, // ADR-0027: the org's rules couldn't be read; ran on baseline + forced review
      // Grounding provenance (ADR-0047 / ADR-0010 §6): the floor, the human-oversight gate, and the
      // cited rule codes — resolved from the graph's nodes, never written by the model. Recorded on
      // task_completed (not a new audit kind) so the governed audit list stays closed (ADR-0026).
      grounding: {
        floor: grounding.floor,
        humanGateRequired: grounding.humanGateRequired,
        citations: grounding.citations.map((c) => c.code),
      },
    },
  });

  if (status === 'blocked') {
    return { status: 'blocked', message: guardrail.reason };
  }
  return {
    status,
    taskRunId,
    output: finalText,
    provenanceLabel: PROVENANCE_LABEL,
    guardrail,
    pii: piiFindings,
    piiKept,
  };
}
