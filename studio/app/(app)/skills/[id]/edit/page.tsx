import { notFound } from 'next/navigation';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { getDraftSkillForEdit } from '@/lib/data/skills';
import SkillBuilder from '../../skill-builder';

/**
 * Edit-a-draft route (Presentation layer, D5 / ADR-0056). Loads a saved DRAFT reassembled into a full
 * GovernedSkill and opens the builder on it; saving replaces the draft. The Data-Source read is RLS-
 * and status-scoped, so only the author's own draft resolves — an unknown id, another org's row, or an
 * active/approved Skill yields null and a 404 (an active Skill is immutable from the builder).
 */
export default async function EditSkillPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const draft = await getDraftSkillForEdit(id);
  if (!draft) notFound();

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      <Box>
        <Typography variant="h4" component="h1" gutterBottom>
          Edit a Skill
        </Typography>
        <Typography variant="body1" color="text.secondary">
          Make your changes and save — this updates the saved draft. It stays a draft until it’s
          reviewed and activated.
        </Typography>
      </Box>
      <SkillBuilder initialDraft={draft} />
    </Box>
  );
}
