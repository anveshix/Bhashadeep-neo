# Miru Santali Translator

A real-time bidirectional translation and education platform for Santali and Hindi.

## Project Structure
- `PDA/`: Personal Digital Assistant management/logs.
- `AI/`: AI-related orchestration logic.
- `knowledge/`: Domain-specific glossaries and Santali linguistic data.
- `docs/`: Technical and user documentation.
- `prompts/`: System prompt library.
- `agents/`: Agent configuration and instructions.
- `workflows/`: Task and process workflows.

## Confidence levels and the reference book (U10)
- Every `/api/translate` answer has `confidence` (high, medium, low) and a Hindi `confidence_label`: high means a teacher checked it or it is an exact match in a published book or the clean corpus; a sentence built by rules is never high.
- A published reference book can be used on a server that holds `data/private/reference_book.json` (or `BHASHADEEP_REFERENCE_BOOK`). Build it from typed pages with `bun run eval/build_reference_book.ts <dir> data/private/reference_book.json`. The folder is git-ignored: the book's text stays out of this repo until the publisher's permission is confirmed. See `docs/specs/reference-book-and-confidence.md`.

## Word forms (U11)
- When no word list has a word, `src/lib/wordForms.ts` reads it as root + ending and builds the form in the other language. Server, in-app router and eval use the same `withWordForms` lookup. Built answers are rule answers: their confidence level is never high. See `docs/specs/word-forms-runtime.md`.

## Miru without a server (U15)
- Miru understands "X का संथाली क्या है", "X का मतलब", "X का वाक्य में प्रयोग", greetings and bare Santali sentences, and answers from the app's own assets (`src/lib/miruOffline.ts`). See `docs/specs/miru-offline.md`.

## Dictionary book in the app (U14)
- The 2,860 book entries are in `data/reference/reference_book.json` and are used in the phone app and on servers. Rebuild after correcting a page: `bun run eval/build_reference_book.ts <dir>`. See `docs/specs/reference-book-in-app.md`.

## Short everyday sentences (U13)
- With no API, a short sentence like "मैं तो स्कूल जा रहा हूँ" or "इञ दो इस्कुल चालाक् काना" is built word by word (`src/lib/simpleSentence.ts`) before the rule engines, only when every word is known. Its confidence stays at "जाँच करें". See `docs/specs/simple-sentences.md`.

## 👍/👎 corrections (U12)
- Each translation has 👍/👎. A 👎 correction is used on that phone at once and shared once two people agree, or from a teacher's file added with `bun run eval/import_feedback.ts [files]` (writes `data/verified/community_corrections.json`). A server also takes `POST /api/feedback`. See `docs/specs/translation-feedback.md`.
