import { describe, expect, test } from 'bun:test';
import { alignWords, devaWords, type SentencePair } from './alignWords';

const P = (hi: string, sa: string): SentencePair => ({ hindi: devaWords(hi), santali: devaWords(sa), hiText: hi, saText: sa });

describe('alignWords (U5d)', () => {
  const pairs = [
    P('बच्चा पानी पीता है', 'गिदरा दाक् ञुयेया'), P('माँ पानी लाती है', 'आयो दाक् आगुयेया'), P('पानी ठंडा है', 'दाक् रबाङ् गेया'),
    P('बच्चा सोता है', 'गिदरा गितिचेया'), P('बच्चा खेलता है', 'गिदरा एनेचेया'), P('बच्चा रोता है', 'गिदरा राकेया'),
  ];
  test('finds words that keep occurring together', () => {
    const out = alignWords(pairs, { skipHindi: new Set(['है']) });
    expect(out.find(p => p.hindi === 'पानी')?.santali).toBe('दाक्');
    expect(out.find(p => p.hindi === 'बच्चा')?.santali).toBe('गिदरा');
    expect(out.find(p => p.hindi === 'पानी')?.together).toBe(3);
  });
  test('needs enough co-occurrence and a high enough score', () => {
    const out = alignWords(pairs, { skipHindi: new Set(['है']) });
    expect(out.find(p => p.hindi === 'माँ')).toBeUndefined();   // once only
    expect(alignWords(pairs, { minDice: 1.01 })).toEqual([]);
  });
  test('skipped Hindi words are left out and an example is kept', () => {
    const out = alignWords(pairs, { skipHindi: new Set(['है']) });
    expect(out.find(p => p.hindi === 'है')).toBeUndefined();
    expect(out[0].exampleHi.length).toBeGreaterThan(0);
  });
  test('devaWords drops brackets, Latin and single letters', () => {
    expect(devaWords('घर (ओड़ाक्) में a क')).toEqual(['घर', 'में']);
    expect(devaWords('')).toEqual([]);
  });
});
