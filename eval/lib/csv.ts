/** Minimal CSV reader for the eval suite (quoted fields, BOM, CRLF). Stage 3, unit U1. */
export function parseCsv(src: string): Record<string, string>[] {
  const out: string[][] = [];
  let row: string[] = [], f = '', q = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) {
      if (c === '"' && src[i + 1] === '"') { f += '"'; i++; }
      else if (c === '"') q = false;
      else f += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n') { row.push(f.replace(/\r$/, '')); out.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f || row.length) { row.push(f.replace(/\r$/, '')); out.push(row); }
  if (!out.length) return [];
  const [head, ...body] = out;
  const keys = head.map(h => h.replace(/^\uFEFF/, ''));
  return body.filter(r => r.length === keys.length).map(r => Object.fromEntries(keys.map((h, i) => [h, r[i]])));
}
