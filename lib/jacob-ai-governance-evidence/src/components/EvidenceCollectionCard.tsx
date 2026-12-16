/**
 * EvidenceCollectionCard.tsx
 *
 * Customer-owned evidence collection UI for the CMMC Evidence Hub.
 *
 * Backend contract (all routes protected — credentials:include + apiHeaders()):
 *  GET  /api/projects                               → { projects: Project[] }
 *  GET  /api/cmmc-hub/evidence/artifacts?controlId=&projectId=
 *  POST /api/cmmc-hub/evidence/upload-url  { name, size, contentType } → { uploadURL, uploadToken }
 *  POST /api/cmmc-hub/evidence/artifacts   { uploadToken, name, size, contentType, description?,
 *                                            projectId?, controlIds }
 *  PATCH /api/cmmc-hub/evidence/links/:id  { state }
 *  GET  /api/cmmc-hub/evidence/artifacts/:id/download  (authenticated, returns blob)
 */

import { useEffect, useState, useRef, useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEvidenceProjectScope } from '@/lib/evidenceProjectScope';
import { useSessionScope } from '@/lib/cyberSourcesApi';
import { getApiBase, apiHeaders } from '@/lib/api';
import { CMMC_L2_PRACTICES } from '@/lib/cmmcL2Practices';
import { cmmcInventoryDraft } from '@/lib/cmmcInventoryDraft';
import { RetainedCmmcInventory } from './RetainedCmmcInventory';
import { Badge } from '@/components/ui/badge';
import {
  Upload, FileText, CheckCircle2, AlertCircle, Clock, Download, Search,
  XCircle, Loader2, RefreshCw, Check, ArrowUpRight, ShieldCheck
} from 'lucide-react';

// ── MIME allowlist (mirrors backend) ──────────────────────────────────────────

const ALLOWED_MIME_TYPES: Record<string, string> = {
  'application/pdf':                                                              'application/pdf',
  'text/plain':                                                                   'text/plain',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document':      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword':                                                            'application/msword',
  'image/png':                                                                    'image/png',
  'image/jpeg':                                                                   'image/jpeg',
  'application/zip':                                                              'application/zip',
};

const ALLOWED_EXTENSIONS: Record<string, string> = {
  pdf:  'application/pdf',
  txt:  'text/plain',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  doc:  'application/msword',
  png:  'image/png',
  jpg:  'image/jpeg',
  jpeg: 'image/jpeg',
  zip:  'application/zip',
};

const MAX_FILE_BYTES = 20 * 1024 * 1024; // 20 MB

/**
 * Normalize file MIME: use the browser-reported type if it's in the allowlist,
 * otherwise fall back to extension-based lookup, otherwise return null.
 */
function normalizeMime(file: File): string | null {
  if (file.type && ALLOWED_MIME_TYPES[file.type]) return ALLOWED_MIME_TYPES[file.type];
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  return ALLOWED_EXTENSIONS[ext] ?? null;
}

/**
 * Preflight validation for a selected file.
 * Returns null if OK, or an error string if not.
 */
function preflightFile(file: File): string | null {
  if (file.size > MAX_FILE_BYTES) {
    return `File too large: ${(file.size / 1024 / 1024).toFixed(1)} MB (max 20 MB).`;
  }
  if (!normalizeMime(file)) {
    return `Unsupported file type. Allowed: PDF, TXT, DOCX/DOC, PNG, JPEG, ZIP.`;
  }
  return null;
}

// ── Types ──────────────────────────────────────────────────────────────────────

interface EvidenceLink {
  id: string | number;
  controlId: string;
  mappingType: string;
  confidence: number;
  proposedBy: string;
  state: 'accepted' | 'suggested' | 'rejected';
  rationale: string | null;
  reviewedAt: string | null;
}

interface EvidenceArtifact {
  id: string | number;
  projectId: string | number | null;
  sourceType: string;
  sourceRecordId: string | null;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  description: string | null;
  collectedAt: string;
  createdAt: string;
  receipt: { id: string | null; tag: string | null; prevTag: string | null; ts: string | null } | null;
  otcomplyDelivery?: OTComplyDelivery | null;
  links: EvidenceLink[];
}

interface OTComplyDelivery {
  recordId: string;
  bundleId: string | null;
  status: string;
  localSha256: string;
  uploadedAt: string;
  generatedDocumentation: { kind: string; status: string; documentId: string | null } | null;
}

interface OTComplyStatus {
  projectId: number;
  projectBound: boolean;
  clientId?: string | null;
  configured: boolean;
  error: string | null;
}

interface OTComplyBinding {
  projectId: number;
  configured: boolean;
  clientId: string | null;
}

function otcomplyFailure(status: number, code?: string): string {
  if (status === 401) return 'Sign in to check or send an OTComply handoff.';
  if (status === 403) return 'Admin access is required for the OTComply handoff.';
  const messages: Record<string, string> = {
    otcomply_not_configured: 'OTComply server API key is missing.',
    otcomply_client_not_configured: 'This project has no OTComply client ID. An admin must bind its destination below.',
    project_binding_required: 'This artifact’s project has no OTComply destination. Bind that project before sending.',
    delivery_destination_mismatch: 'Delivery destination mismatch (409). Do not retry until an admin investigates the existing receipt and project binding.',
    legacy_delivery_requires_reconciliation: 'Historical OTComply receipt has no trustworthy destination client (409). An admin must reconcile the receipt out of band before retrying; do not auto-map it to this project.',
    expected_client_id_mismatch: 'Project destination changed (409). Refresh the binding and confirm the new client ID before retrying.',
    otcomply_client_mismatch: 'Project destination changed (409). Refresh the binding and confirm the new client ID before retrying.',
    binding_locked_after_delivery: 'Project binding is locked (409). A provider handoff may have started even if its response failed. An admin must investigate before changing this destination.',
    project_not_found: 'Project not found. Refresh the project list.',
    invalid_client_id: 'Use 1–128 letters, numbers, underscores or hyphens; start with a letter or number.',
    otcomply_endpoint_not_allowed: 'The configured OTComply endpoint is not allowed.',
    stored_file_required: 'This artifact has no stored file to hand off.',
    invalid_or_unlinked_control_ids: 'The accepted control mappings are no longer valid. Refresh the ledger.',
  };
  return (code && messages[code]) ||
    (status === 409 ? 'Project destination conflict (409). Refresh the binding and confirm the client ID before retrying.' :
      `OTComply handoff unavailable (HTTP ${status}). Please retry.`);
}

async function readOTComplyResponse<T>(response: Response): Promise<T> {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(otcomplyFailure(response.status, body.error));
  return body as T;
}

