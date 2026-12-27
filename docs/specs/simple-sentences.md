# U13: short everyday sentences, and fixes from the 5-user test

Stage: 1 spec (Paras asked for a critical test as 5 users on 26 Dec; fixing what broke is part of that ask).

## Why
The 5-user test of the live app (`docs/reports/critical-test-5-users-2026-12-26.md`) found that the commonest classroom sentences came out wrong when no API is used:
- "मैं तो स्कूल जा रहा हूँ" → तो became खान, "जा रहा हूँ" became "जा ताहेनकेदाए".
- "इञ दो इस्कुल चालाक् काना" → "मैं को इस्कुल जाना है".
- "उनी दाका जोमेदाए" → "वह खाना वह खाता है" (the subject twice).
- A word list answer "ऑफिस / ओड़ाक्" was printed whole inside a sentence.
- With Auto Detect, a Hindi answer was labelled "संथाली देवनागरी" and shown again as Ol Chiki letters.
- A person's own 👎 correction came back labelled "Instant Cache", and in Auto Detect it could be saved under the wrong direction.

## What changes
1. `src/lib/simpleSentence.ts`: one clause of the shape [subject] [तो/भी] [words] [verb], in either direction, at most 10 words, no commas, quotes, code or English. Every word must be known and the verb must be one it can read (continuous, habitual, future, simple past). Otherwise it returns '' and the rule engines run as before.
2. It runs in the offline path only, before the rule engines, on the server, in the phone's router and in the eval. Neural engines keep their place (the offline-first routing, U6, is still on hold).
3. Its answers are rule answers: confidence "जाँच करें" (medium), never "भरोसेमंद".
4. Word list answers are cleaned before use: first of "a / b", without "(…)" notes.
5. The answer's label and Ol Chiki panel follow the language the answer is in; the 👎 correction is saved under that direction; a correction is labelled "आपका सुधार".

## Not in this unit
- Passive and helper-verb chains (किया जाता है, जा सकता हूँ), negation, possessives: left to the engines.
- Hindi gender: verbs come out masculine (रहा, खाता); a 👎 correction fixes a sentence.
- Ol Chiki input grammar beyond these shapes.

## Done when
Unit tests for both directions and the refusal cases pass with coverage ≥ 80%, the eval sets do not drop, and the build passes.
