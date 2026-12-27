/**
 * OAuth 2.0 Protected Resource Metadata (RFC 9728) for the MCP server (ADR-0051 §6).
 *
 * An OAuth 2.1 MCP client discovers where to get a token by reading this document — the MCP
 * endpoint's 401 responses point here (`resourceMetadataPath` in the route's `withMcpAuth`). The
 * document is derived from the resource-server configuration, which lives in the Data-Source layer
 * (`@/lib/data/mcp/verify-token`), so this handler stays a thin read of settled config.
 *
 * WAVE 1: the Authorization Server is not configured yet, so there is nothing to advertise and this
 * fails closed with 404 — consistent with the resource server rejecting every token until the
 * external human-gate decision (ADR-0051 §7 / build-plan 4d). Once the issuer is configured in
 * Wave 2, mcp-handler's RFC 9728 handler serves the document (resource identifier derived from the
 * request, proxy-aware).
 */
import { protectedResourceHandler } from 'mcp-handler';
import { loadMcpOAuthConfig } from '@/lib/data/mcp/verify-token';

export function GET(req: Request) {
  const config = loadMcpOAuthConfig();
  if (!config) {
    return new Response('Not Found', { status: 404 });
  }

  return protectedResourceHandler({ authServerUrls: [config.issuer] })(req);
}
