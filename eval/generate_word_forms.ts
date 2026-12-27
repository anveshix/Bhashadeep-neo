/**
 * U5: generate candidate Santali word forms from every root the app already holds, check which
 * ones the app's own texts already use ("attested"), and write the teacher review file.
 * Read-only on app data. Usage:
 *   bun run eval/generate_word_forms.ts [data/review/word_forms_candidates.csv] [eval/results/word_forms_summary.json]
 */
import { Database } from 'bun:sqlite';
import { writeFileSync } from 'node:fs';
import { initialDictionary } from '../src/data/dictionary';
import { OFFLINE_CORPUS_ENTRIES } from '../src/data/offlineCorpus';
import { SANTHAL_PARGANA_LEXICON, SANTHAL_PARGANA_PARALLEL_SENTENCES } from '../src/lib/santhalParganaEngine';
import { isServablePair } from '../src/lib/corpusQuality';
import { foldSantaliSpelling } from '../src/lib/santaliOrthography';
import { nounForms, verbForms, type WordForm } from '../src/lib/wordFormation';

const [outCsv = 'data/review/word_forms_candidates.csv', outJson = 'eval/results/word_forms_summary.json'] = process.argv.slice(2);
const single = (s: string) => {
  const t = (s || '').normalize('NFC').replace(/\([^)]*\)/g, '').split('/')[0].trim();
  return /^[\u0900-\u097f]+$/.test(t) && t.length >= 2 ? t : '';
};
const firstHi = (h: any) => String(Array.isArray(h) ? h[0] : h || '').split('/')[0].replace(/\([^)]*\)/g, '').trim();

// 1. Roots from every source, with where each came from
type Root = { root: string; hindi: string; pos: 'noun' | 'verb'; source: string };
const roots = new Map<string, Root>();
// Pronouns are not nouns: their forms follow other rules, so they are left out
const PRONOUN_HI = new Set(['मैं', 'तुम', 'तू', 'आप', 'वह', 'यह', 'हम', 'वे', 'ये', 'मेरा', 'तेरा', 'तुम्हारा', 'उसका', 'हमारा', 'कौन', 'क्या']);
const addRoot = (r: Root) => { if (r.root && r.hindi && !PRONOUN_HI.has(r.hindi) && !roots.has(`${r.pos}|${r.root}`)) roots.set(`${r.pos}|${r.root}`, r); };
for (const e of initialDictionary as any[]) {
  const pos = /verb/i.test(e.pos) ? 'verb' : /noun/i.test(e.pos) ? 'noun' : null;
  if (pos) addRoot({ root: single(e.santali_deva), hindi: firstHi(e.hindi), pos, source: 'dictionary' });
}
for (const e of SANTHAL_PARGANA_LEXICON as any[]) {
  const pos = /verb/i.test(e.pos) ? 'verb' : /noun/i.test(e.pos) ? 'noun' : null;
  if (pos) addRoot({ root: single(e.sa), hindi: firstHi(e.hi), pos, source: 'santhal_pargana_lexicon' });
}
const db = new Database('data/bhashadeep_corpus.sqlite', { readonly: true });
const rows = db.query('select hindi h, santali_devanagari s, pos from corpus_entries').all() as any[];
for (const r of rows) {
  if (!isServablePair(r.h, r.s)) continue;
  const sa = single(r.s), hi = firstHi(r.h);
  if (!sa || !hi || hi.includes(' ')) continue;
  if (/noun/i.test(r.pos)) addRoot({ root: sa, hindi: hi, pos: 'noun', source: 'corpus' });
  else if (/ना$/.test(hi) && !/noun/i.test(r.pos)) addRoot({ root: sa, hindi: hi, pos: 'verb', source: 'corpus' });
}

