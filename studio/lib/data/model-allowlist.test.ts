import { describe, it, expect } from 'vitest';
import { PROVIDER_ALLOWLIST, ALLOWED_PROVIDER_IDS } from './model-allowlist';

/**
 * Invariants for the ADR-0048 privacy-gate allowlist. These are the rules the gate must never
 * silently break — an excluded provider leaking into the callable set, or a non-US-origin provider
 * being marked eligible. Pure data checks; no model call, no gateway import.
 */
describe('model-allowlist (ADR-0048 privacy gate)', () => {
  it('never lets an excluded provider into the callable set', () => {
    const excludedIds = PROVIDER_ALLOWLIST.filter((p) => p.status === 'excluded').map((p) => p.id);
    for (const id of excludedIds) {
      expect(ALLOWED_PROVIDER_IDS).not.toContain(id);
    }
  });

  it('ALLOWED_PROVIDER_IDS is exactly the eligible entries', () => {
    const eligibleIds = PROVIDER_ALLOWLIST.filter((p) => p.status === 'eligible').map((p) => p.id);
    expect([...ALLOWED_PROVIDER_IDS].sort()).toEqual([...eligibleIds].sort());
  });

  it('every eligible entry is US-origin AND served by a US company (P6)', () => {
    for (const p of PROVIDER_ALLOWLIST.filter((e) => e.status === 'eligible')) {
      expect(p.modelOrigin.country, `${p.id} model origin`).toBe('US');
      expect(p.servingCompany.country, `${p.id} serving company`).toBe('US');
    }
  });

  it('every excluded entry records why it failed (auditability)', () => {
    for (const p of PROVIDER_ALLOWLIST.filter((e) => e.status === 'excluded')) {
      expect(p.excludedReason, `${p.id} excludedReason`).toBeTruthy();
    }
  });

  it('every entry carries dated evidence (P4)', () => {
    for (const p of PROVIDER_ALLOWLIST) {
      expect(p.criteria.p4Evidence.source, `${p.id} evidence source`).toBeTruthy();
      expect(p.criteria.p4Evidence.dated, `${p.id} evidence date`).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it('has unique provider ids', () => {
    const ids = PROVIDER_ALLOWLIST.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
