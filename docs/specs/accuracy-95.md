# Spec: Bhasha Deep to 95% accuracy (९५% शुद्धता)

Stage: **1 — requirements spec. Approved by Paras on 26 Dec 2026.**
Evidence: `docs/reports/accuracy-baseline-2026-12-26.md`.

## 1. Goal

The education department wants translations that are 95% correct. Today, on unseen text, the offline path scores chrF 17 and the corpus is about 38% Hindi copied into the Santali field. The goal is a measured, repeatable 95% on the department's own kind of text, with a test that proves it.

## 2. What "95%" means (परिभाषा)

Automatic scores can't express "95% correct": the best published Santali system scores chrF++ 40 to 54. So the headline figure is decided by people.

- **Headline metric, Teacher Acceptance Rate (शिक्षक स्वीकृति दर):** the share of sentences in a frozen, held-out **department test set** that two Santali teachers both mark "correct and natural, usable without edits" (no major or critical error, MQM-lite). **Target: ≥ 95%** in each direction (Hindi → Santali, Santali → Hindi; English → Santali if wanted).
- **Department test set:** 300 sentences drawn from real school notices, circulars and textbook passages that the app has never seen, split 150 dev / 150 frozen test. Teachers write or confirm the reference translations in Devanagari Santali and Ol Chiki.
- **Daily automatic checks** that never stand in for the headline: chrF++ on the department set and on the IN22 100; Hindi words left in Santali ≤ 2%; copied-input rate ≤ 1%; Ol Chiki word accuracy ≥ 99% against a teacher-verified list of 1,000 words.
- **Gate (द्वार):** only outputs that pass the confidence gate (§4, U7) are shown as final. Everything else is labelled "draft, needs review" (मसौदा) and goes to the review queue. The 95% applies to final outputs, and the report always gives the share of sentences that reached final.

This is reachable for recurring department content through verified translation memory and review. It is **not** reachable for any open text with the data that exists today. Getting closer on open text needs more teacher-verified pairs; a realistic aim is 5,000 to 10,000 over time.

**26 Dec, Paras:** the one goal is Hindi ↔ Santali **in Devanagari** at 95%, with correct words, spelling and word formation, without breaking the app. Ol Chiki output moves after the Devanagari work (U4 becomes the spelling standard; the bridge fix becomes U4b).

## 3. Scope

In: translation quality for Hindi ↔ Santali (Devanagari and Ol Chiki), the corpus, the script bridge, engine routing, the evaluation suite and the review loop.
Out: UI redesign, TTS, Miru chat, login, Firebase upgrade. The files in open PR #6 (dataset licence label) are left alone.

## 4. Units, built one at a time, each with tests first

| # | Unit | What it does | Done when |
|---|---|---|---|
| U1 | Neural eval runner | `eval/translate_neural.ts` scores Gemini (the app's real prompt and RAG), Bhashini IndicTrans2 and Sarvam on the frozen sets through plain `fetch`. A manual GitHub Action reads keys from repo secrets, so no key enters chat or code. | Baseline for every engine in `eval/results/` |
| U2 | Corpus quality tiers | Script that tags each corpus row `verified`, `suspect` (≥ 50% Hindi copy, Latin letters, numbered template, identical sides) or `rejected`. Only `verified` rows answer exactly or appear as RAG examples. No rows are deleted. | Tier counts reported; suspect rows no longer served |
| U3 | Stop self-poisoning | Machine output goes to a separate `unverified` store and review queue, never into the exact-match maps, `santaliMind` or the vector cache. | Round-trip test no longer returns the source unchanged |
| U4 | Ol Chiki bridge fix | Lexicon-first conversion (verified word list), then rules for ᱹ, ᱼ and inherent-vowel handling. Tests against the teacher list. | ≥ 99% word accuracy on the list |
| U5 | Term-locked glossary (शब्दावली) | Department terms (विद्यालय, उपस्थिति, छात्रवृत्ति …) with teacher-approved Santali. Injected into prompts and checked after translation. A missing term marks the output as draft. | 100% of glossary terms correct on the dev set |
| U6 | Engine routing by evidence | Pick the engine per direction from U1 scores (e.g. Bhashini for Ol Chiki output, Gemini with clean RAG for Devanagari). Fix the model names. **Switching provider needs your yes**, keeping in mind the Gemini terms on under-18 users. | Routing table backed by numbers |
| U7 | Confidence gate and review loop | Final only if it is an exact verified TM hit, or the engines agree, the glossary check passes and Hindi leak is 0. Otherwise draft. Teachers approve or edit drafts in an admin screen; approved pairs become `verified` with provenance (who, when). | Gate precision ≥ 95% on the dev set |
| U8 | Replace the self-test benchmark | `regressionBenchmark.ts` stops reporting a "certification" from its own data and shows the held-out numbers. | In-app numbers match `eval/` |

Each unit has unit tests written first, ≥ 80% coverage, a self-review against `docs/review.md` (to be added with U1, since the repo has none yet), and a README and changelog update. Re-measure after every unit.

## 5. Design notes (for stage 2)

- Reuse what exists: `santaliScriptBridge.ts`, `santhalParganaEngine.ts` (prompt and RAG), `csvSyncEngine.ts` (SQLite), `bhashiniService.ts`.
- New SQLite columns: `quality_tier`, `verified_by`, `verified_at`, `provenance`. Additive migration, old rows default to `suspect` until scored.
- No new dependencies. The runner uses `fetch` and `bun:sqlite`; the scorer uses Python's standard library.

## 6. Risks (जोखिम)

- **Teacher time is the real bottleneck.** 95% can't be proven without two reviewers on 300 sentences, about 6 to 8 hours each.
- Hiding suspect rows will lower apparent coverage at first: more outputs will show as drafts. That is correct behaviour, not a regression.
- Gemini terms on under-18 users: see U6.
- Dialect: references should follow one standard (Santhal Pargana / Dumka usage), stated on the test set.
- Licences: IN22 is CC BY 4.0, so credit is needed; Dr K.C. Tudu's grammar stays referenced only, never copied.

## 7. Needed from Paras

1. Approve this spec, or change it.
2. Two or three Santali teachers who can review about 300 sentences, plus 20 to 30 real department documents (notices, circulars, textbook pages) to build the test set from.
3. To run U1: add the Gemini and Bhashini keys as GitHub repository secrets (your step, done in GitHub settings).
