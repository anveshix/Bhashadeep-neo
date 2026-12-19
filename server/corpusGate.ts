/**
 * © PP Developers · Paras Pranav. The master and expansion corpora are served only through this gate,
 * never as static files and never inside the JS bundle (they live in server/private-data, outside
 * `public/` and `dist/`). The gate: allow-listed origins, page-size cap, per-IP quota, no bulk download.
 * It raises the cost of scraping and logs it; it is not authentication (a script can forge headers).
 */
import fs from 'node:fs';
import path from 'node:path';
import type { Express, Request, Response } from 'express';

const DIR = path.join(process.cwd(), 'server', 'private-data');
const SETS: Record<string, string> = {
  master: 'bhashadeep_master_corpus.json',
  expansion: 'bhashadeep_expansion_2000.json',
  modern: 'santali_modern_vocab_2000.json',
};
const MAX_PAGE = 1000;
const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS = 40; // a full cold load is ~15 pages

const extra = (process.env.CORPUS_ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
const ALLOWED_ORIGINS = new Set(['https://anveshix.github.io', ...extra]);

const cache = new Map<string, Promise<unknown[]>>();
const hits = new Map<string, { n: number; reset: number }>();

function load(set: string): Promise<unknown[]> {
  let p = cache.get(set);
  if (!p) {
    p = fs.promises
      .readFile(path.join(DIR, SETS[set]), 'utf-8')
      .then((raw) => {
        const j = JSON.parse(raw);
        const list = j?.entries ?? j?.dictionary;
        return Array.isArray(list) ? list : list && typeof list === 'object' ? Object.values(list) : [];
      });
    p.catch(() => cache.delete(set));
    cache.set(set, p);
  }
  return p;
}

function originAllowed(req: Request): string | null {
  const origin = req.get('origin');
  if (origin) {
    if (ALLOWED_ORIGINS.has(origin)) return origin;
    try {
      if (new URL(origin).host === req.get('host')) return origin;
    } catch {}
    return null;
  }
  // Same-origin GETs carry no Origin: require the browser's own fetch metadata.
  const site = req.get('sec-fetch-site');
  return site === 'same-origin' ? '' : null;
}

/** Shared gate: origin allow-list + per-IP quota. Sends the 403/429 itself and returns false when refused. */
export function corpusGuard(req: Request, res: Response): boolean {
  res.setHeader('X-Robots-Tag', 'noindex, noai, noimageai');
  res.setHeader('Vary', 'Origin');
  const allowed = originAllowed(req);
  if (allowed === null) {
    res.status(403).json({ ok: false, error: 'origin_not_allowed' });
    return false;
  }
  if (allowed) res.setHeader('Access-Control-Allow-Origin', allowed);

  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const slot = hits.get(ip);
  if (!slot || slot.reset < now) hits.set(ip, { n: 1, reset: now + WINDOW_MS });
  else if (++slot.n > MAX_REQUESTS) {
    res.setHeader('Retry-After', String(Math.ceil((slot.reset - now) / 1000)));
    console.warn(`[corpusGate] quota exceeded ip=${ip}`);
    res.status(429).json({ ok: false, error: 'rate_limited' });
    return false;
  }
  if (hits.size > 5000) for (const [k, v] of hits) if (v.reset < now) hits.delete(k);
  return true;
}

export function registerCorpusRoutes(app: Express): void {
  app.get('/api/corpus-data/:set', async (req: Request, res: Response) => {
    if (!corpusGuard(req, res)) return;
    const set = req.params.set;
    if (!Object.prototype.hasOwnProperty.call(SETS, set)) return res.status(404).json({ ok: false, error: 'unknown_set' });
    const offset = Math.max(0, parseInt(String(req.query.offset ?? '0'), 10) || 0);
    const limit = Math.min(MAX_PAGE, Math.max(1, parseInt(String(req.query.limit ?? MAX_PAGE), 10) || MAX_PAGE));
    try {
      const all = await load(set);
      res.setHeader('Cache-Control', 'private, max-age=86400');
      res.json({ ok: true, total: all.length, offset, entries: all.slice(offset, offset + limit) });
    } catch {
      res.status(503).json({ ok: false, error: 'corpus_unavailable' });
    }
  });
}
