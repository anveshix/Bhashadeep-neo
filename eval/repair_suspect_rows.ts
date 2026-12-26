/**
 * U5b: try to repair the corpus rows that U2 set aside, instead of only excluding them.
 * Repairs (all go to teachers for review, never straight into the app):
 *   - doubled vowel signs collapsed (रााग् -> राग्)
 *   - running numbers removed ("संख्या 446: ...", "क्रमांक 12 -"), then duplicates merged
 *   - Santali typed in Roman letters written in Devanagari (chalak'-kana -> चालाक्-काना)
 * Rows whose "Santali" is mostly copied Hindi cannot be repaired by rules: they need a Santali
 * translation, so they are only counted.
 * Read-only on the corpus. Usage:
 *   bun run eval/repair_suspect_rows.ts [data/review/repaired_rows_candidates.csv] [data/review/roman_santali_words.csv] [eval/results/repair_summary.json]
 */
import { Database } from 'bun:sqlite';
import { writeFileSync } from 'node:fs';
import { assessPair } from '../src/lib/corpusQuality';
import { standardizeSantaliSpelling } from '../src/lib/santaliOrthography';
import { romanSantaliToDevanagari } from './lib/romanSantali';

const [outRows = 'data/review/repaired_rows_candidates.csv', outWords = 'data/review/roman_santali_words.csv', outJson = 'eval/results/repair_summary.json'] = process.argv.slice(2);

// Only words that are plainly Santali are converted: they carry a checked-stop apostrophe or a
// verb ending after a hyphen, or are common Santali function words. English words (lab, ledger,
// experiment) stay in Roman letters, so their rows stay set aside for a teacher.
const SANTALI_FUNCTION_WORDS = new Set(['ar', 're', 'te', 'kate', 'ko', 'khon', 'kana', 'ena', 'mai', 'em', 'huru', 'ran']);
const looksSantali = (w: string) => w.includes("'") || /-(?:kana|ena|kate|me|akadae|et'kanae)$/.test(w) || SANTALI_FUNCTION_WORDS.has(w);
const fixRoman = (s: string) => s.replace(/[a-z][a-z']*(?:-[a-z']+)*/g, m => (looksSantali(m) ? romanSantaliToDevanagari(m) : m));
const unNumber = (s: string) => s.replace(/(?:क्रमांक|संख्या|वेरिएंट|पदबंध|वाक्यांश|variant|item|phrase)\s*[\d०-९]+\s*[:\-–—]\s*/gi, '').trim();
const collapse = (s: string) => s.normalize('NFC').replace(/([\u093e-\u094c])\1+/g, '$1');

const db = new Database('data/bhashadeep_corpus.sqlite', { readonly: true });
const rows = db.query('select id, hindi h, santali_devanagari s from corpus_entries').all() as any[];
const counts = { set_aside: 0, unique_after_removing_numbers: 0, repaired_to_clean: 0, still_mostly_hindi: 0, still_english_words: 0, other: 0 };
const seen = new Set<string>(); const repaired: any[] = []; const roman = new Map<string, number>();
for (const r of rows) {
  const before = assessPair(r.h, r.s);
  if (before.tier === 'clean') continue;
  counts.set_aside++;
  for (const m of String(r.s).match(/[a-z][a-z']*(?:-[a-z']+)*/g) || []) roman.set(m, (roman.get(m) || 0) + 1);
  const h = unNumber(r.h), s = standardizeSantaliSpelling(collapse(fixRoman(unNumber(r.s)))) || '';
  const key = `${h}||${s}`;
  if (seen.has(key)) continue;
  seen.add(key); counts.unique_after_removing_numbers++;
  const after = assessPair(h, s);
  if (after.tier === 'clean') { counts.repaired_to_clean++; repaired.push({ id: r.id, h, s, original: r.s, why: before.reasons.join(' ') }); }
  else if (after.reasons.includes('hindi_copied')) counts.still_mostly_hindi++;
  else if (after.reasons.includes('latin_in_santali')) counts.still_english_words++;
  else counts.other++;
}
const q = (x: string) => `"${String(x ?? '').replace(/"/g, '""')}"`;
writeFileSync(outRows, '\uFEFF' + ['id,hindi,santali_repaired,santali_original,why_it_was_set_aside,teacher_ok,teacher_correction',
  ...repaired.map(r => [q(r.id), q(r.h), q(r.s), q(r.original), q(r.why), '', ''].join(','))].join('\n') + '\n');
const words = [...roman.entries()].sort((a, b) => b[1] - a[1]);
writeFileSync(outWords, '\uFEFF' + ['roman,devanagari_candidate,looks_santali,uses,teacher_ok,teacher_correction',
  ...words.map(([w, n]) => [q(w), q(romanSantaliToDevanagari(w)), looksSantali(w) ? 'yes' : 'no (maybe English)', n, '', ''].join(','))].join('\n') + '\n');
const summary = { ...counts, roman_santali_words: words.length };
writeFileSync(outJson, JSON.stringify(summary, null, 2) + '\n');
console.log(JSON.stringify(summary, null, 2));
db.close();
