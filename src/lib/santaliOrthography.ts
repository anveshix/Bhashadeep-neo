/**
 * Santali Devanagari spelling (U4, docs/specs/accuracy-95.md).
 *
 * standardizeSantaliSpelling: one spelling standard for everything the app serves. It is the same
 *   Dr. Doman Sahu 'Sameer' gate (applySameerSurgeonGate) the app already runs on its own Santali
 *   output, applied until it stops changing, so corpus answers and generated answers agree.
 * foldSantaliSpelling: a comparison key under which spellings that differ only by writing
 *   convention (ः / क् / ग at a checked stop, nasal marks, nukta, vowel length) are equal.
 *   For matching and for finding spelling variants, never for display.
 */
import { applySameerSurgeonGate } from './domanSahuSameerUtrahiRules';

export function standardizeSantaliSpelling(text: string): string {
  if (typeof text !== 'string' || !text.trim()) return '';
  // One Unicode form: precomposed ड़/ढ़ (U+095C/D) and ड + ़ look the same but did not match each other
  let out = text.normalize('NFC');
  for (let i = 0; i < 4; i++) {
    const next = applySameerSurgeonGate(out);
    if (next === out) break;
    out = next;
  }
  return out;
}

const PUNCT = /[\s।॥᱾᱿.,!?;:"'“”‘’()[\]{}—–\-/|]+/;
const STOP_FOLD: Record<string, string> = { 'ग': 'क', 'द': 'त', 'ज': 'च', 'ब': 'प' };
const ASPIRATE_FOLD: Record<string, string> = { 'क': 'ख', 'ग': 'घ', 'च': 'छ', 'ज': 'झ', 'ट': 'ठ', 'ड': 'ढ', 'त': 'थ', 'द': 'ध', 'प': 'फ', 'ब': 'भ' };
const VOWEL_FOLD: Record<string, string> = { 'ी': 'ि', 'ू': 'ु', 'ई': 'इ', 'ऊ': 'उ' };

function foldWord(word: string): string {
  let w = word.normalize('NFD');
  w = w.replace(/[\u093c\u0901\u0902]/g, '');            // nukta, chandrabindu, anusvara
  w = w.replace(/([\u0915-\u0939\u0958-\u095f])\u0903/g, '$1'); // visarga after a consonant marks a checked stop
  w = w.replace(/\u0903/g, 'क');                          // visarga after a vowel is the glottal k'
  // U11: some sources write an aspirate as consonant + halant + ह (क्ह, ट्ह, प्ह): the same sound as ख, ठ, फ
  w = w.replace(/([कगचजटडतदपब])\u094d\u0939/g, (_, c) => ASPIRATE_FOLD[c]);
  w = w.replace(/\u094d/g, '');                           // halant
  w = w.replace(/[ीूईऊ]/g, c => VOWEL_FOLD[c]);
  w = w.replace(/([गकदतजचबप])(?=$|[\u0905-\u0914])/g, c => STOP_FOLD[c] || c);
  return w.normalize('NFC');
}

export function foldSantaliSpelling(text: string): string {
  return (text || '').split(PUNCT).filter(Boolean).map(foldWord).join(' ');
}
