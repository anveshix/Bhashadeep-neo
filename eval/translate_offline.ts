/**
 * Bhasha Deep accuracy baseline: offline translation runner.
 * Stage: measurement (before the spec). Changes no app code.
 *
 * Replays the no-API path of POST /api/translate in server.ts:
 *   csv-sync SQLite exact hit -> Santhal Pargana exact lexicon -> master corpus maps
 *   -> rule engines (holistic grammar vs reverse-engineered mind, picked by fidelity audit)
 *   -> zero-error repair + Sameer surgeon gate (hi_to_sa only).
 * Gemini / Sarvam / Bhashini are skipped because they need keys.
 *
 * Usage: bun run eval/translate_offline.ts <test.csv> <out.jsonl> [--holdout-corpus-ids ids.txt]
 * Run with bun (already used by this repo, see bun.lock); no new dependency.
 */
import { Database } from 'bun:sqlite';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { SantaliZeroErrorEngine } from '../src/utils/santaliZeroErrorEngine';
import { enforceHolisticSantaliGrammar } from '../src/lib/santaliHolisticGrammarEngine';
import { enforceHolisticSantaliToHindiGrammar } from '../src/lib/santaliReverseEngine';
import { auditTranslationFidelity, translateViaReverseEngineeredMind } from '../src/lib/santaliReverseEngineeredMind';
import { applySameerSurgeonGate } from '../src/lib/domanSahuSameerUtrahiRules';
import { lookupSanthalParganaExact } from '../src/lib/santhalParganaEngine';
import { parseCsv } from './lib/csv';
import { isServablePair } from '../src/lib/corpusQuality';
import { standardizeSantaliSpelling, foldSantaliSpelling } from '../src/lib/santaliOrthography';
import { lookupTeacherVerified, lookupTeacherVerifiedWord } from '../src/lib/teacherVerified';
import { lookupReference, lookupReferenceWord, setReferenceEntries } from '../src/lib/referenceBook';
import { kindOfSource, knownWordShare, scoreConfidence } from '../src/lib/confidence';
import { withWordForms } from '../src/lib/wordForms';
import { lookupCommunityCorrection, lookupCommunityWord } from '../src/lib/communityCorrections';
import { translateSimpleSentence } from '../src/lib/simpleSentence';

type Dir = 'hi_to_sa' | 'sa_to_hi';
const [testPath, outPath] = process.argv.slice(2);
// U10: the private reference book, same as server.ts; --no-book measures without it
const BOOK_FILE = existsSync('data/private/reference_book.json') ? 'data/private/reference_book.json' : 'data/reference/reference_book.json';
const bookLoaded = !process.argv.includes('--no-book') && existsSync(BOOK_FILE) ? setReferenceEntries(JSON.parse(readFileSync(BOOK_FILE, 'utf8'))) : 0;
const holdIdx = process.argv.indexOf('--holdout-corpus-ids');
const heldOut = new Set<string>(
  holdIdx > 0 && existsSync(process.argv[holdIdx + 1])
    ? readFileSync(process.argv[holdIdx + 1], 'utf-8').split('\n').map(s => s.trim()).filter(Boolean)
    : []
);

