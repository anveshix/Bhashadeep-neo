import { beforeEach, describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import {
  recordUnverifiedTranslation, getUnverifiedQueue, clearUnverifiedQueue, UNVERIFIED_QUEUE_LIMIT
} from '../src/lib/unverifiedStore';

describe('unverified store (U3)', () => {
  beforeEach(() => clearUnverifiedQueue());
  test('records machine output with its engine and direction', () => {
    recordUnverifiedTranslation({ source: 'मेरा घर', output: 'इञाक् ओड़ाक्', direction: 'hi_to_sa', engine: 'gemini' });
    const q = getUnverifiedQueue();
    expect(q.length).toBe(1);
    expect(q[0]).toMatchObject({ source: 'मेरा घर', output: 'इञाक् ओड़ाक्', direction: 'hi_to_sa', engine: 'gemini' });
    expect(typeof q[0].at).toBe('number');
  });
  test('ignores empty input and output equal to the source', () => {
    recordUnverifiedTranslation({ source: '', output: 'x', direction: 'hi_to_sa', engine: 'e' });
    recordUnverifiedTranslation({ source: 'घर', output: ' घर ', direction: 'hi_to_sa', engine: 'e' });
    expect(getUnverifiedQueue().length).toBe(0);
  });
  test('keeps only the newest entry for the same source and direction', () => {
    recordUnverifiedTranslation({ source: 'घर', output: 'ओड़ाक्', direction: 'hi_to_sa', engine: 'a' });
    recordUnverifiedTranslation({ source: 'घर', output: 'ओड़ाः', direction: 'hi_to_sa', engine: 'b' });
    recordUnverifiedTranslation({ source: 'घर', output: 'घरे', direction: 'sa_to_hi', engine: 'b' });
    const q = getUnverifiedQueue();
    expect(q.length).toBe(2);
    expect(q.find(e => e.direction === 'hi_to_sa')!.output).toBe('ओड़ाः');
  });
  test('is bounded', () => {
    for (let i = 0; i < UNVERIFIED_QUEUE_LIMIT + 25; i++) {
      recordUnverifiedTranslation({ source: `वाक्य ${i}`, output: `out ${i}`, direction: 'hi_to_sa', engine: 'e' });
    }
    const q = getUnverifiedQueue();
    expect(q.length).toBe(UNVERIFIED_QUEUE_LIMIT);
    expect(q[q.length - 1].source).toBe(`वाक्य ${UNVERIFIED_QUEUE_LIMIT + 24}`);
    expect(q[0].source).toBe('वाक्य 25');
  });
  test('the queue returned is a copy', () => {
    recordUnverifiedTranslation({ source: 'घर', output: 'ओड़ाक्', direction: 'hi_to_sa', engine: 'a' });
    getUnverifiedQueue().pop();
    expect(getUnverifiedQueue().length).toBe(1);
  });
});

describe('machine output no longer comes back as an answer (U3)', () => {
  test('fastTM.set without verification does not feed lookups either way', async () => {
    const { fastTM } = await import('../src/lib/translationPipeline');
    const { lookupSantaliToHindi } = await import('../src/lib/santaliReverseEngine');
    const src = 'यह एक बिल्कुल नया परीक्षण वाक्य है जो कहीं नहीं है';
    const out = 'नोवा दो मित् नावा परिखा वाक्य काना जाहाँ रे बाङ';
    fastTM.set(src, out, 'hi_to_sa', 0.85, false);
    expect(fastTM.lookup(src, 'hi_to_sa')).toBeNull();
    expect(lookupSantaliToHindi(out)).not.toBe(src);
    expect(getUnverifiedQueue().some(e => e.source === src)).toBe(true);
  });
  test('verified pairs are still learned', async () => {
    const { fastTM } = await import('../src/lib/translationPipeline');
    const src = 'यह सत्यापित परीक्षण वाक्य है';
    fastTM.set(src, 'नोवा सत्यापित परिखा वाक्य काना', 'hi_to_sa', 0.99, true);
    expect(fastTM.lookup(src, 'hi_to_sa')).not.toBeNull(); // stored (after the app's own spelling repair)
  });
});

describe('source guard: machine output is never registered as a verified pair (U3)', () => {
  const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf-8');
  test('server.ts registers runtime pairs only for admin drop-in rows', () => {
    const s = read('server.ts');
    expect((s.match(/registerBidirectionalRuntimePair\(/g) || []).length).toBe(1); // the drop-in sync callback
    expect(s).not.toMatch(/localVocabReverseCache\[(?:translatedResult|repaired)\]\s*=/);
    expect(s).not.toMatch(/santaliMind\.addPair\(`(?:SRV|SRV_REV|EXT|WEB)_/);
  });
  test('the client router does not label machine output as verified', () => {
    const r = read('src/lib/hybridTranslationRouter.ts');
    expect(r).not.toMatch(/registerBidirectionalRuntimePair\(/);
    expect(r).not.toMatch(/santaliMind\.addPair\(`LIVE/);
  });
  test('the vector cache answers only exact repeats', () => {
    const r = read('src/lib/hybridTranslationRouter.ts');
    expect(r).not.toMatch(/localVectorCache\.search\([^)]*0\.9\d\)/);
  });
});
