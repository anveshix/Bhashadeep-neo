# Bhasha Deep evaluation suite (मूल्यांकन)

Stage: measurement (before the spec in `docs/specs/accuracy-95.md`). These scripts read app code and data; they change nothing.

```bash
# 1. Translate a frozen test set with the offline (no-API) path
bun run eval/translate_offline.ts eval/data/heldout_in22_100.csv eval/results/in22_offline.jsonl

# held-out corpus check: the listed corpus ids are removed from the lookup tables first
bun run eval/translate_offline.ts eval/data/heldout_corpus_200.csv eval/results/corpus_holdout_offline.jsonl \
  --holdout-corpus-ids eval/data/corpus_holdout_ids.txt

# 2. Score (chrF, chrF++, BLEU, exact, copied input, Hindi words left)
python3 -I eval/score.py eval/results/*.jsonl

# 3. Scorer tests
python3 -I -m unittest discover -s eval -p 'test_*.py'
```

Test data: `heldout_in22_100.csv` comes from the repo's frozen IN22 set (AI4Bharat IN22-Conv and IN22-Gen, CC BY 4.0, https://github.com/AI4Bharat/IndicTrans2). Never add these sentences to any corpus, or the test stops measuring anything.

Results from 26 Dec 2026 are in `docs/reports/accuracy-baseline-2026-12-26.md`.
