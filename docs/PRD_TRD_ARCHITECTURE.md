# BHASHA DEEP (भाषा दीप) — Master PRD, TRD, App Flow, UI/UX Brief & Backend Schema

> **Purpose of this Specification (Anti-Drift & Vibe-Coding Lock):**  
> Because this platform was iteratively built and refined through conversational AI ("vibe coding"), this document locks in the authoritative **Product Requirements (PRD)**, **Technical Architecture (TRD)**, **User & Data Flows**, **Minimalist UI/UX Brief**, and **Backend/Security Schema**. Any future edits or AI sessions must strictly preserve these invariants.

---

## 1. Product Requirements Document (PRD)

### 1.1 Vision & Objective
**BHASHA DEEP (भाषा दीप)** is a high-precision, zero-error trilingual (**Santali – Hindi – English**) linguistic intelligence, translation, dictionary, and voice bridge platform tailored for educators (EVV/UDISE), students, administrators, and field workers in Jharkhand and Eastern India.

### 1.2 Core Functional Pillars
1. **Anuvad (अनुवाद — High-Precision Bidirectional Translator):**
   - Instant, deterministic **0ms** lookup across **16,461 curated entries** (**41,810+ bidirectional mappings**) before calling any external LLM.
   - Enforces authentic **Santali Devanagari** orthography with checked consonants (Halant `्` on `क्, च्, त्, प्`) and glottal stops (Visarga `ः`), alongside **Ol Chiki (`ᱚᱞ ᱪᱤᱠᱤ`)** script rendering.
   - Multi-tier hybrid engine:
     1. **Tier 0:** Continual Learning Harness overrides & Local Verified Corpus (`masterHindiMap`, `masterSantaliMap`, `masterEnglishMap`).
     2. **Tier 1:** Deterministic Morphological & SOV Rule Engine (`SantaliZeroErrorEngine` + `santaliGrammarEngine`).
     3. **Tier 2:** Sarvam AI (`mayura:v1` / `sarvam-105b-conversations`) & Bhashini ULCA NMT pipeline.
     4. **Tier 3:** Gemini 3.8 Flash (`gemini-3.8-flash`) with post-generation orthographic repair (`SantaliZeroErrorEngine.repairTranslation`).

2. **Shabdkosh (शब्दकोश — Offline-First Trilingual Lexicon):**
   - Unified **16,461-entry** lexical & sentence database stored in client-side **IndexedDB (`BhashaDeepMasterDB_v2`)** for 100% offline availability.
   - Composition:
     - **13,624** Full Sentences & Verb Conjugations
     - **2,526** Multi-word Phrases & Administrative Collocations
     - **311** Core Root Lemmas
   - Supports instant search across Santali (Devanagari & Ol Chiki), Hindi, English, Roman phonetics, and domain categories.

3. **Miru AI (मि़रु AI — Minimalist Linguistic Companion):**
   - Distraction-free, minimalist chat interface (only conversation viewport and input bar; zero clutter).
   - Grounded in the 16,461-entry local corpus first, with seamless failover across Gemini 3.8 Flash (with Google Search grounding), Sarvam AI (`sarvam-105b-conversations`), and the deterministic local synthesizer (`generateIntelligentLocalAnswer`) so users **never** see network error banners or raw API failures.

4. **Vyakaran & Siksha (व्याकरण एवं शिक्षा — Grammar & Interactive Tutor):**
   - Interactive paradigms for Austroasiatic Munda SOV syntax, inclusive vs. exclusive pronouns (`आबो` vs `आले`), animate vs. inanimate possessives (`-रेन` vs `-रेयाः`), and tense/aspect markers.

5. **Bulbul Native Voice Engine (STT & TTS):**
   - **STT (Speech-to-Text):** Web Speech API + Server-side `/api/stt` routing through **Sarvam AI (`saaras:v2.5`)**, **Bhashini ASR**, and **Gemini 3.8 Flash Multimodal Audio** with automatic microphone resource cleanup (`stopAllActiveTracks`).
   - **TTS (Text-to-Speech):** Native Santali phonetic articulation via Sarvam Bulbul TTS / Bhashini TTS with phonetic browser speech fallback.

---

## 2. Technical Requirements Document (TRD)

### 2.1 System Architecture
- **Frontend:** React 19 + TypeScript + Tailwind CSS v4 + Vite 6 SPA with PWA offline service worker and IndexedDB storage.
- **Backend:** Node.js + Express (`server.ts`) serving both `/api/*` endpoints, WebSocket `/stream`, and static/Vite middleware on port `3000`.
- **Startup Performance Invariant:** Server binds to `0.0.0.0:3000` immediately while preloading the 16,461 JSON corpus records asynchronously via `setImmediate()`.

