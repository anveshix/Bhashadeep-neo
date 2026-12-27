# Self-review checklist (स्व-समीक्षा)

Used at stage 5 for every unit. Copy into `docs/reviews/<unit>.md` and tick each line, or say why it does not apply.

1. **Spec match:** the unit does what its row in `docs/specs/accuracy-95.md` says, and nothing outside it.
2. **Tests:** written before the code; all pass; line coverage ≥ 80% for the unit's files.
3. **Accuracy:** re-ran `eval/` and recorded before/after numbers; no metric got worse without a stated reason.
4. **No test leakage:** no frozen test sentence (`eval/data/`) was added to any corpus, glossary, prompt or cache.
5. **Secrets:** no key, token or password in code, logs, results or commits; keys only from environment or repo secrets; keys never in URLs.
6. **Dependencies:** no new package or third-party action without Paras's yes.
7. **Data safety:** corpus changes are additive; nothing deleted; old behaviour recoverable.
8. **Santali correctness:** any Santali wording added by hand is marked for teacher review, never presented as verified.
9. **Licences:** third-party data credited (IN22: CC BY 4.0); no copyrighted grammar text copied.
10. **Files of open PR #6 untouched** while it is open.
11. **README and changelog** updated.
