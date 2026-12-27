// Lightweight, dependency-free session-token store for paid AI endpoints
// (translate/TTS/STT/Gemini/Miru). Kept separate from quotaManager so every
// low-level API client (santaliTTSEngine, geminiClient, liveDuplexEngine, ...)
// can attach auth headers without pulling in the whole account/quota stack.
import { auth } from '../firebase';

const USER_SESSION_STORAGE_KEY = 'bhashadeep_user_session_token';

export function getUserSessionToken(): string | null {
  try {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem(USER_SESSION_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setUserSessionToken(token: string | null): void {
  try {
    if (typeof window === 'undefined') return;
    if (token) localStorage.setItem(USER_SESSION_STORAGE_KEY, token);
    else localStorage.removeItem(USER_SESSION_STORAGE_KEY);
  } catch {
    // Non-fatal storage failure
  }
}

/**
 * Auth headers to send on paid AI endpoints. Prefers a verified Firebase ID token
 * (Google sign-in); falls back to the EVV/PIN session token issued at login.
 * Returns {} when signed out — the server then answers 401 LOGIN_REQUIRED.
 */
export async function getAuthHeaders(): Promise<Record<string, string>> {
  try {
    if (auth?.currentUser) {
      const idToken = await auth.currentUser.getIdToken();
      if (idToken) return { Authorization: `Bearer ${idToken}` };
    }
  } catch {
    // fall through to session-token header
  }
  const sessionToken = getUserSessionToken();
  return sessionToken ? { 'x-user-session': sessionToken } : {};
}

export const LOGIN_REQUIRED_CODE = 'LOGIN_REQUIRED';

export function isLoginRequiredResponse(status: number, body: any): boolean {
  return status === 401 && body && (body.code === LOGIN_REQUIRED_CODE);
}
