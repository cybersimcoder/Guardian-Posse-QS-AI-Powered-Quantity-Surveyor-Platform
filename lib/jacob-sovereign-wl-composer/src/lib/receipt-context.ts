import type { ReceiptLinkContext } from './native-receipt-url.ts';

type Env = Record<string, string | undefined>;
/** Build-time config selects transport only; neither config nor hostname grants authority. */
export function buildReceiptContext(env: Env, loc: { hostname: string; protocol: string }): ReceiptLinkContext | undefined {
  if (env.VITE_GP_AUTH_MODE !== 'local') return undefined;
  return {
    native: true, hostname: loc.hostname, protocol: loc.protocol,
    guardianPort: env.VITE_GP_GUARDIAN_PORT ?? '', guardianBasePath: env.VITE_GP_GUARDIAN_BASE_PATH ?? '/',
  };
}
export function receiptContextFromEnv(): ReceiptLinkContext | undefined {
  return buildReceiptContext(import.meta.env as Env, window.location);
}
