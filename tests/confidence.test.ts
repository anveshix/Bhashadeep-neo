import { describe, expect, test } from 'bun:test';
import { kindOfSource, knownWordShare, scoreConfidence } from '../src/lib/confidence';

describe('confidence levels (U10)', () => {
  test('source names map to kinds', () => {
    expect(kindOfSource('teacher_verified')).toBe('teacher');
    expect(kindOfSource('reference_book')).toBe('book');
    expect(kindOfSource('csv_sync_dropin_sqlite')).toBe('curated');
    expect(kindOfSource('master_expansion_corpus_reverse_folded')).toBe('curated');
    expect(kindOfSource('server_cache')).toBe('cache');
    expect(kindOfSource('gemini-4-hydrogen')).toBe('neural');
    expect(kindOfSource('rule_holistic')).toBe('rules');
    expect(kindOfSource('')).toBe('empty');
    expect(kindOfSource('community_corrected')).toBe('community');
    expect(kindOfSource('my-correction')).toBe('mine');
  });
  test('teacher, book and curated exact answers are high', () => {
    for (const kind of ['teacher', 'book', 'curated'] as const)
      expect(scoreConfidence({ kind, source: 'घर', output: 'ओड़ाक्', direction: 'hi_to_sa' }).level).toBe('high');
  });
  test('rule answers rise with the share of known words but never reach high', () => {
    const lo = scoreConfidence({ kind: 'rules', source: 'क ख ग', output: 'x य', direction: 'hi_to_sa', knownShare: 0.1 });
    const hi = scoreConfidence({ kind: 'rules', source: 'क ख ग', output: 'x य', direction: 'hi_to_sa', knownShare: 1 });
    expect(lo.level).toBe('low');
    expect(hi.level).toBe('medium');
    expect(hi.score).toBeGreaterThan(lo.score);
    expect(hi.basis).toContain('100%');
  });
  test('corrections: shared ones are high, a person\'s own is medium', () => {
    expect(scoreConfidence({ kind: 'community', source: 'घर', output: 'ओड़ाक्', direction: 'hi_to_sa' }).level).toBe('high');
    expect(scoreConfidence({ kind: 'mine', source: 'घर', output: 'ओड़ाक्', direction: 'hi_to_sa' }).level).toBe('medium');
  });
  test('neural answers are medium, never high', () => {
    expect(scoreConfidence({ kind: 'neural', source: 'घर', output: 'ओड़ाक्', direction: 'hi_to_sa' }).level).toBe('medium');
  });
  test('an answer equal to the input, an empty answer, or Hindi left in the Santali is low', () => {
    expect(scoreConfidence({ kind: 'curated', source: 'आम दो', output: 'आम दो', direction: 'sa_to_hi' }).level).toBe('low');
    expect(scoreConfidence({ kind: 'teacher', source: 'घर', output: '', direction: 'hi_to_sa' }).score).toBe(0);
    const leak = scoreConfidence({ kind: 'neural', source: 'मेरा घर बहुत सुंदर है', output: 'इञाक् घर बहुत सुंदर', direction: 'hi_to_sa' });
    expect(leak.level).toBe('low');
    expect(leak.basis).toContain('हिंदी शब्द बचे');
  });
  test('knownWordShare counts words the lookup knows', () => {
    expect(knownWordShare('घर में पानी', w => w === 'घर' || w === 'पानी')).toBeCloseTo(2 / 3);
    expect(knownWordShare('', () => true)).toBe(0);
  });
});
