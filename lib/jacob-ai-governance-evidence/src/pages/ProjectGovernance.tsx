import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Download, FileUp, FolderPlus, Hash, Loader2, RefreshCw, ShieldAlert, X } from 'lucide-react';
import type { PfAsset, PfDetail } from '@workspace/api-client-react';
import {
  MAX_UPLOAD_BYTES, captureFile, describeError, exportAsset, fetchDetail, fetchRegister, fmtBytes,
  pfKeys, recaptureProject, registerProject, reviewAsset, sessionScope, verifyFile,
} from '@/lib/projectGovernanceApi';
import { SourceChainPanel } from '@/components/governance/SourceChainPanel';

const REFRESH_MS = 30_000;
const input = 'w-full bg-background border border-border/60 rounded px-3 py-2 text-sm focus:outline-none focus:border-primary/60';
const label = 'block text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-1';
const btn = 'inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded transition-all disabled:opacity-50 disabled:cursor-not-allowed';
const primary = `${btn} bg-primary text-primary-foreground hover:bg-primary/90`;
const ghost = `${btn} border border-border/60 text-muted-foreground hover:text-foreground hover:bg-muted/40`;

function Alert({ tone, children, testId }: { tone: 'error' | 'ok'; children: React.ReactNode; testId?: string }) {
  const cls = tone === 'error' ? 'text-red-400 bg-red-900/20 border-red-700/30' : 'text-emerald-400 bg-emerald-900/20 border-emerald-700/30';
  const Icon = tone === 'error' ? AlertCircle : CheckCircle2;
  return <div role={tone === 'error' ? 'alert' : 'status'} data-testid={testId} className={`flex items-start gap-2 text-xs border rounded px-3 py-2 ${cls}`}><Icon className="w-3.5 h-3.5 mt-0.5 shrink-0" /><span>{children}</span></div>;
}

