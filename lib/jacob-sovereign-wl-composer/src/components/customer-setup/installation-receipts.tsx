import React, { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { AlertTriangle, Clock3, RefreshCw, ShieldCheck, ShieldQuestion } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createCustomerApi,
  CustomerApiError,
  useCustomerSession,
  type Membership,
  type InstallationTargetOptions,
} from '@/lib/customer-api';

const when = (value: string) => {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleString() : 'Timestamp unavailable';
};
const age = (seconds: number) => {
  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)} minutes ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} hours ago`;
  return `${Math.floor(seconds / 86400)} days ago`;
};
const errorMessage = (error: unknown) => error instanceof Error ? error.message : 'Receipt data could not be loaded.';

// A validated ?workspace= link only preselects an already-authorized membership.
function requestedWorkspaceSlug(): string | null {
  try { return new URLSearchParams(window.location.search).get('workspace'); } catch { return null; }
}

export default function InstallationReceipts() {
  const session = useCustomerSession();
  const queryClient = useQueryClient();
  const previousUserId = useRef(session.userId);
  useEffect(() => {
    const previous = previousUserId.current;
    if (previous && (previous !== session.userId || !session.isSignedIn)) {
      queryClient.removeQueries({ queryKey: ['installation-receipt-workspaces', previous] });
      queryClient.removeQueries({ queryKey: ['installation-receipts', previous] });
      queryClient.removeQueries({ queryKey: ['installation-receipt-target-options', previous] });
    }
    previousUserId.current = session.userId;
  }, [queryClient, session.isSignedIn, session.userId]);
  return <InstallationReceiptsForAccount key={session.userId ?? 'signed-out'} />;
}

function InstallationReceiptsForAccount() {
  const session = useCustomerSession();
  const queryClient = useQueryClient();
  const api = useMemo(
    () => createCustomerApi(session),
    [session.userId, session.getToken, session.currentUserId],
  );
  const [workspaceSlug, setWorkspaceSlug] = useState('');
  const [directoryBlocked, setDirectoryBlocked] = useState(false);
  const [directoryFailure, setDirectoryFailure] = useState<unknown>(null);
  const [feedBlockedKey, setFeedBlockedKey] = useState('');
  const [feedFailure, setFeedFailure] = useState<unknown>(null);
  const [targetOptionsBlockedKey, setTargetOptionsBlockedKey] = useState('');
  const [authorizationBlockedSlug, setAuthorizationBlockedSlug] = useState('');
  const [authorizationRetrySlug, setAuthorizationRetrySlug] = useState('');
  const [selectedTarget, setSelectedTarget] = useState('');
  const [selectedChoice, setSelectedChoice] = useState('');
  const [mappingBusy, setMappingBusy] = useState(false);
  const [mappingMessage, setMappingMessage] = useState('');
  const [importBusy, setImportBusy] = useState(false);
  const [importMessage, setImportMessage] = useState('');
  const directoryKey = useMemo(
    () => ['installation-receipt-workspaces', session.userId] as const,
    [session.userId],
  );
  const directory = useQuery({
    queryKey: directoryKey,
    queryFn: () => api.me(),
    enabled: session.isLoaded && session.isSignedIn && !!session.userId && !directoryBlocked,
    retry: false,
    refetchInterval: 60_000,
  });
  const directoryError = directoryFailure ?? directory.error;
  useEffect(() => {
    if (directory.error) {
      setDirectoryFailure(directory.error);
      setDirectoryBlocked(true);
      queryClient.removeQueries({ queryKey: directoryKey, exact: true });
      queryClient.removeQueries({ queryKey: ['installation-receipts', session.userId] });
      queryClient.removeQueries({ queryKey: ['installation-receipt-target-options', session.userId] });
    } else if (directory.data && !directory.isFetching) {
      setDirectoryFailure(null);
      setDirectoryBlocked(false);
    }
  }, [
    directory.error,
    directory.data,
    directory.dataUpdatedAt,
    directory.isFetching,
    directoryKey,
    queryClient,
    session.userId,
  ]);
  const authorizedWorkspaces = useMemo(
    () => (directoryError ? [] : directory.data?.memberships ?? [])
      .filter((membership: Membership) => membership.status === 'active'),
    [directoryError, directory.data],
  );

  useEffect(() => {
    if (directoryError) return;
    const nextWorkspaceSlug = authorizedWorkspaces.some((workspace) => workspace.slug === workspaceSlug)
      ? workspaceSlug
      : (authorizedWorkspaces.find((workspace) => workspace.slug === requestedWorkspaceSlug())?.slug ?? authorizedWorkspaces[0]?.slug ?? '');
    if (nextWorkspaceSlug !== workspaceSlug) {
      setFeedFailure(null);
      setFeedBlockedKey('');
      setSelectedTarget('');
      setSelectedChoice('');
      setMappingMessage('');
      setImportMessage('');
      setWorkspaceSlug(nextWorkspaceSlug);
    }
  }, [authorizedWorkspaces, directoryError, workspaceSlug]);

  const selectedMembership = authorizedWorkspaces.find((workspace) => workspace.slug === workspaceSlug);
  const selectedWorkspaceIsAuthorized = !!selectedMembership;
  const feedKey = useMemo(
    () => ['installation-receipts', session.userId, workspaceSlug] as const,
    [session.userId, workspaceSlug],
  );
  const targetOptionsKey = useMemo(
    () => ['installation-receipt-target-options', session.userId, workspaceSlug] as const,
    [session.userId, workspaceSlug],
  );
  const workspaceAuthorizationBlocked = authorizationBlockedSlug === workspaceSlug && !!workspaceSlug;
  const authorizationRetryEnabled = authorizationRetrySlug === workspaceSlug && !!workspaceSlug;
  const authorizationFailure = useCallback((error: unknown) =>
    error instanceof CustomerApiError && [401, 403, 404].includes(error.status), []);
  const clearWorkspaceReceiptAuthority = useCallback((error: unknown) => {
    if (!authorizationFailure(error)) return;
    setAuthorizationBlockedSlug(workspaceSlug);
    setAuthorizationRetrySlug('');
    setDirectoryFailure(error);
    setDirectoryBlocked(false);
    setFeedBlockedKey(feedKey.join('\0'));
    setTargetOptionsBlockedKey(targetOptionsKey.join('\0'));
    queryClient.removeQueries({ queryKey: feedKey, exact: true });
    queryClient.removeQueries({ queryKey: targetOptionsKey, exact: true });
    void queryClient.invalidateQueries({ queryKey: directoryKey, exact: true });
  }, [authorizationFailure, directoryKey, feedKey, queryClient, targetOptionsKey, workspaceSlug]);
  const feed = useQuery({
    queryKey: feedKey,
    queryFn: () => {
      if (!selectedWorkspaceIsAuthorized) throw new CustomerApiError(403, 'workspace_membership_required');
      return api.installationReceipts(workspaceSlug);
    },
    enabled: session.isLoaded && session.isSignedIn && selectedWorkspaceIsAuthorized
      && !directoryError && feedBlockedKey !== feedKey.join('\0')
      && (!workspaceAuthorizationBlocked || authorizationRetryEnabled),
    retry: false,
    refetchInterval: 60_000,
    staleTime: 15_000,
  });
  const feedError = feedFailure ?? feed.error;
  useEffect(() => {
    if (feed.error) {
      setFeedFailure(feed.error);
      setFeedBlockedKey(feedKey.join('\0'));
      queryClient.removeQueries({ queryKey: feedKey, exact: true });
      clearWorkspaceReceiptAuthority(feed.error);
    } else if (feed.data) {
      setFeedFailure(null);
      setFeedBlockedKey('');
    }
  }, [feed.error, feed.data, feedKey, queryClient, clearWorkspaceReceiptAuthority]);
  const targetOptions = useQuery<InstallationTargetOptions>({
    queryKey: targetOptionsKey,
    queryFn: () => api.installationTargetOptions(workspaceSlug),
    enabled: session.isLoaded && session.isSignedIn && selectedMembership?.role === 'superuser'
      && selectedWorkspaceIsAuthorized && !directoryError
      && targetOptionsBlockedKey !== targetOptionsKey.join('\0')
      && (!workspaceAuthorizationBlocked || authorizationRetryEnabled),
    retry: false,
    staleTime: 30_000,
  });
  useEffect(() => {
    if (targetOptions.error) {
      setTargetOptionsBlockedKey(targetOptionsKey.join('\0'));
      queryClient.removeQueries({ queryKey: targetOptionsKey, exact: true });
      clearWorkspaceReceiptAuthority(targetOptions.error);
    } else if (targetOptions.data) {
      setTargetOptionsBlockedKey('');
    }
  }, [
    targetOptions.error,
    targetOptions.data,
    targetOptionsKey,
    queryClient,
    clearWorkspaceReceiptAuthority,
  ]);
  const options = !targetOptions.error && !workspaceAuthorizationBlocked ? targetOptions.data : undefined;
  useEffect(() => {
    if (!workspaceAuthorizationBlocked || !authorizationRetryEnabled || directoryError
        || !selectedWorkspaceIsAuthorized || !feed.data || feed.error) return;
    const targetOptionsRevalidated = selectedMembership?.role !== 'superuser'
      || (!!targetOptions.data && !targetOptions.error);
    if (targetOptionsRevalidated) {
      setAuthorizationBlockedSlug('');
      setAuthorizationRetrySlug('');
    }
  }, [
    workspaceAuthorizationBlocked,
    authorizationRetryEnabled,
    directoryError,
    selectedWorkspaceIsAuthorized,
    selectedMembership?.role,
    feed.data,
    feed.error,
    targetOptions.data,
    targetOptions.error,
  ]);
  const targetIdentity = (target: InstallationTargetOptions['targets'][number]) => `${target.nodeId}\0${target.keyId}`;
  const choiceIdentity = (choice: InstallationTargetOptions['choices'][number]) =>
    `${choice.cataloguePackageId}\0${choice.releaseId}\0${choice.platform}\0${choice.architecture}`;
  const selectedTargetOption = options?.targets.find((target) => targetIdentity(target) === selectedTarget);
  const selectedReleaseChoice = options?.choices.find((choice) => choiceIdentity(choice) === selectedChoice);

  async function createMapping(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (workspaceAuthorizationBlocked || !selectedWorkspaceIsAuthorized || selectedMembership?.role !== 'superuser'
        || !selectedTargetOption || !selectedReleaseChoice) return;
    setMappingBusy(true);
    setMappingMessage('');
    try {
      await api.mapInstallationTarget(workspaceSlug, {
        nodeId: selectedTargetOption.nodeId,
        keyId: selectedTargetOption.keyId,
        platform: selectedReleaseChoice.platform,
        architecture: selectedReleaseChoice.architecture,
        cataloguePackageId: selectedReleaseChoice.cataloguePackageId,
        componentId: selectedReleaseChoice.componentId,
        componentVersion: selectedReleaseChoice.componentVersion,
        releaseId: selectedReleaseChoice.releaseId,
      });
      setMappingMessage('Server-authorized target mapping created. This does not attest an installed product or change native readiness.');
      await queryClient.invalidateQueries({ queryKey: feedKey, exact: true });
      await feed.refetch();
      await targetOptions.refetch();
    } catch (error) {
      setMappingMessage(`Target mapping was not created: ${errorMessage(error)}`);
    } finally {
      setMappingBusy(false);
    }
  }

  async function importSignedReceipt(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    event.target.value = '';
    setImportMessage('');
    if (!selectedWorkspaceIsAuthorized || workspaceAuthorizationBlocked || directoryError) return;
    if (file.size > 32 * 1024) {
      setImportMessage('Receipt JSON must be 32 KiB or smaller.');
      return;
    }
    setImportBusy(true);
    try {
      const value: unknown = JSON.parse(await file.text());
      const envelopeKeys = [
        'format', 'receiptId', 'sequence', 'algorithm', 'keyId', 'issuedAt', 'installedAt',
        'target', 'installedArtifactDigests', 'sourceReferences', 'signature',
      ];
      const targetKeys = [
        'workspaceSlug', 'nodeId', 'role', 'platform', 'architecture', 'productId', 'catalogueId',
        'cataloguePackageId', 'catalogueVersion', 'catalogueDigest', 'releaseId', 'componentId',
        'componentVersion', 'artifactDigest', 'manifestDigest',
      ];
      if (!value || typeof value !== 'object' || Array.isArray(value)
          || Object.keys(value).length !== envelopeKeys.length
          || Object.keys(value).some((key) => !envelopeKeys.includes(key))
          || typeof (value as Record<string, unknown>).signature !== 'string'
          || !(value as Record<string, unknown>).target
          || typeof (value as Record<string, unknown>).target !== 'object'
          || Array.isArray((value as Record<string, unknown>).target)
          || Object.keys((value as { target: Record<string, unknown> }).target).length !== targetKeys.length
          || Object.keys((value as { target: Record<string, unknown> }).target).some((key) => !targetKeys.includes(key))) {
        throw new Error('Import an exact signed installation-receipt JSON envelope; public keys or trust material are not accepted.');
      }
      const result = await api.submitInstallationReceipt(workspaceSlug, value);
      setImportMessage(`${result.idempotent ? 'Previously accepted signed claim confirmed' : 'Signed metadata claim accepted'}: ${result.receiptId}. This is not proof of physical installation; native readiness remains NOT_RELEASE_READY.`);
      await queryClient.invalidateQueries({ queryKey: feedKey, exact: true });
      await feed.refetch();
    } catch (error) {
      setImportMessage(`Receipt was not accepted: ${errorMessage(error)}`);
    } finally {
      setImportBusy(false);
    }
  }

  const receiptFeed = !directoryError && !workspaceAuthorizationBlocked && !feedError && selectedWorkspaceIsAuthorized
    && feed.data?.workspace.slug === workspaceSlug ? feed.data : undefined;
  const visibleFeedError = feedError;

  if (!session.isLoaded) {
    return <section className="rounded-2xl border border-border bg-card p-6 animate-pulse motion-reduce:animate-none" role="status" aria-label="Loading verified workspaces"><div className="h-5 w-56 rounded bg-muted" /><div className="mt-4 h-20 rounded bg-muted" /></section>;
  }

  if (!session.isSignedIn || !session.userId) {
    return <section aria-labelledby="receipts-title" className="rounded-2xl border border-border bg-card p-5 md:p-6 space-y-3">
      <h2 id="receipts-title" className="text-xl font-semibold flex items-center gap-2"><ShieldQuestion className="size-5" /> Verified installation receipts</h2>
      <p className="text-sm text-muted-foreground">Sign in with a verified Clerk account to request the workspace receipt feed. A local workspace preview does not authorize access.</p>
      <button type="button" onClick={session.needsVerification ? session.openUserProfile : session.openSignIn} className="min-h-11 rounded-md border border-border px-4 text-sm hover:bg-muted">
        {session.needsVerification ? 'Verify email in Clerk' : 'Sign in with Clerk'}
      </button>
    </section>;
  }

  const accessDenied = visibleFeedError instanceof CustomerApiError && [401, 403, 404].includes(visibleFeedError.status);

  return <section aria-labelledby="receipts-title" className="rounded-2xl border border-border bg-card p-5 md:p-6 space-y-5" data-testid="installation-receipts">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <p className="font-mono text-[10px] uppercase tracking-widest text-warning">Workspace source / Clerk-authorized API</p>
        <h2 id="receipts-title" className="mt-1 text-xl font-semibold flex items-center gap-2"><ShieldCheck className="size-5" /> Verified installation receipts</h2>
        <p className="mt-2 max-w-3xl text-xs text-muted-foreground">Claims are loaded from the persisted workspace receipt feed. Local workspace settings, checklist entries, and product selections grant no authority.</p>
      </div>
      <button type="button" onClick={() => {
        const revalidatingAuthorization = authorizationBlockedSlug === workspaceSlug && !!workspaceSlug;
        setDirectoryBlocked(false);
        setDirectoryFailure(null);
        setFeedFailure(null);
        setFeedBlockedKey('');
        setTargetOptionsBlockedKey('');
        if (revalidatingAuthorization) {
          setAuthorizationRetrySlug(workspaceSlug);
          void directory.refetch();
          return;
        }
        void directory.refetch();
        if (selectedWorkspaceIsAuthorized) void feed.refetch();
        if (selectedMembership?.role === 'superuser') void targetOptions.refetch();
      }}
        disabled={directory.isFetching || feed.isFetching || targetOptions.isFetching} className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-md border border-border px-3 text-sm hover:bg-muted disabled:opacity-60" data-testid="button-refresh-installation-receipts">
        <RefreshCw className={`size-3.5 ${directory.isFetching || feed.isFetching || targetOptions.isFetching ? 'animate-spin' : ''}`} /> Refresh feed
      </button>
    </div>

    {directory.isLoading && <p role="status" className="rounded-lg bg-muted/50 p-4 text-sm">Loading authorized Clerk workspaces…</p>}
    {directoryError && <div role="alert" className="rounded-lg border border-destructive/40 p-4 text-sm"><strong>Workspace access could not be checked.</strong> {errorMessage(directoryError)}. No cached receipt data is shown.</div>}
    {workspaceAuthorizationBlocked && <div role="alert" data-testid="receipts-authorization-revalidation-required" className="rounded-lg border border-destructive/40 p-4 text-sm">
      <strong>Workspace receipt authorization needs revalidation.</strong> Cached receipts and target options were removed. Refresh the feed to recheck workspace membership and server permissions before mapping or importing.
    </div>}
    {!directory.isLoading && !directoryError && authorizedWorkspaces.length === 0 && <div className="rounded-lg border border-dashed border-border p-5 text-sm" data-testid="receipts-no-authorized-workspaces">
      <p className="font-medium">No active authorized workspaces</p>
      <p className="mt-1 text-muted-foreground">A preview workspace, pending invitation, or HCC workspace id cannot authorize workspace receipts. Ask a workspace superuser to activate your Clerk membership.</p>
    </div>}

    {authorizedWorkspaces.length > 0 && <>
      <div className="max-w-lg">
        <label htmlFor="receipt-workspace" className="block text-xs font-medium mb-1">Authorized workspace</label>
        <select id="receipt-workspace" value={selectedWorkspaceIsAuthorized ? workspaceSlug : ''}
          onChange={(event) => {
            setFeedFailure(null);
            setFeedBlockedKey('');
            setTargetOptionsBlockedKey('');
            setAuthorizationRetrySlug('');
            setSelectedTarget('');
            setSelectedChoice('');
            setMappingMessage('');
            setImportMessage('');
            setWorkspaceSlug(event.target.value);
          }}
          className="w-full min-h-11 rounded-md border border-border bg-background px-3 text-sm" data-testid="select-receipt-workspace">
          <option value="" disabled>Select an active Clerk workspace</option>
          {authorizedWorkspaces.map((workspace) => <option key={workspace.slug} value={workspace.slug}>{workspace.name || workspace.slug} · {workspace.slug}</option>)}
        </select>
      </div>

      {selectedMembership?.role === 'superuser' && !workspaceAuthorizationBlocked && <div className="rounded-xl border border-border bg-muted/20 p-4 md:p-5 space-y-3" data-testid="installation-target-mapping">
        <div>
          <h3 className="font-semibold">Map an enrolled installation target</h3>
          <p className="mt-1 text-xs text-muted-foreground">Target identities, fleet capability provenance, catalogue targets, and release bindings come only from this Clerk-authorized workspace and server records. Mapping is an administrative association, not product or hardware attestation.</p>
        </div>
        {targetOptions.isLoading && <p role="status" className="text-sm">Loading active enrolled targets and server release candidates…</p>}
        {targetOptions.error && <p role="alert" className="text-sm text-destructive">Server target options are unavailable: {errorMessage(targetOptions.error)}.</p>}
        {options && options.targets.length === 0 && <p className="rounded-lg border border-dashed border-border p-3 text-sm">No active owner-scoped Ed25519 enrollment with one current fleet role/product mapping is assigned to this workspace.</p>}
        {options && options.targets.length > 0 && options.choices.length === 0 && <p className="rounded-lg border border-amber-700/30 bg-warning-surface p-3 text-sm text-warning">
          {options.releases.length > 0
            ? 'No mappable canonical release binding is available. The server release candidates and their qualification or unsupported reasons are listed below.'
            : 'No server-recorded canonical release candidate is available yet. Ask an administrator to register a release before mapping a new target.'}
          {' '}Signed historical receipts for already-mapped targets may still be imported as unqualified metadata claims; this does not promote installation or native readiness.
        </p>}
        {options && <>
          {options.releases.length > 0 && <div className="space-y-1 text-xs" data-testid="receipt-release-candidates">
            <p className="font-medium">Server release candidates</p>
            {options.releases.slice(0, 8).map((release) => <p key={release.releaseId} className="text-muted-foreground">
              <span className="font-mono">{release.componentId ?? 'unknown component'}@{release.componentVersion ?? 'unknown version'} · {release.releaseId}</span>
              {' · '}{release.bindingStatus === 'current' ? `qualification ${release.qualificationStatus}` : 'unsupported canonical binding'}
              {release.qualificationReasons.length > 0 && ` — ${release.qualificationReasons.slice(0, 2).join('; ')}`}
              {!release.mappingEligible && ' · cannot be mapped until its server binding is corrected'}
            </p>)}
          </div>}
          {options.releasesTruncated && <p className="text-xs text-warning">Only the latest 100 server release records are listed. A required older candidate may be outside this bounded list; ask an administrator to locate its server release record.</p>}
          {options.choices.length > 0 && <form onSubmit={createMapping} className="grid gap-3 md:grid-cols-2">
            <label className="text-xs font-medium">Enrolled target
              <select value={selectedTarget} onChange={(event) => setSelectedTarget(event.target.value)}
                className="mt-1 min-h-11 w-full rounded-md border border-border bg-background px-3 text-sm" required>
                <option value="" disabled>Select a server-enrolled target</option>
                {options.targets.map((target) => <option key={targetIdentity(target)} value={targetIdentity(target)}>
                  {target.nodeId} · {target.keyId} · {target.role} / {target.productId}
                </option>)}
              </select>
            </label>
            <label className="text-xs font-medium">Catalogue and release target
              <select value={selectedChoice} onChange={(event) => setSelectedChoice(event.target.value)}
                className="mt-1 min-h-11 w-full rounded-md border border-border bg-background px-3 text-sm" required>
                <option value="" disabled>Select a server-derived release binding</option>
                {options.choices.map((choice) => <option key={choiceIdentity(choice)} value={choiceIdentity(choice)}>
                  {choice.cataloguePackageId} · {choice.componentId}@{choice.componentVersion} · {choice.platform}/{choice.architecture}
                  {' · '}{choice.qualificationStatus === 'READY' ? 'qualified' : `UNQUALIFIED (${choice.qualificationStatus})`}
                  {choice.catalogueTargetSupport === 'unsupported' ? ' · UNSUPPORTED CATALOGUE TARGET' : ''}
                </option>)}
              </select>
            </label>
            {selectedReleaseChoice && <p className="md:col-span-2 text-xs text-muted-foreground">
              {selectedReleaseChoice.catalogueTargetSupport === 'unsupported'
                ? 'This canonical release target is unsupported by the selected catalogue package; any resulting mapping and claim remain unsupported.'
                : 'Catalogue target binding is supported.'}
              {selectedReleaseChoice.qualificationStatus !== 'READY'
                ? ` Release qualification is ${selectedReleaseChoice.qualificationStatus}; the signed claim can only be unqualified evidence.`
                : ' Release qualification is READY; this does not establish that the product is installed.'}
              {selectedReleaseChoice.qualificationReasons.length > 0
                ? ` ${selectedReleaseChoice.qualificationReasons.slice(0, 2).join('; ')}`
                : ''}
              {' '}Native readiness remains NOT_RELEASE_READY.
            </p>}
            <button type="submit" disabled={mappingBusy || !selectedTargetOption || !selectedReleaseChoice}
              className="min-h-11 rounded-md border border-border px-4 text-sm font-medium hover:bg-muted disabled:opacity-50 md:col-span-2">
              {mappingBusy ? 'Creating server mapping…' : 'Create target mapping'}
            </button>
          </form>}
          {options.choicesTruncated && <p className="text-xs text-muted-foreground">The server returned the first 500 canonical target choices. Refine the release candidates or contact an administrator if the required choice is absent.</p>}
        </>}
        {mappingMessage && <p role="status" className="text-sm">{mappingMessage}</p>}
      </div>}

      <div className="rounded-xl border border-border p-4 md:p-5 space-y-3" data-testid="signed-receipt-import">
        <div>
          <h3 className="font-semibold">Import a signed receipt JSON</h3>
          <p className="mt-1 text-xs text-muted-foreground">Imports are limited to 32 KiB exact receipt envelopes and verified against the server-enrolled key and mapped target. Public keys, trust stores, and readiness claims are not accepted. A valid historical signature is retained only as an unqualified or stale metadata claim; installation is never marked READY.</p>
        </div>
        <label className="block text-xs font-medium">Signed installation receipt JSON (maximum 32 KiB)
          <input type="file" accept=".json,application/json" disabled={importBusy || !selectedWorkspaceIsAuthorized || workspaceAuthorizationBlocked || !!directoryError}
          onChange={(event) => { void importSignedReceipt(event); }}
            className="mt-1 block min-h-11 w-full max-w-xl rounded-md border border-border bg-background p-2 text-sm" />
        </label>
        {importBusy && <p role="status" className="text-sm">Verifying the signed receipt with the current server mapping…</p>}
        {importMessage && <p role="status" className="text-sm">{importMessage}</p>}
      </div>

      {feed.isLoading && <p role="status" className="rounded-lg bg-muted/50 p-4 text-sm">Requesting the receipt feed for this authorized workspace…</p>}
      {visibleFeedError && <div role="alert" className="rounded-lg border border-destructive/40 p-4 text-sm" data-testid={accessDenied ? 'receipts-access-denied' : 'receipts-feed-error'}>
        <strong>{accessDenied ? 'Workspace access denied.' : 'Receipt feed unavailable.'}</strong> {errorMessage(visibleFeedError)}.
        {accessDenied ? ' Refresh your Clerk memberships; the preview slug does not grant access. Cached receipts were removed.' : ' No cached or local checklist data is substituted.'}
      </div>}

      {receiptFeed && <>
        <p className="rounded-lg border border-border bg-muted/40 p-3 text-xs text-muted-foreground" data-testid="receipt-agent-boundary">
          This feed shows server-authorized, enrolled target mappings and receipt claims only. Mac Hub SpiderClaw field status is an integrated status surface, not a dedicated collector-agent enrollment or receipt; a mapped receipt also does not establish full application-action tracing, compliance, or effective network enforcement.
        </p>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className={`inline-flex min-h-7 items-center rounded-full px-2.5 font-medium ${receiptFeed.feedStatus === 'available' ? 'bg-success-surface text-success' : 'bg-warning-surface text-warning'}`}>
            {receiptFeed.feedStatus === 'available' ? `${receiptFeed.targets.length} mapped target${receiptFeed.targets.length === 1 ? '' : 's'}` : 'Target mapping required'}
          </span>
          <span className="inline-flex items-center gap-1 text-muted-foreground"><Clock3 className="size-3.5" /> Refreshed {when(receiptFeed.generatedAt)} · automatic refresh every minute</span>
        </div>

        {receiptFeed.mappingRequirement && <div className="rounded-lg border border-amber-700/30 bg-warning-surface p-4 text-sm text-warning" data-testid="receipts-mapping-required">
          <p className="font-medium">No server-authorized installation targets are mapped.</p>
          <p className="mt-1">{receiptFeed.mappingRequirement}</p>
        </div>}

        {receiptFeed.targets.map((target) => <article key={target.mappingId} className="rounded-xl border border-border p-4 md:p-5" data-testid={`installation-target-${target.mappingId}`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="font-semibold">{target.productId} <span className="font-mono text-xs font-normal text-muted-foreground">· {target.nodeId}</span></h3>
              <p className="mt-1 text-xs text-muted-foreground">{target.role} · {target.platform}/{target.architecture} · Catalogue {target.catalogue.id} / {target.catalogue.packageId}@{target.catalogue.version} ({target.catalogueTargetSupport} target, {target.catalogueBindingStatus} binding)</p>
            </div>
            <span className="rounded-full border border-amber-700/30 px-2.5 py-1 text-[10px] font-mono font-semibold tracking-wide text-warning" data-testid="native-readiness-status">{target.nativeReadiness.status}</span>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg bg-muted/50 p-3 text-xs">
              <p className="font-medium">Enrollment key</p>
              <p className="mt-1 break-all font-mono">{target.issuer.keyId} · {target.issuer.enrollmentStatus}</p>
              <p className="mt-1 break-all text-muted-foreground">SHA-256 {target.issuer.fingerprint}</p>
            </div>
            <div className="rounded-lg bg-muted/50 p-3 text-xs">
              <p className="font-medium">Release qualification · {target.release.qualification.status}</p>
              <p className="mt-1 font-mono">{target.release.componentId}@{target.release.version}</p>
              {target.release.qualification.reasons.slice(0, 2).map((reason) => <p key={reason} className="mt-1 text-muted-foreground">{reason}</p>)}
            </div>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">{target.mappingAuthority} {target.nativeReadiness.reason}</p>
          <p className="mt-2 text-xs">Server mapping status: <span className="font-mono">{target.mappingStatus}</span></p>
          {target.mappingStatusReasons.length > 0 && <ul className="mt-1 list-disc space-y-1 pl-5 text-xs text-muted-foreground">{target.mappingStatusReasons.slice(0, 3).map((reason) => <li key={reason}>{reason}</li>)}</ul>}
          <p className="mt-2 text-[11px] text-muted-foreground">Catalogue digest <code className="break-all">{target.catalogue.digest}</code> · manifest <code className="break-all">{target.release.manifestDigest}</code></p>
        </article>)}

        {receiptFeed.receipts.length === 0 && receiptFeed.targets.length > 0 && <div className="rounded-lg border border-dashed border-border p-5 text-sm" data-testid="receipts-empty">
          <p className="font-medium">No signed receipt has been ingested for these targets.</p>
          <p className="mt-1 text-muted-foreground">Only the server-verified ingestion endpoint can populate this feed. Fleet presence, a local checklist, and preview selections are not installation receipts.</p>
        </div>}

        {receiptFeed.receipts.map((receipt) => <article key={`${receipt.target?.mappingId ?? 'unmapped'}:${receipt.receiptId}`} className="rounded-xl border border-border p-4 md:p-5" data-testid={`installation-receipt-${receipt.receiptId}`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="font-semibold">Signed installation metadata claim</h3>
              <p className="mt-1 text-xs text-muted-foreground">{receipt.target?.nodeId ?? 'Target unavailable'} · sequence {receipt.sequence} · installed {when(receipt.installedAt)}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <span className="rounded-full bg-success-surface px-2.5 py-1 text-[10px] font-mono font-semibold text-success">SIGNATURE {receipt.signature.status}</span>
              <span className={`rounded-full px-2.5 py-1 text-[10px] font-mono font-semibold ${receipt.status === 'unqualified' ? 'bg-warning-surface text-warning' : 'bg-orange-100 text-orange-950'}`}>{receipt.status.toUpperCase()}</span>
              <span className={`rounded-full px-2.5 py-1 text-[10px] font-mono font-semibold ${receipt.freshness.status === 'fresh' ? 'bg-sky-100 text-sky-950' : 'bg-warning-surface text-warning'}`}>{receipt.freshness.status.toUpperCase()} · {age(receipt.freshness.ageSeconds)}</span>
            </div>
          </div>
          <p className="mt-3 break-all text-xs font-mono text-muted-foreground">Receipt {receipt.receiptId} · SHA-256 {receipt.receiptHash}</p>
          <p className="mt-2 text-xs">Enrollment key {receipt.signature.keyId} · current key status: {receipt.signature.currentKeyStatus} · release qualification: {receipt.releaseQualification.status}</p>
          {receipt.freshness.status === 'stale' && <p className="mt-2 rounded-md border border-amber-700/30 bg-warning-surface p-2.5 text-xs text-warning" data-testid="receipt-stale-warning"><AlertTriangle className="mr-1 inline size-3.5" />This valid signed claim is stale; it is retained for reference and is not a live readiness signal.</p>}
          <p className="mt-2 text-xs text-muted-foreground">{receipt.nativeReadiness.status}: {receipt.nativeReadiness.reason}</p>
          {receipt.releaseQualification.reasons.length > 0 && <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-muted-foreground">
            {receipt.releaseQualification.reasons.slice(0, 3).map((reason) => <li key={reason}>{reason}</li>)}
          </ul>}
          <div className="mt-3">
            <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Source references</p>
            <ul className="mt-1 space-y-1">{receipt.sourceReferences.map((reference) => <li key={reference} className="break-all text-xs font-mono">{reference}</li>)}</ul>
          </div>
          <p className="mt-3 text-[11px] text-muted-foreground">Received {when(receipt.receivedAt)} · installed digests: {receipt.installedArtifactDigests.map((digest) => digest.slice(0, 12)).join(', ')}</p>
        </article>)}

        <div className="rounded-lg border border-border bg-muted/40 p-4">
          <p className="text-xs font-medium">Verification and readiness boundary</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-muted-foreground">
            {receiptFeed.limitations.map((limitation) => <li key={limitation}>{limitation}</li>)}
          </ul>
        </div>
      </>}
    </>}
  </section>;
}