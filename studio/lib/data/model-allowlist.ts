/**
 * Model-provider privacy allowlist — Data-Source config (ADR-0047, defense-in-depth Layer 2).
 *
 * This is the app's OWN record of which providers may receive a nonprofit's prompts, independent of
 * the gateway's no-train/ZDR toggle (Layer 1) — because that toggle failed in practice in Nov 2026
 * (ADR-0047 context). It is INERT this wave: the gateway (lib/data/claude.ts) is wired to consult
 * `ALLOWED_PROVIDER_IDS` in Wave 3, alongside the model swap, so the live gateway is untouched now.
 *
 * Passing this gate is NECESSARY, NOT SUFFICIENT: an `eligible` entry is admitted to the Wave 3
 * eval/price bake-off (ADR-0045) — it is not the selected model. Verdicts are `preliminary` until
 * each provider's primary terms/DPA are confirmed. Contains no gateway markers (arch-gate, ADR-0044).
 */

/** Country of the model's maker and of the serving company (ADR-0047 P6). */
export type Country = 'US' | 'EU' | 'CN';

/** Gate outcome. `excluded` entries are kept on purpose, so a failing provider can't be re-added silently. */
export type GateStatus = 'eligible' | 'excluded';

/** Evidence maturity (ADR-0047 P4). `confirmed` only after the provider's own DPA/terms are read directly. */
export type Verification = 'preliminary' | 'confirmed';

export interface ProviderEntry {
  id: string;
  label: string;
  /** Who made the model + HQ country (P6). */
  modelOrigin: { maker: string; country: Country };
  /** Who serves it through the gateway + HQ country (P6). */
  servingCompany: { name: string; country: Country };
  status: GateStatus;
  verification: Verification;
  /** The six criteria, each a short grounded note (P1–P6, ADR-0047). */
  criteria: {
    p1NoTrainByDefault: string;
    p2Retention: string;
    p3UsResidency: string;
    p4Evidence: { source: string; dated: string };
    p5GatewayNote: string;
    p6UsOriginAndCompany: string;
  };
  /** Preliminary OpenRouter slugs to screen in the bake-off; confirm against the live catalog. */
  candidateSlugs?: string[];
  /** Open items that must close before `verification` can become `confirmed`. */
  openItems?: string[];
  /** For `excluded`: which criterion failed and why. */
  excludedReason?: string;
}