function ReviewBadge({ state }: { state: PfAsset['reviewState'] }) {
  const cls = state === 'reviewed' ? 'text-emerald-400 border-emerald-700/40 bg-emerald-900/20'
    : state === 'changes_requested' ? 'text-amber-400 border-amber-700/40 bg-amber-900/20' : 'text-muted-foreground border-border/60 bg-muted/20';
  return <span data-testid={`status-review-${state}`} className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${cls}`}>{state.replace('_', ' ')}</span>;
}

const short = (h: string) => `${h.slice(0, 12)}…${h.slice(-6)}`;
const when = (s: string) => new Date(s).toLocaleString();

export function UploadDisclosure({ checked, onChange, action }: { checked: boolean; onChange: (v: boolean) => void; action: string }) {
  return (
    <label className="flex items-start gap-2 text-xs text-muted-foreground border border-amber-700/30 bg-amber-900/10 rounded p-3">
      <input type="checkbox" data-testid={`checkbox-authorize-${action}`} checked={checked} onChange={e => onChange(e.target.checked)} className="mt-0.5 accent-primary" />
      <span>
        I am authorized to send this file. Its exact bytes leave this browser and are sent to the server (max 10 MiB), hashed with SHA-256, then discarded.
        Only checksums and metadata are retained, so I keep the original. It contains no secrets, credentials or CUI.
      </span>
    </label>
  );
}

/** Four actionable areas; meaning preserved from the server limitations (shown in full under a disclosure). */
const COVERAGE_GROUPS = [
  { title: 'Capture what you choose',
    works: 'You register projects and upload files; the server records checksums at that moment. Linked Guardian QS project metadata can be captured and re-verified directly. Nothing is observed automatically.',
    next: 'Register a project, then capture each file or link its QS project.' },
  { title: 'Keep your originals',
    works: 'File bytes are hashed in memory and discarded; names and metadata are kept.',
    next: 'Store the original yourself and resubmit it to re-verify a MATCH.' },
  { title: 'Review is your own attestation',
    works: 'Owner review covers the current version and resets when a new version is captured. "Consistent" means stored checksums agree; it is unsigned and unanchored.',
    next: 'Attest each version you checked; add independent review or signing elsewhere if required.' },
  { title: 'What records do not establish',
    works: 'Capture time is first observation, not creation time. GP-generated and OTComply-recorded sources are traced through retained source records; standalone uploads require your own source evidence. Per-record creator and AI use are shown only when recorded. Compliance, correctness, certification, training consent, and enforced AI policy are not established.',
    next: 'Link the QS project to see its recorded source chain; cite these records as checksum history alongside evidence for other claims.' },
];

export default function ProjectGovernance() {
  const qc = useQueryClient();
  const [scope, setScope] = useState(sessionScope);
  const generation = useRef(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // register form
  const [title, setTitle] = useState('');
  const [purpose, setPurpose] = useState('');
  const [sourceId, setSourceId] = useState('');
  // upload form
  const [file, setFile] = useState<File | null>(null);
  const [target, setTarget] = useState<'standalone' | 'project' | 'version'>('standalone');
  const [targetId, setTargetId] = useState('');
  const [uploadAuth, setUploadAuth] = useState(false);
  // detail actions
  const [verifyFileSel, setVerifyFileSel] = useState<File | null>(null);
  const [verifyAuth, setVerifyAuth] = useState(false);
  const [reviewAttest, setReviewAttest] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ area: string; tone: 'error' | 'ok'; text: string } | null>(null);
  const uploadRef = useRef<HTMLInputElement>(null);
  const verifyRef = useRef<HTMLInputElement>(null);

  useEffect(() => () => { generation.current += 1; }, []);

  useEffect(() => {
    const reset = () => {
      generation.current += 1;
      qc.removeQueries({ queryKey: pfKeys.all });
      setScope(sessionScope());
      setSelectedId(null); setTitle(''); setPurpose(''); setSourceId('');
      setFile(null); setTarget('standalone'); setTargetId(''); setUploadAuth(false);
      setVerifyFileSel(null); setVerifyAuth(false); setReviewAttest(false);
      setBusy(null); setMsg(null);
      if (uploadRef.current) uploadRef.current.value = '';
      if (verifyRef.current) verifyRef.current.value = '';
    };
    window.addEventListener('gp-auth-changed', reset);
    return () => window.removeEventListener('gp-auth-changed', reset);
  }, [qc]);

  const register = useQuery({
    queryKey: pfKeys.register(scope), queryFn: ({ signal }) => fetchRegister(signal),
    refetchInterval: REFRESH_MS, staleTime: 10_000,
  });
  const detail = useQuery({
    queryKey: pfKeys.detail(scope, selectedId ?? ''), queryFn: ({ signal }) => fetchDetail(selectedId!, signal),
    enabled: !!selectedId, refetchInterval: REFRESH_MS, staleTime: 10_000,
  });
  const d = detail.data && detail.data.asset.id === selectedId ? detail.data : undefined;

  // Reset per-asset action state on selection change.
  useEffect(() => { setVerifyFileSel(null); setVerifyAuth(false); setReviewAttest(false); if (verifyRef.current) verifyRef.current.value = ''; }, [selectedId]);

  async function run(area: string, fn: () => Promise<PfDetail>, ok: string, after?: (r: PfDetail) => void) {
    const gen = generation.current;
    setBusy(area); setMsg(null);
    try {
      const r = await fn();
      if (gen !== generation.current) return;
      qc.setQueryData(pfKeys.detail(scope, r.asset.id), r);
      await qc.invalidateQueries({ queryKey: pfKeys.register(scope) });
      await qc.invalidateQueries({ queryKey: pfKeys.detail(scope, r.asset.id) });
      if (gen !== generation.current) return;
      after?.(r);
      setMsg({ area, tone: 'ok', text: ok });
    } catch (e) {
      if (gen !== generation.current) return;
      if ((e as { status?: number }).status === 409) {
        void qc.invalidateQueries({ queryKey: pfKeys.all });
      }
      setMsg({ area, tone: 'error', text: describeError(e) });
    } finally {
      if (gen === generation.current) setBusy(null);
    }
  }

  const assets = register.data?.assets ?? [];
  const projects = assets.filter(a => a.kind === 'project');
  const files = assets.filter(a => a.kind === 'file');
  const tooBig = !!file && file.size > MAX_UPLOAD_BYTES;
  const verifyTooBig = !!verifyFileSel && verifyFileSel.size > MAX_UPLOAD_BYTES;
  const current = d?.asset.currentVersion ?? null;
  const verifyVersionId = current?.id ?? '';
  const verifications = (d?.events ?? []).filter(ev => ev.type === 'file_verification' && typeof ev.preimage.match === 'boolean');
  const latestVerification = [...verifications].sort((a, b) => b.sequence - a.sequence)[0];
  const selAsset = d?.asset;
  const parentProject = selAsset?.kind === 'file' && selAsset.projectId ? assets.find(a => a.id === selAsset.projectId && a.kind === 'project') : undefined;
  const platformProjectId = selAsset?.kind === 'project' ? (selAsset.sourceKind === 'qs_project' ? selAsset.sourceId : null) : (parentProject?.sourceKind === 'qs_project' ? parentProject.sourceId : null);
  // Only a FILE version's byte digest is a valid exact-match filter; never a project snapshot hash.
  const fileDigest = selAsset?.kind === 'file' && current?.basis === 'file_bytes' ? current.sha256 : undefined;
  const latestCurrentVerification = latestVerification && latestVerification.versionId === current?.id ? latestVerification : undefined;

  async function doExport() {
    if (!d) return;
    const gen = generation.current;
    setBusy('export'); setMsg(null);
    try {
      const r = await exportAsset(d.asset.id);
      if (gen !== generation.current) return;
      const blob = new Blob([JSON.stringify(r, null, 2)], { type: 'application/json' });
      const href = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = href; a.download = `gp-project-file-governance-${d.asset.id}.json`; a.click();
      URL.revokeObjectURL(href);
      setMsg({ area: 'export', tone: 'ok', text: 'Owner-bound JSON exported.' });
    } catch (e) {
      if (gen === generation.current) setMsg({ area: 'export', tone: 'error', text: describeError(e) });
    } finally { if (gen === generation.current) setBusy(null); }
  }

  return (
    <div className="min-h-[100dvh] pt-16">
      <section className="py-10 border-b border-border/50 bg-card/20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <span className="inline-block px-3 py-1 rounded-full border border-primary/30 bg-primary/10 text-primary text-xs font-mono uppercase tracking-wider mb-3">Owner-scoped register</span>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">Project &amp; file <span className="text-primary italic" style={{ fontFamily: 'Georgia, serif' }}>governance</span></h1>
            <p className="text-muted-foreground text-sm max-w-2xl mt-2">Register projects, capture file checksums, attest your own review, and re-verify originals. Ownership comes from your signed-in session only.</p>
          </div>
          <button data-testid="button-refresh" onClick={() => { void register.refetch(); if (selectedId) void detail.refetch(); }} className={ghost}>
            <RefreshCw className={`w-3.5 h-3.5 ${register.isFetching ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </section>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <section className="bg-card border border-border rounded-lg p-4 text-xs" data-testid="panel-coverage" aria-label="What this register does">
          <h2 className="text-sm font-semibold text-foreground flex items-center gap-2 mb-3"><ShieldAlert className="w-4 h-4 text-primary" /> What this register does, and your next step</h2>
          <div className="grid sm:grid-cols-2 gap-3">
            {COVERAGE_GROUPS.map(g => (
              <div key={g.title} className="rounded-md border border-border/60 p-3 space-y-1" data-testid="coverage-group">
                <div className="font-semibold text-foreground">{g.title}</div>
                <p className="text-muted-foreground">{g.works}</p>
                <p><span className="text-primary font-semibold">Next:</span> {g.next}</p>
              </div>
            ))}
          </div>
          {(register.data?.limitations ?? []).length > 0 && (
            <details className="mt-3 text-muted-foreground" data-testid="coverage-technical-limits">
              <summary className="cursor-pointer">Technical limits reported by the server</summary>
              <ul className="mt-2 space-y-1 list-disc pl-5">{[...new Set(register.data?.limitations ?? [])].map(l => <li key={l}>{l}</li>)}</ul>
            </details>
          )}
        </section>

        <div className="grid lg:grid-cols-[22rem_1fr] gap-6">
          <aside className="space-y-6">
            {/* Register project */}
            <form className="bg-card border border-border rounded-lg p-4 space-y-3" onSubmit={e => {
              e.preventDefault();
              const sid = sourceId ? Number(sourceId) : undefined;
              void run('register', () => registerProject({ title: title.trim(), purpose: purpose.trim(), ...(sid ? { platformProjectId: sid } : {}) }), 'Project registered.', r => {
                setTitle(''); setPurpose(''); setSourceId(''); setSelectedId(r.asset.id);
              });
            }}>
              <h2 className="text-sm font-semibold flex items-center gap-2"><FolderPlus className="w-4 h-4 text-primary" /> Register project</h2>
              <div><label className={label} htmlFor="pf-title">Title</label><input id="pf-title" data-testid="input-project-title" className={input} maxLength={200} value={title} onChange={e => setTitle(e.target.value)} /></div>
              <div><label className={label} htmlFor="pf-purpose">Purpose</label><textarea id="pf-purpose" data-testid="input-project-purpose" rows={3} className={input} maxLength={1000} value={purpose} onChange={e => setPurpose(e.target.value)} /></div>
              <div>
                <label className={label} htmlFor="pf-source">Linked QS project (optional)</label>
                <select id="pf-source" data-testid="select-source-project" className={input} value={sourceId} onChange={e => setSourceId(e.target.value)} disabled={register.data?.sourceProjectStatus !== 'available'}>
                  <option value="">None</option>
                  {(register.data?.sourceProjects ?? []).map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
                </select>
                {register.data && register.data.sourceProjectStatus !== 'available' && (
                  <p className="text-[11px] text-muted-foreground mt-1" data-testid="text-source-status">
                    {register.data.sourceProjectStatus === 'cloud_identity_required' ? 'QS source projects need a cloud-verified identity.' : 'QS source projects are unavailable right now.'}
                  </p>
                )}
              </div>
              <button type="submit" data-testid="button-register-project" className={primary} disabled={busy !== null || !title.trim() || !purpose.trim()}>
                {busy === 'register' ? <Loader2 className="w-3 h-3 animate-spin" /> : <FolderPlus className="w-3 h-3" />} Register
              </button>
              {msg?.area === 'register' && <Alert tone={msg.tone} testId="message-register">{msg.text}</Alert>}
            </form>

            {/* Upload */}
            <form className="bg-card border border-border rounded-lg p-4 space-y-3" onSubmit={e => {
              e.preventDefault();
              if (!file) return;
              const t = target === 'project' ? { projectId: targetId } : target === 'version' ? { assetId: targetId } : {};
              void run('upload', () => captureFile(file, t), target === 'version' ? 'New version captured. Review reset to unreviewed.' : 'File captured.', r => {
                setFile(null); setUploadAuth(false); setTargetId(''); setTarget('standalone');
                if (uploadRef.current) uploadRef.current.value = '';
                setSelectedId(r.asset.id);
              });
            }}>
              <h2 className="text-sm font-semibold flex items-center gap-2"><FileUp className="w-4 h-4 text-primary" /> Capture file</h2>
              <div className="grid grid-cols-3 gap-1 text-[11px]" role="radiogroup" aria-label="Upload target">
                {(['standalone', 'project', 'version'] as const).map(t => (
                  <button key={t} type="button" role="radio" aria-checked={target === t} data-testid={`radio-target-${t}`} onClick={() => { setTarget(t); setTargetId(''); }}
                    className={`px-2 py-1.5 rounded border ${target === t ? 'border-primary/60 bg-primary/10 text-primary' : 'border-border/60 text-muted-foreground'}`}>
                    {t === 'standalone' ? 'Standalone' : t === 'project' ? 'To project' : 'New version'}
                  </button>
                ))}
              </div>
              {target !== 'standalone' && (
                <select data-testid="select-upload-target" aria-label="Target" className={input} value={targetId} onChange={e => setTargetId(e.target.value)}>
                  <option value="">{target === 'project' ? 'Select registered project' : 'Select file'}</option>
                  {(target === 'project' ? projects : files).map(a => <option key={a.id} value={a.id}>{a.title}</option>)}
                </select>
              )}
              <input ref={uploadRef} type="file" data-testid="input-upload-file" aria-label="File to capture" className="block w-full text-xs file:mr-3 file:rounded file:border-0 file:bg-primary/15 file:text-primary file:px-3 file:py-1.5" onChange={e => setFile(e.target.files?.[0] ?? null)} />
              {file && <p className={`text-[11px] font-mono ${tooBig ? 'text-red-400' : 'text-muted-foreground'}`}>{file.name} &middot; {fmtBytes(file.size)}{tooBig && ' — over 10 MiB'}</p>}
              <UploadDisclosure checked={uploadAuth} onChange={setUploadAuth} action="upload" />
              <button type="submit" data-testid="button-capture-file" className={primary} disabled={busy !== null || !file || tooBig || !uploadAuth || (target !== 'standalone' && !targetId)}>
                {busy === 'upload' ? <Loader2 className="w-3 h-3 animate-spin" /> : <FileUp className="w-3 h-3" />} Capture
              </button>
              {msg?.area === 'upload' && <Alert tone={msg.tone} testId="message-upload">{msg.text}</Alert>}
            </form>
          </aside>

          <main className="space-y-6 min-w-0">
            {/* Register list */}
            <section className="bg-card border border-border rounded-lg">
              <header className="flex items-center justify-between px-4 py-3 border-b border-border/60">
                <h2 className="text-sm font-semibold">Register</h2>
                <span className="text-[10px] font-mono text-muted-foreground" data-testid="text-asset-count">{assets.length} assets{register.data?.truncated ? ' (truncated)' : ''}</span>
              </header>
              {register.isLoading && <div className="p-4 space-y-2" data-testid="status-register-loading">{[0, 1, 2].map(i => <div key={i} className="h-10 rounded bg-muted/30 animate-pulse" />)}</div>}
              {register.isError && <div className="p-4 space-y-2"><Alert tone="error" testId="error-register">{describeError(register.error)}</Alert><button className={ghost} data-testid="button-retry-register" onClick={() => void register.refetch()}>Retry</button></div>}
              {register.data && assets.length === 0 && (
                <div className="p-8 text-center text-sm text-muted-foreground" data-testid="status-register-empty">
                  <Hash className="w-8 h-8 mx-auto mb-2 text-primary/50" />No governed projects or files yet. Register a project or capture a file to begin.
                </div>
              )}
              <ul className="divide-y divide-border/50">
                {assets.map(a => (
                  <li key={a.id}>
                    <button data-testid={`button-select-asset-${a.id}`} aria-pressed={selectedId === a.id} onClick={() => setSelectedId(a.id)}
                      className={`w-full text-left px-4 py-3 flex flex-wrap items-center gap-2 transition-colors ${selectedId === a.id ? 'bg-primary/10' : 'hover:bg-muted/30'}`}>
                      <span className="text-[10px] font-mono uppercase text-primary w-14">{a.kind}</span>
                      <span className="text-sm font-medium flex-1 min-w-0 truncate">{a.title}</span>
                      <span className="text-[10px] font-mono text-muted-foreground">v{a.currentVersion?.number ?? 0}</span>
                      <ReviewBadge state={a.reviewState} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>

            {/* Detail */}
            {selectedId && (
              <section className="bg-card border border-primary/20 rounded-lg p-4 space-y-5" data-testid="panel-detail">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-lg font-bold truncate" data-testid="text-detail-title">{d?.asset.title ?? 'Loading…'}</h2>
                    {d && <p className="text-xs text-muted-foreground mt-1">{d.asset.purpose}</p>}
                  </div>
                  <button className={ghost} aria-label="Close detail" data-testid="button-close-detail" onClick={() => setSelectedId(null)}><X className="w-3.5 h-3.5" /></button>
                </div>
                {detail.isLoading && <div className="h-24 rounded bg-muted/30 animate-pulse" data-testid="status-detail-loading" />}
                {detail.isError && <div className="space-y-2"><Alert tone="error" testId="error-detail">{describeError(detail.error)}</Alert><button className={ghost} onClick={() => void detail.refetch()}>Retry</button></div>}
                {d && (
                  <>
                    <div className="flex flex-wrap gap-2 text-[11px] font-mono">
                      <span data-testid="status-integrity" className={`px-2 py-1 rounded border ${d.integrity === 'consistent' ? 'border-emerald-700/40 text-emerald-400' : 'border-red-700/40 text-red-400'}`}>integrity: {d.integrity}</span>
                      <ReviewBadge state={d.asset.reviewState} />
                      <span className="px-2 py-1 rounded border border-border/60 text-muted-foreground">source: {d.asset.sourceKind.replace(/_/g, ' ')}</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground">"Consistent" means the stored checksums agree with each other &mdash; not a signature, external anchor, correctness, or compliance claim. Authorship is traced only through the recorded source chain below.</p>

                    <div className="flex flex-wrap gap-2">
                      {d.asset.kind === 'project' && d.asset.sourceKind === 'qs_project' && (
                        <button className={ghost} data-testid="button-recapture" disabled={busy !== null} onClick={() => void run('recapture', () => recaptureProject(d.asset.id), 'Linked QS metadata recaptured.')}>
                          {busy === 'recapture' ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />} Recapture QS metadata
                        </button>
                      )}
                      <button className={ghost} data-testid="button-export" disabled={busy !== null} onClick={() => void doExport()}>
                        {busy === 'export' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3" />} Export JSON
                      </button>
                    </div>
                    {msg && (msg.area === 'recapture' || msg.area === 'export') && <Alert tone={msg.tone} testId="message-detail-action">{msg.text}</Alert>}

                    {/* Review */}
                    <div className="border border-border/60 rounded p-3 space-y-2">
                      <h3 className="text-xs font-semibold">Owner review of current version {current ? `v${current.number}` : ''}</h3>
                      {!current ? <p className="text-xs text-muted-foreground">No version to review.</p> : (
                        <>
                          <p className="text-[11px] font-mono text-muted-foreground break-all">sha256 {current.sha256}</p>
                          <label className="flex items-start gap-2 text-xs text-muted-foreground">
                            <input type="checkbox" data-testid="checkbox-review-attest" checked={reviewAttest} onChange={e => setReviewAttest(e.target.checked)} className="mt-0.5 accent-primary" />
                            I personally reviewed version {current.number}. This is my own attestation, not independent review.
                          </label>
                          <div className="flex flex-wrap gap-2">
                            {(['reviewed', 'changes_requested'] as const).map(dec => (
                              <button key={dec} data-testid={`button-review-${dec}`} className={dec === 'reviewed' ? primary : ghost} disabled={busy !== null || !reviewAttest}
                                onClick={() => void run('review', () => reviewAsset(d.asset.id, current.id, dec), `Recorded: ${dec.replace('_', ' ')}.`, () => setReviewAttest(false))}>
                                {busy === 'review' && <Loader2 className="w-3 h-3 animate-spin" />}{dec === 'reviewed' ? 'Mark reviewed' : 'Request changes'}
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                      {msg?.area === 'review' && <Alert tone={msg.tone} testId="message-review">{msg.text}</Alert>}
                    </div>

                    {/* Verify */}
                    {d.asset.kind === 'file' && d.versions.length > 0 && (
                      <div className="border border-border/60 rounded p-3 space-y-2">
                        <h3 className="text-xs font-semibold">Re-verify original file against current version</h3>
                        <p className="text-[11px] text-muted-foreground" data-testid="text-verify-target">
                          Target: current version v{current?.number} &middot; <span className="font-mono">{current ? short(current.sha256) : ''}</span>. Only the current version can be verified; earlier versions are history only.
                        </p>
                        {latestCurrentVerification ? (
                          <div data-testid="status-verification-result" className={`rounded border px-3 py-2 font-mono text-sm font-bold tracking-wider ${latestCurrentVerification.preimage.match ? 'border-emerald-700/50 bg-emerald-900/20 text-emerald-400' : 'border-red-700/50 bg-red-900/25 text-red-400'}`}>
                            {latestCurrentVerification.preimage.match ? 'MATCH' : 'MISMATCH'}
                            <span className="block text-[10px] font-normal tracking-normal opacity-80">
                              {latestCurrentVerification.preimage.match ? 'Resubmitted bytes equal the current version checksum and size.' : 'Resubmitted file differs from the current version checksum or size.'} {when(latestCurrentVerification.capturedAt)}. This is separate from register integrity.
                            </span>
                          </div>
                        ) : <p className="text-[11px] text-muted-foreground" data-testid="status-verification-none">No verification of the current version yet.</p>}
                        <input ref={verifyRef} type="file" aria-label="Original file to verify" data-testid="input-verify-file" className="block w-full text-xs file:mr-3 file:rounded file:border-0 file:bg-primary/15 file:text-primary file:px-3 file:py-1.5" onChange={e => setVerifyFileSel(e.target.files?.[0] ?? null)} />
                        {verifyTooBig && <p className="text-[11px] text-red-400">Over 10 MiB.</p>}
                        <UploadDisclosure checked={verifyAuth} onChange={setVerifyAuth} action="verify" />
                        <button data-testid="button-verify" className={primary} disabled={busy !== null || !verifyFileSel || verifyTooBig || !verifyAuth || !verifyVersionId}
                          onClick={() => verifyFileSel && void run('verify', () => verifyFile(d.asset.id, verifyVersionId, verifyFileSel), 'Verification recorded.', () => {
                            setVerifyFileSel(null); setVerifyAuth(false); if (verifyRef.current) verifyRef.current.value = '';
                          })}>
                          {busy === 'verify' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Hash className="w-3 h-3" />} Verify SHA-256
                        </button>
                        {msg?.area === 'verify' && <Alert tone={msg.tone} testId="message-verify">{msg.text}</Alert>}
                      </div>
                    )}

                    <div>
                      <h3 className="text-xs font-semibold mb-2">Versions</h3>
                      <div className="overflow-x-auto"><table className="w-full text-[11px] font-mono">
                        <thead className="text-muted-foreground text-left"><tr><th className="py-1 pr-3">#</th><th className="pr-3">sha256</th><th className="pr-3">size</th><th className="pr-3">basis</th><th>captured</th></tr></thead>
                        <tbody>{d.versions.map(v => (
                          <tr key={v.id} data-testid={`row-version-${v.id}`} className={`border-t border-border/40 ${v.id === current?.id ? 'text-primary' : ''}`}>
                            <td className="py-1 pr-3">v{v.number}</td><td className="pr-3" title={v.sha256}>{short(v.sha256)}</td><td className="pr-3">{fmtBytes(v.byteSize)}</td><td className="pr-3">{v.basis.replace(/_/g, ' ')}</td><td className="whitespace-nowrap">{when(v.capturedAt)}</td>
                          </tr>))}</tbody>
                      </table></div>
                    </div>
                    <div>
                      <h3 className="text-xs font-semibold mb-2">Events</h3>
                      <ol className="space-y-1.5">{d.events.map(ev => (
                        <li key={ev.id} data-testid={`row-event-${ev.id}`} className="text-[11px] font-mono border-l-2 border-primary/30 pl-2">
                          <span className="text-primary">#{ev.sequence} {ev.type.replace(/_/g, ' ')}</span>
                          <span className="text-muted-foreground"> &middot; {when(ev.capturedAt)} &middot; {short(ev.hash)}</span>
                          {typeof ev.preimage.match === 'boolean' && <span className={ev.preimage.match ? 'text-emerald-400 font-bold' : 'text-red-400 font-bold'}> &middot; {ev.preimage.match ? 'MATCH' : 'MISMATCH'}</span>}
                          {typeof ev.preimage.decision === 'string' && <span className="text-foreground"> &middot; {ev.preimage.decision}</span>}
                        </li>))}</ol>
                    </div>
                    {platformProjectId ? <SourceChainPanel key={`${platformProjectId}:${fileDigest ?? ''}`} projectId={platformProjectId} sha256={fileDigest} fileLabel={fileDigest ? `${d.asset.title} v${current?.number}` : undefined} />
                      : <p className="text-[11px] text-muted-foreground" data-testid="text-source-chain-unlinked">{d.asset.kind === 'file' ? 'Standalone or unlinked upload: no recorded GP or OTComply source chain applies. Keep separate source evidence for who created it and whether AI was used.' : 'Link a QS project to view its recorded GP and OTComply source chain.'}</p>}
                    {d.limitations.length > 0 && <details className="text-[11px] text-muted-foreground"><summary className="cursor-pointer">Technical limits for this record</summary><ul className="list-disc pl-5 mt-1">{[...new Set(d.limitations)].map(l => <li key={l}>{l}</li>)}</ul></details>}
                  </>
                )}
              </section>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
