# Anti-clone protection (क्लोन से सुरक्षा) — Bhashadeep-neo

© PP Developers · Paras Pranav. Added 2026-12-19. Mode: **watch**. Licence: [`LICENSE`](../LICENSE).

## Layers in place
| Layer | What it does | Strength |
|---|---|---|
| Proprietary `LICENSE` | All rights reserved; written permission only from the proprietor's own e-mail | Legal basis for takedown |
| Fingerprint `ppc-bdn-0ea51fd71a` | In `<meta name="pp-fp">`, `<html data-pp>`, console banner and the inline shield | Lets you find clones by search |
| Invisible copy watermark | Copying 60+ characters adds a credit line and zero-width characters naming this site and date | Traces pasted text |
| Host guard | `enforce`: any host other than `anveshix.github.io` (and localhost / `file:`) or a foreign iframe shows an "Unauthorised copy" screen. `watch`: silent, fingerprint only | Stops lazy "save page / re-host" clones |
| AI/scraper opt-out | `robots.txt`, `ai.txt`, `/.well-known/tdmrep.json`, `<meta name="robots" content="noai, noimageai">`, `tdm-reservation` | Binds well-behaved crawlers |
| Obfuscated inline shield | One `<script>` in `<head>` between `pp-shield:begin/end` | Raises the effort to strip it |
| Print credit | Printouts carry the credit line | Deters paper copying |

No network call and no tracking: progress data stays on the device.

## Honest limits (read once)
A browser must receive the code it runs, so **nobody can make a client-side app uncopyable**. A skilled cloner can delete the
shield. These layers make casual cloning fail, make a determined clone **provable**, and give you a legal footing. The only
strong protection is not shipping the valuable part: keep answer keys, corpora and AI prompts behind a server login.

## Hunting clones
- GitHub: search code for `ppc-bdn-0ea51fd71a` and for `pp-fp`.
- Google: `"ppc-bdn-0ea51fd71a"`, or a distinctive sentence from the app in quotes, excluding your own domain.
- Pasted text: paste into any editor that shows zero-width characters; `U+2060` fences mark the watermark.
- Proof of priority: git history of this repository (signed commits recommended) and the Wayback Machine.

## If you find a clone
1. Screenshot + save the page (with date) and the URL; note the `data-pp` attribute.
2. Report it: GitHub DMCA form (for repos), the host's abuse form (Vercel, Netlify, Cloudflare, Google Sites), Google Search copyright removal.
3. Cite `LICENSE` and the fingerprint as proof of origin. Send from the proprietor's own e-mail.

## Owner to-do
- Add every real production domain of this app to `hosts` (re-run the generator) before switching `watch` to `enforce`.
- Prefer a **private** source repository and publish only built output; a public repository can always be copied.
- Do not publish answer keys, marking schemes or full corpora as static files.

## Corpus behind the server (added 2026-12-19)
- `bhashadeep_master_corpus.*` and `bhashadeep_expansion_2000.*` now live in `server/private-data/` — outside `public/`, outside `dist/`, and no longer imported into the JS bundle.
- They are served only by `GET /api/corpus-data/:set?offset&limit` (`server/corpusGate.ts`): allow-listed origins (`https://anveshix.github.io`, same host, plus `CORPUS_ALLOWED_ORIGINS`), max 1000 rows per page, 40 requests per IP per 10 minutes, no CSV download.
- The client (`src/lib/corpusRemote.ts`) fetches pages once and keeps them in the Cache API, so the dictionary still works offline afterwards. A static host with no backend, or a first run offline, falls back to the built-in vocabulary.
- This is friction and logging, not authentication: a script can forge headers. Rows already in git history stay readable there; only a private repository or a history rewrite removes them.
- Regenerate with `scripts/build_corpus.cjs` and `scripts/build_expansion_corpus.py` (they now write to `server/private-data/`).
- 2026-12-19 (later): `santali_modern_vocab_2000.*` moved the same way (set `modern`), and the extension route `/api/extension/sync-db` now uses the same gate. The browser extension's origin (`chrome-extension://<id>`) must be added to `CORPUS_ALLOWED_ORIGINS`, or sync is refused.
- The endpoint is `/api/corpus-data/:set` (not `/api/corpus/:set`, which would shadow `sync-status` / `sync-delta`).
- Note: the modern-vocabulary file's metadata declares CC BY 4.0. Copies already published under that licence stay under it; decide whether to change the declaration for future versions.
