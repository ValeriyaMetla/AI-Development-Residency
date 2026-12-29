import { createClient } from '@/lib/data/supabase/server';

/**
 * Data-Source for the per-org MCP tool catalog (ADR-0051 §1, store ADR-0050). The governed MCP
 * server reads the active Skills from here to register each as a tool; the Service/route layer calls
 * this, never the Supabase client directly (ADR-0003). Like the other `skill_definition` readers
 * (`getSkillDefinitionByKey`, `getSkillCategories`), it runs under the request's Supabase client, so
 * RLS applies: a caller sees the shared system Skills (`org_id IS NULL`) plus their own org's.
 */

/** One active Skill, as exposed in the per-org MCP tool catalog. */
export type McpSkillCatalogEntry = {
  /** Stable lookup id passed to the governed pipeline (the Skill's `key`); used as the tool name. */
  key: string;
  /** Human-facing identifier (ADR-0049 kebab `name`), shown as the tool title. */
  name: string;
  /** What the Skill does, shown in the tool description. */
  description: string;
};

type CatalogRow = {
  key: string;
  name: string;
  description: string;
  org_id: string | null;
};

/**
 * List the ACTIVE Skills an MCP caller may invoke, each as a catalog entry for tool registration.
 * Scoped by RLS (exactly like `getSkillCategories`) to the shared system Skills (`org_id IS NULL`)
 * plus the caller's own org; where an org has its own active row under the same key, that override
 * wins over the shared default (`org_id` nulls last, first-write-per-key wins). Returns [] on a read
 * error, so the server then registers no tools (fail-safe — never a partial or cross-org catalog).
 *
 * NOTE (Wave 2, ADR-0059 §3): the scope is whatever identity the request's Supabase client carries.
 * The MCP route wraps its handling in a token-scoped client, so over HTTP this runs under the OAuth
 * caller's RLS; in the normal web app it runs under the session cookie's client.
 *
 * Any failure — a read error OR a thrown client/connection error — returns [], so the server then
 * registers no tools (fail-safe: never a partial or cross-org catalog, never a crashed handshake).
 */
export async function listActiveSkills(): Promise<McpSkillCatalogEntry[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('skill_definition')
      .select('key, name, description, org_id')
      .eq('status', 'active')
      // Own-org rows first (nulls last), so an org override precedes the shared default for a key.
      .order('org_id', { ascending: true, nullsFirst: false });
    if (error) {
      console.error('listActiveSkills failed:', error.message);
      return [];
    }
    const byKey = new Map<string, McpSkillCatalogEntry>();
    for (const row of (data ?? []) as CatalogRow[]) {
      // First write per key wins (own-org precedes shared); don't let the shared row overwrite it.
      if (!byKey.has(row.key)) {
        byKey.set(row.key, { key: row.key, name: row.name, description: row.description });
      }
    }
    return [...byKey.values()];
  } catch (err) {
    console.error('listActiveSkills threw:', err instanceof Error ? err.message : err);
    return [];
  }
}
