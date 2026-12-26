# Spec: offline-first translation routing (U6, ऑफ़लाइन-प्रथम)

Stage: **1, requirements spec**, for unit U6. It needs Paras's approval before any code is written.

## Why
Paras (26 Dec 2026): a government system should be able to use Bhasha Deep with as few API calls as possible, mostly offline.

Today the app calls a paid API early:
- In the browser (`src/lib/hybridTranslationRouter.ts`), the Gemini stream runs straight after the session cache, vector cache and exact lexicon. The app's own rule engines run only when Gemini, Bhashini and the server have all failed.
- On the server (`POST /api/translate`), corpus lookups come first, then Gemini, then Sarvam, and the rule engines come last.

So a sentence that isn't stored word for word always goes to an API when the device is online.

## What changes
1. **One setting, `translationMode` (अनुवाद मोड):**
   - `offline_first` is the new default for the government build. Local answers come first, and an API is used only when the local answer is weak and the device is online with keys present.
   - `offline_only` never calls an API. It is for offices without internet or without keys.
   - `neural_first` is today's order, kept so that nothing breaks.

   The server reads `TRANSLATION_MODE` from its environment, and the browser reads the app setting. No key is needed for the first two modes.
2. **Order in `offline_first` and `offline_only`:**
   1. verified session cache and translation memory (teacher-approved only, from U3)
   2. exact corpus and lexicon hits from clean rows (U2)
   3. the spelling-folded match (U4)
   4. teacher-approved word forms (U5, only after teachers mark them OK)
   5. the rule engines (holistic grammar and reverse-engineered mind), picked by the fidelity score that already exists
3. **A confidence score (भरोसा अंक)** for the local answer, from 0 to 1, built from:
   - the share of words found in clean data;
   - no Hindi words left in the Santali output;
   - the fidelity audit score.

   In `offline_first`, an API is called only when the score is below a threshold (start at 0.6, tuned on the held-out set) and the device is online.
4. **Every answer says where it came from** ("शब्दकोश से", "नियमों से (जाँच बाकी)", "AI से (जाँच बाकी)"), so a teacher or officer knows what to trust. Machine output is never saved as verified (U3 stays in force).
5. **The eval reports API calls per 100 sentences** next to chrF, so the trade-off is visible.

## Not in scope
- Changing the provider (that needs Paras's yes).
- Ol Chiki output (U4b).

## Acceptance
- `offline_only` answers every eval sentence with 0 network calls, and the app still works with the network switched off.
- On the held-out sets, `offline_first` scores no lower than today's offline path.
- `offline_first` uses at least 50% fewer API calls than `neural_first`.
- `neural_first` behaves exactly as today.
- Tests first, coverage ≥80%; `tsc`, `vite build` and the server smoke test pass.

## Risks
- Rule-engine Santali is weaker than Gemini today: offline chrF is 17 against an unknown neural score. Until the neural eval runs with the keys, the size of the trade-off is unknown. The confidence threshold and the source label limit the harm. The real fix is more teacher-approved data (U5, U9, teachers).
- A threshold that is too low sends weak answers without an API second opinion. It is tuned on held-out data, not on the corpus.
