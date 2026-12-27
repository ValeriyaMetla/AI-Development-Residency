import { describe, it, expect } from 'vitest';
import { parseOrgIdFromMcpPath, loadMcpOAuthConfig, verifyMcpAccessToken } from './verify-token';

/**
 * Invariants for the MCP server's OAuth 2.1 resource-server verification (ADR-0051 §6/§7).
 * The rule this must never silently break: the Wave-1 server fails CLOSED — no token is accepted
 * until the Authorization Server is configured — and the org is taken from the request path only to
 * bind the token to it, never to trust it. Pure logic; no network, no model, no gateway import.
 */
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
  } as NodeJS.ProcessEnv;

  it('returns null when no OAuth env is set (Wave-1 default, fails closed)', () => {
    expect(loadMcpOAuthConfig({} as NodeJS.ProcessEnv)).toBeNull();
  });

  it('returns null when the config is only partially set', () => {
    const partial = { MCP_OAUTH_ISSUER: 'https://auth.example.com' } as NodeJS.ProcessEnv;
    expect(loadMcpOAuthConfig(partial)).toBeNull();
  });

  it('builds a per-org audience when fully configured', () => {
    const config = loadMcpOAuthConfig(fullEnv);
    expect(config).not.toBeNull();
    expect(config?.issuer).toBe('https://auth.example.com');
    expect(config?.audienceFor('org_123')).toBe('https://mcp.example.com/api/mcp/org_123');
  });
});

describe('verifyMcpAccessToken (Wave-1 fails closed)', () => {
  const config = {
    issuer: 'https://auth.example.com',
    jwksUrl: 'https://auth.example.com/.well-known/jwks.json',
    audienceFor: (orgId: string) => `https://mcp.example.com/api/mcp/${orgId}`,
  };

  it('rejects a missing token', async () => {
    expect(await verifyMcpAccessToken('', 'org_123', config)).toBeNull();
  });

  it('rejects a missing org', async () => {
    expect(await verifyMcpAccessToken('a.b.c', '', config)).toBeNull();
  });

  it('rejects when no Authorization Server is configured', async () => {
    expect(await verifyMcpAccessToken('a.b.c', 'org_123', null)).toBeNull();
  });

  it('rejects every token in Wave 1, even with config present (no AS wired yet)', async () => {
    // Deliberate: the verification body is not implemented until Wave 2, so the server must serve
    // no caller. If this ever returns non-null before Wave 2 lands, the endpoint is open — fail.
    expect(await verifyMcpAccessToken('a.b.c', 'org_123', config)).toBeNull();
  });
});
