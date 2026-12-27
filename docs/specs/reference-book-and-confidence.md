# U10 spec: a published reference book, and confidence levels (भरोसा स्तर)

Stage: 1 spec + 2 design, written with the build (Paras asked for it directly on 26 Dec: "इस से रिवर्स भी कर सकते हो … इंजन को समझा देना कि कैसे वाक्य प्रयोग करें कॉन्फिडेंस लेवल के अकॉर्डिंग"). Merging this PR is his approval.

## Why
Measured on 26 Dec: vocabulary, not grammar code, holds accuracy back (the app knows about 1 in 4 words of unseen sentences). Paras supplied a book with a Hindi→Santali word list, sentence lists and verb phrases. The app also gave every answer the same weight, whether a teacher checked it or the rules guessed it.

## What it does
1. **The book as a source (स्रोत).** `eval/build_reference_book.ts` turns the hand-typed pages (TSV: page, Hindi, Santali) into `data/private/reference_book.json`. Two scans of the same book (pages 102–140 and 141–190) give 2,860 entries: 2,021 words, 587 phrases, 252 sentences. Entries are kept in page order, so when two pages disagree the earlier page's answer serves; the 157 such words are listed for teachers. The book prints ङ as "ड."; that is fixed. Alternatives such as जारूड़/लाकति are split.
2. **Both directions (दोनों दिशा).** `src/lib/referenceBook.ts` looks up Hindi→Santali exactly and Santali→Hindi across spelling conventions (the U4 fold). In the server it comes right after teacher-approved answers (step 0b). Book words fill gaps in the word maps the rule engines read; they never replace a word the app already has, so nothing that works today changes.
3. **Confidence levels (भरोसा स्तर).** `src/lib/confidence.ts` gives every `/api/translate` answer `confidence` (high/medium/low), `confidence_score`, `confidence_label` (Hindi) and `confidence_basis`:
   - high (भरोसेमंद): a teacher checked it, or it is an exact match in the book or the clean corpus;
   - medium (जाँच करें): an AI answer, or a sentence built by rules from words the app mostly knows. A rule-built sentence is never high;
   - low (अनुमान, जाँच ज़रूरी): rules with many unknown words, Hindi left in the Santali, or the input handed back unchanged.
   The eval scorer reports each level's own score, so the levels can be checked against the truth.

## Not in this unit
- Using the level to pick the next engine (low → ask a neural engine or a teacher) is U6, which Paras put on hold ("Not yet").
- Showing the level in the app screen: a later small UI unit.
- Ol Chiki.

## Copyright (कॉपीराइट)
The book is from a private publisher (शिवांगन पब्लिकेशन). The department's permission does not cover it. Its text is not in this repo: `data/private/` is git-ignored, and the public GitHub Pages site runs without it. A school or department server that holds the file (or sets `BHASHADEEP_REFERENCE_BOOK`) uses it. To publish the words in the open app, the publisher's written permission is needed first.

## Risks
- Hand transcription can have slips; 139 words differ from the app's spelling and 157 words have two answers inside the book. The differences go to teachers, and the app's own word wins until they decide.
- On two pages the Santali column was one line out of step in print; pairs were matched by count (noted in the private transcription notes).
