# Project Memory — BHASHA DEEP (भाषा दीप)

- **Last Updated:** 2026-11-04
- **Current Status:** Production-Ready & Security-Hardened
- **Architecture & Spec Reference:** `/docs/PRD_TRD_ARCHITECTURE.md` and `/firebase-blueprint.json`
- **Unified Corpus Size:** **16,461 verified entries** (**41,810+ bidirectional mappings** in server memory & client IndexedDB `BhashaDeepMasterDB_v2`):
  - **13,624** Full Sentences & Verb Conjugations
  - **2,526** Multi-word Phrases & Administrative Collocations
  - **311** Core Lexical Root Lemmas
- **Non-Negotiable Invariants:**
  1. **Fast Server Boot:** Corpus preloading in `server.ts` MUST stay inside `setImmediate()` so port `3000` binds immediately.
  2. **Orthographic Strictness:** Santali Devanagari outputs MUST preserve Halant (`्`) on checked consonants (`क्, च्, त्, प्`) and Visarga (`ः`) for glottal stops.
  3. **Zero Error Banners:** Never display raw API key errors or network busy fallbacks; seamlessly fail over across Corpus (0ms) -> Sarvam AI -> Bhashini -> Gemini 3.8 Flash -> Local Rule Synthesizer.
  4. **Minimalist Miru AI:** Keep Miru AI strictly minimalist (only chat history and input box; no 'About Me', 'Conversation Hooks', or shortcut topic pills).
  5. **Firestore Security:** Maintain strict schema validation and RBAC in `/firestore.rules` and `/firebase-blueprint.json`.
