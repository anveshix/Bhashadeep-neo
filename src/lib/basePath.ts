/**
 * Sub-path and backend helpers.
 *
 * The app can be served from the domain root (Cloud Run / AI Studio) or from a
 * sub-path such as GitHub Pages (`/Bhashadeep-neo/`). Vite exposes that prefix as
 * `import.meta.env.BASE_URL`. Every in-app route and every public asset must go
 * through these helpers, otherwise the browser leaves the site (404 on refresh).
 */

const rawBase = (import.meta.env.BASE_URL || '/') as string;

/** Base prefix without trailing slash: '' at the root, '/Bhashadeep-neo' on Pages. */
export const APP_BASE = rawBase.replace(/\/+$/, '');

/** Optional absolute backend origin, e.g. https://bhashadeep-xyz.a.run.app */
export const API_BASE = String(import.meta.env.VITE_API_BASE || '').replace(/\/+$/, '');

/**
 * True when the build is a static-only deployment (GitHub Pages) with no backend.
 * In this mode `/api/*` calls are answered locally with 503 so the offline engines
 * take over at once instead of waiting on 404 round trips.
 */
export const STATIC_NO_BACKEND = import.meta.env.VITE_STATIC_HOST === 'true' && !API_BASE;

/** Browser pathname -> in-app route ('/Bhashadeep-neo/meru' -> '/meru'). */
export function toAppPath(pathname: string): string {
  if (APP_BASE && (pathname === APP_BASE || pathname.startsWith(APP_BASE + '/'))) {
    const rest = pathname.slice(APP_BASE.length);
    return rest || '/';
  }
  return pathname || '/';
}

/** Current in-app route. */
export function currentAppPath(): string {
  if (typeof window === 'undefined') return '/';
  return toAppPath(window.location.pathname);
}

/** In-app route -> browser pathname ('/meru' -> '/Bhashadeep-neo/meru'). */
export function toBrowserPath(appPath: string): string {
  const p = appPath.startsWith('/') ? appPath : `/${appPath}`;
  return `${APP_BASE}${p}` || '/';
}

/** Public asset URL ('/jharkhand-govt-logo.png' -> '/Bhashadeep-neo/jharkhand-govt-logo.png'). */
export function assetUrl(path: string): string {
  return toBrowserPath(path);
}