function OTComplyBindingEditor({ projectId, projectName, binding, loading, error, saving, onSave }: {
  projectId: string;
  projectName: string;
  binding?: OTComplyBinding;
  loading: boolean;
  error: string | null;
  saving: boolean;
  onSave: (clientId: string) => Promise<void>;
}) {
  const [clientId, setClientId] = useState(binding?.clientId ?? '');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const valid = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(clientId.trim());
  return (
    <div className="mt-3 rounded-lg border border-cyan-500/20 bg-background/40 p-3" data-testid="otcomply-binding-editor">
      <div className="text-[10px] font-bold uppercase tracking-widest text-cyan-300">Admin · project destination binding</div>
      <p className="mt-1 text-[11px] text-foreground">{projectName} <span className="font-mono text-muted-foreground">#{projectId}</span></p>
      {loading ? <p className="mt-2 animate-pulse text-[10px] text-muted-foreground">Loading saved destination…</p> : error ? (
        <p role="alert" className="mt-2 text-[10px] text-red-300">{error}</p>
      ) : (
        <>
          <p className="mt-1 text-[10px] text-muted-foreground">Saved destination: <span className="font-mono text-cyan-200" data-testid="text-otcomply-destination">{binding?.clientId ?? 'Not bound'}</span></p>
          <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={async e => {
            e.preventDefault();
            setSaveError(null); setSaved(false);
            try { await onSave(clientId.trim()); setSaved(true); }
            catch (cause) { setSaveError(cause instanceof Error ? cause.message : 'Could not save binding.'); }
          }}>
            <label className="min-w-[180px] flex-1 text-[10px] text-muted-foreground">
              OTComply client ID for this project
              <input
                data-testid="input-otcomply-client-id"
                aria-label="OTComply client ID for selected project"
                autoComplete="off"
                value={clientId}
                onChange={e => { setClientId(e.target.value); setSaved(false); }}
                className="mt-1 w-full rounded-md border border-border/70 bg-background px-3 py-2 font-mono text-xs text-foreground focus:border-cyan-500 focus:outline-none"
                maxLength={128}
              />
            </label>
            <button type="submit" data-testid="button-save-otcomply-binding" disabled={!valid || saving || clientId.trim() === binding?.clientId}
              className="rounded-md border border-cyan-500/40 bg-cyan-500/10 px-3 py-2 text-[10px] font-semibold text-cyan-200 hover:bg-cyan-500/20 disabled:cursor-not-allowed disabled:opacity-40">
              {saving ? 'Saving…' : 'Save project binding'}
            </button>
          </form>
          {saveError && <p role="alert" data-testid="error-otcomply-binding" className="mt-2 text-[10px] text-red-300">{saveError}</p>}
          {saved && <p role="status" className="mt-2 text-[10px] text-emerald-300">Binding saved on server. Review the destination before any handoff.</p>}
          <p className="mt-2 text-[10px] text-muted-foreground">Only a client ID is entered here. Provider credentials remain server-side. Once a provider handoff starts, the project may be locked against remapping even if the provider response fails.</p>
        </>
      )}
    </div>
  );
}

