# Self-review: U7b serve teacher-approved answers (शिक्षक-स्वीकृत उत्तर)

Stages: **3–6, build, tests, self-review and docs** for unit U7 (approved spec), second part.

## What it does
- `src/lib/teacherVerified.ts` reads `data/verified/teacher_approved.json`, which `eval/import_teacher_decisions.ts` writes from teachers' files. The shipped file is empty: nothing changes until teachers send decisions.
- Exact answers come first, ahead of every other lookup. The order is the same in the app (`hybridTranslationRouter.ts`, stage 1B2), on the server (`/api/translate`, step 0a) and in the offline eval.
- Single words also go into the word lookups the rule engines read, so a sentence that contains an approved word uses it.
- The server answer names the teachers (`verified_by`).
- Safeguards:
  - only approved or corrected items that carry a teacher's name are used;
  - a Hindi hint with two meanings ("घर में / पर") is not used as a Hindi key;
  - a grammar label ("सुनना — आज्ञा, कर्ता: तुम लोग") is never served as a translation;
  - an item that matches a held-out test sentence word for word is refused at import (no test leakage).

## Measured (dry run, not committed)
- I marked the 84 word forms that already appear in the app's texts as approved, as if a teacher had approved them.
- The server loaded them and answered with them (smoke test: "Loaded 84 teacher-approved words", `source: teacher_verified`).
- The unseen IN22 score stayed at 16.9, because none of these 84 forms occur in those 100 general-domain sentences.
- Only 27 of the 84 have a real Hindi meaning. The 57 verb forms carry a grammar label in place of a meaning, so they are held back until a meaning is written. Giving verb forms a real Hindi sentence ("तुम लोग सुनो") is the next small unit.

## Checklist
1. Spec match: ✓ U7 "approved pairs become verified with provenance".
2. Tests: ✓ 6 tests; `teacherVerified.ts` 89% lines. All 105 bun tests and 18 scorer tests pass.
3. Accuracy: no change with an empty file, by design. It rises as teachers approve items.
4. No test leakage: ✓ held-out sentences are refused at import.
5. Secrets: ✓ none.
6. Dependencies: ✓ none.
7. Data safety: ✓ the corpus is not changed.
8. Santali correctness: ✓ only teacher-approved items are served.
9. Licences: ✓ own code.
10. PR #6 files: ✓ untouched.
11. README and changelog: ✓ updated.

Runtime checks: `tsc --noEmit` 0 errors; `vite build` passes; server smoke test: home 200, translate works, teacher answers served when present.
