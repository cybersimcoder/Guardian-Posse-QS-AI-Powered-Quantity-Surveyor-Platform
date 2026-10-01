import { createContext, createElement, useContext, useRef, useCallback, type ReactNode } from 'react';
import { useAuth, useClerk, useUser } from '@clerk/react';

export type Membership = { slug: string; name?: string; role: string; status: string };
export type CustomerMe = { memberships: Membership[]; canProvision: boolean };
export type Profile = { email: string; role: string; status: string; lastSeen: string | null; passwordGuidance: { provider: string; changePassword: string } };
export type Member = { id: number; email: string; role: string; status: string; last_seen: string | null; created_at: string };
export type ApiKey = { id: number; key_prefix: string; scope: string; created_by: string; created_at: string; last_used_at: string | null; revoked_at: string | null };
export type AuditEvent = { id: number; actor: string; action: string; target: string | null; details: Record<string, unknown>; createdAt: string };
export type InstallationReceiptFeed = {
  format: 'gp.white-label-installation-receipt-feed/v1';
  workspace: { slug: string; name: string };
  generatedAt: string;
  freshnessSeconds: number;
  feedStatus: 'available' | 'mapping-required';
  mappingRequirement: string | null;
  targets: Array<{
    mappingId: string;
    nodeId: string;
    role: string;
    platform: string;
    architecture: string;
    productId: string;
    catalogue: { id: string; packageId: string; version: string; digest: string };
    catalogueTargetSupport: 'supported' | 'unsupported';
    catalogueBindingStatus: 'current' | 'drifted';
    release: {
      releaseId: string;
      componentId: string;
      version: string;
      artifactDigest: string;
      manifestDigest: string;
      qualification: { status: string; reasons: string[] };
    };
    issuer: { keyId: string; fingerprint: string; enrollmentStatus: string };
    mappingStatus: 'active' | 'unsupported';
    mappingStatusReasons: string[];
    mappingAuthority: string;
    nativeReadiness: { status: 'NOT_RELEASE_READY'; reason: string };
  }>;
  receipts: Array<{
    receiptId: string;
    target: { mappingId: string; nodeId: string; role: string; platform: string; architecture: string; productId: string } | null;
    sequence: number;
    issuedAt: string;
    installedAt: string;
    receivedAt: string;
    receiptHash: string;
    signature: { status: string; keyId: string; currentKeyStatus: string };
    freshness: { status: 'fresh' | 'stale'; ageSeconds: number };
    status: 'unqualified' | 'stale' | 'unsupported';
    sourceReferences: string[];
    installedArtifactDigests: string[];
    claimedResult: string;
    releaseQualification: { status: string; reasons: string[] };
    nativeReadiness: { status: 'NOT_RELEASE_READY'; reason: string };
  }>;
  limitations: string[];
};
export type InstallationTargetOptions = {
  workspace: { slug: string; name: string };
  targets: Array<{ nodeId: string; keyId: string; role: string; productId: string }>;
  releases: Array<{
    releaseId: string;
    componentId: string | null;
    componentVersion: string | null;
    bindingStatus: 'current' | 'unsupported';
    qualificationStatus: string;
    qualificationReasons: string[];
    mappingEligible: boolean;
  }>;
  choices: Array<{
    cataloguePackageId: string;
    releaseId: string;
    componentId: string;
    componentVersion: string;
    platform: string;
    architecture: string;
    catalogueTargetSupport: 'supported' | 'unsupported';
    qualificationStatus: string;
    qualificationReasons: string[];
  }>;
  choicesTruncated: boolean;
  releasesTruncated: boolean;
  source: string;
};

export class CustomerApiError extends Error {
  constructor(public status: number, message: string) { super(message.replaceAll('_', ' ')); }
}

export type CustomerSession = {
  isLoaded: boolean;
  isSignedIn: boolean;
  needsVerification: boolean;
  userId: string | null;
  getToken: () => Promise<string | null>;
  currentUserId: () => string | null;
  openSignIn: () => void;
  openUserProfile: () => void;
  signOut: () => Promise<void>;
};
const noSession: CustomerSession = {
  isLoaded: true, isSignedIn: false, needsVerification: false, userId: null,
  getToken: async () => null, currentUserId: () => null,
  openSignIn: () => {}, openUserProfile: () => {}, signOut: async () => {},
};
const Context = createContext<CustomerSession>(noSession);
export function useCustomerSession() { return useContext(Context); }
export function CustomerSessionProvider({ session, children }: { session: CustomerSession; children: ReactNode }) {
  return createElement(Context.Provider, { value: session }, children);
}

