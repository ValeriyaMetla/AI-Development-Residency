import { describe, it, expect, vi, beforeEach } from 'vitest';
import { parseOrgIdFromMcpPath, loadMcpOAuthConfig, verifyMcpAccessToken } from './verify-token';

/**
 * Invariants for the MCP server's OAuth 2.1 resource-server verification (ADR-0051 §6 / ADR-0059).
 * The rule this must never silently break: the server FAILS CLOSED — no token is accepted unless MCP
 * serving is enabled (the config seam is set), the bearer is a valid Supabase-Auth JWT, AND the
 * authenticated user belongs to the org in the request path. The org is bound by the user's own
 * profile, never trusted from the path. Pure logic + a mocked Supabase client; no real network/model.
 */

// Mock the token-scoped Supabase client the verifier builds, so these stay pure unit tests.
const { getUserMock, maybeSingleMock, createClientWithTokenMock } = vi.hoisted(() => {
  const getUserMock = vi.fn();
  const maybeSingleMock = vi.fn();
  const selectMock = vi.fn(() => ({ maybeSingle: maybeSingleMock }));
  const fromMock = vi.fn(() => ({ select: selectMock }));
  const createClientWithTokenMock = vi.fn(() => ({
    auth: { getUser: getUserMock },
    from: fromMock,
  }));
  return { getUserMock, maybeSingleMock, createClientWithTokenMock };
});

vi.mock('@/lib/data/supabase/server', () => ({
  createClientWithToken: createClientWithTokenMock,
}));

describe('parseOrgIdFromMcpPath', () => {
  it('extracts the org segment from a bare MCP path', () => {
    expect(parseOrgIdFromMcpPath('/api/mcp/org_123')).toBe('org_123');
  });

  it('extracts the org segment when a sub-path follows', () => {
    expect(parseOrgIdFromMcpPath('/api/mcp/org_123/message')).toBe('org_123');
  });

  it('decodes a percent-encoded org segment', () => {
    expect(parseOrgIdFromMcpPath('/api/mcp/org%20abc')).toBe('org abc');
  });

  it('returns null for a non-MCP path (fails closed)', () => {
    expect(parseOrgIdFromMcpPath('/api/other/org_123')).toBeNull();
    expect(parseOrgIdFromMcpPath('/')).toBeNull();
  });

  it('returns null when the org segment is missing or empty', () => {
    expect(parseOrgIdFromMcpPath('/api/mcp')).toBeNull();
    expect(parseOrgIdFromMcpPath('/api/mcp/')).toBeNull();
  });
});

describe('loadMcpOAuthConfig', () => {
  const fullEnv = {
    MCP_OAUTH_ISSUER: 'https://auth.example.com',
    MCP_OAUTH_JWKS_URL: 'https://auth.example.com/.well-known/jwks.json',
    MCP_OAUTH_AUDIENCE_PREFIX: 'https://mcp.example.com/api/mcp/',
  };

  it('returns null when no OAuth env is set (fails closed — serving disabled)', () => {
    expect(loadMcpOAuthConfig({})).toBeNull();
  });

  it('returns null when the config is only partially set', () => {
    const partial = { MCP_OAUTH_ISSUER: 'https://auth.example.com' };
    expect(loadMcpOAuthConfig(partial)).toBeNull();
  });

  it('builds a per-org audience when fully configured', () => {
    const config = loadMcpOAuthConfig(fullEnv);
    expect(config).not.toBeNull();
    expect(config?.issuer).toBe('https://auth.example.com');
    expect(config?.audienceFor('org_123')).toBe('https://mcp.example.com/api/mcp/org_123');
  });
});

describe('verifyMcpAccessToken (Wave 2 — Supabase-JWT + org binding, ADR-0059)', () => {
  const config = {
    issuer: 'https://auth.example.com',
    jwksUrl: 'https://auth.example.com/.well-known/jwks.json',
    audienceFor: (orgId: string) => `https://mcp.example.com/api/mcp/${orgId}`,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects a missing token (fails closed, no client built)', async () => {
    expect(await verifyMcpAccessToken('', 'org_123', config)).toBeNull();
    expect(createClientWithTokenMock).not.toHaveBeenCalled();
  });

  it('rejects a missing org (fails closed, no client built)', async () => {
    expect(await verifyMcpAccessToken('a.b.c', '', config)).toBeNull();
    expect(createClientWithTokenMock).not.toHaveBeenCalled();
  });

  it('rejects when serving is disabled (config seam unset), without validating', async () => {
    expect(await verifyMcpAccessToken('a.b.c', 'org_123', null)).toBeNull();
    expect(createClientWithTokenMock).not.toHaveBeenCalled();
  });

  it('rejects an invalid token and never reads the profile', async () => {
    getUserMock.mockResolvedValue({ data: { user: null }, error: { message: 'bad jwt' } });
    expect(await verifyMcpAccessToken('a.b.c', 'org_123', config)).toBeNull();
    expect(maybeSingleMock).not.toHaveBeenCalled();
  });

  it('rejects when the user belongs to a DIFFERENT org than the path (cross-org, fails closed)', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
    maybeSingleMock.mockResolvedValue({ data: { org_id: 'org_OTHER' }, error: null });
    expect(await verifyMcpAccessToken('a.b.c', 'org_123', config)).toBeNull();
  });

  it('rejects when the user has no profile row', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
    maybeSingleMock.mockResolvedValue({ data: null, error: null });
    expect(await verifyMcpAccessToken('a.b.c', 'org_123', config)).toBeNull();
  });

  it('accepts a valid token whose user belongs to the path org, returning the run-by identity', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
    maybeSingleMock.mockResolvedValue({ data: { org_id: 'org_123' }, error: null });
    const result = await verifyMcpAccessToken('a.b.c', 'org_123', config);
    expect(result).toEqual({
      orgId: 'org_123',
      userId: 'user-1',
      clientId: 'user-1',
      scopes: [],
    });
    // The token-scoped client was built from the bearer (so reads run under the user's RLS).
    expect(createClientWithTokenMock).toHaveBeenCalledWith('a.b.c');
  });
});
