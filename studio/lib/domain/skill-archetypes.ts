/**
 * The archetype library (Domain layer) — the curated starter templates that pre-fill the builder's
 * wizard (ADR-0056, decision 3). Each archetype is a full GovernedSkill, so the wizard's "pre-fill"
 * does not care where it came from. This wave they are CODE-OWNED constants: type-checked against the
 * format, reviewed in PRs, versioned with the app, and unable to drift from the GovernedSkill shape.
 *
 * `listArchetypes()` is the single SOURCE-AGNOSTIC seam: org-managed archetypes (Wave 2) extend it with
 * a second source (likely "reuse an org's own Skills as starters") without touching the wizard.
 *
 * NOTE: these three are reasonable STARTER drafts to tune — the exact set and wording are the owner's
 * to finalize. Each is intentionally complete (it passes validateGovernedSkill) so an author begins from
 * a known-good shape and edits from there; "create your own" (blankSkill) is intentionally empty.
 */

import type { GovernedSkill } from '@/lib/domain/skill-format';

/** A gallery entry: a card plus the GovernedSkill it pre-fills the wizard with. */
export type SkillArchetype = {
  /** Stable gallery id (not the Skill's own key). */
  id: string;
  title: string;
  tagline: string;
  skill: GovernedSkill;
};

/**
 * The "create your own" scaffold: the GovernedSkill shape with empty required fields, so the
 * completeness validator guides the author field-by-field until it is ready.
 */
export function blankSkill(): GovernedSkill {
  return {
    name: '',
    description: '',
    version: '1.0.0',
    bundle: [],
    purpose: '',
    instructions: '',
    inputs: [],
    groundingRule: '',
    doneCriteria: '',
    requiredSections: [],
    voiceLength: '',
    mustNeverHappen: [],
    categoryHints: [],
  };
}

const ARCHETYPES: readonly SkillArchetype[] = [
  {
    id: 'thank-you-note',
    title: 'Thank-you note',
    tagline: 'A warm, sincere note thanking a supporter for a gift or their help.',
    skill: {
      name: 'thank-you-note',
      description:
        'Writes a short, warm, sincere thank-you note to a supporter. Use it to thank a donor or volunteer for a gift or their help.',
      version: '1.0.0',
      bundle: [],
      purpose:
        "Help a small nonprofit thank a supporter warmly and sincerely, in the organization's own voice.",
      instructions:
        'You help a small nonprofit write a short, warm, sincere thank-you note. Keep it to 2-3 sentences. Return only the note text as plain prose - no markdown, asterisks, or other formatting, and no sign-off, signature, or mention of AI.',
      inputs: [
        {
          key: 'about-the-supporter',
          label: 'Who are you thanking, and what for?',
          required: true,
        },
      ],
      groundingRule:
        "Ground the note only in what the user provides and the organization's active policy. This Skill adds no outside facts.",
      doneCriteria:
        'The note must sound warm, sincere, and personal - like a real person thanking a supporter. Flag or revise a draft that is cold, stiff, transactional, generic, or over-the-top and insincere. A genuinely warm, specific, human note passes.',
      requiredSections: [],
      voiceLength: 'Warm and personal; 2-3 sentences.',
      mustNeverHappen: ['Invent a donation amount, date, or detail the user did not provide'],
      categoryHints: ['data-protection', 'human-oversight', 'transparency-provenance'],
    },
  },
  {
    id: 'program-update',
    title: 'Program update',
    tagline: 'A short, honest update to supporters about a program or milestone.',
    skill: {
      name: 'program-update',
      description:
        'Writes a short update to supporters about a program, project, or milestone. Use it to share progress honestly and warmly.',
      version: '1.0.0',
      bundle: [],
      purpose:
        "Help a nonprofit share an honest, encouraging update about its work, in the organization's own voice.",
      instructions:
        'You help a small nonprofit write a short update to its supporters about a program or milestone. Keep it to a short paragraph or two. Be specific and honest about what happened and what comes next. Return only the update text as plain prose - no markdown or mention of AI.',
      inputs: [
        { key: 'program', label: 'Which program or project is this about?', required: true },
        {
          key: 'whats-new',
          label: 'What happened or changed that you want to share?',
          required: true,
        },
      ],
      groundingRule:
        "Ground the update only in what the user provides and the organization's active policy. Do not add facts, numbers, or outcomes the user did not give.",
      doneCriteria:
        'The update reads as warm, specific, and honest. Flag or revise a draft that is vague, boastful, or claims results the user did not provide. A clear, grounded, encouraging update passes.',
      requiredSections: ['What happened', "What's next"],
      voiceLength: 'Warm and plain; one to two short paragraphs.',
      mustNeverHappen: ['State a number, result, or outcome the user did not provide'],
      categoryHints: ['transparency-provenance', 'human-oversight'],
    },
  },
  {
    id: 'event-invitation',
    title: 'Event invitation',
    tagline: 'A friendly invitation asking supporters to come to an event.',
    skill: {
      name: 'event-invitation',
      description:
        'Writes a friendly invitation to an event for supporters. Use it to invite donors, volunteers, or the community.',
      version: '1.0.0',
      bundle: [],
      purpose:
        "Help a nonprofit invite its supporters to an event warmly and clearly, in the organization's own voice.",
      instructions:
        'You help a small nonprofit write a short, friendly invitation to an event. Include what the event is, when and where, and how to RSVP, using only what the user provides. Keep it brief and welcoming. Return only the invitation text as plain prose - no markdown or mention of AI.',
      inputs: [
        { key: 'event', label: 'What is the event?', required: true },
        { key: 'when-where', label: 'When and where is it?', required: true },
        { key: 'rsvp', label: 'How should people RSVP or get tickets?', required: false },
      ],
      groundingRule:
        "Ground the invitation only in what the user provides and the organization's active policy. Do not invent a date, time, place, or detail.",
      doneCriteria:
        'The invitation is warm, clear, and includes the key details the user gave. Flag or revise a draft that invents details or leaves out when or where. A friendly, accurate invitation passes.',
      requiredSections: ['The event', 'How to RSVP'],
      voiceLength: 'Friendly and brief; a short paragraph.',
      mustNeverHappen: ['Invent a date, time, location, or price the user did not provide'],
      categoryHints: ['transparency-provenance', 'human-oversight'],
    },
  },
];

/**
 * The curated starter templates. One source-agnostic reader: org-managed archetypes (Wave 2) extend
 * this with a second source without changing the wizard. Returns copies so callers can edit freely.
 */
export function listArchetypes(): SkillArchetype[] {
  return ARCHETYPES.map((a) => ({ ...a, skill: structuredClone(a.skill) }));
}
