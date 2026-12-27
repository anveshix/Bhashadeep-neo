/**
 * U9: helpers for reading official Santali sources (textbooks, circulars) that Paras supplies.
 * Pure functions only; the script eval/ingest_sources.ts does the file work.
 */
import { foldSantaliSpelling } from '../../src/lib/santaliOrthography';

const MATRA = '[\\u093e-\\u094c\\u0962\\u0963]';
/** Text pasted from old non-Unicode fonts (Kruti Dev and similar) comes out scrambled: a vowel
 *  sign at the start of a word, two vowel signs in a row, or a halant before a vowel sign. */
export function looksGarbled(line: string): boolean {
  const s = line.normalize('NFC');
  return new RegExp(`(^|[\\s(\\-])${MATRA}`).test(s) || new RegExp(`${MATRA}{2}|\\u094d${MATRA}`).test(s);
}

/** Devanagari words of two letters or more, NFC, without punctuation. */
export function devanagariWords(line: string): string[] {
  return (line.normalize('NFC').match(/[\u0900-\u0963\u0971-\u097f]+/g) || []).filter(w => w.length >= 2);
}

export type WordKind = 'known_santali' | 'hindi' | 'new';
/** known_santali: the app already uses it (after spelling folding). hindi: only seen on the Hindi
 *  side of the corpus. new: neither, so a candidate Santali word for teachers. */
export function classifyWord(word: string, santaliFolded: Set<string>, hindiWords: Set<string>): WordKind {
  if (santaliFolded.has(foldSantaliSpelling(word))) return 'known_santali';
  if (hindiWords.has(word)) return 'hindi';
  return 'new';
}

/** Share of a line's words that are Santali (known or new), 0..1. */
export function santaliShare(line: string, santaliFolded: Set<string>, hindiWords: Set<string>): number {
  const ws = devanagariWords(line);
  if (!ws.length) return 0;
  return ws.filter(w => classifyWord(w, santaliFolded, hindiWords) !== 'hindi').length / ws.length;
}
