// Pure, fail-closed validation of the Composer's hosted-identity build inputs.
// Returns a key only when every browser-visible input is consistent; otherwise
// the Composer shows an explicit "sign-in unavailable" state instead of a
// button that cannot open anything.
export type ComposerAuthInput = {
  mode?: string;
  key?: string;
  multiAppAuth?: string;
  multiAppOrigin?: string;
  multiAppIssuer?: string;
  production: boolean;
  origin: string;
};

export function resolveComposerPublishableKey(
  input: ComposerAuthInput,
  keyFromHost: (hostname: string, key: string) => string,
  hostname: string,
): string | undefined {
  if (input.mode === 'local' || !input.key) return undefined;
  if (input.multiAppAuth !== undefined) {
    // Production-shaped identity: exact origin, live key, matching issuer host.
    if (input.multiAppAuth !== '1' || !input.production) return undefined;
    if (input.multiAppOrigin !== input.origin) return undefined;
    if (!/^pk_live_[A-Za-z0-9+/=_-]+$/.test(input.key)) return undefined;
    try {
      const issuer = new URL(input.multiAppIssuer ?? '');
      if (issuer.protocol !== 'https:') return undefined;
      const decoded = atob(input.key.slice('pk_live_'.length)).replace(/\$$/, '');
      if (decoded !== issuer.hostname) return undefined;
    } catch { return undefined; }
  }
  try { return keyFromHost(hostname, input.key) || undefined; } catch { return undefined; }
}
