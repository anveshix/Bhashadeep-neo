/**
 * Lightweight, dependency-light accessor for "who is the currently signed-in user" that any
 * fetch-issuing module (gemini client, TTS engine, translation router) can call to attach
 * identity headers (x-user-uid / x-user-email) to server requests — WITHOUT each module having
 * to import Firebase/React state directly and risking circular imports.
 *
 * This underpins server-side quota enforcement: the server cannot deduct from the correct
 * user's ₹/month cap if it has no idea which user issued the request.
 */

import { auth } from '../firebase';

const EVV_UID_STORAGE_KEY = 'bhashadeep_active_evv_uid';

export interface CurrentUserIdentity {
  uid: string;
  email: string;
}

/**
 * Best-effort synchronous lookup of the active user's uid/email.
 * Prefers a signed-in Firebase/Google session; falls back to the locally persisted
 * EVV/email+PIN session uid (email is looked up from the quota manager's local cache
 * lazily to avoid a hard import-time dependency).
 */
export function getCurrentUserIdentity(): CurrentUserIdentity | null {
  try {
    if (typeof window === 'undefined') return null;

    const fbUser = auth?.currentUser;
    if (fbUser?.uid) {
      return { uid: fbUser.uid, email: (fbUser.email || '').toLowerCase().trim() };
    }

    const storedUid = localStorage.getItem(EVV_UID_STORAGE_KEY);
    if (!storedUid) return null;

    let email = '';
    try {
      const raw = localStorage.getItem('bhashadeep_users_registry_v3');
      if (raw) {
        const users = JSON.parse(raw);
        if (Array.isArray(users)) {
          const match = users.find((u: any) => u?.uid === storedUid);
          if (match?.email) email = String(match.email).toLowerCase().trim();
        }
      }
    } catch {
      // Non-fatal; uid alone is still useful to the server
    }

    return { uid: storedUid, email };
  } catch {
    return null;
  }
}

/**
 * Attaches x-user-uid / x-user-email headers (in place) to an existing headers record,
 * for every outbound call to a paid server AI/TTS/STT endpoint, so server-side quota
 * enforcement has an identity to check against.
 */
export function attachUserIdentityHeaders(headers: Record<string, string>): Record<string, string> {
  const identity = getCurrentUserIdentity();
  if (identity?.uid) headers['x-user-uid'] = identity.uid;
  if (identity?.email) headers['x-user-email'] = identity.email;
  return headers;
}
