# U11 spec: word forms at translation time (शब्द-रूप पहचान और निर्माण)

Stage: 1 spec + 2 design, written with the build (Paras on 26 Dec: "ऐप को समझाओ कि एक शब्दों से अनेक कैसे बनाए वाक्य कैसे बनाए ताकि शुद्धता का प्रतिशत 95+% हो", and "बिना चिंता के आगे बढ़ो"). Merging this PR is his approval.

## What the measurement showed (26 Dec)
- Santali → Hindi handed 36% of unseen sentences back unchanged. The cause was one check in the reverse engine: a Santali clause written in an unfamiliar spelling "looked like Hindi" and was kept as it was.
- Many unknown words are a known root with an ending: ओड़ाक्रे (घर + रे), जोमेत्कानाए (जोम + continuous), जाऊँगा (जाना + future).
- Some sources write an aspirate as consonant + halant + ह (मेनक्हान for मेनखान).

## What it does
1. `src/lib/wordForms.ts`: when no word list has a word, read through its ending to the root and build the matching form in the other language.
   - Hindi → Santali: future, polite and plain imperative, past, -कर (Santali काते), -ने/-ता forms. The Santali form is built from the root with the app's own tense and subject markers (U5).
   - Santali → Hindi: case endings (रे में, ते से, ठेन के पास, खोन से, रेयाक् का, सांव के साथ, लागित् के लिए), plural को, tense and subject endings, and the forms of "to be" (मेनाञ हूँ, बानुक् नहीं है).
   - `withWordForms(lookup, direction)` wraps a lookup; the word lists always win. Used by the server, the in-app router and the eval runner, so all three agree.
2. The reverse engine no longer keeps a clause as "already Hindi" while it still holds words of the Santali input.
3. The spelling fold treats क्ह/ट्ह/प्ह … as ख/ठ/फ … for matching (not for display).

## Not in this unit
- Moving the Santali subject marker to the word before the verb, as some writers do (गापा बोन ञापाम-आ). Forms put it on the verb.
- Word order changes beyond what the engines already do.
- Serving any built form as checked: answers built this way are rule answers, so the confidence level shows "जाँच करें" or "अनुमान", never "भरोसेमंद", and nothing is saved as a checked pair.

## Risks
- An ending can be read wrongly (a word that only looks like root + ending). The word lists win, and the confidence level shows that the answer is a rule answer.
- Hindi words that are both noun and verb (खाना, गाना, सोना) use the verb root for verb forms.