### 2.2 Corpus Architecture (16,461 Total Records)
| Dataset File | Records | Purpose |
| :--- | :---: | :--- |
| `public/data/bhashadeep_expansion_2000.json` & `.csv` | **8,745** | Expanded sentences, administrative directives, STEM/legal phrases, and vocabulary |
| `public/bhashadeep_master_corpus.json` | **5,616** | Core verified grammatical conjugations, cultural expressions, and daily speech |
| `public/data/santali_modern_vocab_2000.json` | **2,000** | Modern banking, digital, judicial, health, and governance terminology |
| `src/data/santali_vocab_optimized_v3.json` | **100** | High-frequency contact lemmas |

### 2.3 Security & Fail-Safe Architecture
1. **Zero API-Key Exposure:** All server keys (`GEMINI_API_KEY`, `SARVAM_API_KEY`, `BHASHINI_UDYAT_KEY`, `BHASHINI_INFERENCE_KEY`) reside strictly on the server.
2. **Proactive API Key Health Probe:** `probeServerGeminiKey()` checks key validity on boot; if invalid/revoked, `canUseGemini()` immediately short-circuits to Sarvam AI and the Local Santali Corpus Engine with zero error noise.
3. **SSRF Protection (`/api/notebook-pipeline/fetch-url`):** Enforces `https:` only, blocks private IPv4/IPv6 ranges (`127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.169.254`, `metadata.google.internal`, octal/hex IPs), disables redirects, and caps payloads at 15MB.
4. **Rate Limiting & OWASP Headers:** Sliding-window IP rate limiter (100 req/min) on `/api/*` plus `X-Content-Type-Options: nosniff`, `X-XSS-Protection`, and `Referrer-Policy`.
5. **Fail-Safe Mutation Guard:** `/api/security/status` and `failSafeMutationGuard` block unauthorized administrative mutations during lockdown.

---

## 3. End-to-End Application Flow

```text
[User Opens App]
       │
       ├──► Fast Boot (<100ms): Renders UI shell immediately
       ├──► Background Sync: IndexedDB (`BhashaDeepMasterDB_v2`) loads 16,461 entries
       │
       ├──► [Tab 1: Anuvad (Translator)]
       │       ├─► Input (Hindi / Santali / English / Voice Mic)
       │       ├─► Step 1: Continual Harness & FastTranslationMemory (16,461 Corpus -> 0ms exact match)
       │       ├─► Step 2: Deterministic Santali SOV & Morphological Engine
       │       ├─► Step 3: Server `/api/translate` (Master Map -> Sarvam AI -> Gemini 3.8 Flash -> ZeroError Repair)
       │       └─► Output: Santali Devanagari (with Halant ् & Visarga ः) + Ol Chiki + Audio TTS
       │
       ├──► [Tab 2: Shabdkosh (Dictionary)]
       │       ├─► Instant search & category filter over 16,461 IndexedDB records
       │       └─► Detailed card with Devanagari, Ol Chiki, Roman phonetic, POS, and Audio
       │
       ├──► [Tab 3: Miru AI (Minimalist Companion)]
       │       ├─► Minimalist Chat Viewport + Input Bar (No clutter/hooks/shortcut banners)
       │       └─► `/api/miru/chat` -> Corpus Match / Sarvam 105B / Gemini 3.8 Flash
       │
       └──► [Tab 4: Vyakaran & Tutor]
               └─► Interactive Munda grammar rules, flashcards, and quizzes
```

---

## 4. UI/UX Design Brief

- **Aesthetic Direction:** High-craft cultural institutional design inspired by Jharkhand's **Sohrai terracotta (`#C84B31`)**, **Sal forest emerald (`#1E5128`)**, and **warm parchment surfaces (`#FAF7F2`)**.
- **Typography:** Crisp Devanagari (`Noto Sans Devanagari`), authentic Ol Chiki (`Noto Sans Ol Chiki`), and clean UI sans-serif (`Inter`) with generous line-height (`1.6+`) so diacritics, halants (`्`), and chandrabindus (`ँ`) never clip.
- **Miru AI Minimalist Mandate:** The Miru AI interface must remain strictly minimalist — displaying **only** the header bar, active chat stream, and message input bar (no 'About Me' cards, 'Conversation Hooks', or topic shortcut pills).

---

## 5. Backend Schema & Firestore Security Specification

