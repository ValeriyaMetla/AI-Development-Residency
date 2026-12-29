import { describe, it, expect, vi, beforeEach } from 'vitest';

/**
 * Route-level invariant for the per-org MCP server (ADR-0051 §6/§7, ADR-0059). The rule that must
 * never silently break: an UNAUTHENTICATED request is rejected by `withMcpAuth({ required: true })`
 * BEFORE any catalog read or token-scoped client is built — no pre-auth DB load, no partial serving.
 *
 * The governed-pipeline deps are mocked so this test stays deterministic and light; it exercises the
 * real `mcp-handler` auth wrapper + our wiring. The authenticated path (a valid Supabase JWT whose
 * user belongs to the org) is covered at the unit level in verify-token.test.ts and
 * request-client.test.ts; a full live HTTP handshake against a real Supabase project is a manual /
 * later integration check (it needs real issuer config + a user token), noted in the handoff.
 */
const { listActiveSkillsMock, createClientWithTokenMock, registerGovernedSkillToolsMock } =
  vi.hoisted(() => ({
    listActiveSkillsMock: vi.fn(async () => []),
    createClientWithTokenMock: vi.fn(),
    registerGovernedSkillToolsMock: vi.fn(),
  }));

vi.mock('@/lib/data/mcp/catalog', () => ({ listActiveSkills: listActiveSkillsMock }));
vi.mock('@/lib/data/supabase/server', () => ({ createClientWithToken: createClientWithTokenMock }));
vi.mock('@/lib/mcp/governed-tools', () => ({
  registerGovernedSkillTools: registerGovernedSkillToolsMock,
}));

import { POST } from './route';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('per-org MCP route — auth gate', () => {
  it('rejects an unauthenticated request with 401 and never reads the catalog or builds a token client', async () => {
    const res = await POST(
      new Request('https://studio.example.com/api/mcp/org_123', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
      }),
    );

    expect(res.status).toBe(401);
    // No pre-auth DB load and no token-scoped client built for a rejected caller.
    expect(listActiveSkillsMock).not.toHaveBeenCalled();
    expect(createClientWithTokenMock).not.toHaveBeenCalled();
    expect(registerGovernedSkillToolsMock).not.toHaveBeenCalled();
  });
});
