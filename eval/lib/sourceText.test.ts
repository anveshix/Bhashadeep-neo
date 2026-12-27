import { describe, expect, test } from 'bun:test';
import { classifyWord, devanagariWords, looksGarbled, santaliShare } from './sourceText';

const sa = new Set(['दाल', 'ओड़ाक', 'सेरेञ']);   // folded forms
const hi = new Set(['घर', 'में', 'है']);

describe('sourceText (U9)', () => {
  test('flags text scrambled by old fonts', () => {
    expect(looksGarbled('हिहिरी िाली')).toBe(true);     // vowel sign starts a word
    expect(looksGarbled('पे पािा चािले')).toBe(true);    // वा typed as ा + ि
    expect(looksGarbled('संताली साहहत्य')).toBe(false);  // wrong letters but well formed: teachers catch it
    expect(looksGarbled('राबाां दोहो')).toBe(true);      // two vowel signs
    expect(looksGarbled('बाहा सेरेञ')).toBe(false);
  });
  test('splits Devanagari words and drops punctuation, Latin and single letters', () => {
    expect(devanagariWords('1. बाहा सेरेञ, (Baha) क।')).toEqual(['बाहा', 'सेरेञ']);
  });
  test('classifies known Santali, Hindi and new words', () => {
    expect(classifyWord('सेरेञ्', sa, hi)).toBe('known_santali'); // halant folded
    expect(classifyWord('घर', sa, hi)).toBe('hindi');
    expect(classifyWord('बाहा', sa, hi)).toBe('new');
  });
  test('santaliShare counts everything that is not Hindi', () => {
    expect(santaliShare('घर में दाल बाहा', sa, hi)).toBe(0.5);
    expect(santaliShare('Hello', sa, hi)).toBe(0);
  });
});
