# Bhasha Deep evaluation suite (मूल्यांकन)

These scripts read app code and data; they change nothing. Spec: `docs/specs/accuracy-95.md`, design: `docs/design/accuracy-95-design.md`.

```bash
# 1. Translate a frozen test set with the offline (no-API) path
bun run eval/translate_offline.ts eval/data/heldout_in22_100.csv eval/results/in22_offline.jsonl

# held-out corpus check: the listed corpus ids are removed from the lookup tables first
bun run eval/translate_offline.ts eval/data/heldout_corpus_200.csv eval/results/corpus_holdout_offline.jsonl \
  --holdout-corpus-ids eval/data/corpus_holdout_ids.txt

# 2. Score (chrF, chrF++, BLEU, exact, copied input, Hindi words left)
python3 -I eval/score.py eval/results/*.jsonl

# 3. Neural engines (unit U1). Keys only from environment variables; an engine without a key is skipped.
#    GEMINI_API_KEY, BHASHINI_INFERENCE_KEY, BHASHINI_UDYAT_KEY (optional), SARVAM_API_KEY
bun run eval/translate_neural.ts eval/data/heldout_in22_100.csv eval/results/neural --engines gemini,bhashini,sarvam
python3 -I eval/score.py eval/results/in22_offline.jsonl eval/results/neural/*.jsonl

# Corpus quality tiers (U2) and a check of the examples sent to Gemini
bun run eval/report_corpus_tiers.ts
bun run eval/audit_prompt_examples.ts eval/data/heldout_in22_100.csv
# pre-U2 behaviour for comparison: add --all-rows to translate_offline.ts; pre-U4: --no-u4
# U4: same sentences in another spelling convention, and the teacher list of spelling variants
bun run eval/make_convention_shift.ts eval/data/convention_shift_100.csv
bun run eval/report_spelling_variants.ts data/review/santali_spelling_variants.csv

# U5: candidate word forms and repair of set-aside rows (teacher review files in data/review/)
bun run eval/generate_word_forms.ts
bun run eval/repair_suspect_rows.ts
bun run eval/mine_word_pairs.ts   # U5d word pairs from sentences

# U9: official sources (texts and output stay in the private project folder)
bun run eval/ingest_sources.ts /mnt/project-files/bhashadeep-sources/raw /mnt/project-files/bhashadeep-sources/review

# U7a: teacher review page batches (built at deploy time) and importing teachers' files
bun run eval/build_review_batches.ts
bun run eval/import_teacher_decisions.ts data/teacher_decisions data/verified/teacher_approved.json

# 4. Tests
python3 -I -m unittest discover -s eval -p 'test_*.py'   # scorer
bun test --coverage eval tests                            # runners and app units
```

**In GitHub (no key ever in chat or code):** add the keys as repository secrets named `GEMINI_API_KEY`, `BHASHINI_INFERENCE_KEY`, `BHASHINI_UDYAT_KEY` and `SARVAM_API_KEY` (Settings → Secrets and variables → Actions). Once this workflow is on `main`, open Actions → **Accuracy eval** → Run workflow. The scores and every output sentence come back as the `accuracy-eval` artifact.

Test data: `heldout_in22_100.csv` comes from the repo's frozen IN22 set (AI4Bharat IN22-Conv and IN22-Gen, CC BY 4.0, https://github.com/AI4Bharat/IndicTrans2). Never add these sentences to any corpus, or the test stops measuring anything.

Results from 26 Dec 2026 are in `docs/reports/accuracy-baseline-2026-12-26.md`.
