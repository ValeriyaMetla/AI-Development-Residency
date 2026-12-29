'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import NextLink from 'next/link';
import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Card from '@mui/material/Card';
import CardActionArea from '@mui/material/CardActionArea';
import CardContent from '@mui/material/CardContent';
import Stepper from '@mui/material/Stepper';
import Step from '@mui/material/Step';
import StepLabel from '@mui/material/StepLabel';
import TextField from '@mui/material/TextField';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import Alert from '@mui/material/Alert';
import AlertTitle from '@mui/material/AlertTitle';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';

import { listArchetypes, blankSkill } from '@/lib/domain/skill-archetypes';
import { validateGovernedSkill, type SkillProblem } from '@/lib/domain/skill-validation';
import {
  BUILDER_STEPS,
  problemsForStep,
  type BuilderStepId,
} from '@/lib/domain/skill-builder-steps';
import { scanSkillText } from '@/lib/domain/skill-injection-scan';
import { saveSkillDraft } from './builder-actions';
import type { GovernedSkill, SkillInput } from '@/lib/domain/skill-format';
import type { DraftSkillForEdit, DraftSkillSummary } from '@/lib/data/skills';

/**
 * Skill builder (Presentation layer, D5). A gallery of starter templates, then a guided step-by-step
 * wizard that authors a GovernedSkill and saves it as a draft. It holds NO logic: archetypes, the step
 * model, completeness validation, and the command-like-text scanner are all pure Domain; the save goes
 * through the saveSkillDraft Service action (ADR-0003). The completeness gate is enforced server-side
 * too — this just surfaces it early. Given an `initialDraft` it opens straight into the wizard to edit
 * that saved draft (saving replaces it); test-before-submit is a later slice.
 */

type Phase = 'gallery' | 'wizard' | 'saved';

export default function SkillBuilder({
  initialDraft,
  drafts = [],
}: {
  /** When present, the builder opens straight into the wizard editing this saved draft. */
  initialDraft?: DraftSkillForEdit;
  /** The author's existing drafts, offered in the gallery as "pick up a draft". */
  drafts?: DraftSkillSummary[];
}) {
  const router = useRouter();
  const editing = initialDraft !== undefined;
  const [phase, setPhase] = useState<Phase>(editing ? 'wizard' : 'gallery');
  const [skill, setSkill] = useState<GovernedSkill>(initialDraft?.skill ?? blankSkill());
  const [editingId, setEditingId] = useState<string | undefined>(initialDraft?.id);
  const [stepIndex, setStepIndex] = useState(0);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSaving, startSaving] = useTransition();

  const problems = useMemo(() => validateGovernedSkill(skill), [skill]);
  const step = BUILDER_STEPS[stepIndex];
  const isLast = stepIndex === BUILDER_STEPS.length - 1;

  function patch(part: Partial<GovernedSkill>) {
    setSkill((s) => ({ ...s, ...part }));
  }

  function start(next: GovernedSkill) {
    setSkill(next);
    setEditingId(undefined);
    setStepIndex(0);
    setSaveError(null);
    setPhase('wizard');
  }

  function save() {
    setSaveError(null);
    startSaving(async () => {
      const result = await saveSkillDraft(skill, editingId);
      if (result.status === 'saved') {
        setPhase('saved');
        router.refresh();
      } else if (result.status === 'invalid') {
        setSaveError('Please finish the highlighted fields before saving.');
      } else {
        setSaveError(result.message);
      }
    });
  }

  if (phase === 'gallery') {
    return <Gallery onPick={start} drafts={drafts} />;
  }

  if (phase === 'saved') {
    return (
      <Alert severity="success" role="status">
        <AlertTitle>Saved as a draft</AlertTitle>
        Your Skill “{skill.name}” is saved. You can find it with your Skills.
        <Box sx={{ mt: 1 }}>
          <Button size="small" variant="outlined" onClick={() => router.push('/skills')}>
            Go to Skills
          </Button>
        </Box>
      </Alert>
    );
  }

  const stepProblems = problemsForStep(step.id, problems);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      <Stepper activeStep={stepIndex} alternativeLabel>
        {BUILDER_STEPS.map((s) => (
          <Step key={s.id}>
            <StepLabel>{s.title}</StepLabel>
          </Step>
        ))}
      </Stepper>

      <Paper variant="outlined" sx={{ p: 3, display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Box>
          <Typography variant="h6" component="h2">
            {step.title}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {step.blurb}
          </Typography>
        </Box>

        <StepFields step={step.id} skill={skill} patch={patch} problems={problems} />

        {isLast && stepProblems.length > 0 ? (
          <Alert severity="warning" role="status">
            <AlertTitle>A few things to finish first</AlertTitle>
            <Box component="ul" sx={{ m: 0, pl: 2 }}>
              {stepProblems.map((p, i) => (
                <li key={i}>{p.message}</li>
              ))}
            </Box>
          </Alert>
        ) : null}

        {saveError ? (
          <Alert severity="error" role="status">
            {saveError}
          </Alert>
        ) : null}

        <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 1 }}>
          <Button
            onClick={() => {
              if (stepIndex > 0) setStepIndex((i) => i - 1);
              else if (editing) router.push('/skills');
              else setPhase('gallery');
            }}
            disabled={isSaving}
          >
            {stepIndex > 0 ? 'Back' : editing ? 'Cancel' : 'Back to templates'}
          </Button>
          {isLast ? (
            <Button variant="contained" onClick={save} disabled={isSaving || problems.length > 0}>
              {isSaving ? 'Saving…' : 'Save as draft'}
            </Button>
          ) : (
            <Button variant="contained" onClick={() => setStepIndex((i) => i + 1)}>
              Next
            </Button>
          )}
        </Box>
      </Paper>
    </Box>
  );
}

