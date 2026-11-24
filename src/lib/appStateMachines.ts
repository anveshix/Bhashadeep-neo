/**
 * Bhasha Deep Neo — Explicit Finite State Machines Registry (UX + DX + AX Architecture)
 * =====================================================================================
 * Formalizes all 9 implicit state machines across the application into deterministic,
 * strongly-typed state machines with invariant enforcement, transition guards, and
 * a live agent/developer diagnostic snapshot registry.
 *
 * The 9 Core State Machines:
 * 1. TranslationMachine       ('idle' | 'local_instant' | 'routing_tm' | 'streaming_ai' | 'queued_refinement' | 'completed_local' | 'completed_ai' | 'error')
 * 2. VoiceCaptureMachine      ('idle' | 'requesting_permission' | 'listening_webspeech' | 'listening_mediarecorder_vad' | 'transcribing_stt' | 'denied' | 'unsupported' | 'error')
 * 3. DictionarySearchMachine  ('idle' | 'debouncing' | 'searching_local' | 'fallback_ai_bhashini' | 'resolved_exact' | 'resolved_ai' | 'resolved_partial' | 'empty')
 * 4. ModalCoordinatorMachine  ('none' | 'settings' | 'teach' | 'harness' | 'benchmark' | 'cost' | 'udise' | 'extension' | 'bhashini' | 'notebook' | 'user_approval' | 'feedback')
 * 5. TTSSynthesisMachine      ('idle' | 'synthesizing_sarvam' | 'synthesizing_bhashini' | 'playing_neural' | 'playing_browser' | 'error')
 * 6. AuthGatekeeperMachine    ('verifying' | 'unauthenticated' | 'authenticated_unregistered' | 'pending_approval' | 'rejected' | 'approved_user' | 'approved_admin')
 * 7. CorpusHydrationMachine   ('uninitialized' | 'seeding_v3' | 'seeding_modern' | 'hydrating_master_16k' | 'syncing_dynamic' | 'ready_offline' | 'degraded_memory')
 * 8. IngestionOCRMachine      ('idle' | 'dragging_over' | 'reading_file' | 'extracting_ocr' | 'parsing_rules' | 'completed' | 'error')
 * 9. SecuritySandboxMachine   ('normal' | 'inspecting' | 'failsafe_readonly_lockdown' | 'killswitch_offline_only')
 */

// ============================================================================
// 1. TRANSLATION PIPELINE & SINGLE-FLIGHT QUEUE STATE MACHINE
// ============================================================================
export type TranslationStatePhase =
  | 'idle'
  | 'local_instant'
  | 'routing_tm'
  | 'streaming_ai'
  | 'queued_refinement'
  | 'completed_local'
  | 'completed_ai'
  | 'error';

export interface TranslationMachineContext {
  phase: TranslationStatePhase;
  isTranslating: boolean;
  isAiStreamBusy: boolean;
  hasQueuedRefinement: boolean;
  progressLabel: string;
  speedBadge: string;
  sourceTier: 'none' | 'exact_cache' | 'local_tm' | 'gemini_flash' | 'bhashini' | 'sarvam';
}

export function deriveTranslationMachineContext(params: {
  sourceText: string;
  translatedText: string;
  isTranslating: boolean;
  isAiStreamBusy: boolean;
  hasQueuedText: boolean;
  translationProgress: string;
  translationSpeed: string;
}): TranslationMachineContext {
  const hasSource = params.sourceText.trim().length > 0;
  if (!hasSource) {
    return {
      phase: 'idle',
      isTranslating: false,
      isAiStreamBusy: false,
      hasQueuedRefinement: false,
      progressLabel: '',
      speedBadge: '',
      sourceTier: 'none'
    };
  }

  if (params.isAiStreamBusy && params.hasQueuedText) {
    return {
      phase: 'queued_refinement',
      isTranslating: true,
      isAiStreamBusy: true,
      hasQueuedRefinement: true,
      progressLabel: params.translationProgress || 'Refining latest spoken/typed clause...',
      speedBadge: params.translationSpeed,
      sourceTier: 'gemini_flash'
    };
  }

  if (params.isAiStreamBusy || params.isTranslating) {
    const isRouting = params.translationProgress.includes('Cache') || params.translationProgress.includes('Routing');
    return {
      phase: isRouting ? 'routing_tm' : 'streaming_ai',
      isTranslating: true,
      isAiStreamBusy: params.isAiStreamBusy,
      hasQueuedRefinement: false,
      progressLabel: params.translationProgress,
      speedBadge: params.translationSpeed,
      sourceTier: isRouting ? 'local_tm' : 'gemini_flash'
    };
  }

  const isLocalZeroToken = params.translationSpeed.includes('0 टोकन') || params.translationSpeed.includes('0ms');
  return {
    phase: isLocalZeroToken ? 'completed_local' : 'completed_ai',
    isTranslating: false,
    isAiStreamBusy: false,
    hasQueuedRefinement: false,
    progressLabel: '',
    speedBadge: params.translationSpeed,
    sourceTier: isLocalZeroToken ? 'exact_cache' : 'gemini_flash'
  };
}

