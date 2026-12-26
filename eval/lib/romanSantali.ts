/** Santali typed in Roman letters -> Devanagari, for repair candidates only (U5b). Teachers check every output. */
const DIGRAPH: Record<string, string> = { kh: 'ख', gh: 'घ', ch: 'च', jh: 'झ', th: 'थ', dh: 'ध', ph: 'फ', bh: 'भ', ng: 'ङ', ny: 'ञ', sh: 'श' };
const CONS: Record<string, string> = { k: 'क', g: 'ग', c: 'च', j: 'ज', t: 'त', d: 'द', n: 'न', p: 'प', b: 'ब', m: 'म', y: 'य', r: 'र', l: 'ल', w: 'व', v: 'व', s: 'स', h: 'ह', f: 'फ', z: 'ज' };
const VOW: Record<string, [string, string]> = { a: ['आ', 'ा'], e: ['ए', 'े'], i: ['इ', 'ि'], o: ['ओ', 'ो'], u: ['उ', 'ु'] };

/** Santali in Roman letters -> Devanagari. Lower-case words only; capitalised English stays as it is. */
export function romanSantaliToDevanagari(word: string): string {
  const w = word.toLowerCase();
  let out = '', i = 0, prevCons = false;
  while (i < w.length) {
    const two = w.slice(i, i + 2), ch = w[i];
    if (ch === '-') { out += '-'; prevCons = false; i++; continue; }
    if (ch === "'") { if (prevCons) out += '्'; prevCons = false; i++; continue; }
    const cons = DIGRAPH[two] ? (i += 2, DIGRAPH[two]) : CONS[ch] ? (i += 1, CONS[ch]) : '';
    if (cons) { if (prevCons) out += '्'; out += cons; prevCons = true; continue; }
    const v = VOW[ch];
    if (v) { out += prevCons ? v[1] : v[0]; prevCons = false; i++; continue; }
    i++; // anything else is dropped
  }
  return out;
}

