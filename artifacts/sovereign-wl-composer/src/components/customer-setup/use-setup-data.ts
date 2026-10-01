import { useQuery } from '@tanstack/react-query';
import { adaptCanonicalCatalog, CANONICAL_CATALOG_PATH, type CanonicalCatalog } from '@/lib/customer-setup';

/**
 * The catalogue is served by the Guardian QS artifact at the ORIGIN ROOT
 * (/product-catalog.json). The path is deliberately absolute and ignores the
 * Composer's Wouter/Vite base. A standalone Composer without the root QS
 * artifact cannot serve it; the UI then shows "unavailable". No fallback list.
 */
export function useCanonicalCatalog() {
  return useQuery<CanonicalCatalog>({
    queryKey: ['canonical-catalog', CANONICAL_CATALOG_PATH],
    retry: 1,
    queryFn: async () => {
      const res = await fetch(CANONICAL_CATALOG_PATH, { cache: 'no-store', headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error(`The catalogue feed at ${CANONICAL_CATALOG_PATH} returned HTTP ${res.status}. It is served by the root Guardian QS product, not by a standalone Composer.`);
      const body = await res.json().catch(() => null);
      return adaptCanonicalCatalog(body);
    },
  });
}

/**
 * GET /api/sovereign-package/manifest is guarded by the platform's own Bearer
 * JWT (requireAuth) and returns a GLOBAL package manifest with no workspace or
 * owner field. A Clerk session token cannot satisfy it and its content cannot be
 * bound to this customer, so no request is made and the state is always
 * unavailable. This is intentionally never presented as success.
 */
export function useManifest() {
  return {
    status: 'unavailable' as const,
    reason: 'The package manifest is a platform-wide document behind a separate platform sign-in. It cannot be tied to your workspace from this page.',
  };
}
