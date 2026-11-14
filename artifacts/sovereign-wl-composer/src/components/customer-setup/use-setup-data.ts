import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { createCustomerApi, useCustomerSession } from '@/lib/customer-api';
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

/** Never exchange platform credentials or infer membership from a preview slug. */
export function useManifest(preferredSlug?: string, strictPreferred = false) {
  const session = useCustomerSession();
  const api = useMemo(() => createCustomerApi(session), [session.userId, session.getToken, session.currentUserId]);
  const [selection, setWorkspaceSlug] = useState('');
  const directory = useQuery({
    queryKey: ['workspace-package-directory', session.userId],
    queryFn: () => api.me(),
    enabled: session.isLoaded && session.isSignedIn,
    retry: false, staleTime: 0, refetchInterval: 60_000,
  });
  const workspaces = !directory.error && session.isSignedIn
    ? directory.data?.memberships.filter(member => member.status === 'active') ?? [] : [];
  const desired = selection || preferredSlug;
  const requestedUnavailable = !!(strictPreferred && desired && !workspaces.some(member => member.slug === desired));
  const workspaceSlug = requestedUnavailable ? '' : workspaces.find(member => member.slug === selection)?.slug
    ?? workspaces.find(member => member.slug === preferredSlug)?.slug
    ?? workspaces[0]?.slug ?? '';
  const query = useQuery({
    queryKey: ['workspace-package-manifest', session.userId, workspaceSlug],
    enabled: session.isSignedIn && !!workspaceSlug && !directory.error,
    retry: false, staleTime: 0, refetchInterval: 60_000,
    queryFn: async () => {
      const response = await api.packageManifest(workspaceSlug);
      if (response.workspace.slug !== workspaceSlug) throw new Error('The returned package belongs to a different workspace.');
      return response;
    },
  });
  const data = session.isSignedIn && !directory.error && !query.error && workspaceSlug ? query.data : undefined;
  const error = directory.error ?? query.error;
  return {
    data, api, session, directory, query, workspaces, workspaceSlug, setWorkspaceSlug,
    status: data ? 'available' : directory.isFetching || query.isFetching ? 'loading' : 'unavailable',
    reason: !session.isSignedIn ? 'Sign in with your verified workspace account.'
      : error instanceof Error ? error.message
      : requestedUnavailable ? 'The requested workspace is not an active membership for this account. Select an authorized workspace.'
      : !workspaceSlug ? 'No active customer-workspace membership is available for this account.'
      : 'The workspace manifest is loading.',
  };
}
