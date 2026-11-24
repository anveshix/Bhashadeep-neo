/**
 * Resilient Voice Recognition & Microphone Management Utility for Bhasha Deep
 *
 * Provides permission checks, secure context validation, browser compatibility detection,
 * and unified error handling across Web Speech API and MediaDevices.
 */

export type MicState = 'idle' | 'listening' | 'denied' | 'unsupported' | 'error';

export interface VoiceManagerCheckResult {
  isSupported: boolean;
  isSecure: boolean;
  permissionState: 'granted' | 'prompt' | 'denied' | 'unknown';
  errorReason?: string;
  userMessage?: string;
}

/**
 * Checks audio recording & SpeechRecognition API availability in the current environment.
 */
export function checkSpeechSupport(): { 
  isSupported: boolean; 
  isSecure: boolean; 
  hasWebSpeechAPI: boolean;
  hasMediaDevices: boolean;
  message?: string;
} {
  const isSecure = typeof window !== 'undefined' ? (window.isSecureContext ?? true) : true;
  const hasWebSpeechAPI = typeof window !== 'undefined' && ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);
  const hasMediaDevices = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

  if (!isSecure) {
    return {
      isSupported: false,
      isSecure: false,
      hasWebSpeechAPI,
      hasMediaDevices,
      message: 'आवाज़ से इनपुट के लिए सुरक्षित HTTPS कनेक्शन आवश्यक है। (Voice input requires HTTPS secure context.)'
    };
  }

  // As long as MediaDevices getUserMedia or Web Speech API is present, voice input is supported!
  const isSupported = hasMediaDevices || hasWebSpeechAPI;

  if (!isSupported) {
    return {
      isSupported: false,
      isSecure: true,
      hasWebSpeechAPI: false,
      hasMediaDevices: false,
      message: 'आपका ब्राउज़र ऑडियो रिकॉर्डिंग या स्पीच इनपुट को सपोर्ट नहीं करता है। (Voice input is not supported in this browser.)'
    };
  }

  return { isSupported: true, isSecure: true, hasWebSpeechAPI, hasMediaDevices };
}

/**
 * Safely queries microphone permissions if supported by the browser permissions API.
 */
export async function queryMicPermission(): Promise<'granted' | 'prompt' | 'denied' | 'unknown'> {
  if (typeof navigator === 'undefined' || !navigator.permissions?.query) {
    return 'unknown';
  }
  try {
    const status = await navigator.permissions.query({ name: 'microphone' as any });
    return status.state;
  } catch {
    // Some browsers or iframe environments throw when querying 'microphone' permission
    return 'unknown';
  }
}

/**
 * Requests microphone access via getUserMedia to test/trigger permissions prompt.
 * Audio capture works on ALL browsers supporting getUserMedia even when Web Speech API is blocked in iframes.
 */
export async function requestMicPermission(options?: { keepStream?: boolean }): Promise<{
  granted: boolean;
  stream?: MediaStream;
  error?: string;
  userMessage?: string;
}> {
  const isSecure = typeof window !== 'undefined' ? (window.isSecureContext ?? true) : true;
  if (!isSecure) {
    return {
      granted: false,
      error: 'INSECURE_CONTEXT',
      userMessage: 'माइक्रोफ़ोन इनपुट के लिए सुरक्षित HTTPS कनेक्शन आवश्यक है। (Voice input requires HTTPS secure context.)'
    };
  }

  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return {
      granted: false,
      error: 'NO_MEDIA_DEVICES',
      userMessage: 'माइक्रोफ़ोन मीडिया डिवाइस उपलब्ध नहीं है। (Microphone media devices not accessible.)'
    };
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
      }
    });

    if (!options?.keepStream) {
      // Release tracks safely
      stream.getTracks().forEach(track => track.stop());
      return { granted: true };
    }

    return { granted: true, stream };
  } catch (err: any) {
    console.warn('Microphone permission check error:', err);
    const errName = err?.name || '';
    
    if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
      return {
        granted: false,
        error: 'PERMISSION_DENIED',
        userMessage: 'माइक की अनुमति नहीं दी गई है। कृपया अपने ब्राउज़र की सेटिंग्स में जाकर माइक्रोफ़ोन को Allow करें। (Microphone access denied. Please allow microphone access in your browser settings.)'
      };
    }
    
    if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
      return {
        granted: false,
        error: 'NO_MIC_FOUND',
        userMessage: 'कोई माइक्रोफ़ोन नहीं मिला। कृपया अपना माइक कनेक्ट करें। (No microphone hardware found on this device.)'
      };
    }

    if (errName === 'NotReadableError' || errName === 'TrackStartError') {
      return {
        granted: false,
        error: 'MIC_BUSY',
        userMessage: 'माइक्रोफ़ोन किसी अन्य ऐप द्वारा उपयोग में है। (Microphone is already in use by another application.)'
      };
    }

    if (errName === 'SecurityError') {
      return {
        granted: false,
        error: 'SECURITY_ERROR',
        userMessage: 'सुरक्षा प्रतिबंधों के कारण माइक्रोफ़ोन ऐक्सेस अवरुद्ध है। (Microphone access blocked due to security restrictions.)'
      };
    }

    return {
      granted: false,
      error: 'UNKNOWN_MIC_ERROR',
      userMessage: err?.message || 'माइक्रोफ़ोन शुरू करने में त्रुटि। कृपया सेटिंग्स जांचें। (Error initializing microphone.)'
    };
  }
}