// 2. Every Santali word the app's texts already use, folded, for attestation
const used = new Set<string>();
const addText = (s: string) => { for (const w of foldSantaliSpelling(s).split(' ')) if (w) used.add(w); };
for (const r of rows) addText(r.s);
for (const e of initialDictionary as any[]) { addText(e.santali_deva); for (const x of e.examples || []) addText(x.santali_deva); }
for (const e of OFFLINE_CORPUS_ENTRIES as any[]) addText(e.santali || '');
for (const e of SANTHAL_PARGANA_PARALLEL_SENTENCES as any[]) addText(e.santali || e.sa || '');

// 3. Generate
const all: Array<WordForm & { attested: boolean; source: string }> = [];
for (const r of roots.values()) {
  for (const f of r.pos === 'noun' ? nounForms(r) : verbForms(r)) all.push({ ...f, attested: used.has(foldSantaliSpelling(f.form)), source: r.source });
}
const seen = new Set<string>();
const unique = all.filter(f => (seen.has(f.form) ? false : (seen.add(f.form), true)));
unique.sort((a, b) => Number(b.attested) - Number(a.attested) || a.root.localeCompare(b.root, 'hi'));

// 4. Coverage: corpus words that look like root + something, and how many the generator made
const rootFolds = [...roots.values()].map(r => foldSantaliSpelling(r.root)).filter(r => r.length >= 2);
const generated = new Set(unique.map(f => foldSantaliSpelling(f.form)));
let inflectedSeen = 0, inflectedGenerated = 0;
for (const w of used) {
  if (rootFolds.some(r => w.length > r.length + 1 && w.startsWith(r))) { inflectedSeen++; if (generated.has(w)) inflectedGenerated++; }
}

const by = (k: (f: any) => string) => unique.reduce((m: Record<string, { forms: number; attested: number }>, f) => {
  const key = k(f); (m[key] ??= { forms: 0, attested: 0 }).forms++; if (f.attested) m[key].attested++; return m;
}, {});
const summary = {
  roots: { total: roots.size, nouns: [...roots.values()].filter(r => r.pos === 'noun').length, verbs: [...roots.values()].filter(r => r.pos === 'verb').length,
    by_source: [...roots.values()].reduce((m: Record<string, number>, r) => ((m[r.source] = (m[r.source] || 0) + 1), m), {}) },
  forms: unique.length,
  attested: unique.filter(f => f.attested).length,
  attested_pct: +(100 * unique.filter(f => f.attested).length / Math.max(1, unique.length)).toFixed(1),
  by_pos: by(f => f.pos),
  by_type: by(f => f.pos === 'noun' ? (f.features.number ? `noun:${f.features.number}${f.features.case ? '+case' : ''}` : `noun:${f.features.case}`) : `verb:${f.features.tense}`),
  coverage_of_corpus_inflected_words: { seen: inflectedSeen, generated: inflectedGenerated, pct: +(100 * inflectedGenerated / Math.max(1, inflectedSeen)).toFixed(1) }
};

const q = (x: string) => `"${String(x ?? '').replace(/"/g, '""')}"`;
const lines = ['form,root,root_hindi,pos,grammar,hindi_hint,attested_in_app_texts,root_source,teacher_check,teacher_ok,teacher_correction'];
for (const f of unique) lines.push([q(f.form), q(f.root), q(f.rootHindi), f.pos, q(f.grammar), q(f.hindiHint), f.attested ? 'yes' : 'no', f.source, q(f.note), '', ''].join(','));
writeFileSync(outCsv, '\uFEFF' + lines.join('\n') + '\n');
writeFileSync(outJson, JSON.stringify(summary, null, 2) + '\n');
console.log(JSON.stringify(summary, null, 2));
db.close();
if (process.env.SHOW_MISSED) {
  const missed: string[] = [];
  for (const w of used) if (rootFolds.some(r => w.length > r.length + 1 && w.startsWith(r)) && !generated.has(w)) missed.push(w);
  console.log('MISSED', missed.slice(0, 80).join(' '));
}
