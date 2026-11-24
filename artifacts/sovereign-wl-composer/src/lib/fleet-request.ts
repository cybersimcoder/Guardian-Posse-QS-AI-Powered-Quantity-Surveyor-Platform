export class FleetApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

/** Web Clerk uses same-origin cookies; only the native Hub uses its verified
 * local session token. No credentials are forwarded to arbitrary Hub URLs. */
export function createFleetRequest(options: {
  local: boolean;
  isCurrent: () => boolean;
  localToken: () => Promise<string>;
}) {
  return async function apiJson<T>(path: string, init?: RequestInit): Promise<T> {
    const check = () => {
      if (!options.isCurrent()) throw new FleetApiError(401, 'Session changed; response discarded.');
    };
    check();
    const headers = new Headers(init?.headers);
    headers.set('Accept', 'application/json');
    headers.set('Content-Type', 'application/json');
    headers.delete('Authorization');
    if (options.local) {
      const token = await options.localToken();
      check();
      headers.set('Authorization', `Bearer ${token}`);
    }
    const response = await fetch(`/api${path}`, {
      ...init, headers, credentials: options.local ? 'omit' : 'include', cache: 'no-store',
      signal: init?.signal ?? AbortSignal.timeout(12_000),
    });
    const body = await response.json().catch(() => ({})) as T & { error?: string };
    check();
    if (!response.ok) throw new FleetApiError(response.status, body.error ?? `HTTP ${response.status}`);
    return body;
  };
}
