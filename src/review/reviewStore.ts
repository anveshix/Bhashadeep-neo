/**
 * U7a: teacher review (शिक्षक जाँच). Pure logic shared by the review page and the import script.
 * A teacher marks each candidate सही (ok), गलत (wrong) or सुधार (fix, with a correction).
 * Decisions are kept on the teacher's own device and exported as a CSV file; nothing is sent anywhere.
 */
export type ReviewKind = 'word_form' | 'repaired_row' | 'roman_word' | 'spelling_variant' | 'word_pair';
export type ReviewItem = { id: string; kind: ReviewKind; santali: string; hindi: string; note: string };
export type Verdict = 'ok' | 'wrong' | 'fix';
export type Decision = { id: string; verdict: Verdict; correction: string; teacher: string; at: string };

export const DECISION_HEADER = 'id,verdict,correction,teacher,at,santali,hindi';
const q = (x: string) => `"${String(x ?? '').replace(/"/g, '""')}"`;

/** Record or replace one decision; a 'fix' without correction text is not accepted. */
export function setDecision(all: Record<string, Decision>, d: Decision): Record<string, Decision> {
  if (d.verdict === 'fix' && !d.correction.trim()) throw new Error('A correction needs text');
  if (!d.teacher.trim()) throw new Error('Teacher name is required');
  return { ...all, [d.id]: { ...d, correction: d.verdict === 'fix' ? d.correction.normalize('NFC').trim() : '' } };
}

export function decisionsToCsv(decisions: Decision[], items: Map<string, ReviewItem>): string {
  return '\uFEFF' + [DECISION_HEADER, ...decisions.map(d => {
    const it = items.get(d.id);
    return [q(d.id), d.verdict, q(d.correction), q(d.teacher), q(d.at), q(it?.santali || ''), q(it?.hindi || '')].join(',');
  })].join('\n') + '\n';
}

/** Minimal CSV parser for the files this page writes (quoted fields, doubled quotes, BOM). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], cell = '', inQ = false;
  const s = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inQ) { if (c === '"' && s[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') inQ = false; else cell += c; }
    else if (c === '"') inQ = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(x => x !== ''));
}

export function parseDecisionsCsv(text: string): Decision[] {
  const [head, ...rows] = parseCsv(text);
  if (!head || head.slice(0, 5).join(',') !== DECISION_HEADER.split(',').slice(0, 5).join(',')) throw new Error('Not a teacher decisions file');
  return rows.map(r => ({ id: r[0], verdict: r[1] as Verdict, correction: r[2] || '', teacher: r[3] || '', at: r[4] || '' }))
    .filter(d => d.id && ['ok', 'wrong', 'fix'].includes(d.verdict) && d.teacher);
}

export type Outcome = { id: string; status: 'approved' | 'rejected' | 'corrected' | 'disputed'; santali: string; teachers: string[] };
/**
 * Combine decisions from all teachers. One teacher's word per item counts (their latest).
 * approved: at least one ok and nobody said wrong or gave a different spelling.
 * corrected: every fix agrees on the same spelling and nobody said wrong (the new spelling is the answer).
 * rejected: everyone who looked said wrong. Anything else is disputed and goes back to teachers.
 */
export function combine(decisions: Decision[], items: Map<string, ReviewItem>): Outcome[] {
  const byItem = new Map<string, Map<string, Decision>>();
  for (const d of decisions) {
    const m = byItem.get(d.id) || new Map<string, Decision>();
    const prev = m.get(d.teacher);
    if (!prev || prev.at <= d.at) m.set(d.teacher, d);
    byItem.set(d.id, m);
  }
  const out: Outcome[] = [];
  for (const [id, m] of byItem) {
    const ds = [...m.values()], teachers = [...m.keys()].sort();
    const wrong = ds.filter(d => d.verdict === 'wrong').length, ok = ds.filter(d => d.verdict === 'ok').length;
    const fixes = new Set(ds.filter(d => d.verdict === 'fix').map(d => d.correction));
    const santali = items.get(id)?.santali || '';
    if (wrong === ds.length) out.push({ id, status: 'rejected', santali, teachers });
    else if (wrong === 0 && fixes.size === 0 && ok > 0) out.push({ id, status: 'approved', santali, teachers });
    else if (wrong === 0 && ok === 0 && fixes.size === 1) out.push({ id, status: 'corrected', santali: [...fixes][0], teachers });
    else out.push({ id, status: 'disputed', santali, teachers });
  }
  return out.sort((a, b) => a.id.localeCompare(b.id));
}
