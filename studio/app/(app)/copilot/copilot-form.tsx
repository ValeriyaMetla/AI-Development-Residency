'use client';

import { useRef, useState, type FormEvent } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import FormGroup from '@mui/material/FormGroup';
import FormControlLabel from '@mui/material/FormControlLabel';
import Checkbox from '@mui/material/Checkbox';
import Typography from '@mui/material/Typography';
import Alert from '@mui/material/Alert';
import AlertTitle from '@mui/material/AlertTitle';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import Collapse from '@mui/material/Collapse';
import Accordion from '@mui/material/Accordion';
import AccordionSummary from '@mui/material/AccordionSummary';
import AccordionDetails from '@mui/material/AccordionDetails';
import type { AlertColor } from '@mui/material/Alert';
import { assessUse } from './actions';
import {
  missingNoneApplyConfirmation,
  tierLabel,
  type CopilotVerdict,
  type SignalKey,
} from '@/lib/domain/copilot';
import { COPILOT_QUESTIONS, NONE_APPLY_ERROR, NONE_APPLY_LABEL } from './copilot-questions';
import type { CopilotAssessmentResult } from '@/lib/domain/copilot-pipeline';
import type { Citation } from '@/lib/domain/copilot-grounding';
import type { PolicyCheckResult } from '@/lib/domain/copilot-policy-check';
import { VERDICT_TITLES } from '@/lib/domain/copilot-review';

// Titles are shared with the Human Review screen (`VERDICT_TITLES`), so both say the same words.
const VERDICT: Record<CopilotVerdict, { title: string; severity: AlertColor }> = {
  use: { title: VERDICT_TITLES.use, severity: 'success' },
  use_with_conditions: { title: VERDICT_TITLES.use_with_conditions, severity: 'warning' },
  dont: { title: VERDICT_TITLES.dont, severity: 'error' },
  out_of_scope: { title: VERDICT_TITLES.out_of_scope, severity: 'info' },
};

export default function CopilotForm() {
  const [userInput, setUserInput] = useState('');
  const [signals, setSignals] = useState<Partial<Record<SignalKey, boolean>>>({});
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<CopilotAssessmentResult | null>(null);
  const [noneApply, setNoneApply] = useState(false);
  const [noneApplyError, setNoneApplyError] = useState(false);
  const noneApplyRef = useRef<HTMLInputElement>(null);

  const anyTicked = COPILOT_QUESTIONS.some((q) => signals[q.key] === true);

  const toggle = (key: SignalKey) => (_: unknown, checked: boolean) => {
    setSignals((s) => ({ ...s, [key]: checked }));
    setNoneApplyError(false);
  };

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    // Same rule the server enforces; checked here too so the Leader gets help before a round trip.
    if (missingNoneApplyConfirmation(signals, noneApply)) {
      setNoneApplyError(true);
      noneApplyRef.current?.focus();
      return;
    }
    setLoading(true);
    setResult(null);
    try {
      // A ticked risk box makes the confirmation moot — never send a stale "none apply".
      setResult(await assessUse({ userInput, signals, noneApply: !anyTicked && noneApply }));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <Box
        component="form"
        onSubmit={handleSubmit}
        sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}
      >
        <TextField
          label="Describe the AI use you're considering"
          placeholder="e.g. Use AI to help write responses to clients who are in a housing crisis."
          value={userInput}
          onChange={(e) => setUserInput(e.target.value)}
          multiline
          minRows={3}
          required
          fullWidth
        />

        <FormGroup>
          <Typography variant="subtitle2" gutterBottom>
            A few quick questions
          </Typography>
          {COPILOT_QUESTIONS.map((q) => {
            const hintId = `copilot-hint-${q.key}`;
            return (
              <Box key={q.key} sx={{ mb: 1 }}>
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={signals[q.key] ?? false}
                      onChange={toggle(q.key)}
                      // The explanation is read with the checkbox, not hidden in a tooltip.
                      slotProps={{ input: { 'aria-describedby': hintId } }}
                    />
                  }
                  label={q.label}
                />
                <Typography
                  id={hintId}
                  variant="body2"
                  color="text.secondary"
                  // Indent to line up under the label text, past the checkbox.
                  sx={{ pl: 4 }}
                >
                  {q.hint}
                </Typography>
              </Box>
            );
          })}

          {/* Only when nothing is ticked: a blank form must be a deliberate "none apply". */}
          {!anyTicked ? (
            <Box sx={{ mt: 1, pt: 1.5, borderTop: 1, borderColor: 'divider' }}>
              <FormControlLabel
                control={
                  <Checkbox
                    checked={noneApply}
                    onChange={(_, checked) => {
                      setNoneApply(checked);
                      if (checked) setNoneApplyError(false);
                    }}
                    slotProps={{
                      input: {
                        ref: noneApplyRef,
                        'aria-invalid': noneApplyError,
                        'aria-describedby': noneApplyError ? 'copilot-none-apply-error' : undefined,
                      },
                    }}
                  />
                }
                label={NONE_APPLY_LABEL}
              />
              {noneApplyError ? (
                // Words + role="alert" (announced), not color alone (WCAG 2.2 AA).
                <Typography
                  id="copilot-none-apply-error"
                  role="alert"
                  variant="body2"
                  color="error"
                  sx={{ pl: 4 }}
                >
                  {NONE_APPLY_ERROR}
                </Typography>
              ) : null}
            </Box>
          ) : null}
        </FormGroup>

        <Button type="submit" variant="contained" size="large" disabled={loading}>
          {loading ? 'Checking…' : 'Get advice'}
        </Button>
      </Box>

      {result && <Result result={result} />}
    </Box>
  );
}

