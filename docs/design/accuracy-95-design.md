# Design: Bhasha Deep to 95% accuracy

Stage: **2 — design.** Spec `docs/specs/accuracy-95.md` was approved by Paras on 26 Dec 2026. Units are built one at a time, in order, each in its own commit with tests first.

## U1 — Engine scoring runner (this unit)

**Files**
| File | Role |
|---|---|
| `eval/lib/csv.ts` | CSV reader shared by both runners (moved out of `translate_offline.ts`) |
| `eval/neural/prompt.ts` | Builds the exact system instruction and user prompt that `POST /api/translate` sends to Gemini, from the app's own `santhalParganaEngine` and `santaliReverseEngineeredMind` |
| `eval/neural/engines.ts` | Pure request builders and response parsers for Gemini, Bhashini (IndicTrans2) and Sarvam, plus `translateCase(engine, case, deps)` with injected `fetch` |
| `eval/translate_neural.ts` | CLI: `bun run eval/translate_neural.ts <test.csv> <outdir> [--engines gemini,bhashini,sarvam] [--model name] [--limit n]` writes one `<engine>.jsonl` per engine in the same shape `score.py` reads |
| `eval/neural/*.test.ts`, `eval/lib/*.test.ts` | `bun test` unit tests with a fake `fetch`; no network |
| `.github/workflows/eval.yml` | Manual (`workflow_dispatch`) job: runs the offline and neural runners on the frozen sets with keys from repo secrets, scores them and uploads `eval/results/` as a build artifact. Nothing is deployed or committed. |
| `docs/review.md` | Self-review checklist used at stage 5 for every unit |

**Interfaces**
```ts
type Dir = 'hi_to_sa' | 'sa_to_hi';
interface EvalCase { id: string; direction: Dir; source: string; reference: string; origin?: string }
interface EngineKeys { gemini?: string; bhashiniInference?: string; bhashiniUdyat?: string; sarvam?: string }
interface EngineResult { hypothesis: string; layer: string; raw?: string; error?: string; ms: number }
buildAppPrompt(text: string, dir: Dir): { system: string; user: string }
translateCase(engine: 'gemini'|'bhashini'|'sarvam', c: EvalCase, deps: { fetch; keys; model?; timeoutMs? }): Promise<EngineResult>
```

**Engine details**
- Gemini: REST `generateContent`, key sent in the `x-goog-api-key` header (never in the URL). Same JSON contract as the server: `santali_devanagari` or `hindi_translation`. Model is a flag; the default is the app's own first choice, and the result records which model answered, so a wrong model name shows up as an error rather than silently.
- Bhashini: the same Dhruva pipeline and service id as `server.ts`. IndicTrans2 only speaks Ol Chiki for Santali, so Santali input is converted with the app's `devanagariToOlChiki` and Santali output with `olChikiToDevanagari`. The raw Ol Chiki is kept in `raw`, so bridge loss can be separated later (U4).
- Sarvam: the same chat endpoint and prompt as the server's fallback.
- Every call has a timeout (default 30 s) and one retry on HTTP 429/5xx. An engine with no key is skipped and listed in the run summary.

**Data changes:** none. **New dependencies:** none (`fetch`, `bun:test`, `bun:sqlite` are built in; bun is already the repo's runtime per `bun.lock`).

**Risks**
- Bhashini scores include the script bridge's loss on both sides; reported separately once U4 lands.
- The workflow can only be started from the default branch, so it runs after this PR is merged. The same commands run locally with the keys in environment variables.
- API costs: 100 IN22 cases × 3 engines is about 300 calls per run.

## U2 to U8 (designed in detail when each starts)

| Unit | Files touched | Data change |
|---|---|---|
| U2 corpus tiers (done) | `src/lib/corpusQuality.ts`, gates in `server.ts`, `indexeddb_master_loader.ts`, `translationPipeline.ts`, `santaliReverseEngine.ts`, `santaliReverseEngineeredMind.ts`; `eval/report_corpus_tiers.ts` | none: tiers worked out at load time (see `docs/reviews/U2.md`) |
| U3 stop self-poisoning (done) | `src/lib/unverifiedStore.ts`; call sites in `server.ts`, `hybridTranslationRouter.ts`, `translationPipeline.ts` | none yet: in-memory review queue; persistent table with U7 |
| U4 Devanagari spelling standard (done; reprioritised by Paras, 26 Dec) | `src/lib/santaliOrthography.ts`, `server.ts` lookups, `corpusQuality.ts` malformed rule | none: extra folded index; `data/review/santali_spelling_variants.csv` |
| U4b Ol Chiki bridge (later; Devanagari is the target) | `src/lib/santaliScriptBridge.ts` + teacher word list | `data/olchiki_gold_words.csv` |
| U5 glossary | `data/department_glossary.csv`, post-check in router | new file |
| U5 word formation (done; chosen by Paras) | `src/lib/wordFormation.ts`, `eval/generate_word_forms.ts`, `eval/repair_suspect_rows.ts` | none; review files in `data/review/` |
| U7a teacher review page | `review.html`, `src/review/*`, `eval/build_review_batches.ts`, `eval/import_teacher_decisions.ts` | batches built at deploy; `data/verified/teacher_approved.json` |
| U7b serve teacher-approved answers | `src/lib/teacherVerified.ts`, router stage 1B2, server step 0a | reads `data/verified/teacher_approved.json` |
| U9 official sources (Paras, 26 Dec) | `eval/ingest_sources.ts`, `eval/lib/sourceText.ts` | review files outside the repo |
| U6 routing | router config, model names | none |  Spec: `docs/specs/offline-first-routing.md` (awaiting approval).
| U7 gate + review | router, admin review screen | `verified_by`, `verified_at`, `provenance` |
| U8 benchmark | `src/lib/regressionBenchmark.ts`, `BenchmarkModal.tsx` | none |
