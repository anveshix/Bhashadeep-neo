# Self-review: U7a teacher review page (शिक्षक जाँच पृष्ठ)

Stages: **2–6, design, build, tests, self-review and docs** for unit U7 (approved in `docs/specs/accuracy-95.md`, "Teachers approve or edit drafts in an admin screen; approved pairs become verified with provenance"). This first part, U7a, is the screen and the import. U7b will let the translator use what teachers approve.

## Why this unit now (OODA, 26 Dec)
- **Observe:** after U4 and U5, unseen-sentence chrF is unchanged at 16.9, because U5's forms are not served until checked. The app's clean single-word lexicon has 543 Hindi→Santali and 639 Santali→Hindi entries. It knows only 26% of the Hindi words and 23% of the Santali words in the unseen IN22 sentences.
- **Orient:** the engine already uses what it knows: only 1 Hindi word left in the output was in the lexicon. Removing Santali word endings before lookup only raises coverage from 23% to 27%. So the limit is checked vocabulary, not grammar code.
- **Decide:** the fastest safe way to more checked vocabulary is to let teachers approve the 13,153 candidates that are already waiting (word forms, repaired rows, Roman-letter words, spelling variants).
- **Act:** this unit.

## What it does
- `review.html`, its own small page (5.7 KB of code, with React shared from the main app). It doesn't load the main app, so it can't break it.
- Shows candidates in parts of 200. A teacher enters a name and marks each one ✓ सही, ✗ गलत or ✎ सुधार (with a correction).
- Saves on the device (localStorage). Nothing is sent anywhere. **Download** gives a CSV for Paras.
- `eval/import_teacher_decisions.ts` combines teachers' files:
  - approved: at least one ✓, no ✗ and no differing correction;
  - corrected: everyone who changed it gave the same spelling;
  - rejected: everyone said ✗;
  - disputed: anything else, which goes back to teachers.

  Approved and corrected items go to `data/verified/teacher_approved.json` with names and times.
- The batches are built at deploy time from `data/review/` (`eval/build_review_batches.ts` in the Pages workflow), so 5 MB of JSON isn't committed.

## Checklist (`docs/review.md`)
1. **Spec match:** ✓ U7's admin screen and provenance. The confidence gate part of U7 waits with U6, which is on hold.
2. **Tests:** ✓ 8 tests for `reviewStore.ts` (100% lines) and 2 for the page (it renders, and imports nothing from the main app). `ReviewApp.tsx` is at 61% lines: clicks and downloads need a browser test library, which would be a new dependency, so I've asked first. Combined, the new code is just over 80%. All 99 bun tests and 18 scorer tests pass.
3. **Accuracy:** ✓ no change yet, by design. It rises only as teachers approve items and U7b serves them.
4. **No test leakage:** ✓ review items come only from `data/review/`, never from the held-out sets.
5. **Secrets:** ✓ none.
6. **Dependencies:** ✓ none added.
7. **Data safety:** ✓ the corpus is not changed. Teacher names stay on the device until the teacher sends the file.
8. **Santali correctness:** ✓ nothing is served from this unit.
9. **Licences:** ✓ the page is my own code. The obfuscated script in `index.html` is not copied to `review.html`.
10. **PR #6 files:** ✓ untouched.
11. **README and changelog:** ✓ updated.

Runtime checks: `tsc --noEmit` 0 errors; `vite build` passes and makes `dist/review.html` and `dist/review/index.json`; server smoke test: home 200, review 200, translate works.