function Result({ result }: { result: CopilotAssessmentResult }) {
  if (result.status === 'blocked') {
    return (
      <Alert severity="info">
        <AlertTitle>We couldn&apos;t assess this</AlertTitle>
        {result.message}
      </Alert>
    );
  }

  const r = result.recommendation;
  const v = VERDICT[r.verdict];

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }} aria-live="polite">
      <Alert severity={v.severity}>
        <AlertTitle sx={{ fontWeight: 700 }}>{v.title}</AlertTitle>
        {r.summary}
      </Alert>

      {/* What was removed before the AI saw the text — categories only, never the values. */}
      {result.piiNotice && (
        <Alert severity="info" variant="outlined">
          {result.piiNotice}
        </Alert>
      )}

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
        <Chip label={r.tierLabel} size="small" />
        {r.humanDecisionRequired && (
          // "Decide", not "approve": a "Don't use AI" result can never be approved (ADR-0036).
          <Chip label="A person must decide" size="small" variant="outlined" />
        )}
      </Box>

      {/* What the advice is grounded in (card CP-3). Honest per the per-rule check status (ADR-0055):
          'unavailable' says the policy was NOT checked rather than reading as "all clear". The block
          below names which rules applied and which couldn't be individually checked (task 5). */}
      <Typography variant="caption" color="text.secondary">
        {r.policyCheck.status === 'checked' ? (
          'Grounded in recognized AI standards and your organization’s policy.'
        ) : r.policyCheck.status === 'unavailable' ? (
          <>
            Grounded in recognized AI standards. Your organization’s policy couldn’t be checked just
            now — treat this as <strong>unverified against your policy</strong>.
          </>
        ) : (
          'Grounded in recognized AI standards (you haven’t set an org policy yet).'
        )}
      </Typography>

      <PolicyCheckBlock policyCheck={r.policyCheck} />

      {r.saferWay && (
        <Box>
          <Typography variant="subtitle1" gutterBottom>
            {r.saferWay.noSafePath ? 'There is no safe way to do this' : 'How to make this safer'}
          </Typography>
          {!r.saferWay.noSafePath && (
            <>
              <Box component="ul" sx={{ mt: 0, pl: 3 }}>
                {r.saferWay.mitigations.map((m) => (
                  <Typography component="li" variant="body2" key={m.signalKey}>
                    {m.plainText}
                  </Typography>
                ))}
              </Box>
              <Typography variant="body2" color="text.secondary">
                If you apply these, this would become{' '}
                <strong>{tierLabel(r.saferWay.projectedTier)}</strong>.
              </Typography>
            </>
          )}
        </Box>
      )}

      <Accordion disableGutters>
        <AccordionSummary expandIcon={<Box aria-hidden>▾</Box>}>
          <Typography variant="subtitle2">Why — and the standards behind it</Typography>
        </AccordionSummary>
        <AccordionDetails sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
          {r.reasons.length === 0 && (
            <Typography variant="body2" color="text.secondary">
              No specific risk signals — only the baseline rules below apply.
            </Typography>
          )}
          {r.reasons.map((reason) => (
            <Box key={reason.signalKey}>
              <Typography variant="body2">{reason.plainText}</Typography>
              <StandardCitations citations={reason.citations} idBase={reason.signalKey} />
            </Box>
          ))}
          <Divider />
          <Box>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
              These always apply:
            </Typography>
            <StandardCitations citations={r.baselineRules} idBase="baseline" />
          </Box>
        </AccordionDetails>
      </Accordion>

      <Divider />
      {/* Disclosure kept (responsible-AI): AI involvement + a person decides. The "governance advice"
          marketing lead-in is dropped, and the grounding line moved up (card CP-3). */}
      <Typography variant="caption" color="text.secondary">
        AI-assisted — a person decides.
      </Typography>
    </Box>
  );
}

/**
 * The per-rule policy disclosure (ADR-0055 task 5). HONEST about what was checked: it names the
 * active-policy rules that APPLY to this request, flags the ones that forced a human review, and
 * lists the rules that couldn't be individually checked (not tied to a risk signal) so they are
 * never silently dropped. Rendered only when the policy was actually checked AND there is something
 * to say; the 'none' / 'unavailable' states are already stated in the grounding caption above.
 * Presentation only — it reads `policyCheck` (decided in the Domain layer) and renders, no logic.
 * Accessibility: real <ul>/<li> lists; "Required" is a word, never colour alone; org rule text is
 * rendered by React (auto-escaped). Flagged for a manual keyboard + screen-reader pass before done.
 */
