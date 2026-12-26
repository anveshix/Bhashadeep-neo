# Changelog
## Unreleased (2026-12-26)
- U11: word forms at translation time (`src/lib/wordForms.ts`). Words no list has are read through their ending to the root, and the matching form is built in the other language (जाऊँगा, बैठिए, खाकर; ओड़ाक्रे, जोमेत्कानाए, मेनाञ). The reverse engine no longer hands back Santali clauses untranslated: Santali→Hindi copies of the input fell from 36% to 4% on unseen sentences. IN22 offline chrF 18.0 → 19.0, corpus holdout 32.6 → 35.1.
- U10: a published reference book (शब्दकोश) used in both directions after teacher answers, on servers that hold the private file `data/private/reference_book.json` (git-ignored; the book's text is not in this repo). Every `/api/translate` answer now carries a confidence level (high, medium, low) with a Hindi label, and the scorer reports each level's score. With the book (2,860 entries) IN22 offline chrF goes 16.9 → 17.9.
- Added `eval/`: frozen held-out test sets, offline translation runner and scorer (chrF, chrF++, BLEU) with tests.
- Added the accuracy baseline report (`docs/reports/accuracy-baseline-2026-12-26.md`) and the 95% accuracy spec (`docs/specs/accuracy-95.md`), approved 26 Dec. No app code changed.
- U1: neural engine scoring runner (`eval/translate_neural.ts`) for Gemini, Bhashini IndicTrans2 and Sarvam, with tests (25 pass), and a manual `Accuracy eval` workflow that reads keys from repo secrets.
- U2: corpus quality tiers (`src/lib/corpusQuality.ts`). Rows with copied Hindi, English letters or numbered templates (6,898 of 16,473) are no longer served as answers, translation memory or examples. Data files unchanged. 16 new tests.
- U3: machine output is no longer saved as a verified pair (runtime reverse memory, reverse cache, santaliMind, translation memory). It goes to a bounded review queue (`src/lib/unverifiedStore.ts`). The vector cache answers exact repeats only. 10 new tests.
- U4: one Santali Devanagari spelling standard. Corpus answers pass the Sameer gate; Santali written in another convention (ः/क्, त्/द …) or another Unicode form still finds its row (1% → 98% on 100 rewritten sentences); 211 malformed rows marked suspect; teacher review list of spelling variants in `data/review/`; folded chrF in the scorer.
- U5d: 308 new Hindi↔Santali word pairs mined from the clean corpus sentences, added to the teacher review page (`eval/mine_word_pairs.ts`).
- U5c: verb forms get a real Hindi meaning where Hindi is regular (future, continuous, imperative): 1,942 forms, so teacher-approved verbs can be served. Past and reflexive forms keep a label until a teacher writes the meaning.
- U7b: teacher-approved answers (`data/verified/teacher_approved.json`) are served first in the app, on the server and in the eval, and their words feed the rule engines. Grammar labels and held-out test sentences are never served. Empty until teachers send decisions.
- U7a: teacher review page (`review.html`): teachers mark 13,153 candidates सही, गलत or सुधार on their phone and download a file; `eval/import_teacher_decisions.ts` turns teachers' files into `data/verified/teacher_approved.json` with who approved what. Nothing is served yet (U7b).
- U9: official-sources reader (`eval/ingest_sources.ts`): lists new Santali words and lines from textbooks and circulars for teachers. Source texts stay out of the public repo until the department permission is confirmed.
- U5: word-formation engine (`src/lib/wordFormation.ts`): 12,929 candidate noun and verb forms from 362 roots, all unverified, in `data/review/word_forms_candidates.csv` for teachers. U5b: set-aside corpus rows repaired where rules can (151 clean candidates) and Roman-letter Santali words listed with Devanagari candidates. No runtime change.
- Added the stage 2 design (`docs/design/accuracy-95-design.md`) and the self-review checklist (`docs/review.md`).

## 1.0.0 (2026-07-26)
- Initial structure setup for disaster recovery/context preservation.
