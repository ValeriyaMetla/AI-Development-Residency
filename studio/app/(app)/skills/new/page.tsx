import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import SkillBuilder from '../skill-builder';

/**
 * Builder route (Presentation layer, D5 / ADR-0056). Hosts the guided wizard for authoring a governed
 * Skill. The session guard and <main> landmark come from the app shell. A pure view — archetypes and
 * validation are pure Domain, and the save goes through the saveSkillDraft Service action (ADR-0003).
 */
export default function NewSkillPage() {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      <Box>
        <Typography variant="h4" component="h1" gutterBottom>
          Create a Skill
        </Typography>
        <Typography variant="body1" color="text.secondary">
          Start from a template or build your own. Every Skill you create runs under the same safety
          checks as the rest of the Studio — you’ll save it as a draft to try first.
        </Typography>
      </Box>
      <SkillBuilder />
    </Box>
  );
}