// --- same helpers as server.ts (copied, not imported, because server.ts starts Express) ---
const norm = (s: string) => (s || '').trim().toLowerCase().replace(/[।.,!?:;"'“”‘’()\[\]{}—–-]+$/g, '').replace(/\s+/g, ' ').trim();
const stripPrefix = (t: string) => (t || '').replace(/^(?:पदबंध|वाक्यांश|क्रमांक|Phrase|Item|Variant|वेरिएंट)\s*\d+\s*[:\-–—]\s*/i, '').trim();
const stripParens = (t: string) => (t || '').replace(/\s*\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
const cleanTarget = (raw: string) => {
  const c = stripParens(stripPrefix(raw));
  return c.split('/')[0].trim() || c || raw.trim();
};
const variants = (raw: string): string[] => {
  const v = new Set<string>();
  const add = (s: string) => { const c = s.trim().replace(/^[।.,!?:;"'“”‘’—–-]+|[।.,!?:;"'“”‘’—–-]+$/g, '').replace(/\s+/g, ' ').trim(); if (c) v.add(c); };
  add(raw); add(stripPrefix(raw)); add(stripParens(raw)); add(stripParens(stripPrefix(raw)));
  for (const c of [stripParens(stripPrefix(raw)), stripParens(raw), stripPrefix(raw), raw])
    if (c.includes('/') || c.includes(';')) for (const p of c.split(/[\/;]/)) { add(p); add(stripParens(p)); }
  return [...v];
};

const fwd: Record<string, string> = {};
const rev: Record<string, string> = {};
const db = new Database('data/bhashadeep_corpus.sqlite', { readonly: true });
const rows = db.query('select id, hindi, santali_devanagari as s, english, is_dropin from corpus_entries').all() as any[];
const ALL_ROWS = process.argv.includes('--all-rows'); // pre-U2 behaviour, for before/after comparison
const NO_U4 = process.argv.includes('--no-u4'); // pre-U4 behaviour: no spelling standard, no folded lookup
let loaded = 0;
for (const r of rows) {
  if (heldOut.has(r.id)) continue;
  if (!ALL_ROWS && !r.is_dropin && !isServablePair(r.hindi || '', r.s || '')) continue; // same gate as server.ts (U2)
  loaded++;
  const h = (r.hindi || '').normalize('NFC').trim(), s = (r.s || '').normalize('NFC').trim(), e = (r.english || '').trim();
  if (!h || !s) continue;
  const cs = NO_U4 ? cleanTarget(s) : (standardizeSantaliSpelling(cleanTarget(s)) || cleanTarget(s)), ch = cleanTarget(h);
  for (const hv of variants(h)) { fwd[hv] ??= cs; fwd[hv.toLowerCase()] ??= cs; fwd[norm(hv)] ??= cs; }
  for (const sv of variants(s)) { rev[sv] ??= ch; rev[norm(sv)] ??= ch; if (!NO_U4) rev[`~f:${foldSantaliSpelling(sv)}`] ??= ch; }
  if (e) for (const ev of variants(e)) { fwd[ev.toLowerCase()] ??= cs; fwd[norm(ev)] ??= cs; }
}

const baseExt = (w: string) => lookupTeacherVerifiedWord(w, 'hi_to_sa') || lookupCommunityWord(w, 'hi_to_sa') || lookupSanthalParganaExact(w, 'hi_to_sa') || fwd[w.toLowerCase()] || fwd[w] || lookupReferenceWord(w, 'hi_to_sa');
const baseRev = (w: string) => lookupTeacherVerifiedWord(w, 'sa_to_hi') || lookupCommunityWord(w, 'sa_to_hi') || lookupSanthalParganaExact(w, 'sa_to_hi') || rev[w] || rev[`~f:${foldSantaliSpelling(w)}`] || lookupReferenceWord(w, 'sa_to_hi');
// U11: words no list has are read through their ending to the root (--no-forms measures without it)
const NO_FORMS = process.argv.includes('--no-forms');
const extLookup = NO_FORMS ? baseExt : withWordForms(baseExt, 'hi_to_sa');
const revLookup = NO_FORMS ? baseRev : withWordForms(baseRev, 'sa_to_hi');
const NO_SIMPLE = process.argv.includes('--no-simple');

function translate(text: string, dir: Dir): { hyp: string; layer: string } {
  const t = NO_U4 ? text.trim() : text.normalize('NFC').trim();
  const tv = lookupTeacherVerified(t, dir); // U7b: same order as server.ts
  if (tv && tv.text !== t) return { hyp: tv.text, layer: 'teacher_verified' };
  const cc = lookupCommunityCorrection(t, dir); // U12: corrections people agreed on, same order as server.ts
  if (cc && cc.text !== t) return { hyp: cc.text, layer: 'community_corrected' };
  const rb = lookupReference(t, dir); // U10: a published reference book, after teachers
  if (rb && rb.text !== t) return { hyp: rb.text, layer: 'reference_book' };
  const sp = lookupSanthalParganaExact(t, dir);
  if (sp && sp !== t) return { hyp: sp, layer: 'santhal_pargana_exact' };
  const exact = dir === 'hi_to_sa' ? fwd[t] || fwd[norm(t)] : rev[t] || rev[norm(t)] || (NO_U4 ? undefined : rev[`~f:${foldSantaliSpelling(t)}`]);
  if (exact && exact !== t) return { hyp: exact, layer: 'corpus_exact' };
  // U13: a short everyday sentence with every word known, built word by word (--no-simple measures without it)
  const simple = NO_SIMPLE ? '' : translateSimpleSentence(t, dir, dir === 'hi_to_sa' ? extLookup : revLookup);
  if (simple && simple !== t) return { hyp: simple, layer: 'simple_sentence' };
  if (dir === 'hi_to_sa') {
    const a = SantaliZeroErrorEngine.repairTranslation(enforceHolisticSantaliGrammar(t, extLookup), 'Santali (Devanagari)', t);
    const b = SantaliZeroErrorEngine.repairTranslation(translateViaReverseEngineeredMind(t, 'hi_to_sa', extLookup), 'Santali (Devanagari)', t);
    const pickB = auditTranslationFidelity(t, b, 'hi_to_sa').score > auditTranslationFidelity(t, a, 'hi_to_sa').score;
    const out = applySameerSurgeonGate(SantaliZeroErrorEngine.repairTranslation(pickB ? b : a, 'Santali (Devanagari)', t));
    return { hyp: out, layer: pickB ? 'rule_mind' : 'rule_holistic' };
  }
  const a = enforceHolisticSantaliToHindiGrammar(t, revLookup);
  const b = translateViaReverseEngineeredMind(t, 'sa_to_hi', revLookup);
  const pickB = auditTranslationFidelity(t, b, 'sa_to_hi').score > auditTranslationFidelity(t, a, 'sa_to_hi').score;
  return { hyp: pickB ? b : a, layer: pickB ? 'rule_mind_reverse' : 'rule_holistic_reverse' };
}

const cases = parseCsv(readFileSync(testPath, 'utf-8'));
const lines: string[] = [];
for (const c of cases) {
  let res: { hyp: string; layer: string };
  try { res = translate(c.source, c.direction as Dir); } catch (e: any) { res = { hyp: '', layer: 'error:' + String(e?.message || e).slice(0, 80) }; }
  const dir = c.direction as Dir;
  const share = knownWordShare(c.source, w => !!(dir === 'hi_to_sa' ? extLookup(w) : revLookup(w)));
  const conf = scoreConfidence({ kind: kindOfSource(res.layer), source: c.source, output: res.hyp, direction: dir, knownShare: share });
  lines.push(JSON.stringify({ ...c, hypothesis: res.hyp, layer: res.layer, confidence: conf.level, confidence_score: conf.score }));
}
writeFileSync(outPath, lines.join('\n') + '\n');
console.log(`corpus rows loaded ${loaded}/${rows.length}; reference book entries ${bookLoaded}; cases ${cases.length} -> ${outPath}`);
