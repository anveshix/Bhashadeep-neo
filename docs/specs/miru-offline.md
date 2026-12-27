# U15: Miru answers without a server

Stage: 1 spec (part of Paras's 27 Dec goal: "make both app and bot capable to translate, communicate and reply").

## Why
On the live app (GitHub Pages, no server) Miru's chat endpoint always failed, so every question got "क्षमा करें, उत्तर तैयार करने में समस्या आई।". Only a few exact phrases from a small built-in list got an answer.

## What changes
1. `src/lib/miruOffline.ts` reads the ask: greeting, thanks, who are you, help, translate (many Hindi and English phrasings, either direction), meaning of a word, a word used in a sentence, or a bare Santali sentence.
2. Those asks are answered from the app's own assets, with 0 API calls: the translator (same pipeline as the translate tab, so corrections, the book, word forms and the simple-sentence builder all apply), the book and the word lists for meanings, and the book's phrases and sentences for examples.
3. Every translation says where it came from: "📖 शब्दकोश से", or "भाषा दीप अनुवादक से, जाँच कर लें".
4. Other questions still go to the server. When the server cannot answer, Miru lists what it can do offline instead of only apologising.

## Not in this unit
Free conversation on any topic without a server; that still needs the online model.

## Done when
Intent and reply tests pass with coverage ≥ 80%, the build passes, and the phone-app translator answers the same sentences offline in a check run.