/**
 * Completely unbinds event listeners and stops a SpeechRecognition instance safely.
 */
export function cleanupSpeechRecognition(recognition: any): void {
  if (!recognition) return;
  try {
    recognition.onstart = null;
    recognition.onresult = null;
    recognition.onerror = null;
    recognition.onend = null;
    recognition.stop();
  } catch (e) {
    // Ignore error if already stopped
  }
}

/**
 * Helper to construct a SpeechRecognition instance with safe error handling listeners,
 * strict transcript deduplication (1.5s window), and lock guardrails against rapid duplicate execution.
 */
export function createSpeechRecognitionInstance(options: {
  lang?: string;
  continuous?: boolean;
  interimResults?: boolean;
  onStart?: () => void;
  onResult?: (transcript: string, interim: string, isFinal: boolean) => void;
  onError?: (errCode: string, userMessage: string) => void;
  onEnd?: () => void;
}): any {
  const support = checkSpeechSupport();
  if (!support.hasWebSpeechAPI) {
    if (options.onError) {
      options.onError('UNSUPPORTED', 'वेब स्पीच रिकग्निशन API उपलब्ध नहीं है। (Web Speech API is not available.)');
    }
    return null;
  }

  const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
  let recognition: any = null;

  try {
    recognition = new SpeechRecognition();
  } catch (err) {
    console.error('Failed to construct SpeechRecognition:', err);
    if (options.onError) {
      options.onError('CONSTRUCTION_FAILED', 'स्पीच रिकग्निशन शुरू करने में विफल।');
    }
    return null;
  }

  let lastProcessedText = '';
  let lastProcessedTime = 0;
  let isProcessingVoice = false;

  recognition.lang = options.lang || 'hi-IN';
  recognition.continuous = options.continuous ?? false;
  recognition.interimResults = options.interimResults ?? true;

  recognition.onstart = () => {
    isProcessingVoice = false;
    if (options.onStart) options.onStart();
  };

  recognition.onresult = (event: any) => {
    let interimTranscript = '';
    let finalTranscript = '';

    for (let i = event.resultIndex; i < event.results.length; ++i) {
      const res = event.results[i];
      if (res.isFinal) {
        finalTranscript += res[0].transcript;
      } else {
        interimTranscript += res[0].transcript;
      }
    }

    if (finalTranscript) {
      const cleanText = finalTranscript.trim();
      if (!cleanText) return;

      const now = Date.now();
      const isDuplicate =
        cleanText.toLowerCase() === lastProcessedText.toLowerCase() &&
        now - lastProcessedTime < 1500;

      if (isDuplicate) {
        return;
      }

      if (isProcessingVoice) {
        return;
      }

      isProcessingVoice = true;
      lastProcessedText = cleanText;
      lastProcessedTime = now;

      try {
        if (options.onResult) {
          options.onResult(cleanText, '', true);
        }
      } finally {
        setTimeout(() => {
          isProcessingVoice = false;
        }, 300);
      }
    } else if (interimTranscript && options.onResult) {
      options.onResult('', interimTranscript, false);
    }
  };

  recognition.onerror = (event: any) => {
    isProcessingVoice = false;
    const errorType = event.error || 'unknown';
    if (errorType !== 'no-speech' && errorType !== 'aborted') {
      console.warn('SpeechRecognition error event:', errorType);
    }

    let msg = 'ध्वनि पहचान में समस्या आई।';
    if (errorType === 'not-allowed' || errorType === 'service-not-allowed') {
      msg = 'माइक की अनुमति नहीं दी गई है। कृपया ब्राउज़र सेटिंग्स में माइक्रोफ़ोन एक्सेस चालू करें। (Microphone access denied. Please enable microphone permissions in your browser settings.)';
    } else if (errorType === 'no-speech') {
      msg = 'कोई आवाज़ नहीं सुनाई दी। (No speech detected.)';
    } else if (errorType === 'network') {
      msg = 'नेटवर्क कनेक्शन समस्या। स्पीच सेवा से कनेक्ट नहीं हो सका। (Speech service network connection lost.)';
    } else if (errorType === 'audio-capture') {
      msg = 'ऑडियो कैप्चर नहीं हो सका। कृपया अपना माइक्रोफ़ोन जांचें। (Audio capture failed. Check microphone hardware.)';
    } else if (errorType === 'aborted') {
      msg = ''; // Silently handled user stop
    }

    if (options.onError && errorType !== 'aborted') {
      options.onError(errorType, msg);
    }
  };

  recognition.onend = () => {
    isProcessingVoice = false;
    if (options.onEnd) options.onEnd();
  };

  return recognition;
}
