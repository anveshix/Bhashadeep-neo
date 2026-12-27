/**
 * U5d: mine likely Hindi↔Santali word pairs from the clean corpus sentences, for teachers.
 * Only pairs whose Hindi word the app does not already translate are kept.
 * Usage: bun run eval/mine_word_pairs.ts [data/review/word_pairs_candidates.csv]
 */
import { Database } from 'bun:sqlite';
import { writeFileSync } from 'node:fs';
import { initialDictionary } from '../src/data/dictionary';
import { SANTHAL_PARGANA_LEXICON } from '../src/lib/santhalParganaEngine';
import { isServablePair } from '../src/lib/corpusQuality';
import { alignWords, devaWords, type SentencePair } from './lib/alignWords';

const [out = 'data/review/word_pairs_candidates.csv'] = process.argv.slice(2);
const db = new Database('data/bhashadeep_corpus.sqlite', { readonly: true });
const rows = (db.query('select hindi h, santali_devanagari s from corpus_entries').all() as any[]).filter(r => isServablePair(r.h, r.s));
db.close();
const one = (x: any) => String(Array.isArray(x) ? x[0] : x ?? '').normalize('NFC').replace(/\([^)]*\)/g, '').split('/')[0].trim();
const known = new Set<string>();
for (const e of initialDictionary as any[]) known.add(one(e.hindi));
for (const e of SANTHAL_PARGANA_LEXICON as any[]) known.add(one(e.hi));
for (const r of rows) { const h = one(r.h); if (h && !h.includes(' ')) known.add(h); }

// Grammar words and pronouns are handled by the grammar engines, not as word pairs
const SKIP = new Set(['है', 'हैं', 'था', 'थे', 'थी', 'हो', 'रहा', 'रही', 'रहे', 'किया', 'की', 'का', 'के', 'में', 'से', 'को', 'ने', 'पर', 'और', 'भी', 'यह', 'वह', 'ये', 'वे', 'मैं', 'आप', 'हम', 'तुम', 'लोग', 'हमारे', 'मेरा', 'मेरी', 'मेरे', 'आपका', 'चुका', 'चुकी', 'कर', 'करना', 'होना', 'गया', 'गई', 'एक', 'लिए', 'तो', 'ही', 'नहीं', 'जा', 'कीजिए', 'वाला', 'हूँ', 'मिलेंगे']);
const seen = new Set<string>(), pairs: SentencePair[] = [];
for (const r of rows) {
  const h = devaWords(r.h), s = devaWords(r.s);
  if (h.length < 2 || s.length < 2 || h.length > 25) continue;
  const k = `${h.join(' ')}|${s.join(' ')}`;
  if (seen.has(k)) continue;
  seen.add(k); pairs.push({ hindi: h, santali: s, hiText: r.h, saText: r.s });
}
const found = alignWords(pairs, { skipHindi: SKIP }).filter(p => !known.has(p.hindi));
const q = (x: string) => `"${String(x ?? '').replace(/"/g, '""')}"`;
writeFileSync(out, '\uFEFF' + ['hindi,santali,sentences_together,dice,example_hindi,example_santali,teacher_ok,teacher_correction',
  ...found.map(p => [q(p.hindi), q(p.santali), p.together, p.dice, q(p.exampleHi), q(p.exampleSa), '', ''].join(','))].join('\n') + '\n');
console.log(JSON.stringify({ sentence_pairs: pairs.length, new_word_pairs: found.length }));
