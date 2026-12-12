import { API_BASE, STATIC_NO_BACKEND } from './basePath';

/**
 * Routes relative `/api/*` requests to the configured backend.
 *
 * - VITE_API_BASE set: `/api/x` -> `${VITE_API_BASE}/api/x` (frontend on Pages, server on Cloud Run).
 * - Static build with no backend: answer `/api/*` locally with 503 so callers fall back
 *   to the offline engines immediately.
 * - Otherwise (same-origin server): untouched.
 */
export function installApiFetchShim(): void {
  if (typeof window === 'undefined' || typeof window.fetch !== 'function') return;
  if (!API_BASE && !STATIC_NO_BACKEND) return;
  const w = window as Window & { __bhashadeepApiShim?: boolean };
  if (w.__bhashadeepApiShim) return;
  w.__bhashadeepApiShim = true;

  const nativeFetch = window.fetch.bind(window);

  const pathOf = (input: RequestInfo | URL): string | null => {
    if (typeof input === 'string') return input;
    if (input instanceof URL) return input.origin === window.location.origin ? input.pathname + input.search : null;
    if (typeof Request !== 'undefined' && input instanceof Request) {
      try {
        const u = new URL(input.url);
        return u.origin === window.location.origin ? u.pathname + u.search : null;
      } catch {
        return null;
      }
    }
    return null;
  };

  window.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const path = pathOf(input);
    if (path && path.startsWith('/api/')) {
      if (API_BASE) {
        if (typeof Request !== 'undefined' && input instanceof Request) {
          return nativeFetch(new Request(`${API_BASE}${path}`, input), init);
        }
        return nativeFetch(`${API_BASE}${path}`, init);
      }
      return Promise.resolve(
        new Response(JSON.stringify({ ok: false, error: 'backend_unavailable', offline: true }), {
          status: 503,
          headers: { 'Content-Type': 'application/json' },
        })
      );
    }
    return nativeFetch(input as RequestInfo, init);
  };
}