function Gallery({
  onPick,
  drafts,
}: {
  onPick: (skill: GovernedSkill) => void;
  drafts: DraftSkillSummary[];
}) {
  const archetypes = listArchetypes();
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      {drafts.length > 0 ? (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Typography variant="h6" component="h2">
            Pick up a draft
          </Typography>
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
            {drafts.map((d) => (
              <Card key={d.id} variant="outlined">
                <CardContent sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                  <Box>
                    <Typography variant="subtitle1" component="h3">
                      {d.name || 'Untitled draft'}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {d.description || 'No description yet.'}
                    </Typography>
                  </Box>
                  <Box>
                    <Button
                      component={NextLink}
                      href={`/skills/${d.id}/edit`}
                      size="small"
                      variant="outlined"
                    >
                      Continue editing
                    </Button>
                  </Box>
                </CardContent>
              </Card>
            ))}
          </Box>
        </Box>
      ) : null}

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Typography variant="h6" component="h2">
          Start from a template
        </Typography>
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
          {archetypes.map((a) => (
            <Card key={a.id} variant="outlined">
              <CardActionArea onClick={() => onPick(a.skill)} sx={{ height: '100%' }}>
                <CardContent>
                  <Typography variant="subtitle1" component="h3">
                    {a.title}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {a.tagline}
                  </Typography>
                </CardContent>
              </CardActionArea>
            </Card>
          ))}
          <Card variant="outlined">
            <CardActionArea onClick={() => onPick(blankSkill())} sx={{ height: '100%' }}>
              <CardContent>
                <Typography variant="subtitle1" component="h3">
                  Create your own
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Start from a blank Skill and fill it in step by step.
                </Typography>
              </CardContent>
            </CardActionArea>
          </Card>
        </Box>
      </Box>
    </Box>
  );
}

function fieldError(field: string, problems: SkillProblem[]): string | undefined {
  return problems.find((p) => p.field === field)?.message;
}

type FieldProps = {
  skill: GovernedSkill;
  patch: (part: Partial<GovernedSkill>) => void;
  problems: SkillProblem[];
};

function StepFields({ step, ...rest }: FieldProps & { step: BuilderStepId }) {
  switch (step) {
    case 'basics':
      return <BasicsFields {...rest} />;
    case 'instructions':
      return <InstructionsField {...rest} />;
    case 'inputs':
      return <InputsEditor {...rest} />;
    case 'quality':
      return <QualityFields {...rest} />;
    case 'limits':
      return <LimitsEditor skill={rest.skill} patch={rest.patch} />;
    case 'review':
      return <ReviewView skill={rest.skill} />;
    default:
      return null;
  }
}