### 5.1 Firestore Collections (`firebase-blueprint.json` & `firestore.rules`)
| Collection Path | Access Control Policy | Purpose |
| :--- | :--- | :--- |
| `/users/{userId}` | Owner/Admin read; restricted self-registration (`role == 'user'`, `status == 'pending'`); Admin-only role/quota updates | EVV ID, 11-digit UDISE code, salted MPIN hash, token quota |
| `/translations/{translationId}` | Owner `list`/`get`, Authenticated `create` (strictly validated schema), `update: false` (immutable audit log), Admin `delete` | Historical translation audit trail |
| `/voice_logs/{logId}` | Owner `list`/`get`, Authenticated `create`, `update: false` (immutable), Admin `delete` | Voice recognition telemetry |
| `/santali_dataset/{dataId}` | Public `read`, Super Admin (`isAdmin()`) `create/update/delete` | Cloud-synced verified parallel dataset |
| `/continual_harness/{harnessId}` | Public `read`, Authenticated `create`, Super Admin `update/delete` | Self-correction linguistic rules learned from feedback |
| `/contributions/{contributionId}` | Public `read`, Authenticated `create`, Super Admin `update/delete` | Community lexical submissions |
| `/feedback/{feedbackId}` | Authenticated `create`, Super Admin `read/delete`, `update: false` | Thumbs up/down and correction suggestions |
| `/favorites/{favoriteId}` | Owner-isolated (`user_id == request.auth.uid`) `get/list/create/update/delete` | Saved words and translations |
| `/user_md_documents/{docId}` | Owner or Admin `read/write` | User study notes |
| `/system_security/{docId}` | Public `read`, Super Admin `write` | Global security lockdown state |

---

## 6. Formalized Finite State Machine Architecture (`src/lib/appStateMachines.ts`)

All 9 core lifecycles are formalized as strongly-typed finite state machines and exposed via `window.__BHASHADEEP_STATE_MACHINES__` for instant developer & agent introspection:

| # | State Machine | Deterministic States | Key UX / DX / AX Invariant |
| :--- | :--- | :--- | :--- |
| **1** | `TranslationMachine` | `idle` → `local_instant` → `routing_tm` → `streaming_ai` → `queued_refinement` → `completed_local` \| `completed_ai` \| `error` | Single-flight non-starving queue: speaking/typing during an active AI stream queues `queued_refinement` without aborting the active stream. |
| **2** | `VoiceCaptureMachine` | `idle` → `requesting_permission` → `listening_webspeech` → `listening_mediarecorder_vad` → `transcribing_stt` → `denied` \| `unsupported` \| `error` | Seamless iframe/browser failover from `SpeechRecognition` to `MediaRecorder` + `/api/stt` with 75ms vocal-energy VAD. |
| **3** | `DictionarySearchMachine` | `idle` → `searching_local` → `fallback_ai_bhashini` → `resolved_exact` \| `resolved_ai` \| `resolved_partial` \| `empty` | Never leaves `isSearchingAI` stuck; transitions cleanly to `not_found` (`empty`) when both local and AI tiers return 0 matches. |
| **4** | `ModalCoordinatorMachine` | `'none'` \| `'settings'` \| `'teach'` \| `'harness'` \| `'benchmark'` \| `'cost'` \| `'udise'` \| `'extension'` \| `'bhashini'` \| `'notebook'` \| `'user_approval'` \| `'feedback'` | Strictly mutually exclusive (`ActiveModalId`): only one modal can be open at a time, and global `Escape` dismisses the active modal or expanded Miru overlay. |
| **5** | `TTSSynthesisMachine` | `idle` → `synthesizing_sarvam` → `synthesizing_bhashini` → `playing_neural` \| `playing_browser` → `error` | Request-ID guarded playback (`activeRequestId`) prevents overlapping audio utterances. |
| **6** | `AuthGatekeeperMachine` | `verifying` → `unauthenticated` → `authenticated_unregistered` → `pending_approval` → `rejected` → `approved_user` \| `approved_admin` | Prevents flash of unauthenticated content while Firebase Auth and UDISE registry synchronize. |
| **7** | `CorpusHydrationMachine` | `uninitialized` → `hydrating` → `ready_offline` \| `degraded_memory` | Ensures all 16,511+ static entries + dynamic local entries are indexed in both Translator (`fastTM`) and Dictionary (`masterCorpusEngine`). |
| **8** | `IngestionOCRMachine` | `idle` → `dragging_over` → `reading_file` → `extracting_ocr` → `parsing_rules` → `completed` \| `error` | Atomically resets file inputs and extraction progress in `finally` blocks. |
| **9** | `SecuritySandboxMachine` | `normal` → `failsafe_readonly_lockdown` \| `killswitch_offline_only` | Blocks all write mutations (`423 Locked`) when tripped while keeping offline translation and dictionary search 100% functional. |