// Mounted only beneath a configured ClerkProvider. Without a publishable key,
// the default context refuses all customer requests; Pi Fleet is independent.
export function CustomerClerkBridge({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const clerk = useClerk();
  const { user, isLoaded: userLoaded } = useUser();
  const verifiedEmail = user?.primaryEmailAddress?.verification?.status === 'verified';
  const live = useRef({ userId: auth.userId ?? null, getToken: auth.getToken });
  live.current = { userId: auth.userId ?? null, getToken: auth.getToken };
  const getToken = useCallback(() => live.current.getToken(), []);
  const currentUserId = useCallback(() => live.current.userId, []);
  const openSignIn = useCallback(() => { clerk.openSignIn(); }, [clerk]);
  const openUserProfile = useCallback(() => { clerk.openUserProfile(); }, [clerk]);
  const signOut = useCallback(async () => { await clerk.signOut(); }, [clerk]);
  return createElement(Context.Provider, { value: {
    isLoaded: auth.isLoaded && userLoaded, isSignedIn: !!auth.isSignedIn && verifiedEmail,
    needsVerification: !!auth.isSignedIn && !verifiedEmail, userId: auth.userId ?? null,
    getToken, currentUserId, openSignIn, openUserProfile, signOut,
  } }, children);
}

const root = () => import.meta.env?.DEV ? '/api-server/api' : '/api';
const endpoint = (slug: string, suffix = '') => `/white-label-customers/${encodeURIComponent(slug)}${suffix}`;

export function createCustomerApi(session: Pick<CustomerSession, 'userId' | 'getToken' | 'currentUserId'>) {
  async function request(path: string, init: RequestInit = {}, blob = false): Promise<any> {
    const owner = session.userId;
    if (!owner || owner !== session.currentUserId()) throw new CustomerApiError(401, 'Sign in with a verified Clerk account.');
    const token = await session.getToken();
    if (!token || owner !== session.currentUserId()) throw new CustomerApiError(401, 'Clerk session changed. Sign in again.');
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${token}`);
    if (!blob) headers.set('Accept', 'application/json');
    if (init.body && !(init.body instanceof FormData)) headers.set('Content-Type', 'application/json');
    const response = await fetch(`${root()}${path}`, { ...init, headers, credentials: 'include', cache: 'no-store' });
    if (owner !== session.currentUserId()) throw new CustomerApiError(401, 'Clerk account changed. Refresh this workspace.');
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new CustomerApiError(response.status, body.error || `HTTP ${response.status}`);
    }
    const value = blob ? await response.blob() : await response.json();
    if (owner !== session.currentUserId()) throw new CustomerApiError(401, 'Clerk account changed. Refresh this workspace.');
    return value;
  }
  return {
    me: (): Promise<CustomerMe> => request('/white-label-customers/me'),
    provision: (data: { slug: string; name: string; superUserEmail: string }): Promise<{ customer: { slug: string; name: string; status: string }; initialSuperuser: { email: string; role: string; status: string } }> =>
      request('/white-label-customers', { method: 'POST', body: JSON.stringify(data) }),
    profile: (slug: string): Promise<Profile> => request(endpoint(slug, '/me')),
    users: (slug: string): Promise<{ users: Member[] }> => request(endpoint(slug, '/users')),
    invite: (slug: string, email: string, role: string): Promise<{ user: Member; passwordGuidance: string }> =>
      request(endpoint(slug, '/users'), { method: 'POST', body: JSON.stringify({ email, role }) }),
    setUserStatus: (slug: string, id: number, status: 'active' | 'disabled'): Promise<{ user: Member }> =>
      request(endpoint(slug, `/users/${id}`), { method: 'PATCH', body: JSON.stringify({ status }) }),
    keys: (slug: string): Promise<{ keys: ApiKey[] }> => request(endpoint(slug, '/api-keys')),
    createKey: (slug: string): Promise<{ apiKey: string; displayedOnce: boolean; key: ApiKey; scope: string[] }> =>
      request(endpoint(slug, '/api-keys'), { method: 'POST' }),
    revokeKey: (slug: string, id: number): Promise<{ revoked: boolean }> =>
      request(endpoint(slug, `/api-keys/${id}`), { method: 'DELETE' }),
    audit: (slug: string, beforeId?: number): Promise<{ events: AuditEvent[]; nextBeforeId: number | null }> =>
      request(endpoint(slug, `/audit${beforeId ? `?beforeId=${beforeId}` : ''}`)),
    installationReceipts: (slug: string): Promise<InstallationReceiptFeed> =>
      request(`/white-label-workspaces/${encodeURIComponent(slug)}/installation-receipts`),
    installationTargetOptions: (slug: string): Promise<InstallationTargetOptions> =>
      request(`/white-label-workspaces/${encodeURIComponent(slug)}/installation-target-options`),
    mapInstallationTarget: (slug: string, target: {
      nodeId: string;
      keyId: string;
      platform: string;
      architecture: string;
      cataloguePackageId: string;
      componentId: string;
      componentVersion: string;
      releaseId: string;
    }): Promise<{ target: Record<string, unknown> }> =>
      request(`/white-label-workspaces/${encodeURIComponent(slug)}/installation-targets`, {
        method: 'POST',
        body: JSON.stringify(target),
      }),
    submitInstallationReceipt: (slug: string, receipt: unknown): Promise<{
      accepted: boolean;
      idempotent: boolean;
      receiptId: string;
      receiptHash: string;
      signatureStatus: string;
      freshness: string;
    }> =>
      request(`/white-label-workspaces/${encodeURIComponent(slug)}/installation-receipts`, {
        method: 'POST',
        body: JSON.stringify(receipt),
      }),
    logo: (slug: string): Promise<Blob> => request(endpoint(slug, '/logo'), {}, true),
    uploadLogo: (slug: string, file: File): Promise<{ uploaded: boolean }> => {
      const form = new FormData();
      form.append('logo', file);
      return request(endpoint(slug, '/logo'), { method: 'PUT', body: form });
    },
  };
}

export function validateLogo(file: File): string | null {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) return 'Choose a PNG, JPEG, or WebP image.';
  if (file.size > 2 * 1024 * 1024) return 'Logo must be 2 MiB or smaller.';
  return null;
}