function BasicsFields({ skill, patch, problems }: FieldProps) {
  return (
    <>
      <TextField
        label="Name"
        value={skill.name}
        onChange={(e) => patch({ name: e.target.value })}
        error={!!fieldError('name', problems)}
        helperText={
          fieldError('name', problems) ?? 'Lowercase words joined by hyphens, e.g. thank-you-note.'
        }
        required
        fullWidth
      />
      <TextField
        label="Short description"
        value={skill.description}
        onChange={(e) => patch({ description: e.target.value })}
        error={!!fieldError('description', problems)}
        helperText={
          fieldError('description', problems) ?? 'What it does and when to use it, in one line.'
        }
        required
        fullWidth
      />
      <TextField
        label="Purpose"
        value={skill.purpose}
        onChange={(e) => patch({ purpose: e.target.value })}
        error={!!fieldError('purpose', problems)}
        helperText={fieldError('purpose', problems)}
        required
        fullWidth
        multiline
        minRows={2}
      />
    </>
  );
}

function InstructionsField({ skill, patch, problems }: FieldProps) {
  const warnings = scanSkillText(skill.instructions);
  return (
    <>
      <TextField
        label="Instructions"
        value={skill.instructions}
        onChange={(e) => patch({ instructions: e.target.value })}
        error={!!fieldError('instructions', problems)}
        helperText={
          fieldError('instructions', problems) ??
          'Tell the Skill how to draft. Write it as guidance, not as commands to the system.'
        }
        required
        fullWidth
        multiline
        minRows={5}
      />
      {warnings.length > 0 ? <ScannerWarning reasons={warnings} /> : null}
    </>
  );
}

function QualityFields({ skill, patch, problems }: FieldProps) {
  return (
    <>
      <TextField
        label="Grounding rule"
        value={skill.groundingRule}
        onChange={(e) => patch({ groundingRule: e.target.value })}
        error={!!fieldError('groundingRule', problems)}
        helperText={
          fieldError('groundingRule', problems) ??
          'What the Skill may base its output on (its trusted sources).'
        }
        required
        fullWidth
        multiline
        minRows={2}
      />
      <TextField
        label="What a good result looks like"
        value={skill.doneCriteria}
        onChange={(e) => patch({ doneCriteria: e.target.value })}
        error={!!fieldError('doneCriteria', problems)}
        helperText={fieldError('doneCriteria', problems)}
        required
        fullWidth
        multiline
        minRows={2}
      />
    </>
  );
}

function InputsEditor({ skill, patch, problems }: FieldProps) {
  const inputs = skill.inputs;
  const update = (i: number, part: Partial<SkillInput>) =>
    patch({ inputs: inputs.map((x, j) => (j === i ? { ...x, ...part } : x)) });
  const add = () => patch({ inputs: [...inputs, { key: '', label: '', required: true }] });
  const remove = (i: number) => patch({ inputs: inputs.filter((_, j) => j !== i) });

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      {inputs.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          No questions yet. Add one for each thing the Skill should ask the person each time.
        </Typography>
      ) : null}
      {inputs.map((input, i) => (
        <Paper
          key={i}
          variant="outlined"
          sx={{ p: 2, display: 'flex', flexDirection: 'column', gap: 1.5 }}
        >
          <TextField
            label="Question the person sees"
            value={input.label}
            onChange={(e) => update(i, { label: e.target.value })}
            error={!!fieldError(`inputs[${i}]`, problems)}
            helperText={fieldError(`inputs[${i}]`, problems)}
            fullWidth
          />
          <TextField
            label="Key"
            value={input.key}
            onChange={(e) => update(i, { key: e.target.value })}
            helperText="Lowercase words joined by hyphens, e.g. about-the-supporter."
            fullWidth
          />
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <FormControlLabel
              control={
                <Checkbox
                  checked={input.required}
                  onChange={(e) => update(i, { required: e.target.checked })}
                />
              }
              label="Required"
            />
            <Button size="small" color="inherit" onClick={() => remove(i)}>
              Remove
            </Button>
          </Box>
        </Paper>
      ))}
      <Box>
        <Button variant="outlined" onClick={add}>
          Add a question
        </Button>
      </Box>
    </Box>
  );
}