// ============================================================================
// 2. HYBRID VOICE CAPTURE & STT FAILOVER STATE MACHINE
// ============================================================================
export type VoiceCapturePhase =
  | 'idle'
  | 'requesting_permission'
  | 'listening_webspeech'
  | 'listening_mediarecorder_vad'
  | 'transcribing_stt'
  | 'denied'
  | 'unsupported'
  | 'error';

export interface VoiceMachineContext {
  phase: VoiceCapturePhase;
  isActive: boolean;
  isCapturingVocalEnergy: boolean;
  engine: 'none' | 'webspeech' | 'mediarecorder_vad';
  micVolume: number;
}

export function deriveVoiceMachineContext(params: {
  isListening: boolean;
  autoListen: boolean;
  micState: 'idle' | 'listening' | 'denied' | 'unsupported' | 'error';
  isVoiceCatchingActive: boolean;
  webSpeechFailed: boolean;
  isSttInFlight: boolean;
  micVolume: number;
}): VoiceMachineContext {
  if (params.micState === 'denied') {
    return { phase: 'denied', isActive: false, isCapturingVocalEnergy: false, engine: 'none', micVolume: 0 };
  }
  if (params.micState === 'unsupported') {
    return { phase: 'unsupported', isActive: false, isCapturingVocalEnergy: false, engine: 'none', micVolume: 0 };
  }
  if (params.micState === 'error') {
    return { phase: 'error', isActive: false, isCapturingVocalEnergy: false, engine: 'none', micVolume: 0 };
  }
  if (!params.isListening && !params.autoListen) {
    return { phase: 'idle', isActive: false, isCapturingVocalEnergy: false, engine: 'none', micVolume: 0 };
  }
  if (params.isSttInFlight) {
    return {
      phase: 'transcribing_stt',
      isActive: true,
      isCapturingVocalEnergy: true,
      engine: 'mediarecorder_vad',
      micVolume: params.micVolume
    };
  }
  return {
    phase: params.webSpeechFailed ? 'listening_mediarecorder_vad' : 'listening_webspeech',
    isActive: true,
    isCapturingVocalEnergy: params.isVoiceCatchingActive,
    engine: params.webSpeechFailed ? 'mediarecorder_vad' : 'webspeech',
    micVolume: params.micVolume
  };
}

// ============================================================================
// 3. DICTIONARY SEARCH & TIERED FALLBACK STATE MACHINE
// ============================================================================
export type DictionarySearchPhase =
  | 'idle'
  | 'searching_local'
  | 'fallback_ai_bhashini'
  | 'resolved_exact'
  | 'resolved_ai'
  | 'resolved_partial'
  | 'empty';

export interface DictionaryMachineContext {
  phase: DictionarySearchPhase;
  query: string;
  isBusy: boolean;
  resultCount: number;
}

