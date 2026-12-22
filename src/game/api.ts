/**
 * Resolves the backend base URL for REST API & Socket.IO connections.
 * - On web/dev/hosted Railway: uses same-origin (''), so HTTPS/WSS matches automatically.
 * - On Capacitor Android native builds: reads VITE_SERVER_URL (must be a public https:// origin).
 * Strips any path, query string, hash, or embedded credentials so only the public origin is used.
 * Never hardcodes localhost or preview URLs as a production endpoint.
 */
export function getServerBaseUrl(): string {
  const configured = (import.meta.env.VITE_SERVER_URL as string | undefined)?.trim();
  if (!configured) {
    return '';
  }
  try {
    const parsed = new URL(configured);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      if (parsed.username || parsed.password) {
        console.warn('VITE_SERVER_URL should not include credentials; stripping to public origin.');
      }
      return parsed.origin;
    }
  } catch {
    // Fallback strip trailing slash if malformed URL is passed during misconfiguration
    console.warn('VITE_SERVER_URL is not a valid URL.');
  }
  return configured.replace(/\/+$/, '');
}

export function apiUrl(path: string): string {
  const base = getServerBaseUrl();
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${base}${normalized}`;
}
