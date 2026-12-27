import { describe, expect, test } from 'bun:test';
import { buildAppPrompt } from './prompt';

describe('buildAppPrompt', () => {
  test('hi_to_sa prompt carries the source and the JSON contract', () => {
    const p = buildAppPrompt('मैं स्कूल जाता हूँ।', 'hi_to_sa');
    expect(p.user).toContain('[SOURCE TEXT]:\nमैं स्कूल जाता हूँ।');
    expect(p.user).toContain('Return strictly valid JSON');
    expect(p.system.length).toBeGreaterThan(100);
  });
  test('sa_to_hi prompt differs from hi_to_sa', () => {
    const a = buildAppPrompt('आम दो चालाक', 'sa_to_hi');
    const b = buildAppPrompt('आम दो चालाक', 'hi_to_sa');
    expect(a.system).not.toEqual(b.system);
  });
  test('trims the source', () => {
    expect(buildAppPrompt('  नमस्ते  ', 'hi_to_sa').user).toContain('[SOURCE TEXT]:\nनमस्ते\n');
  });
});