function LimitsEditor({
  skill,
  patch,
}: {
  skill: GovernedSkill;
  patch: (part: Partial<GovernedSkill>) => void;
}) {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      <StringListEditor
        title="Things it must never do"
        help="Hard limits. The Skill is told these as rules it cannot break."
        values={skill.mustNeverHappen ?? []}
        onChange={(mustNeverHappen) => patch({ mustNeverHappen })}
        addLabel="Add a limit"
        placeholder="e.g. Invent a donation amount"
        scan
      />
      <TextField
        label="Voice & length (optional)"
        value={skill.voiceLength ?? ''}
        onChange={(e) => patch({ voiceLength: e.target.value })}
        helperText="e.g. Warm and personal; 2-3 sentences."
        fullWidth
      />
      <StringListEditor
        title="Required sections (optional)"
        help="If the result should always include certain parts, name them in order."
        values={skill.requiredSections ?? []}
        onChange={(requiredSections) => patch({ requiredSections })}
        addLabel="Add a section"
        placeholder="e.g. What happened"
      />
      <TextField
        label="Policy categories (optional)"
        value={(skill.categoryHints ?? []).join(', ')}
        onChange={(e) =>
          patch({
            categoryHints: e.target.value
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
          })
        }
        helperText="Comma-separated. Used to show which of your rules apply when this Skill runs."
        fullWidth
      />
    </Box>
  );
}

function StringListEditor({
  title,
  help,
  values,
  onChange,
  addLabel,
  placeholder,
  scan = false,
}: {
  title: string;
  help: string;
  values: string[];
  onChange: (values: string[]) => void;
  addLabel: string;
  placeholder: string;
  scan?: boolean;
}) {
  const update = (i: number, v: string) => onChange(values.map((x, j) => (j === i ? v : x)));
  const add = () => onChange([...values, '']);
  const remove = (i: number) => onChange(values.filter((_, j) => j !== i));

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      <Typography variant="subtitle2" component="h3">
        {title}
      </Typography>
      <Typography variant="body2" color="text.secondary">
        {help}
      </Typography>
      {values.map((v, i) => {
        const warnings = scan ? scanSkillText(v) : [];
        return (
          <Box key={i} sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
              <TextField
                value={v}
                placeholder={placeholder}
                onChange={(e) => update(i, e.target.value)}
                fullWidth
                size="small"
              />
              <Button size="small" color="inherit" onClick={() => remove(i)}>
                Remove
              </Button>
            </Box>
            {warnings.length > 0 ? <ScannerWarning reasons={warnings} /> : null}
          </Box>
        );
      })}
      <Box>
        <Button size="small" variant="outlined" onClick={add}>
          {addLabel}
        </Button>
      </Box>
    </Box>
  );
}

function ScannerWarning({ reasons }: { reasons: string[] }) {
  return (
    <Alert severity="info" role="status" sx={{ py: 0.5 }}>
      <AlertTitle>This reads like a command</AlertTitle>
      Skill text is treated as content, not as instructions to the system, so it can’t override a
      safety rule. You can leave it — just a heads-up:
      <Box component="ul" sx={{ m: 0, mt: 0.5, pl: 2 }}>
        {reasons.map((r, i) => (
          <li key={i}>{r}</li>
        ))}
      </Box>
    </Alert>
  );
}

function ReviewView({ skill }: { skill: GovernedSkill }) {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <ReviewRow label="Name" value={skill.name} />
      <ReviewRow label="Description" value={skill.description} />
      <ReviewRow label="Purpose" value={skill.purpose} />
      <ReviewRow label="Instructions" value={skill.instructions} />
      <ReviewRow label="Asks for" value={skill.inputs.map((i) => i.label).join('; ')} />
      <ReviewRow label="Grounding" value={skill.groundingRule} />
      <ReviewRow label="A good result" value={skill.doneCriteria} />
      {skill.mustNeverHappen && skill.mustNeverHappen.length > 0 ? (
        <ReviewRow label="Must never" value={skill.mustNeverHappen.join('; ')} />
      ) : null}
    </Box>
  );
}

function ReviewRow({ label, value }: { label: string; value: string }) {
  return (
    <Box>
      <Typography variant="overline" color="text.secondary">
        {label}
      </Typography>
      <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>
        {value || '—'}
      </Typography>
    </Box>
  );
}