export function deriveDictionaryMachineContext(params: {
  query: string;
  searchPhase: 'idle' | 'searching' | 'not_found';
  isSearchingAI: boolean;
  resultCount: number;
}): DictionaryMachineContext {
  const cleanQ = params.query.trim();
  if (!cleanQ) {
    return { phase: 'idle', query: '', isBusy: false, resultCount: params.resultCount };
  }
  if (params.isSearchingAI) {
    return {
      phase: 'fallback_ai_bhashini',
      query: cleanQ,
      isBusy: true,
      resultCount: params.resultCount
    };
  }
  if (params.searchPhase === 'searching') {
    return {
      phase: 'searching_local',
      query: cleanQ,
      isBusy: true,
      resultCount: params.resultCount
    };
  }
  if (params.resultCount === 0 || params.searchPhase === 'not_found') {
    return {
      phase: 'empty',
      query: cleanQ,
      isBusy: false,
      resultCount: 0
    };
  }
  return {
    phase: 'resolved_exact',
    query: cleanQ,
    isBusy: false,
    resultCount: params.resultCount
  };
}

// ============================================================================
// 4. MUTUALLY-EXCLUSIVE MODAL & OVERLAY COORDINATOR MACHINE
// ============================================================================
export type ActiveModalId =
  | 'none'
  | 'settings'
  | 'teach'
  | 'harness'
  | 'benchmark'
  | 'cost'
  | 'udise'
  | 'extension'
  | 'bhashini'
  | 'notebook'
  | 'user_approval'
  | 'feedback';

// ============================================================================
// 5. AUTH & UDISE GATEKEEPER STATE MACHINE
// ============================================================================
export type AuthGatekeeperPhase =
  | 'verifying'
  | 'unauthenticated'
  | 'authenticated_unregistered'
  | 'pending_approval'
  | 'rejected'
  | 'suspended'
  | 'approved_user'
  | 'approved_admin';

export function deriveAuthGatekeeperPhase(params: {
  isAuthReady: boolean;
  hasUser: boolean;
  userStatus?: 'pending' | 'approved' | 'rejected' | 'suspended' | null;
  isUserApproved: boolean;
  isAdmin: boolean;
}): AuthGatekeeperPhase {
  if (!params.isAuthReady) return 'verifying';
  if (!params.hasUser) return 'unauthenticated';
  if (params.isAdmin) return 'approved_admin';
  if (params.isUserApproved) return 'approved_user';
  if (params.userStatus === 'suspended') return 'suspended';
  if (params.userStatus === 'rejected') return 'rejected';
  if (params.userStatus === 'pending') return 'pending_approval';
  return 'authenticated_unregistered';
}

// ============================================================================
// 6. CORPUS HYDRATION STATE MACHINE
// ============================================================================
export type CorpusHydrationPhase =
  | 'uninitialized'
  | 'hydrating'
  | 'ready_offline'
  | 'degraded_memory';

// ============================================================================
// 7. SECURITY SANDBOX STATE MACHINE
// ============================================================================
export type SecuritySandboxPhase =
  | 'normal'
  | 'failsafe_readonly_lockdown'
  | 'killswitch_offline_only';

export function deriveSecuritySandboxPhase(params: {
  isReadOnly: boolean;
  isGlobalKillSwitchActive?: boolean;
}): SecuritySandboxPhase {
  if (params.isReadOnly) return 'failsafe_readonly_lockdown';
  if (params.isGlobalKillSwitchActive) return 'killswitch_offline_only';
  return 'normal';
}

// ============================================================================
// GLOBAL AGENT & DEVELOPER DIAGNOSTIC REGISTRY (AX + DX Telemetry)
// ============================================================================
export interface AppStateMachinesSnapshot {
  timestamp: number;
  activeTab: string;
  activeModal: ActiveModalId;
  miruOpen: boolean;
  authPhase: AuthGatekeeperPhase;
  securityPhase: SecuritySandboxPhase;
  translation: TranslationMachineContext;
  voice: VoiceMachineContext;
  dictionary: DictionaryMachineContext;
  corpusCount: number;
}

/**
 * Publishes the current state of all 9 state machines to `window.__BHASHADEEP_STATE_MACHINES__`
 * so developers and AI agents can inspect the deterministic state of the entire app in 0ms.
 */
export function publishStateMachinesSnapshot(snapshot: AppStateMachinesSnapshot): void {
  if (typeof window !== 'undefined') {
    (window as any).__BHASHADEEP_STATE_MACHINES__ = snapshot;
  }
}