function OTComplyHandoff({ artifact, ready, projectId, clientId, blockedReason }: {
  artifact: EvidenceArtifact;
  ready: boolean;
  projectId: string;
  clientId: string | null;
  blockedReason: string | null;
}) {
  const qc = useQueryClient();
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reused, setReused] = useState<boolean | null>(null);
  const [localDelivery, setLocalDelivery] = useState<OTComplyDelivery | null>(null);
  const [confirming, setConfirming] = useState(false);
  const acceptedControls = [...new Set(artifact.links.filter(link => link.state === 'accepted').map(link => link.controlId))];
  const fileBacked = Boolean(artifact.filename && artifact.sizeBytes > 0 && artifact.sha256 && ['upload', 'manual'].includes(artifact.sourceType));
  const eligible = fileBacked && acceptedControls.length > 0;
  const delivery = localDelivery ?? artifact.otcomplyDelivery;

  async function send() {
    if (!ready || !eligible || sending || !confirming || !projectId || !clientId ||
      String(artifact.projectId) !== projectId) return;
    setSending(true);
    setError(null);
    setReused(null);
    setConfirming(false);
    try {
      // Revalidate the destination immediately before the outbound action.
      // The server remains authoritative even if the binding changes after this check.
      const [latestBinding, latestStatus] = await Promise.all([
        fetch(`${getApiBase()}/api/cmmc-hub/evidence/projects/${encodeURIComponent(projectId)}/otcomply-binding`, {
          headers: apiHeaders(), credentials: 'include', cache: 'no-store',
        }).then(readOTComplyResponse<OTComplyBinding>),
        fetch(`${getApiBase()}/api/cmmc-hub/evidence/otcomply/status?projectId=${encodeURIComponent(projectId)}`, {
          headers: apiHeaders(), credentials: 'include', cache: 'no-store',
        }).then(readOTComplyResponse<OTComplyStatus>),
      ]);
      if (!latestBinding.configured || !latestStatus.projectBound || !latestStatus.configured ||
        String(latestBinding.projectId) !== projectId || String(latestStatus.projectId) !== projectId ||
        latestBinding.clientId !== clientId ||
        (latestStatus.clientId !== undefined && latestStatus.clientId !== clientId)) {
        throw new Error('Project destination changed or is no longer ready. Refresh and review the binding before sending.');
      }
      const response = await fetch(`${getApiBase()}/api/cmmc-hub/evidence/artifacts/${encodeURIComponent(String(artifact.id))}/otcomply-upload`, {
        method: 'POST',
        headers: apiHeaders(),
        credentials: 'include',
        // expectedClientId is a server-checked precondition, never a destination selector.
        // The server resolves its own durable project binding atomically before sending.
        body: JSON.stringify({ controlIds: acceptedControls, expectedClientId: clientId }),
      });
      const result = await readOTComplyResponse<{ ok: boolean; delivery?: OTComplyDelivery; reused?: boolean }>(response);
      if (result.ok !== true || !result.delivery) throw new Error('OTComply returned an incomplete receipt. Refresh the ledger before retrying.');
      setLocalDelivery(result.delivery);
      setReused(result.reused === true);
      // Read the server-persisted receipt rather than claiming a local success is durable.
      await qc.invalidateQueries({ queryKey: ['evidence-artifacts'] });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'OTComply handoff failed. Please retry.');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="mt-3 rounded-lg border border-cyan-500/20 bg-cyan-950/20 px-3 py-3" data-testid={`otcomply-handoff-${artifact.id}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[11px] font-semibold text-cyan-200">
          <ShieldCheck className="h-3.5 w-3.5" /> Admin-only OTComply handoff
        </div>
        <button
          type="button"
          onClick={() => { setError(null); setConfirming(true); }}
          disabled={!ready || !eligible || sending}
          aria-busy={sending}
          data-testid={`button-otcomply-send-${artifact.id}`}
          className="rounded-md border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-[10px] font-semibold text-cyan-200 hover:bg-cyan-500/20 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {sending ? 'Sending to OTComply…' : delivery ? 'Review resend' : 'Review handoff'}
        </button>
      </div>
      <p className="mt-1 text-[10px] text-muted-foreground">Admin authorization is required for outbound evidence transfer to this project’s bound OTComply client.</p>
      {blockedReason && <p className="mt-2 text-[10px] text-amber-300">{blockedReason}</p>}
      {!eligible && (
        <p className="mt-2 text-[10px] text-muted-foreground">
          {!fileBacked ? 'A stored, uploaded file is required.' : 'Accept at least one control mapping before sending.'}
        </p>
      )}
      {confirming && ready && clientId && (
        <div className="mt-3 rounded-md border border-amber-500/40 bg-amber-500/5 p-3 text-[11px]" data-testid={`confirm-otcomply-${artifact.id}`}>
          <p className="font-semibold text-amber-200">Confirm outbound evidence handoff</p>
          <p className="mt-1 text-muted-foreground">Artifact <span className="text-foreground">{artifact.filename}</span> from project <span className="font-mono text-foreground">#{projectId}</span> will be sent by the server to OTComply client <span className="font-mono font-bold text-cyan-200" data-testid={`text-send-destination-${artifact.id}`}>{clientId}</span>.</p>
          <p className="mt-1 text-muted-foreground">Accepted controls: {acceptedControls.join(', ')}. This does not establish compliance.</p>
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={send} disabled={sending} data-testid={`button-confirm-otcomply-${artifact.id}`}
              className="rounded border border-amber-500/50 bg-amber-500/15 px-3 py-1.5 font-semibold text-amber-200 disabled:opacity-40">Confirm and send</button>
            <button type="button" onClick={() => setConfirming(false)} data-testid={`button-cancel-otcomply-${artifact.id}`}
              className="rounded border border-border px-3 py-1.5 text-muted-foreground">Cancel</button>
          </div>
        </div>
      )}
      {delivery && (
        <div className="mt-2 border-t border-cyan-500/20 pt-2 text-[10px] text-cyan-100/80" data-testid={`status-otcomply-delivery-${artifact.id}`}>
          <span className="font-semibold text-cyan-200">Provider receipt · {delivery.status}</span>
          <span className="ml-2 font-mono">Record {delivery.recordId}</span>
          {delivery.bundleId && <span className="ml-2 font-mono">Bundle {delivery.bundleId}</span>}
          {reused === true && <span className="ml-2 text-amber-300">Existing receipt reused</span>}
          <div className="mt-1 text-muted-foreground">Sent {new Date(delivery.uploadedAt).toLocaleString()} · Local SHA-256 {delivery.localSha256.slice(0, 12)}…</div>
          {delivery.generatedDocumentation && <div className="mt-1 text-amber-300">Generated documentation: draft; review required.</div>}
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-[10px] text-red-300" data-testid={`error-otcomply-${artifact.id}`}>{error}</p>}
    </div>
  );
}

interface OTComplyReadObservation {
  schemaVersion: 'otcomply-read-observation/v1';
  projectId: number;
  clientId: string;
  actorEmail: string;
  observedAt: string;
  health: { httpStatus: number | null; state: 'reachable' | 'unavailable' };
  clientDocuments: {
    httpStatus: number | null;
    access: 'authorized' | 'unauthorized' | 'forbidden' | 'unknown';
  };
  openapi: { httpStatus: number | null; featureSchema: 'unknown' };
  observationDigest: string;
  digestMeaning: 'canonical metadata checksum; not a signature';
  boundary: {
    evidenceTransfer: 'not_requested';
    providerReceipt: 'not_observed';
    providerReview: 'unknown';
    approval: 'unknown';
  };
}

async function readOTComplyObservationResponse(response: Response): Promise<any> {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401) throw new Error('Sign in to run or view the OTComply read-only observation.');
    if (response.status === 403) throw new Error('Admin access is required for this OTComply observation.');
    if (body.error === 'project_binding_required') throw new Error('This project has no saved OTComply client binding.');
    if (body.error === 'project_binding_changed') throw new Error('The project destination changed during the check. Refresh and review its binding.');
    if (body.error === 'client_id_not_accepted') throw new Error('The server selects the destination from the project binding.');
    throw new Error(`OTComply observation unavailable (HTTP ${response.status}).`);
  }
  return body;
}

function OTComplyReadObservationCard({ projectId, clientId }: { projectId: string; clientId: string }) {
  const qc = useQueryClient();
  const scope = useSessionScope();
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);
  const queryKey = ['otcomply-read-observation', projectId, clientId, scope];
  const observationQuery = useQuery<OTComplyReadObservation | null>({
    queryKey,
    enabled: Boolean(projectId && clientId),
    queryFn: async () => {
      const response = await fetch(
        `${getApiBase()}/api/cmmc-hub/evidence/otcomply/read-observation?projectId=${encodeURIComponent(projectId)}`,
        { headers: apiHeaders(), credentials: 'include', cache: 'no-store' },
      );
      const body = await readOTComplyObservationResponse(response);
      if (String(body.projectId) !== projectId || body.clientId !== clientId) {
        throw new Error('Saved observation scope does not match the current project binding.');
      }
      return body.observation ?? null;
    },
    retry: false,
    staleTime: 0,
    refetchOnMount: 'always',
  });

  async function checkReadOnly() {
    if (!projectId || !clientId || checking) return;
    setChecking(true);
    setCheckError(null);
    try {
      const bindingResponse = await fetch(
        `${getApiBase()}/api/cmmc-hub/evidence/projects/${encodeURIComponent(projectId)}/otcomply-binding`,
        { headers: apiHeaders(), credentials: 'include', cache: 'no-store' },
      );
      const latestBinding = await readOTComplyObservationResponse(bindingResponse);
      if (
        String(latestBinding.projectId) !== projectId
        || latestBinding.configured !== true
        || latestBinding.clientId !== clientId
      ) {
        throw new Error('The saved project destination changed. Refresh and review its binding before checking.');
      }
      const response = await fetch(
        `${getApiBase()}/api/cmmc-hub/evidence/otcomply/read-observation/check`,
        {
          method: 'POST',
          headers: apiHeaders(),
          credentials: 'include',
          cache: 'no-store',
          body: JSON.stringify({ projectId: Number(projectId) }),
        },
      );
      const body = await readOTComplyObservationResponse(response);
      if (String(body.projectId) !== projectId || body.clientId !== clientId || !body.observation) {
        throw new Error('Server response did not match the current project binding. Refresh before retrying.');
      }
      qc.setQueryData(queryKey, body.observation as OTComplyReadObservation);
      setCheckError(null);
    } catch (cause) {
      setCheckError(cause instanceof Error ? cause.message : 'OTComply read-only observation failed.');
    } finally {
      setChecking(false);
    }
  }

  const observation = observationQuery.data;
  const accessLabel = observation?.clientDocuments.access === 'authorized' ? 'Read authorized' :
    observation?.clientDocuments.access === 'unauthorized' ? 'Not connected · HTTP 401' :
    observation?.clientDocuments.access === 'forbidden' ? 'Forbidden · HTTP 403' :
    'Access unknown';

  return (
    <section className="mt-3 rounded-lg border border-sky-500/25 bg-sky-950/15 p-3" data-testid="otcomply-read-observation">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-widest text-sky-200">Admin · live read-only observation</div>
          <p className="mt-1 text-[10px] text-muted-foreground">
            Project <span className="font-mono text-sky-100">#{projectId}</span> · bound client <span className="font-mono text-sky-100">{clientId}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={checkReadOnly}
          disabled={checking || observationQuery.isFetching}
          aria-busy={checking}
          data-testid="button-otcomply-readonly-check"
          className="rounded-md border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 text-[10px] font-semibold text-sky-100 hover:bg-sky-500/20 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {checking ? 'Checking read-only endpoints…' : 'Check read-only status'}
        </button>
      </div>
      {observationQuery.isFetching && !observation && (
        <p className="mt-2 text-[10px] text-muted-foreground">Loading the last saved observation; no provider request is made.</p>
      )}
      {observationQuery.isError && (
        <p role="alert" className="mt-2 text-[10px] text-amber-300">{observationQuery.error.message}</p>
      )}
      {observation && (
        <div className="mt-2 grid gap-1 border-t border-sky-500/15 pt-2 text-[10px] sm:grid-cols-2" data-testid="status-otcomply-read-observation">
          <p><span className="text-muted-foreground">Last checked:</span> {new Date(observation.observedAt).toLocaleString()}</p>
          <p><span className="text-muted-foreground">Health:</span> {observation.health.state === 'reachable' ? 'Reachable' : 'Unavailable'}
            {observation.health.httpStatus !== null && ` · HTTP ${observation.health.httpStatus}`}
          </p>
          <p><span className="text-muted-foreground">Bound-client documents:</span> {accessLabel}
            {observation.clientDocuments.httpStatus !== null && observation.clientDocuments.access === 'unknown' && ` · HTTP ${observation.clientDocuments.httpStatus}`}
          </p>
          <p><span className="text-muted-foreground">Feature schema:</span> Unknown
            {observation.openapi.httpStatus !== null && ` · OpenAPI endpoint HTTP ${observation.openapi.httpStatus}`}
          </p>
          <p className="sm:col-span-2 text-muted-foreground">
            No outbound evidence transfer or provider receipt was observed. Provider review and approval remain unknown; this observation cannot change CMMC status.
          </p>
        </div>
      )}
      {!observation && !observationQuery.isFetching && !observationQuery.isError && (
        <p className="mt-2 text-[10px] text-muted-foreground">No saved check for this exact project/client binding. Checking runs fixed external GET requests only.</p>
      )}
      {checkError && <p role="alert" className="mt-2 text-[10px] text-red-300" data-testid="error-otcomply-readonly">{checkError}</p>}
      <p className="mt-2 text-[10px] text-muted-foreground">
        This check does not send evidence, establish a receipt, approve provider records, or promote evidence into a control determination.
      </p>
    </section>
  );
}

interface EvidenceSummary {
  total: number;
  accepted: number;
  suggested: number;
  stale: number;
}

interface Project {
  id: string | number;
  name: string;
}

// ── Summary type exported for parent use ──────────────────────────────────────

/**
 * Safe artifact item — stripped-down record suitable for embedding in DOCX exports.
 * Does NOT contain raw binary data or any credential material.
 */
export interface ArtifactDocItem {
  filename: string;
  sourceType: string;
  sha256: string;
  collectedAt: string;
  description: string | null;
  state: 'accepted' | 'suggested';
}

/**
 * Per-control evidence summary used both for UI display and DOCX generation.
 * `items` carries the full safe artifact detail needed by the Word builder.
 */
export interface ControlEvidenceSummary {
  accepted: number;
  suggested: number;
  /** ISO date of most recent accepted/suggested artifact, or null */
  latestDate: string | null;
  /** Source types of accepted/suggested artifacts (e.g. "upload", "api") */
  sourceTypes: string[];
  /** Safe artifact items for DOCX evidence sections */
  items: ArtifactDocItem[];
}

// ── Sub-components ─────────────────────────────────────────────────────────────

function SourceBadge({ sourceType }: { sourceType: string }) {
  const map: Record<string, { label: string; cls: string }> = {
    upload:    { label: 'Upload',    cls: 'border-blue-500 bg-blue-500/20 text-blue-400'    },
    manual:    { label: 'Customer Upload', cls: 'border-blue-500 bg-blue-500/20 text-blue-400' },
    project:   { label: 'Project',   cls: 'border-sky-500 bg-sky-500/20 text-sky-400' },
    otcomply:  { label: 'OTComply',  cls: 'border-cyan-500 bg-cyan-500/20 text-cyan-400' },
    api:       { label: 'API',       cls: 'border-violet-500 bg-violet-500/20 text-violet-400' },
    scan:      { label: 'Scan',      cls: 'border-cyan-500 bg-cyan-500/20 text-cyan-400'    },
    generated: { label: 'Generated', cls: 'border-emerald-500 bg-emerald-500/20 text-emerald-400' },
  };
  const m = map[sourceType] ?? { label: sourceType, cls: 'border-zinc-500 bg-zinc-500/20 text-zinc-400' };
  return (
    <Badge variant="outline" className={`text-[9px] px-1.5 py-0 font-bold ${m.cls}`} data-testid="source-badge">
      {m.label}
    </Badge>
  );
}

function ReviewStateBadge({ state }: { state: EvidenceLink['state'] }) {
  if (state === 'accepted') return (
    <Badge variant="outline" className="text-[9px] px-1.5 py-0 border-emerald-500 bg-emerald-500 text-white font-bold gap-1 shadow-sm" data-testid="review-badge-accepted">
      <CheckCircle2 className="w-2.5 h-2.5" /> Accepted
    </Badge>
  );
  if (state === 'rejected') return (
    <Badge variant="outline" className="text-[9px] px-1.5 py-0 border-red-500 bg-red-500 text-white font-bold gap-1 shadow-sm" data-testid="review-badge-rejected">
      <XCircle className="w-2.5 h-2.5" /> Rejected
    </Badge>
  );
  return (
    <Badge variant="outline" className="text-[9px] px-1.5 py-0 border-amber-500 bg-amber-500 text-white font-bold gap-1 shadow-sm" data-testid="review-badge-suggested">
      <AlertCircle className="w-2.5 h-2.5" /> Needs Review
    </Badge>
  );
}

function freshness(isoDate: string): { label: string; stale: boolean } {
  const age = Date.now() - new Date(isoDate).getTime();
  const days = Math.floor(age / 86_400_000);
  if (days < 1) return { label: 'Today', stale: false };
  if (days < 7) return { label: `${days}d ago`, stale: false };
  if (days < 90) return { label: `${days}d ago`, stale: false };
  return { label: `${days}d ago`, stale: true };
}

// ── Main component ─────────────────────────────────────────────────────────────

interface EvidenceCollectionCardProps {
  /** When set, filter artifacts by this control in the recent list */
  filterControlId?: string;
  /** Callback fired whenever artifacts are refreshed with latest summaries */
  onSummariesChange?: (summaries: Map<string, ControlEvidenceSummary>) => void;
}

export function EvidenceCollectionCard(props: EvidenceCollectionCardProps) {
  const scope = useSessionScope();
  if (scope === 'anonymous') return <section className="rounded-lg border border-border p-4 text-sm">Sign in to collect and review evidence for your authorized projects.</section>;
  return <UserEvidenceCollectionCard key={scope} {...props} />;
}

function UserEvidenceCollectionCard({
  filterControlId,
  onSummariesChange,
}: EvidenceCollectionCardProps) {
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);

  // ── Form state ────────────────────────────────────────────────────────────
  const [selectedFile, setSelectedFile]         = useState<File | null>(null);
  const [normalizedMime, setNormalizedMime]      = useState<string | null>(null);
  const [description, setDescription]           = useState('');
  const scope = useSessionScope();
  const [controlSearch, setControlSearch]       = useState('');
  const [selectedControls, setSelectedControls] = useState<string[]>([]);
  const [uploadProgress, setUploadProgress]     = useState<number | null>(null);
  const [uploading, setUploading]               = useState(false);
  const [successMsg, setSuccessMsg]             = useState<string | null>(null);
  const [errorMsg, setErrorMsg]                 = useState<string | null>(null);
  const [downloadErrors, setDownloadErrors]     = useState<Map<string | number, string>>(new Map());
  const [bindingSaving, setBindingSaving] = useState(false);
  const [collectingHost, setCollectingHost] = useState(false);
  const [draftingInventory, setDraftingInventory] = useState(false);

  async function collectHostEvidence() {
    if (!selectedProject) { setErrorMsg('Select an authorized project before collecting evidence.'); return; }
    setCollectingHost(true); setErrorMsg(null); setSuccessMsg(null);
    try {
      const response = await fetch(`${getApiBase()}/api/cmmc-hub/evidence/collect-host`, {
        method: 'POST', headers: { ...apiHeaders(), 'Content-Type': 'application/json' },
        credentials: 'include', body: JSON.stringify({ projectId: Number(selectedProject) }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? `Host collection failed (${response.status}).`);
      if (!Array.isArray(result.artifacts) || !result.runId) throw new Error('Collector did not confirm retained evidence.');
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['evidence-artifacts'] }),
        qc.invalidateQueries({ queryKey: ['cybersecurity-sources'] }),
        qc.invalidateQueries({ queryKey: ['otcomply-posture'] }),
      ]);
      if (currentProject.current !== selectedProject) return;
      setSuccessMsg(`${result.artifacts.length} API-host observations retained for project ${selectedProject} for review. This does not collect from a remote Mac/Pi or satisfy controls.`);
    } catch (error) {
      if (currentProject.current === selectedProject) setErrorMsg(error instanceof Error ? error.message : 'Host collection failed; retention is not confirmed.');
    } finally { setCollectingHost(false); }
  }

  async function downloadInventoryDraft() {
    if (!selectedProject) { setErrorMsg('Select an authorized project before generating documentation.'); return; }
    setDraftingInventory(true); setErrorMsg(null); setSuccessMsg(null);
    try {
      // Fetch the whole selected project, independent of the current control filter.
      const response = await fetch(`${getApiBase()}/api/cmmc-hub/evidence/artifacts?projectId=${encodeURIComponent(selectedProject)}`, {
        headers: apiHeaders(), credentials: 'include',
      });
      if (!response.ok) throw new Error(`Evidence source unavailable (${response.status}); no document was generated.`);
      const result = await response.json();
      if (!Array.isArray(result.artifacts)) throw new Error('Invalid evidence inventory; no document was generated.');
      if (currentProject.current !== selectedProject) return;
      const draft = cmmcInventoryDraft(selectedProject, selectedProjectName, result.artifacts, new Date().toISOString());
      const url = URL.createObjectURL(new Blob([draft], { type: 'text/markdown;charset=utf-8' }));
      const anchor = document.createElement('a');
      anchor.href = url; anchor.download = `cmmc-evidence-inventory-${selectedProject}.md`; anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 0);
      setSuccessMsg('Evidence inventory draft generated from current retained records. This is not an SSP, assessment or verified mitigation report.');
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Evidence documentation failed.');
    } finally { setDraftingInventory(false); }
  }

  // ── Projects ─────────────────────────────────────────────────────────────
  const { data: projectsData, isError: projectsUnavailable } = useQuery<{ projects: Project[] } | Project[]>({
    queryKey: ['projects', scope],
    enabled: scope !== 'anonymous',
    queryFn: async () => {
      const r = await fetch(`${getApiBase()}/api/projects`, {
        headers: apiHeaders(),
        credentials: 'include',
      });
      if (!r.ok) throw new Error(`Project source unavailable (${r.status}).`);
      return r.json();
    },
    retry: false,
    staleTime: 30_000,
    refetchInterval: 30_000,
  });
  const projects = Array.isArray(projectsData) ? projectsData : projectsData?.projects ?? [];

  const projectSelection = useEvidenceProjectScope(projectsUnavailable ? undefined : projects.map(p => ({ id: Number(p.id) })));
  const selectedProject = projectSelection.projectId === null ? '' : String(projectSelection.projectId);
  const currentProject = useRef(selectedProject);
  currentProject.current = selectedProject;
  useEffect(() => {
    setSelectedFile(null); setNormalizedMime(null); setDescription(''); setSelectedControls([]);
    setSuccessMsg(null); setErrorMsg(null); setDownloadErrors(new Map());
    if (fileRef.current) fileRef.current.value = '';
  }, [selectedProject]);
  const setSelectedProject = (value: string) => projectSelection.select(value ? Number(value) : null);
  const bindingQuery = useQuery<OTComplyBinding>({
    queryKey: ['evidence-otcomply-binding', selectedProject, scope],
    enabled: Boolean(selectedProject),
    queryFn: async () => {
      const response = await fetch(`${getApiBase()}/api/cmmc-hub/evidence/projects/${encodeURIComponent(selectedProject)}/otcomply-binding`, {
        headers: apiHeaders(), credentials: 'include',
      });
      return readOTComplyResponse<OTComplyBinding>(response);
    },
    retry: false,
    staleTime: 0,
    refetchOnMount: 'always',
  });

  const otcomplyQuery = useQuery<OTComplyStatus>({
    queryKey: ['evidence-otcomply-status', selectedProject, scope],
    enabled: Boolean(selectedProject),
    queryFn: async () => {
      const r = await fetch(`${getApiBase()}/api/cmmc-hub/evidence/otcomply/status?projectId=${encodeURIComponent(selectedProject)}`, {
        headers: apiHeaders(), credentials: 'include',
      });
      return readOTComplyResponse<OTComplyStatus>(r);
    },
    retry: false,
    staleTime: 0,
    refetchOnMount: 'always',
  });
  const selectedProjectName = projects.find(project => String(project.id) === selectedProject)?.name ?? 'Selected project';
  const binding = bindingQuery.data && String(bindingQuery.data.projectId) === selectedProject ? bindingQuery.data : undefined;
  const status = otcomplyQuery.data && String(otcomplyQuery.data.projectId) === selectedProject ? otcomplyQuery.data : undefined;
  const destination = binding?.configured ? binding.clientId : null;
  const ready = Boolean(selectedProject && !bindingSaving && !bindingQuery.isFetching && !otcomplyQuery.isFetching &&
    !bindingQuery.isError && !otcomplyQuery.isError && destination &&
    status?.projectBound && status.configured &&
    (status.clientId === undefined || status.clientId === destination));
  const readinessMessage = !selectedProject ? 'Select a project to bind a destination and enable handoff.' :
    bindingQuery.isFetching || otcomplyQuery.isFetching ? 'Checking this project’s saved destination and server readiness…' :
    bindingQuery.isError ? bindingQuery.error.message :
    otcomplyQuery.isError ? otcomplyQuery.error.message :
    !binding?.configured || !destination || !status?.projectBound ? 'No OTComply destination is bound to this project. An admin can save its client ID below.' :
    !status.configured ? otcomplyFailure(503, status.error ?? undefined) :
    status.clientId !== undefined && status.clientId !== destination ? 'Destination mismatch. Refresh and investigate before sending.' :
    'Server configured to attempt handoff; provider connectivity is not verified.';

  async function saveBinding(clientId: string) {
    if (!selectedProject) throw new Error('Select a project first.');
    const projectId = selectedProject;
    setBindingSaving(true);
    try {
      const response = await fetch(`${getApiBase()}/api/cmmc-hub/evidence/projects/${encodeURIComponent(projectId)}/otcomply-binding`, {
        method: 'PUT', headers: apiHeaders(), credentials: 'include', body: JSON.stringify({ clientId }),
      });
      const saved = await readOTComplyResponse<OTComplyBinding>(response);
      if (String(saved.projectId) !== projectId || saved.clientId !== clientId || !saved.configured) {
        throw new Error('Server did not confirm this project binding. Refresh before sending.');
      }
      qc.setQueryData(['evidence-otcomply-binding', projectId, scope], saved);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['evidence-otcomply-binding', projectId] }),
        qc.invalidateQueries({ queryKey: ['evidence-otcomply-status', projectId] }),
      ]);
    } finally {
      setBindingSaving(false);
    }
  }

  // ── Artifacts ─────────────────────────────────────────────────────────────
  const artifactsQuery = useQuery<{ artifacts: EvidenceArtifact[]; summary: EvidenceSummary }>({
    queryKey: ['evidence-artifacts', filterControlId, selectedProject, scope],
    enabled: scope !== 'anonymous',
    queryFn: async () => {
      const params = new URLSearchParams();
      if (filterControlId) params.set('controlId', filterControlId);
      if (selectedProject) params.set('projectId', selectedProject);
      const r = await fetch(
        `${getApiBase()}/api/cmmc-hub/evidence/artifacts?${params}`,
        { headers: apiHeaders(), credentials: 'include' },
      );
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data = await r.json();
      // Compute per-control summaries and report to parent
      if (onSummariesChange) {
        const map = new Map<string, ControlEvidenceSummary>();
        for (const artifact of (data.artifacts ?? []) as EvidenceArtifact[]) {
          for (const link of artifact.links) {
            if (link.state === 'rejected') continue;
            const existing: ControlEvidenceSummary = map.get(link.controlId) ?? {
              accepted: 0, suggested: 0, latestDate: null, sourceTypes: [], items: [],
            };
            if (link.state === 'accepted') existing.accepted++;
            else existing.suggested++;
            const d = artifact.collectedAt;
            if (!existing.latestDate || d > existing.latestDate) existing.latestDate = d;
            if (!existing.sourceTypes.includes(artifact.sourceType)) {
              existing.sourceTypes.push(artifact.sourceType);
            }
            // Only include the artifact item once per artifact (not once per link)
            const alreadyAdded = existing.items.some(
              it => it.sha256 === artifact.sha256 && it.filename === artifact.filename,
            );
            if (!alreadyAdded) {
              existing.items.push({
                filename:    artifact.filename,
                sourceType:  artifact.sourceType,
                sha256:      artifact.sha256 || '—',
                collectedAt: artifact.collectedAt,
                description: artifact.description,
                state:       link.state,
              });
            }
            map.set(link.controlId, existing);
          }
        }
        onSummariesChange(map);
      }
      return data;
    },
    retry: false,
    staleTime: 30_000,
  });

  const artifacts = artifactsQuery.data?.artifacts ?? [];
  const summary   = artifactsQuery.data?.summary;

  // ── Control search / selection ────────────────────────────────────────────
  const filteredControls = CMMC_L2_PRACTICES.filter(p => {
    const q = controlSearch.toLowerCase();
    return (
      p.id.toLowerCase().includes(q) ||
      p.requirement.toLowerCase().includes(q) ||
      p.domain.toLowerCase().includes(q)
    );
  }).slice(0, 30);

  function toggleControl(id: string) {
    setSelectedControls(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id],
    );
  }

  // ── File selection with preflight ─────────────────────────────────────────
  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0] ?? null;
    if (!f) { setSelectedFile(null); setNormalizedMime(null); return; }
    const problem = preflightFile(f);
    if (problem) {
      setErrorMsg(problem);
      setSelectedFile(null);
      setNormalizedMime(null);
      if (fileRef.current) fileRef.current.value = '';
      return;
    }
    const mime = normalizeMime(f)!;
    setNormalizedMime(mime);
    setSelectedFile(f);
    setErrorMsg(null);
  }

  // ── Upload via presigned URL ──────────────────────────────────────────────
  const handleUpload = useCallback(async () => {
    if (!selectedFile || !normalizedMime) { setErrorMsg('Please select a valid file.'); return; }
    if (selectedControls.length === 0) { setErrorMsg('Select at least one control.'); return; }
    setErrorMsg(null);
    setSuccessMsg(null);
    setUploading(true);
    setUploadProgress(0);
    try {
      // 1. Get presigned upload URL — uses normalized MIME consistently
      const urlRes = await fetch(`${getApiBase()}/api/cmmc-hub/evidence/upload-url`, {
        method: 'POST',
        headers: apiHeaders(),
        credentials: 'include',
        body: JSON.stringify({
          name:        selectedFile.name,
          size:        selectedFile.size,
          contentType: normalizedMime,
        }),
      });
      if (!urlRes.ok) throw new Error(`Upload URL request failed (HTTP ${urlRes.status})`);
      const { uploadURL, uploadToken } = await urlRes.json();

      // 2. PUT file to presigned URL with progress
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.upload.addEventListener('progress', e => {
          if (e.lengthComputable) setUploadProgress(Math.round((e.loaded / e.total) * 100));
        });
        xhr.addEventListener('load', () => {
          if (xhr.status >= 200 && xhr.status < 300) resolve();
          else reject(new Error(`Upload failed: HTTP ${xhr.status}`));
        });
        xhr.addEventListener('error', () => reject(new Error('Network error during upload')));
        xhr.open('PUT', uploadURL);
        xhr.setRequestHeader('Content-Type', normalizedMime);
        xhr.send(selectedFile);
      });

      setUploadProgress(100);

      // 3. Register artifact — uses same normalized MIME
      const regRes = await fetch(`${getApiBase()}/api/cmmc-hub/evidence/artifacts`, {
        method: 'POST',
        headers: apiHeaders(),
        credentials: 'include',
        body: JSON.stringify({
          uploadToken,
          name:        selectedFile.name,
          size:        selectedFile.size,
          contentType: normalizedMime,
          description: description.trim() || undefined,
          projectId:   selectedProject || undefined,
          controlIds:  selectedControls,
        }),
      });
      if (!regRes.ok) throw new Error(`Artifact registration failed (HTTP ${regRes.status})`);
      void qc.invalidateQueries({ queryKey: ['cybersecurity-sources'] });
      void qc.invalidateQueries({ queryKey: ['otcomply-posture'] });
      void qc.invalidateQueries({ queryKey: ['evidence-artifacts'] });
      if (currentProject.current !== selectedProject) return;

      setSuccessMsg(`"${selectedFile.name}" uploaded and linked to ${selectedControls.length} control(s).`);
      setSelectedFile(null);
      setNormalizedMime(null);
      setDescription('');
      setSelectedControls([]);
      if (fileRef.current) fileRef.current.value = '';
    } catch (err) {
      if (currentProject.current === selectedProject) setErrorMsg(err instanceof Error ? err.message : 'Upload failed. Please try again.');
    } finally {
      setUploading(false);
      setUploadProgress(null);
    }
  }, [selectedFile, normalizedMime, selectedControls, selectedProject, description, qc]);

  // ── Accept / Reject link ──────────────────────────────────────────────────
  async function handleLinkAction(linkId: string | number, state: 'accepted' | 'rejected') {
    try {
      const r = await fetch(
        `${getApiBase()}/api/cmmc-hub/evidence/links/${encodeURIComponent(String(linkId))}`,
        {
          method: 'PATCH',
          headers: apiHeaders(),
          credentials: 'include',
          body: JSON.stringify({ state }),
        },
      );
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      qc.invalidateQueries({ queryKey: ['evidence-artifacts'] });
    } catch (err) {
      setErrorMsg(`Could not ${state} link: ${err instanceof Error ? err.message : 'unknown error'}`);
    }
  }

  // ── Authenticated download (no window.open — cannot send Authorization) ───
  async function handleDownload(artifact: EvidenceArtifact) {
    const artId = String(artifact.id);
    // Clear previous error for this artifact
    setDownloadErrors(prev => { const m = new Map(prev); m.delete(artifact.id); return m; });
    try {
      const r = await fetch(
        `${getApiBase()}/api/cmmc-hub/evidence/artifacts/${encodeURIComponent(artId)}/download`,
        { headers: apiHeaders(), credentials: 'include' },
      );
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const blob = await r.blob();

      // Prefer Content-Disposition filename, fall back to artifact.filename
      let filename = artifact.filename;
      const cd = r.headers.get('Content-Disposition');
      if (cd) {
        const m = cd.match(/filename\*?=(?:UTF-8'')?["']?([^"';\n]+)["']?/i);
        if (m?.[1]) filename = decodeURIComponent(m[1]);
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Download failed';
      setDownloadErrors(prev => { const m = new Map(prev); m.set(artifact.id, msg); return m; });
    }
  }

  return (
    <div className="rounded-xl border border-primary/20 bg-background/50 relative overflow-hidden shadow-lg shadow-black/20">
      <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-primary via-blue-500 to-emerald-500"></div>
      
      {/* ── Header ── */}
      <div className="flex flex-wrap items-center gap-3 px-5 pt-5 pb-3 border-b border-border/50 bg-muted/20">
        <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-primary/10 border border-primary/20">
          <Upload className="h-4 w-4 text-primary" />
        </div>
        <div>
          <h3 className="font-bold text-sm tracking-wide text-foreground">Evidence Collection, Intake &amp; Ledger</h3>
          <p className="text-[10px] text-muted-foreground uppercase tracking-widest mt-0.5">Retained artifacts · Source provenance and review state</p>
        </div>
        {summary && (
          <div className="ml-auto flex items-center gap-3 text-[11px] font-medium bg-background border border-border/50 rounded-md px-3 py-1.5 shadow-sm">
            <span className="text-foreground">{summary.total} artifact{summary.total !== 1 ? 's' : ''}</span>
            <div className="h-3 w-px bg-border"></div>
            <span className="text-emerald-400 flex items-center gap-1"><CheckCircle2 className="h-3 w-3" /> {summary.accepted} accepted</span>
            <div className="h-3 w-px bg-border"></div>
            <span className="text-amber-400 flex items-center gap-1"><AlertCircle className="h-3 w-3" /> {summary.suggested} pending</span>
          </div>
        )}
        <button
          onClick={() => { qc.invalidateQueries({ queryKey: ['evidence-artifacts'] }); qc.invalidateQueries({ queryKey: ['evidence-otcomply-status'] }); qc.invalidateQueries({ queryKey: ['evidence-otcomply-binding'] }); }}
          title="Refresh"
          className="ml-2 p-1.5 rounded-md hover:bg-primary/10 transition-colors text-muted-foreground hover:text-primary border border-transparent hover:border-primary/20"
          aria-label="Refresh evidence list"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${artifactsQuery.isFetching ? 'animate-spin text-primary' : ''}`} />
        </button>
      </div>

      <div className="border-b border-cyan-500/20 bg-cyan-950/20 px-5 py-3" data-testid="status-otcomply-readiness">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-[11px] font-bold text-cyan-200">OTComply · CMMC L2 / Defense</span>
          <span className="text-[10px] text-muted-foreground">
             {readinessMessage}
          </span>
          <a href="https://otcomply.com" target="_blank" rel="noopener noreferrer" className="ml-auto inline-flex items-center gap-1 text-[10px] text-cyan-300 hover:underline">OTComply <ArrowUpRight className="h-3 w-3" /></a>
        </div>
        <p className="mt-1.5 text-[10px] text-muted-foreground">Handoff receipts provide draft documentation and traceability only. They do not prove control implementation or confer CMMC certification.</p>
        {selectedProject && <OTComplyBindingEditor
          key={`${selectedProject}:${binding?.clientId ?? ''}`}
          projectId={selectedProject}
          projectName={selectedProjectName}
          binding={binding}
          loading={bindingQuery.isFetching && !binding}
          error={bindingQuery.isError ? bindingQuery.error.message : null}
          saving={bindingSaving}
          onSave={saveBinding}
        />}
        {selectedProject && destination && binding?.configured && !bindingQuery.isError && (
          <OTComplyReadObservationCard
            key={`otcomply-read-observation:${selectedProject}:${destination}`}
            projectId={selectedProject}
            clientId={destination}
          />
        )}
      </div>

      {/* ── Feedback messages ── */}
      <div className="mx-4 my-3 rounded-lg border border-border p-3 space-y-2">
        <p className="text-xs text-muted-foreground">Select a project below. Automated host collection performs bounded read-only checks on this API host and retains observations as suggested evidence. It does not inspect remote devices.</p>
        {projectsUnavailable && <p role="alert" className="text-xs text-red-300">Project source unavailable. Collection and documentation require a verified project; an unavailable source is not an empty inventory. <button type="button" onClick={() => qc.invalidateQueries({ queryKey: ['projects'] })}>Retry projects</button></p>}
        {!projectsUnavailable && projectsData && projects.length === 0 && (
          <p className="text-xs text-amber-300">No accessible projects were returned. Set up or join an authorized project in your project workspace, then retry here. No evidence can be attributed to an unspecified project. <button type="button" onClick={() => qc.invalidateQueries({ queryKey: ['projects'] })}>Retry projects</button></p>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={collectHostEvidence} disabled={!selectedProject || collectingHost}
            className="rounded border border-border px-3 py-2 text-xs disabled:opacity-50">
            {collectingHost ? 'Collecting API-host evidence…' : 'Collect API-host evidence'}
          </button>
          <button type="button" onClick={downloadInventoryDraft} disabled={!selectedProject || draftingInventory}
            className="rounded border border-border px-3 py-2 text-xs disabled:opacity-50">
            {draftingInventory ? 'Generating draft…' : 'Generate evidence inventory draft'}
          </button>
          <RetainedCmmcInventory key={`${scope}:${selectedProject}`} projectId={selectedProject} />
        </div>
      </div>
      {errorMsg && (
        <div
          role="alert"
          aria-live="assertive"
          className="mx-4 mb-2 flex items-start gap-2 text-sm bg-red-500/10 border border-red-500/30 rounded-lg p-3 text-red-300"
        >
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
          <span>{errorMsg}</span>
          <button
            onClick={() => setErrorMsg(null)}
            className="ml-auto text-red-400 hover:text-red-200"
            aria-label="Dismiss error"
          >
            <XCircle className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      {successMsg && (
        <div
          role="status"
          aria-live="polite"
          className="mx-4 mb-2 flex items-start gap-2 text-sm bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-3 text-emerald-300"
        >
          <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />
          <span>{successMsg}</span>
          <button
            onClick={() => setSuccessMsg(null)}
            className="ml-auto text-emerald-400 hover:text-emerald-200"
            aria-label="Dismiss success"
          >
            <XCircle className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* ── Upload form ── */}
      <div className="px-5 pb-5 pt-4 space-y-4 border-b border-border/50">
        {/* File picker row */}
        <div className="flex gap-3 items-center flex-wrap">
          <label
            htmlFor="ec-file-input"
            className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md border-2 border-dashed border-primary/30 bg-primary/5 text-primary hover:bg-primary/10 hover:border-primary/50 transition-all"
          >
            <FileText className="h-4 w-4" />
            {selectedFile ? selectedFile.name : 'Select Artifact to Upload…'}
          </label>
          <input
            id="ec-file-input"
            ref={fileRef}
            type="file"
            className="sr-only"
            aria-label="Choose evidence file"
            accept=".pdf,.txt,.docx,.doc,.png,.jpg,.jpeg,.zip"
            onChange={handleFileChange}
          />
          {selectedFile && (
            <span className="text-[11px] font-mono text-muted-foreground bg-muted/30 px-2 py-1 rounded">
              {(selectedFile.size / 1024).toFixed(1)} KB · {normalizedMime ?? 'unknown type'}
            </span>
          )}

          {/* Project selector */}
          {projects.length > 0 && (
            <select
              aria-label="Select project"
              value={selectedProject}
              onChange={e => setSelectedProject(e.target.value)}
              className="ml-auto text-xs bg-background border border-border/60 rounded-md px-3 py-2 text-foreground focus:outline-none focus:ring-1 focus:ring-primary/50 focus:border-primary/50 shadow-sm"
            >
              <option value="">No specific project</option>
              {projects.map(p => (
                <option key={String(p.id)} value={String(p.id)}>{p.name}</option>
              ))}
            </select>
          )}
        </div>

        {/* Description */}
        <input
          type="text"
          aria-label="Evidence description"
          placeholder="Evidence description & rationale (required by standard)"
          value={description}
          onChange={e => setDescription(e.target.value)}
          className="w-full text-xs bg-background border border-border/60 rounded-md px-3 py-2 text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-primary/50 focus:border-primary/50 shadow-sm"
        />

        {/* Control selection */}
        <div className="bg-muted/10 border border-border/40 rounded-lg p-3">
          <label className="block text-xs font-semibold text-foreground mb-2">Bind to Practice(s)</label>
          <div className="relative mb-2">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
            <input
              type="text"
              aria-label="Search controls"
              placeholder="Search by ID or description (e.g., 'AC.L2-3.1.1')..."
              value={controlSearch}
              onChange={e => setControlSearch(e.target.value)}
              className="w-full pl-8 pr-3 py-2 text-xs bg-background border border-border/60 rounded-md text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-primary/50 focus:border-primary/50 shadow-sm"
            />
          </div>

          {selectedControls.length > 0 && (
            <div className="flex flex-wrap gap-1 mb-1.5">
              {selectedControls.map(id => (
                <button
                  key={id}
                  onClick={() => toggleControl(id)}
                  className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded border border-primary/40 bg-primary/10 text-primary hover:bg-red-500/10 hover:border-red-500/40 hover:text-red-300 transition-colors"
                  aria-label={`Remove ${id}`}
                >
                  {id} <XCircle className="h-2.5 w-2.5" />
                </button>
              ))}
            </div>
          )}

          {(controlSearch || selectedControls.length === 0) && (
            <div className="max-h-40 overflow-y-auto rounded-md border border-border/60 divide-y divide-border/40 bg-background shadow-inner">
              {filteredControls.length === 0 && (
                <div className="p-3 text-xs text-muted-foreground text-center">No controls match</div>
              )}
              {filteredControls.map(p => {
                const isSelected = selectedControls.includes(p.id);
                return (
                  <button
                    key={p.id}
                    role="checkbox"
                    aria-checked={isSelected}
                    onClick={() => toggleControl(p.id)}
                    className={`w-full text-left flex items-center gap-2 px-3 py-2 text-xs transition-colors ${
                      isSelected
                        ? 'bg-primary/10 text-primary'
                        : 'text-foreground/80 hover:bg-muted/30'
                    }`}
                  >
                    <span className={`h-3.5 w-3.5 rounded-sm border shrink-0 flex items-center justify-center transition-colors ${
                      isSelected ? 'border-primary bg-primary' : 'border-border/80 bg-background'
                    }`}>
                      {isSelected && <Check className="h-2.5 w-2.5 text-primary-foreground" strokeWidth={3} />}
                    </span>
                    <span className="font-mono text-[10px] shrink-0 w-24 text-primary font-semibold">{p.id}</span>
                    <span className="truncate text-[10px] text-muted-foreground">{p.requirement}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Upload progress */}
        {uploadProgress !== null && (
          <div className="space-y-1.5 pt-1">
            <div className="h-2 bg-muted rounded-full overflow-hidden border border-border/50">
              <div
                className="h-full bg-primary transition-all duration-200"
                style={{ width: `${uploadProgress}%` }}
                role="progressbar"
                aria-valuenow={uploadProgress}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Upload progress"
              />
            </div>
            <p className="text-[10px] font-mono text-muted-foreground text-right">{uploadProgress}%</p>
          </div>
        )}

        {/* Upload button */}
        <button
          onClick={handleUpload}
          disabled={uploading || !selectedFile || !normalizedMime || selectedControls.length === 0}
          aria-busy={uploading}
          aria-label="Upload Evidence securely and bind to ledger"
          className="w-full inline-flex justify-center items-center gap-2 px-4 py-2.5 text-sm font-bold rounded-lg border border-primary/40 bg-primary text-primary-foreground hover:bg-primary/90 transition-all shadow-md disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {uploading
            ? <><Loader2 className="h-4 w-4 animate-spin" /> Uploading & Binding…</>
            : <><Upload className="h-4 w-4" /> Securely Upload & Bind to Ledger</>
          }
        </button>
      </div>

      {/* ── Recent artifacts ── */}
      <div className="bg-background">
        <div className="px-5 py-3 flex items-center gap-2 bg-muted/10 border-b border-border/50">
          <Clock className="h-3.5 w-3.5 text-muted-foreground" />
          <span className="text-[10px] font-semibold text-foreground uppercase tracking-wider">
            Evidence Ledger
          </span>
          <span className="ml-auto text-[10px] text-muted-foreground">Most recent</span>
        </div>
        {artifactsQuery.isLoading && (
          <div className="p-6 text-xs text-muted-foreground animate-pulse flex flex-col items-center justify-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin text-primary" /> Loading ledger...
          </div>
        )}
        {artifactsQuery.isError && (
          <div role="alert" className="p-6 text-xs text-amber-500 flex flex-col items-center justify-center gap-2 bg-amber-500/5">
            <AlertCircle className="h-5 w-5" />
            Could not load evidence artifacts. Sign in and try again.
          </div>
        )}
        {artifacts.length === 0 && !artifactsQuery.isLoading && !artifactsQuery.isError && (
          <div className="p-6 text-center text-xs text-muted-foreground bg-muted/5">
            No artifacts found.
          </div>
        )}
        {artifacts.length > 0 && (
          <div className="divide-y divide-border/40">
            {artifacts.slice(0, 10).map(artifact => {
              const fr = freshness(artifact.collectedAt);
              const hashShort = artifact.sha256 ? artifact.sha256.slice(0, 8) : '—';
              const hasFile = Boolean(artifact.filename && artifact.filename !== '');
              const dlError = downloadErrors.get(artifact.id);
              return (
                <div key={String(artifact.id)} className="px-5 py-3 hover:bg-muted/10 transition-colors" data-testid="artifact-row">
                  <div className="flex items-start gap-3 flex-wrap">
                    <SourceBadge sourceType={artifact.sourceType} />
                    <span className="text-xs text-foreground font-semibold truncate max-w-[200px]">
                      {artifact.filename || '(no file)'}
                    </span>
                    <span className="ml-auto flex items-center gap-1.5 text-[10px] font-mono text-muted-foreground bg-muted/30 px-1.5 py-0.5 rounded border border-border/50" title={artifact.sha256}>
                      sha:{hashShort}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 flex-wrap mt-2">
                    <span
                      className={`flex items-center gap-1 text-[10px] font-mono ${fr.stale ? 'text-amber-500' : 'text-muted-foreground'}`}
                      title={new Date(artifact.collectedAt).toLocaleString()}
                    >
                      {fr.stale && <Clock className="h-2.5 w-2.5" />}
                      {fr.label}
                    </span>
                    {artifact.description && (
                      <>
                        <span className="text-border text-[10px]">|</span>
                        <span className="text-[10px] text-muted-foreground/80 truncate max-w-[240px]" title={artifact.description}>
                          {artifact.description}
                        </span>
                      </>
                    )}
                    {/* Download only for artifacts with an actual file */}
                    {hasFile && (
                      <button
                        onClick={() => handleDownload(artifact)}
                        title="Download original file"
                        className="ml-auto inline-flex items-center gap-1.5 px-2 py-1 rounded bg-primary/10 border border-primary/20 text-[10px] font-semibold text-primary hover:bg-primary hover:text-primary-foreground transition-colors"
                        aria-label={`Download ${artifact.filename}`}
                        data-testid="download-button"
                      >
                        <Download className="h-3 w-3" />
                        Download
                      </button>
                    )}
                  </div>

                {/* Per-artifact download error */}
                {dlError && (
                  <div
                    role="alert"
                    aria-live="assertive"
                    className="flex items-start gap-1.5 text-xs bg-red-500/10 border border-red-500/30 rounded p-2 text-red-300"
                    data-testid="download-error"
                  >
                    <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                    <span className="flex-1">{dlError}</span>
                    <button
                      onClick={() => setDownloadErrors(prev => { const m = new Map(prev); m.delete(artifact.id); return m; })}
                      aria-label="Dismiss download error"
                      className="shrink-0 text-red-400 hover:text-red-200"
                    >
                      <XCircle className="h-3 w-3" />
                    </button>
                  </div>
                )}

                <OTComplyHandoff
                  key={`${selectedProject}:${artifact.id}:${destination ?? ''}`}
                  artifact={artifact}
                  ready={ready && artifact.projectId !== null && String(artifact.projectId) === selectedProject}
                  projectId={selectedProject}
                  clientId={destination}
                  blockedReason={!selectedProject ? 'Select the artifact’s project above before sending.' :
                    artifact.projectId === null ? 'This artifact has no project. Assign it to a bound project before handoff.' :
                    String(artifact.projectId) !== selectedProject ? 'This artifact belongs to another project. Select its own bound project before sending.' :
                    !ready ? readinessMessage : null}
                />

                {/* Control links with accept/reject */}
                {artifact.links.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-3 mt-3 border-t border-border/40">
                    {artifact.links.map(link => (
                      <div key={String(link.id)} className="flex items-center gap-1.5 bg-background border border-border/60 rounded px-2 py-1 shadow-sm">
                        <span className="text-[10px] font-bold font-mono text-primary">{link.controlId}</span>
                        <ReviewStateBadge state={link.state} />
                        {link.state === 'suggested' && (
                          <div className="flex items-center gap-1 ml-1 pl-1.5 border-l border-border/60">
                            <button
                              onClick={() => handleLinkAction(link.id, 'accepted')}
                              className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500 hover:text-white transition-colors"
                              aria-label={`Accept link for ${link.controlId}`}
                              data-testid="accept-link-btn"
                            >
                              Accept
                            </button>
                            <button
                              onClick={() => handleLinkAction(link.id, 'rejected')}
                              className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-red-500/10 text-red-400 hover:bg-red-500 hover:text-white transition-colors"
                              aria-label={`Reject link for ${link.controlId}`}
                              data-testid="reject-link-btn"
                            >
                              Reject
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
    </div>
  );
}
