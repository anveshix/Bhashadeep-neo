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

type Dir = 'hi_to_sa' | 'sa_to_hi';
const [testPath, outPath] = process.argv.slice(2);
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
const rows = db.query('select id, hindi, santali_devanagari as s, english from corpus_entries').all() as any[];
let loaded = 0;
for (const r of rows) {
  if (heldOut.has(r.id)) continue;
  loaded++;
  const h = (r.hindi || '').trim(), s = (r.s || '').trim(), e = (r.english || '').trim();
  if (!h || !s) continue;
  const cs = cleanTarget(s), ch = cleanTarget(h);
  for (const hv of variants(h)) { fwd[hv] ??= cs; fwd[hv.toLowerCase()] ??= cs; fwd[norm(hv)] ??= cs; }
  for (const sv of variants(s)) { rev[sv] ??= ch; rev[norm(sv)] ??= ch; }
  if (e) for (const ev of variants(e)) { fwd[ev.toLowerCase()] ??= cs; fwd[norm(ev)] ??= cs; }
}

const extLookup = (w: string) => lookupSanthalParganaExact(w, 'hi_to_sa') || fwd[w.toLowerCase()] || fwd[w];
const revLookup = (w: string) => lookupSanthalParganaExact(w, 'sa_to_hi') || rev[w];

function translate(text: string, dir: Dir): { hyp: string; layer: string } {
  const t = text.trim();
  const sp = lookupSanthalParganaExact(t, dir);
  if (sp && sp !== t) return { hyp: sp, layer: 'santhal_pargana_exact' };
  const exact = dir === 'hi_to_sa' ? fwd[t] || fwd[norm(t)] : rev[t] || rev[norm(t)];
  if (exact && exact !== t) return { hyp: exact, layer: 'corpus_exact' };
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

// --- tiny CSV reader (quoted fields) ---
function parseCsv(src: string): Record<string, string>[] {
  const out: string[][] = []; let row: string[] = [], f = '', q = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) { if (c === '"' && src[i + 1] === '"') { f += '"'; i++; } else if (c === '"') q = false; else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n') { row.push(f.replace(/\r$/, '')); out.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f || row.length) { row.push(f); out.push(row); }
  const [head, ...body] = out;
  return body.filter(r => r.length === head.length).map(r => Object.fromEntries(head.map((h, i) => [h.replace(/^\uFEFF/, ''), r[i]])));
}

const cases = parseCsv(readFileSync(testPath, 'utf-8'));
const lines: string[] = [];
for (const c of cases) {
  let res: { hyp: string; layer: string };
  try { res = translate(c.source, c.direction as Dir); } catch (e: any) { res = { hyp: '', layer: 'error:' + String(e?.message || e).slice(0, 80) }; }
  lines.push(JSON.stringify({ ...c, hypothesis: res.hyp, layer: res.layer }));
}
writeFileSync(outPath, lines.join('\n') + '\n');
console.log(`corpus rows loaded ${loaded}/${rows.length}; cases ${cases.length} -> ${outPath}`);
