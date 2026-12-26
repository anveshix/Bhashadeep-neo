/**
 * U5d: find likely Hindi↔Santali word pairs in sentence pairs by how often they occur together
 * (Dice score). Candidates only: teachers decide. Pure, no I/O.
 */
export type SentencePair = { hindi: string[]; santali: string[]; hiText: string; saText: string };
export type WordPair = { hindi: string; santali: string; together: number; dice: number; exampleHi: string; exampleSa: string };

export function devaWords(s: string): string[] {
  return ((s || '').normalize('NFC').replace(/\([^)]*\)/g, ' ').match(/[\u0900-\u0963\u0971-\u097f]+/g) || []).filter(w => w.length >= 2);
}

/** For each Hindi word, the Santali word it most often occurs with, if the Dice score is high enough. */
export function alignWords(pairs: SentencePair[], opts: { minTogether?: number; minDice?: number; skipHindi?: Set<string> } = {}): WordPair[] {
  const minTogether = opts.minTogether ?? 3, minDice = opts.minDice ?? 0.6, skip = opts.skipHindi ?? new Set<string>();
  const ch = new Map<string, number>(), cs = new Map<string, number>(), co = new Map<string, number>(), ex = new Map<string, [string, string]>();
  for (const p of pairs) {
    const h = [...new Set(p.hindi)], s = [...new Set(p.santali)];
    for (const a of h) ch.set(a, (ch.get(a) || 0) + 1);
    for (const b of s) cs.set(b, (cs.get(b) || 0) + 1);
    for (const a of h) for (const b of s) { const k = `${a}\t${b}`; co.set(k, (co.get(k) || 0) + 1); if (!ex.has(k)) ex.set(k, [p.hiText, p.saText]); }
  }
  const best = new Map<string, WordPair>();
  for (const [k, n] of co) {
    if (n < minTogether) continue;
    const [a, b] = k.split('\t');
    if (skip.has(a)) continue;
    const dice = (2 * n) / (ch.get(a)! + cs.get(b)!);
    if (dice < minDice) continue;
    const cur = best.get(a);
    if (!cur || dice > cur.dice || (dice === cur.dice && n > cur.together)) best.set(a, { hindi: a, santali: b, together: n, dice: Math.round(dice * 100) / 100, exampleHi: ex.get(k)![0], exampleSa: ex.get(k)![1] });
  }
  return [...best.values()].sort((x, y) => y.dice - x.dice || y.together - x.together || x.hindi.localeCompare(y.hindi));
}
