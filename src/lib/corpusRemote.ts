/**
 * The master and expansion corpora are no longer bundled or served as files: they come page by page from
 * `/api/corpus/:set` (server/corpusGate.ts). Pages are kept in the Cache API so the dictionary still works
 * offline after the first online load. Without a backend (static host, first run offline) this returns [].
 */
const CACHE = 'bhashadeep-corpus-v1';
const PAGE = 1000;
const memo = new Map<string, Promise<any[]>>();

async function page(set: string, offset: number): Promise<{ total: number; entries: any[] } | null> {
  const url = `/api/corpus-data/${set}?offset=${offset}&limit=${PAGE}`;
  const store = typeof caches !== 'undefined' ? await caches.open(CACHE).catch(() => null) : null;
  try {
    const res = await fetch(url);
    if (res.ok && (res.headers.get('content-type') || '').includes('json')) {
      if (store) store.put(url, res.clone()).catch(() => {});
      const j = await res.json();
      if (j?.ok) return j;
    }
  } catch {}
  const hit = store ? await store.match(url).catch(() => undefined) : undefined;
  if (hit) {
    try {
      const j = await hit.json();
      if (j?.ok) return j;
    } catch {}
  }
  return null;
}

export function loadCorpusSet(set: 'master' | 'expansion' | 'modern'): Promise<any[]> {
  let p = memo.get(set);
  if (!p) {
    p = (async () => {
      const out: any[] = [];
      for (let offset = 0; ; offset += PAGE) {
        const j = await page(set, offset);
        if (!j) break;
        out.push(...j.entries);
        if (offset + PAGE >= j.total) break;
      }
      return out;
    })();
    memo.set(set, p);
    p.then((r) => { if (!r.length) memo.delete(set); });
  }
  return p;
}
