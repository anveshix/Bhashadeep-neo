# U12 spec: 👍/👎 on every translation (सुधार उपयोगकर्ताओं से)

Stage: 1 spec + 2 design, written with the build. Paras on 26 Dec: "जब टीचर्स स्टूडेंट गलत बताएंगे तब सुधार होगा, वहां थम का इमेज बना दो … किसी रिव्यू के चक्कर में 6 महीने से अटका पड़ा है". Merging this PR is his approval.

## Why
Teachers have the same sources the app has, and there is no separate review step. The people who use the app are the ones who can say an answer is wrong. The old feedback buttons had been switched off.

## What it does
1. Under each translation: 👍 (सही है) and 👎 (गलत है). 👎 opens a box for the correct translation, a name, and शिक्षक / छात्र / अन्य.
2. **On this phone at once:** a person's own correction is served the next time they translate the same text, before any cache (confidence: medium, "आपका अपना सुधार").
3. **For everyone:** a correction is shared once two different people agree (the same correction, or 👍 on it), or when it comes from a teacher in a file the project owner adds (`bun run eval/import_feedback.ts`). Shared corrections are served first, both as whole answers and as words for the rule engines (confidence: high, "उपयोगकर्ताओं ने सुधारा").
4. **Where it goes:** the GitHub Pages site has no server, so feedback stays on the phone and can be downloaded as a CSV ("मेरे सुधार डाउनलोड करें"). A server (school or department) takes `POST /api/feedback`, keeps it in `data/feedback/feedback.jsonl` (git-ignored) and shares by the two-person rule at once.

## Rules that keep one person from changing the app for everyone
- One person's correction never reaches others alone. A role typed on a public page is not trusted by the server; only in files the owner imports.
- Records are checked (lengths, fields), a "correction" that copies the input is refused, the server file has a size cap, and `/api/` keeps its rate limit.
- Held-out test sentences are never imported.

## Also measured: the app's own unchecked word pairs
The 308 word pairs mined from the corpus (U5d) were tried as a last word list. They lowered the corpus score (35.1 → 34.0), so they are not used. The book, the corpus and the word-form engine stay in use.

## Not in this unit
- A shared online store for the static site (the Firestore rules block every client write by design).
- Showing the confidence level on screen.