function PolicyCheckBlock({ policyCheck }: { policyCheck: PolicyCheckResult }) {
  const { status, applied, uncategorized, escalated } = policyCheck;
  if (status !== 'checked' || (applied.length === 0 && uncategorized.length === 0)) return null;

  return (
    <Box>
      <Typography variant="subtitle2" gutterBottom>
        Your organization’s policy
      </Typography>

      {applied.length > 0 && (
        <>
          <Typography variant="body2" sx={{ mb: 0.5 }}>
            These policy rules apply here:
          </Typography>
          <Box component="ul" sx={{ mt: 0, mb: 0, pl: 3 }}>
            {applied.map((rule) => (
              <Box component="li" key={rule.ruleId} sx={{ mb: 0.5 }}>
                <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 0.75, flexWrap: 'wrap' }}>
                  <Typography variant="body2" component="span">
                    {rule.ruleText}
                  </Typography>
                  {rule.mandatory && (
                    <Chip label="Required" size="small" color="warning" variant="outlined" />
                  )}
                </Box>
                {rule.citation && (
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                    {rule.citation}
                  </Typography>
                )}
              </Box>
            ))}
          </Box>
          {escalated && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              A required policy rule applies, so a person must review this before it’s used.
            </Typography>
          )}
        </>
      )}

      {uncategorized.length > 0 && (
        <Box sx={{ mt: applied.length > 0 ? 1.5 : 0 }}>
          <Typography variant="body2" sx={{ mb: 0.5 }}>
            These policy rules couldn’t be individually checked here (they aren’t tied to a risk
            signal) — review them yourself:
          </Typography>
          <Box component="ul" sx={{ mt: 0, mb: 0, pl: 3 }}>
            {uncategorized.map((rule) => (
              <Box component="li" key={rule.ruleId} sx={{ mb: 0.5 }}>
                <Typography variant="body2" component="span">
                  {rule.ruleText}
                </Typography>
                {rule.citation && (
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                    {rule.citation}
                  </Typography>
                )}
              </Box>
            ))}
          </Box>
        </Box>
      )}
    </Box>
  );
}

/**
 * Display metadata for a citation — the recognized-standard *family* it belongs to, named and
 * colour-coded so a non-expert can see at a glance which frameworks back the advice (card
 * "standards easier to read"). This is a PRESENTATION concern derived from the citation's
 * code/source — not business logic (the verdict and the citations themselves are decided in the
 * Domain layer). If the standards catalog later exposes a display name/family, move this there.
 */
function citationFamily(c: Citation): {
  name: string;
  color: 'info' | 'secondary' | 'success' | 'primary' | 'default';
} {
  if (c.source === 'policy') return { name: 'Your policy', color: 'primary' };
  if (c.code.startsWith('euaiact-')) return { name: 'EU AI Act', color: 'info' };
  if (c.code.startsWith('nist-')) return { name: 'NIST AI RMF', color: 'secondary' };
  if (c.code.startsWith('iso42001-')) return { name: 'ISO/IEC 42001', color: 'success' };
  return { name: 'Standard', color: 'default' };
}

/**
 * The recognized standards behind a reason, as colour-coded, named chips that EXPAND to the full
 * citation text on click (progressive disclosure — card "names, colour codes, more interactive").
 * Accessibility: colour is always paired with the standard NAME on the chip (never colour alone);
 * filled chips use MUI contrastText (≥ 4.5:1); each chip is a focusable button with aria-expanded +
 * aria-controls pointing at its collapsible text panel (kept mounted so the id always resolves).
 * The caret is decorative (aria-hidden); state is conveyed to screen readers by aria-expanded.
 * Flagged for a manual keyboard + screen-reader pass before "done" (custom disclosure widget).
 */
function StandardCitations({ citations, idBase }: { citations: Citation[]; idBase: string }) {
  const [openCodes, setOpenCodes] = useState<string[]>([]);
  if (citations.length === 0) return null;
  const toggle = (code: string) =>
    setOpenCodes((o) => (o.includes(code) ? o.filter((x) => x !== code) : [...o, code]));

  return (
    <Box sx={{ mt: 0.5 }}>
      <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
        {citations.map((c) => {
          const fam = citationFamily(c);
          const open = openCodes.includes(c.code);
          return (
            <Chip
              key={c.code}
              color={fam.color}
              size="small"
              onClick={() => toggle(c.code)}
              aria-expanded={open}
              aria-controls={`cite-${idBase}-${c.code}`}
              label={
                <Box
                  component="span"
                  sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}
                >
                  {fam.name}
                  <Box component="span" aria-hidden sx={{ fontSize: '0.7rem' }}>
                    {open ? '▾' : '▸'}
                  </Box>
                </Box>
              }
            />
          );
        })}
      </Box>
      {citations.map((c) => (
        <Collapse key={c.code} in={openCodes.includes(c.code)}>
          <Typography
            id={`cite-${idBase}-${c.code}`}
            variant="caption"
            color="text.secondary"
            sx={{ display: 'block', pl: 0.5, mt: 0.5 }}
          >
            {c.text}
          </Typography>
        </Collapse>
      ))}
    </Box>
  );
}
