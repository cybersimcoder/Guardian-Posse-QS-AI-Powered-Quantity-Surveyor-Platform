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

import { useState, useRef, useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getApiBase, apiHeaders } from '@/lib/api';
import { CMMC_L2_PRACTICES } from '@/lib/cmmcL2Practices';
import { Badge } from '@/components/ui/badge';
import {
  Upload, FileText, CheckCircle2, AlertCircle, Clock, Download, Search,
  XCircle, Loader2, RefreshCw,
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
  links: EvidenceLink[];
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
    upload:    { label: 'Upload',    cls: 'border-blue-500/40 bg-blue-500/10 text-blue-300'    },
    manual:    { label: 'Customer Upload', cls: 'border-blue-500/40 bg-blue-500/10 text-blue-300' },
    project:   { label: 'Project',   cls: 'border-sky-500/40 bg-sky-500/10 text-sky-300' },
    otcomply:  { label: 'OTComply',  cls: 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300' },
    api:       { label: 'API',       cls: 'border-violet-500/40 bg-violet-500/10 text-violet-300' },
    scan:      { label: 'Scan',      cls: 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300'    },
    generated: { label: 'Generated', cls: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300' },
  };
  const m = map[sourceType] ?? { label: sourceType, cls: 'border-zinc-500/40 bg-zinc-500/10 text-zinc-300' };
  return (
    <Badge variant="outline" className={`text-[9px] px-1 py-0 ${m.cls}`} data-testid="source-badge">
      {m.label}
    </Badge>
  );
}

function ReviewStateBadge({ state }: { state: EvidenceLink['state'] }) {
  if (state === 'accepted') return (
    <Badge variant="outline" className="text-[9px] px-1 py-0 border-emerald-500/40 bg-emerald-500/10 text-emerald-300 gap-0.5" data-testid="review-badge-accepted">
      <CheckCircle2 className="w-2.5 h-2.5" /> Accepted
    </Badge>
  );
  if (state === 'rejected') return (
    <Badge variant="outline" className="text-[9px] px-1 py-0 border-red-500/40 bg-red-500/10 text-red-300 gap-0.5" data-testid="review-badge-rejected">
      <XCircle className="w-2.5 h-2.5" /> Rejected
    </Badge>
  );
  return (
    <Badge variant="outline" className="text-[9px] px-1 py-0 border-amber-500/40 bg-amber-500/10 text-amber-300 gap-0.5" data-testid="review-badge-suggested">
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

export function EvidenceCollectionCard({
  filterControlId,
  onSummariesChange,
}: EvidenceCollectionCardProps) {
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);

  // ── Form state ────────────────────────────────────────────────────────────
  const [selectedFile, setSelectedFile]         = useState<File | null>(null);
  const [normalizedMime, setNormalizedMime]      = useState<string | null>(null);
  const [description, setDescription]           = useState('');
  const [selectedProject, setSelectedProject]   = useState('');
  const [controlSearch, setControlSearch]       = useState('');
  const [selectedControls, setSelectedControls] = useState<string[]>([]);
  const [uploadProgress, setUploadProgress]     = useState<number | null>(null);
  const [uploading, setUploading]               = useState(false);
  const [successMsg, setSuccessMsg]             = useState<string | null>(null);
  const [errorMsg, setErrorMsg]                 = useState<string | null>(null);
  const [downloadErrors, setDownloadErrors]     = useState<Map<string | number, string>>(new Map());

  // ── Projects ─────────────────────────────────────────────────────────────
  const { data: projectsData } = useQuery<{ projects: Project[] }>({
    queryKey: ['projects'],
    queryFn: async () => {
      const r = await fetch(`${getApiBase()}/api/projects`, {
        headers: apiHeaders(),
        credentials: 'include',
      });
      if (!r.ok) return { projects: [] };
      return r.json();
    },
    retry: false,
    staleTime: 60_000,
  });
  const projects = projectsData?.projects ?? [];

  // ── Artifacts ─────────────────────────────────────────────────────────────
  const artifactsQuery = useQuery<{ artifacts: EvidenceArtifact[]; summary: EvidenceSummary }>({
    queryKey: ['evidence-artifacts', filterControlId, selectedProject],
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

      setSuccessMsg(`"${selectedFile.name}" uploaded and linked to ${selectedControls.length} control(s).`);
      setSelectedFile(null);
      setNormalizedMime(null);
      setDescription('');
      setSelectedControls([]);
      if (fileRef.current) fileRef.current.value = '';
      qc.invalidateQueries({ queryKey: ['evidence-artifacts'] });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Upload failed. Please try again.');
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
    <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 space-y-0">
      {/* ── Header ── */}
      <div className="flex items-center gap-2 px-4 pt-4 pb-2">
        <Upload className="h-4 w-4 text-blue-400" />
        <span className="font-semibold text-sm text-foreground">Evidence Collection</span>
        {summary && (
          <span className="ml-auto text-[10px] text-muted-foreground">
            {summary.total} artifact{summary.total !== 1 ? 's' : ''} ·{' '}
            <span className="text-emerald-400">{summary.accepted} accepted</span> ·{' '}
            <span className="text-amber-400">{summary.suggested} pending</span>
          </span>
        )}
        <button
          onClick={() => qc.invalidateQueries({ queryKey: ['evidence-artifacts'] })}
          title="Refresh"
          className="ml-1 p-1 rounded hover:bg-zinc-700/50 transition-colors text-muted-foreground hover:text-foreground"
          aria-label="Refresh evidence list"
        >
          <RefreshCw className={`h-3 w-3 ${artifactsQuery.isFetching ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* ── Feedback messages ── */}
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
      <div className="px-4 pb-4 space-y-3">
        {/* File picker row */}
        <div className="flex gap-2 items-center flex-wrap">
          <label
            htmlFor="ec-file-input"
            className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-md border border-zinc-700 bg-zinc-800 text-zinc-300 hover:bg-zinc-700 hover:text-white transition-all"
          >
            <FileText className="h-3.5 w-3.5" />
            {selectedFile ? selectedFile.name : 'Choose file…'}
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
            <span className="text-[10px] text-muted-foreground">
              {(selectedFile.size / 1024).toFixed(1)} KB · {normalizedMime ?? 'unknown type'}
            </span>
          )}

          {/* Project selector */}
          {projects.length > 0 && (
            <select
              aria-label="Select project"
              value={selectedProject}
              onChange={e => setSelectedProject(e.target.value)}
              className="ml-auto text-xs bg-zinc-800 border border-zinc-700 rounded px-2 py-1 text-zinc-300 focus:outline-none focus:ring-1 focus:ring-primary/40"
            >
              <option value="">No project</option>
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
          placeholder="Description (optional)"
          value={description}
          onChange={e => setDescription(e.target.value)}
          className="w-full text-xs bg-zinc-800 border border-zinc-700 rounded px-2.5 py-1.5 text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-primary/40"
        />

        {/* Control selection */}
        <div>
          <div className="relative mb-1.5">
            <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground" aria-hidden="true" />
            <input
              type="text"
              aria-label="Search controls"
              placeholder="Search controls to link…"
              value={controlSearch}
              onChange={e => setControlSearch(e.target.value)}
              className="w-full pl-7 pr-3 py-1.5 text-xs bg-zinc-800 border border-zinc-700 rounded text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-primary/40"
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
            <div className="max-h-32 overflow-y-auto rounded border border-zinc-700 divide-y divide-zinc-800 bg-zinc-900">
              {filteredControls.length === 0 && (
                <div className="p-2 text-xs text-muted-foreground text-center">No controls match</div>
              )}
              {filteredControls.map(p => {
                const isSelected = selectedControls.includes(p.id);
                return (
                  <button
                    key={p.id}
                    role="checkbox"
                    aria-checked={isSelected}
                    onClick={() => toggleControl(p.id)}
                    className={`w-full text-left flex items-center gap-2 px-2.5 py-1.5 text-xs transition-colors ${
                      isSelected
                        ? 'bg-primary/10 text-primary'
                        : 'text-foreground/80 hover:bg-zinc-800'
                    }`}
                  >
                    <span className={`h-3 w-3 rounded-sm border shrink-0 flex items-center justify-center ${
                      isSelected ? 'border-primary bg-primary/20' : 'border-zinc-600'
                    }`}>
                      {isSelected && <span className="text-[8px] text-primary">✓</span>}
                    </span>
                    <span className="font-mono text-[10px] shrink-0 w-20 text-primary/80">{p.id}</span>
                    <span className="truncate text-[10px] text-muted-foreground">{p.requirement}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Upload progress */}
        {uploadProgress !== null && (
          <div className="space-y-1">
            <div className="h-1.5 bg-zinc-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-primary rounded-full transition-all duration-200"
                style={{ width: `${uploadProgress}%` }}
                role="progressbar"
                aria-valuenow={uploadProgress}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Upload progress"
              />
            </div>
            <p className="text-[10px] text-muted-foreground text-right">{uploadProgress}%</p>
          </div>
        )}

        {/* Upload button */}
        <button
          onClick={handleUpload}
          disabled={uploading || !selectedFile || !normalizedMime || selectedControls.length === 0}
          aria-busy={uploading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-primary/40 bg-primary/5 text-primary hover:bg-primary/15 hover:border-primary/70 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {uploading
            ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Uploading…</>
            : <><Upload className="h-3.5 w-3.5" /> Upload Evidence</>
          }
        </button>
      </div>

      {/* ── Recent artifacts ── */}
      {artifactsQuery.isLoading && (
        <div className="px-4 pb-4 text-xs text-muted-foreground animate-pulse flex items-center gap-1">
          <Loader2 className="h-3 w-3 animate-spin" /> Loading artifacts…
        </div>
      )}
      {artifactsQuery.isError && (
        <div role="alert" className="px-4 pb-4 text-xs text-amber-400 flex items-center gap-1">
          <AlertCircle className="h-3 w-3" />
          Could not load evidence artifacts. Sign in and try again.
        </div>
      )}
      {artifacts.length > 0 && (
        <div className="border-t border-zinc-800/60 divide-y divide-zinc-800/40">
          <div className="px-4 py-2 flex items-center gap-2">
            <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">
              Recent Artifacts
            </span>
          </div>
          {artifacts.slice(0, 10).map(artifact => {
            const fr = freshness(artifact.collectedAt);
            const hashShort = artifact.sha256 ? artifact.sha256.slice(0, 8) : '—';
            const hasFile = Boolean(artifact.filename && artifact.filename !== '');
            const dlError = downloadErrors.get(artifact.id);
            return (
              <div key={String(artifact.id)} className="px-4 py-2.5 space-y-1.5" data-testid="artifact-row">
                <div className="flex items-start gap-2 flex-wrap">
                  <SourceBadge sourceType={artifact.sourceType} />
                  <span className="text-xs text-foreground/90 font-medium truncate max-w-[200px]">
                    {artifact.filename || '(no file)'}
                  </span>
                  <span className="ml-auto text-[10px] font-mono text-muted-foreground/60">
                    sha:{hashShort}
                  </span>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`text-[10px] font-mono ${fr.stale ? 'text-amber-400' : 'text-muted-foreground/60'}`}
                    title={new Date(artifact.collectedAt).toLocaleString()}
                  >
                    {fr.stale && <Clock className="inline h-2.5 w-2.5 mr-0.5" />}
                    {fr.label}
                  </span>
                  {artifact.description && (
                    <span className="text-[10px] text-muted-foreground/60 truncate max-w-[240px]">
                      {artifact.description}
                    </span>
                  )}
                  {/* Download only for artifacts with an actual file */}
                  {hasFile && (
                    <button
                      onClick={() => handleDownload(artifact)}
                      title="Download original file"
                      className="ml-auto inline-flex items-center gap-0.5 text-[10px] text-primary/70 hover:text-primary transition-colors"
                      aria-label={`Download ${artifact.filename}`}
                      data-testid="download-button"
                    >
                      <Download className="h-3 w-3" />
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

                {/* Control links with accept/reject */}
                {artifact.links.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {artifact.links.map(link => (
                      <div key={String(link.id)} className="flex items-center gap-1">
                        <span className="text-[9px] font-mono text-muted-foreground/60">{link.controlId}</span>
                        <ReviewStateBadge state={link.state} />
                        {link.state === 'suggested' && (
                          <>
                            <button
                              onClick={() => handleLinkAction(link.id, 'accepted')}
                              className="text-[9px] px-1 py-0 rounded border border-emerald-500/40 bg-emerald-500/5 text-emerald-400 hover:bg-emerald-500/15 transition-colors"
                              aria-label={`Accept link for ${link.controlId}`}
                              data-testid="accept-link-btn"
                            >
                              Accept
                            </button>
                            <button
                              onClick={() => handleLinkAction(link.id, 'rejected')}
                              className="text-[9px] px-1 py-0 rounded border border-red-500/40 bg-red-500/5 text-red-400 hover:bg-red-500/15 transition-colors"
                              aria-label={`Reject link for ${link.controlId}`}
                              data-testid="reject-link-btn"
                            >
                              Reject
                            </button>
                          </>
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
  );
}