export const PROVIDER_ALLOWLIST: ProviderEntry[] = [
  {
    id: 'openai',
    label: 'OpenAI (GPT family)',
    modelOrigin: { maker: 'OpenAI', country: 'US' },
    servingCompany: { name: 'OpenAI (via OpenRouter)', country: 'US' },
    status: 'eligible',
    verification: 'preliminary',
    criteria: {
      p1NoTrainByDefault: 'API inputs/outputs not used for training by default since 2023-03-01.',
      p2Retention: 'Abuse-monitoring logs up to 30 days by default; ZDR available on approval.',
      p3UsResidency: 'US processing to confirm for our account/region.',
      p4Evidence: {
        source: 'developers.openai.com/api/docs/guides/your-data',
        dated: '2026-12-15',
      },
      p5GatewayNote:
        'Reached via OpenRouter under data_collection:deny + zdr:true (Layer 1 floor).',
      p6UsOriginAndCompany: 'US-origin model, US company.',
    },
    candidateSlugs: ['openai/gpt-5-mini', 'openai/gpt-5-nano'],
    openItems: [
      'Confirm no-train default still in force and US region.',
      'Decide whether 30-day abuse retention is acceptable under P2 or ZDR is required.',
    ],
  },
  {
    id: 'google-gemini',
    label: 'Google Gemini (paid tier, Contributor Tier off)',
    modelOrigin: { maker: 'Google', country: 'US' },
    servingCompany: { name: 'Google (via OpenRouter)', country: 'US' },
    status: 'eligible',
    verification: 'preliminary',
    criteria: {
      p1NoTrainByDefault:
        'Billing-enabled (paid) prompts/responses not used to improve/train by default.',
      p2Retention: 'Logs kept for a limited period on paid tier; confirm the window.',
      p3UsResidency: 'US processing to confirm.',
      p4Evidence: { source: 'ai.google.dev/gemini-api/docs/logs-policy', dated: '2026-12-15' },
      p5GatewayNote: 'Reached via OpenRouter under the Layer 1 floor.',
      p6UsOriginAndCompany: 'US-origin model, US company.',
    },
    candidateSlugs: ['google/gemini-2.5-flash'],
    openItems: [
      'Confirm billing-enabled config and that Contributor Tier is OFF.',
      'Decide whether "human reviewers may read paid inputs" is acceptable for client data.',
    ],
  },
  {
    id: 'meta-llama-us-host',
    label: 'Meta Llama via a US host',
    modelOrigin: { maker: 'Meta', country: 'US' },
    servingCompany: {
      name: 'DeepInfra / Fireworks / Together (pick one, via OpenRouter)',
      country: 'US',
    },
    status: 'eligible',
    verification: 'preliminary',
    criteria: {
      p1NoTrainByDefault:
        'Host-dependent: DeepInfra/Together state no-train by default; verify per host.',
      p2Retention: 'Host-dependent: ZDR-by-default claimed for direct inference; verify per host.',
      p3UsResidency: 'Confirm the chosen host serves from a US datacenter.',
      p4Evidence: {
        source: 'docs.together.ai/docs/zero-data-retention; deepinfra.com (terms)',
        dated: '2026-12-15',
      },
      p5GatewayNote:
        'Together was named in the Nov 2026 OpenRouter incident — prefer DeepInfra/Fireworks or confirm remediation.',
      p6UsOriginAndCompany: 'US-origin model (Meta); serving company must also be US.',
    },
    candidateSlugs: ['meta-llama/llama-3.3-70b-instruct'],
    openItems: [
      'Select the serving host and pin its endpoint.',
      'Confirm that host: US datacenter + ZDR default + no-train; resolve Fireworks opt-in ambiguity.',
    ],
  },
  {
    id: 'anthropic-claude',
    label: 'Anthropic Claude (baseline)',
    modelOrigin: { maker: 'Anthropic', country: 'US' },
    servingCompany: { name: 'Anthropic (via OpenRouter)', country: 'US' },
    status: 'eligible',
    verification: 'preliminary',
    criteria: {
      p1NoTrainByDefault: 'Commercial API inputs/outputs not used for training by default.',
      p2Retention: 'Bounded; confirm current window.',
      p3UsResidency: 'US processing to confirm.',
      p4Evidence: { source: 'anthropic.com (commercial terms / DPA)', dated: '2026-12-15' },
      p5GatewayNote:
        'Current live provider via OpenRouter; stays the model for high-stakes steps (ADR-0045).',
      p6UsOriginAndCompany: 'US-origin model, US company.',
    },
    candidateSlugs: ['anthropic/claude-sonnet-5.5'],
    openItems: ['Baseline reference only — not a cheaper candidate.'],
  },
  {
    id: 'mistral',
    label: 'Mistral',
    modelOrigin: { maker: 'Mistral AI', country: 'EU' },
    servingCompany: { name: 'Mistral AI', country: 'EU' },
    status: 'excluded',
    verification: 'preliminary',
    criteria: {
      p1NoTrainByDefault:
        'Does NOT train on API data by default (cleanest on privacy) — but P6 fails.',
      p2Retention: '30-day audit logs; ZDR available.',
      p3UsResidency: 'EU residency.',
      p4Evidence: {
        source: 'docs.mistral.ai/admin/monitor-comply/zero-data-retention',
        dated: '2026-12-15',
      },
      p5GatewayNote: 'n/a — excluded upstream of the gateway.',
      p6UsOriginAndCompany: 'FAILS — EU company, EU-origin model.',
    },
    excludedReason:
      'Fails P6 (US origin + company). Deliberate trade: cleanest-privacy vs US-only; US-only wins (ADR-0047).',
  },
  {
    id: 'deepseek',
    label: 'DeepSeek (first-party API)',
    modelOrigin: { maker: 'DeepSeek', country: 'CN' },
    servingCompany: { name: 'DeepSeek', country: 'CN' },
    status: 'excluded',
    verification: 'preliminary',
    criteria: {
      p1NoTrainByDefault: 'No clear API no-train guarantee; training listed as a purpose.',
      p2Retention: 'No published retention limit; no ZDR offering found.',
      p3UsResidency: 'FAILS — data processed/stored in mainland China.',
      p4Evidence: {
        source: 'cdn.deepseek.com/policies/en-US/deepseek-privacy-policy.html',
        dated: '2026-12-15',
      },
      p5GatewayNote: 'n/a — excluded upstream.',
      p6UsOriginAndCompany: 'FAILS — China origin and company.',
    },
    excludedReason:
      'Fails P3 + P6. The open weights served by a US host are a separate question, not this first-party API.',
  },
  {
    id: 'qwen',
    label: 'Alibaba Qwen (first-party)',
    modelOrigin: { maker: 'Alibaba', country: 'CN' },
    servingCompany: { name: 'Alibaba', country: 'CN' },
    status: 'excluded',
    verification: 'preliminary',
    criteria: {
      p1NoTrainByDefault: 'Not established for API inputs.',
      p2Retention: 'Not established.',
      p3UsResidency: 'FAILS — China residency.',
      p4Evidence: { source: 'alibabacloud.com (model-studio terms)', dated: '2026-12-15' },
      p5GatewayNote: 'n/a — excluded upstream.',
      p6UsOriginAndCompany: 'FAILS — China origin and company.',
    },
    excludedReason:
      'Fails P3 + P6 (China origin/residency), even if the open weights were US-hosted.',
  },
];

/** The only providers the gateway may call (Layer 2). Consumed by lib/data/claude.ts in Wave 3. */
export const ALLOWED_PROVIDER_IDS: string[] = PROVIDER_ALLOWLIST.filter(
  (p) => p.status === 'eligible',
).map((p) => p.id);
