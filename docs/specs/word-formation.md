# Spec: word-formation engine (शब्द-निर्माण) — U5

Stage: **1 — requirements spec + 2 — design.** Paras chose this unit on 26 Dec ("पहले शब्द-निर्माण") in answer to the question of whether to add it. It is built on a branch and goes live only on his word to merge.

## 1. Goal

The clean corpus holds only about 1,040 distinct Santali words (U4 finding). Santali builds many correct forms from one root with suffixes: case, number, tense, person. A generator can turn the roots the app already has into thousands of candidate forms. Teachers then only say yes or no to each, which is much faster than writing words from scratch.

## 2. Rules (what "done" means)

- Every generated form is a **candidate**. It is never served as an answer or used as a prompt example until a teacher approves it. U7 builds the approval flow; until then the output is a review file.
- Grammar comes from the app's own rule tables (`santali_grammar_rules.json` case and number markers; `morphology_engine.ts` tense and subject suffixes). Spelling comes from the Sameer gate (U4). Nothing is copied from copyrighted grammar books.
- Where the app's tables and the app's own corpus disagree on how to write a join, the corpus wins. Measured on 26 Dec:
  - The corpus writes a vowel suffix after a consonant as a matra (मात्रा): "-ाञ" 28 times against "-आञ" once, and "-ेत्कान" 3 times against "-एत्कान" none.
  - The old engine writes the independent vowel ("दालआञ").
- The imperative takes only second-person endings (मे / बेन / पे). The old engine also added first and third person ("दालमेञ").
- Each candidate carries: form, root, the root's Hindi meaning, part of speech, a grammar label in Hindi, a Hindi meaning hint, and whether the exact form already appears in the corpus ("attested").
- Output file: `data/review/word_forms_candidates.csv`, with empty `teacher_ok` and `teacher_correction` columns. Attested forms are listed first.

## 3. Measure

- **Attestation rate:** the share of generated forms that the corpus already contains. It is a lower bound on precision, because the corpus is small.
- **Coverage:** the share of corpus words built from a known root plus a known suffix that the generator also produces.
- Both are reported per form type (noun case, noun number, verb tense) in `docs/reviews/U5.md`.

## 4. Design

| File | Role |
|---|---|
| `src/lib/wordFormation.ts` | `joinMorph(stem, suffix)`, `nounForms(root)`, `verbForms(root)`. Pure functions: no lookups, caches or network. |
| `eval/generate_word_forms.ts` | Collects roots (dictionary nouns and verbs, clean single-word corpus nouns, clean single-word corpus verbs whose Hindi is an infinitive ending in -ना), generates forms, checks attestation and writes the review CSV |
| `tests/wordFormation.test.ts` | Joins, noun forms, verb forms, the imperative rule, well-formed output, no side effects |

No data changes to the corpus and no runtime change to translation, so the live app's behaviour does not change. No new dependency.

## 5. Risks

- Animacy: dual and plural markers in Santali go with animate nouns. The app has no animacy data, so number forms are generated for every noun and labelled for the teacher to judge.
- Hindi hints for verbs are labels (e.g. "खाना — बीता काल, कर्ता: मैं"), not conjugated Hindi.
- The rules are the app's; a teacher should confirm the suffix list before forms are used.
