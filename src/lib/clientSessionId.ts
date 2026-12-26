/**
 * Ephemeral per-browser-tab session identifier (stored only in sessionStorage).
 * Enables fair per-student token-bucket isolation when 20–40 devices in a pilot
 * school share a single public NAT IP address, with zero user tracking or PII.
 */
let cachedSessionId: string | null = null;

export function getPilotClientSessionId(): string {
  if (cachedSessionId) return cachedSessionId;
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      const existing = window.sessionStorage.getItem('bhashadeep_tab_session_id');
      if (existing && /^[a-zA-Z0-9_-]{8,48}$/.test(existing)) {
        cachedSessionId = existing;
        return existing;
      }
      const generated = `tab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      window.sessionStorage.setItem('bhashadeep_tab_session_id', generated);
      cachedSessionId = generated;
      return generated;
    }
  } catch {}
  cachedSessionId = `mem_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  return cachedSessionId;
}
