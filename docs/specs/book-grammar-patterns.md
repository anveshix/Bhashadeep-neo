# U16: grammar patterns taken from the dictionary book's own sentences

Stage: 1 spec (part of Paras's 27 Dec goal: use the app's own language assets to their full extent).

## Why
The builder from U13 put the subject marker on the verb (इञ … चालाक् कानाञ). The book's 252 sentences show how Santhal Pargana Santali is actually written:
- the marker goes on the word just before the verb: "ओकाम सेनोक् काना?", "आयो ओड़ाक् रे दाकाय इसिनेदा", "चेत् आम ओड़ाक् एम सेनोक्-आ?";
- a yes/no question opens with चेत्, and आप is written आम;
- possessives: मेरा → इञाक्, तुम्हारा/आपका → आमाक्, उसका → उनियाक्; with kin the plain pronoun (मेरी माँ → इञ आयो);
- negation carries the subject: इञ बाञ …;
- habitual sentences take the -आ form ("तुम क्या करते हो?" → "आम चेत् एम चिकाया?").

## What changes
`src/lib/simpleSentence.ts` follows these patterns in both directions, reads Santali written either way, gives feminine Hindi verbs for a woman or girl as the subject, and refuses infinitive and participle phrases.

## Measurement
The book's own phrases and sentences, without the book loaded (so the builder cannot copy them), both directions: chrF 28.4 → 29.1. The rules were learned from these sentences, so this is not an independent test; IN22 (19.0) and the corpus holdout (35.1) do not move.
