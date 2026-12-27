# Spec: official Santali sources (U9, आधिकारिक स्रोत)

Stage: **1–2, spec and design**, for unit U9. Paras asked on 26 Dec 2026 to collect official Santali sources (JCERT textbooks, bilingual circulars, public book repositories) and add them to Bhasha Deep. He will get the department's permission himself. The project is non-commercial and belongs to the department.

## What it does
1. A source register (स्रोत रजिस्टर) lists each source: title, publisher, address, date checked, script, licence or "government, permission pending". It is kept in the private project folder for now, so the permission letter can cite exactly what was used.
2. `eval/ingest_sources.ts` reads the PDFs and text files Paras supplies:
   - it takes the text out of PDFs with pdftotext, which is already installed;
   - it keeps lines that are mostly Santali;
   - it lists the words the app doesn't have yet, with counts, an example line and the app's standard spelling;
   - it flags text scrambled by old non-Unicode fonts.
3. The output is two teacher review files: new words and Santali lines, with columns for the Hindi meaning, OK and correction. Nothing goes into the app until a teacher approves it.

## Rules
- Source texts and their extracts never go into this public repo until Paras confirms the permission. They stay in `/mnt/project-files/bhashadeep-sources/`. `private_sources/` is git-ignored for local use.
- Only officially published, publicly downloadable copies are used. No pirate or shadow-library copies, and nothing behind a login, paywall or download limit.
- No new dependency.

## Design
| File | Role |
|---|---|
| `eval/lib/sourceText.ts` | pure helpers: `looksGarbled`, `devanagariWords`, `classifyWord`, `santaliShare` |
| `eval/lib/sourceText.test.ts` | 4 tests |
| `eval/ingest_sources.ts` | reads sources and writes the review files outside the repo; refuses to write inside it |

Risks:
- Many government PDFs use old fonts (Kruti Dev), so their text comes out scrambled. Those lines are flagged; fixing them needs a font map or OCR (a later step, and asked first if it needs an install).
- Bilingual circulars mix Hindi and Santali. Words seen only on the corpus's Hindi side are treated as Hindi.
