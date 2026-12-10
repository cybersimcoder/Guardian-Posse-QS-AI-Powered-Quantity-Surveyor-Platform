import React, { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { CompressionApi, CompressionJob, CompressionMode } from '@/lib/customer-api';

type Api = CompressionApi;
type Config = Awaited<ReturnType<Api['getCompression']>>;
type Props = { api: Api; slug: string; name?: string; logoUrl?: string; accent?: string };
type Pending = { file: File; mode: CompressionMode; crf: number | undefined; requestId: string };

const YELLOW = '#e8c547';
const GREEN = '#1f5f43';
const INK = '#18201b';
const PAPER = '#fbf8ec';
const MODES: { id: CompressionMode; label: string; claim: string; detail: string }[] = [
  { id: 'data-lossless', label: 'Data / lossless', claim: 'Byte restoration', detail: 'Any file. Success means the restored bytes hash identically to the input bytes.' },
  { id: 'video-lossless', label: 'Video / lossless', claim: 'Decoded signal equivalence', detail: 'FFV1 in Matroska. Decoded canonical samples match; the container file itself is not reproduced byte-for-byte.' },
  { id: 'video-lossy', label: 'Video / lossy', claim: 'Measured lossy quality', detail: 'H.264 in Matroska at CRF 18 to 34. Output differs from input; quality is reported only as measured.' },
];
const ACTIVE = new Set(['queued', 'running']);
const STATE_TONE: Record<string, string> = {
  queued: '#8a6d00', running: '#8a6d00', succeeded: GREEN, rejected: '#8a3b12', failed: '#9b1c1c', cancelled: '#55605a', interrupted: '#9b1c1c', deleted: '#55605a',
};

const fmtBytes = (n: number) => `${n.toLocaleString()} B`;
const fmtMs = (n: number) => `${n.toLocaleString(undefined, { maximumFractionDigits: 2 })} ms`;
const fmtDate = (s: string) => { const d = new Date(s); return isNaN(d.getTime()) ? s : d.toLocaleString(); };
const newId = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 15) | 64; bytes[8] = (bytes[8]! & 63) | 128;
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};
const errMsg = (e: unknown, f: string) => (e instanceof Error && e.message ? e.message : f);

export function NucleusWorkspaceOperation({ api, slug, name, logoUrl, accent }: Props) {
  const brand = accent || GREEN;
  const [cfg, setCfg] = useState<Config | null>(null);
  const [loadErr, setLoadErr] = useState('');
  const [mode, setMode] = useState<CompressionMode>('data-lossless');
  const [crf, setCrf] = useState(23);
  const [file, setFile] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [submitErr, setSubmitErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const readSequence = useRef(0);

  const load = useCallback(async () => {
    const ticket = ++readSequence.current;
    try {
      const c = await api.getCompression(slug);
      if (ticket === readSequence.current) { setCfg(c); setLoadErr(''); }
    } catch (e) {
      if (ticket === readSequence.current) setLoadErr(errMsg(e, 'Could not load compression service.'));
    }
  }, [api, slug]);

  useEffect(() => {
    setCfg(null); setSelected(null); setPending(null); setFile(null); setConsent(false); setLoadErr('');
    void load();
    return () => { readSequence.current++; };
  }, [load]);
  const anyActive = !!cfg?.jobs.some(j => ACTIVE.has(j.state) || j.phase === 'deletion-pending' || j.phase === 'retention-expired');
  useEffect(() => {
    const refresh = () => { if (!document.hidden) void load(); };
    const t = window.setInterval(refresh, anyActive ? 2000 : 15_000);
    window.addEventListener('focus', refresh);
    return () => { window.clearInterval(t); window.removeEventListener('focus', refresh); };
  }, [anyActive, load]);

  const jobs = useMemo(() => [...(cfg?.jobs ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [cfg]);
  const current = jobs.find(j => j.id === selected) ?? null;
  const modeInfo = cfg?.modes[mode];
  const tooBig = !!(file && cfg && file.size > cfg.maxBytes);
  const canSubmit = !!cfg && !loadErr && !!file?.size && consent && !!modeInfo?.available && !tooBig && !busy && !pending;

  function upsert(job: CompressionJob) {
    readSequence.current++;
    setCfg(c => c ? { ...c, jobs: [job, ...c.jobs.filter(j => j.id !== job.id)] } : c);
  }

  async function send(p: Pending) {
    setBusy(true); setSubmitErr('');
    try {
      const job = await api.submitCompression(slug, p.file, p.mode, p.crf, p.requestId);
      upsert(job); setSelected(job.id); setPending(null); setFile(null); setConsent(false);
      if (fileRef.current) fileRef.current.value = '';
    } catch (e) {
      setPending(p);
      setSubmitErr(errMsg(e, 'The submission did not receive a response.'));
    } finally { setBusy(false); }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!canSubmit || !file) return;
    void send({ file, mode, crf: mode === 'video-lossy' ? crf : undefined, requestId: newId() });
  }

  async function act(id: string, kind: 'cancel' | 'delete') {
    setActionErr('');
    try { upsert(kind === 'cancel' ? await api.cancelCompression(slug, id) : await api.deleteCompression(slug, id)); setConfirmDelete(null); }
    catch (e) { setActionErr(errMsg(e, `Could not ${kind}.`)); }
  }

  async function download(job: CompressionJob, kind: 'output' | 'restored' | 'receipt' | 'decoder') {
    setActionErr('');
    try {
      const blob = await api.downloadCompression(slug, job.id, kind);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = kind === 'decoder' ? 'nc2f-v1-decode.cjs' : kind === 'receipt' ? `${job.name}.receipt.json` : kind === 'restored' ? `restored-${job.name}` : `${job.name}.${job.mode === 'data-lossless' ? 'nc2' : 'mkv'}`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) { setActionErr(errMsg(e, 'Download failed.')); }
  }

  function startOver() {
    setPending(null); setSubmitErr(''); setFile(null); setConsent(false);
    if (fileRef.current) { fileRef.current.value = ''; fileRef.current.focus(); }
  }

  return (
    <div className="ncx" data-testid="nucleus-compression" style={{ ['--brand' as string]: brand }}>
      <style>{CSS}</style>
      <header className="ncx-head">
        <div className="flex items-center gap-3">
          {logoUrl ? <img src={logoUrl} alt="" className="h-9 w-9 rounded object-contain bg-white/60" /> :
            <span className="ncx-mark" aria-hidden><span /><span /></span>}
          <div>
            <p className="ncx-eyebrow">{name ? `${name} / ` : ''}Nucleus compression console</p>
            <h3 className="ncx-title">Compress, verify, account for every byte</h3>
          </div>
        </div>
        <span className="ncx-stripe" aria-hidden />
      </header>

      {!cfg && !loadErr && <div className="grid gap-3 p-5" aria-label="Loading"><div className="ncx-skel h-6 w-1/2" /><div className="ncx-skel h-24" /><div className="ncx-skel h-16" /></div>}
      {loadErr && !cfg && <div role="alert" className="ncx-alert m-5"><p>{loadErr}</p><button type="button" className="ncx-btn ncx-btn-ghost mt-3" onClick={() => void load()} data-testid="button-compression-retry-load">Retry</button></div>}

      {cfg && <div className="ncx-body">
        <section className="ncx-panel ncx-full" aria-label="Execution target readiness" data-testid="compression-readiness">
          <h4 className="font-semibold">Execution target: {cfg.target}</h4>
          <p className="mt-2 text-sm">Availability checks dependencies, not production acceptance. Missing exact-release signature verification and independent installed-target qualification block production acceptance for this target; this console does not verify either.</p>
          <ul className="mt-3 grid gap-2 text-sm">{MODES.map(m => {
            const evidence = jobs.find(j => j.mode === m.id && j.receipt?.result);
            return <li key={m.id}><strong>{m.label}:</strong> {cfg.modes[m.id]?.available ? 'Dependencies available' : `Unavailable: ${cfg.modes[m.id]?.reason || 'runtime not available'}`}.
              {' '}{evidence ? `Latest retained result: ${evidence.receipt!.result.pcmVerdict} (${fmtDate(evidence.createdAt)}). Historical checksum evidence only.` : 'No verified job result in this owner’s retained history (latest 100 jobs).'}
            </li>;
          })}</ul>
          <p className="mt-3 text-xs">NC2 requires no Codebook. Full Codebook evaluation and independent production promotion are separate. Video uses third-party FFmpeg FFV1/libx264, not Nucleus encoding. No native or hosted fallback is performed.</p>
        </section>
        {loadErr && <div role="alert" className="ncx-alert ncx-full" data-testid="compression-refresh-error">Refresh failed: {loadErr} Previously loaded results may be stale. Submission is paused until access and dependencies can be refreshed.
          <button type="button" className="ncx-btn ncx-btn-ghost mt-2" onClick={() => void load()}>Retry refresh</button>
        </div>}
        <form onSubmit={submit} className="ncx-panel" data-testid="form-compression">
          <p className="ncx-label">1 / Choose what the result must prove</p>
          <div className="ncx-modes" role="radiogroup" aria-label="Compression mode">
            {MODES.map(m => {
              const a = cfg.modes[m.id];
              return <button type="button" role="radio" aria-checked={mode === m.id} key={m.id} data-testid={`mode-${m.id}`}
                className={`ncx-mode ${mode === m.id ? 'is-on' : ''}`} onClick={() => setMode(m.id)} disabled={busy}>
                <span className="ncx-mode-claim">{m.claim}</span>
                <span className="ncx-mode-label">{m.label}</span>
                <span className="ncx-mode-detail">{m.detail}</span>
                {!a?.available && <span className="ncx-mode-off">Unavailable{a?.reason ? `: ${a.reason}` : ''}</span>}
              </button>;
            })}
          </div>

          {mode !== 'data-lossless' && <div className="ncx-note" data-testid="text-video-limits">
            Accepted video: MP4, MOV or MKV containing H.264 or FFV1, 8-bit yuv420p, up to 640x480, 30 fps, 15 seconds, optional mono or stereo audio. Subtitles, extra streams and other formats are rejected.
          </div>}
          {mode === 'video-lossy' && <label className="ncx-crf">
            <span className="flex justify-between text-sm font-semibold"><span>Constant rate factor</span><span className="font-mono">CRF {crf}</span></span>
            <input type="range" min={18} max={34} step={1} value={crf} onChange={e => setCrf(Number(e.target.value))} data-testid="input-crf" disabled={busy} />
            <span className="flex justify-between font-mono text-[11px] opacity-70"><span>18 larger, closer</span><span>34 smaller, coarser</span></span>
          </label>}

          <p className="ncx-label mt-6">2 / Select input</p>
          <label className="ncx-drop">
            <input ref={fileRef} type="file" data-testid="input-compression-file" disabled={busy || !!pending}
              accept={mode === 'data-lossless' ? undefined : '.mp4,.mov,.mkv,video/mp4,video/quicktime,video/x-matroska'}
              onChange={e => { setFile(e.target.files?.[0] ?? null); setSubmitErr(''); }} />
            <span className="font-semibold">{file ? file.name : 'Choose a file'}</span>
            <span className="font-mono text-xs opacity-75">{file ? fmtBytes(file.size) : `Limit ${fmtBytes(cfg.maxBytes)}`}</span>
          </label>
          {tooBig && <p className="ncx-warn">File exceeds the {fmtBytes(cfg.maxBytes)} limit.</p>}

          <p className="ncx-label mt-6">3 / Agree to custody</p>
          <label className="ncx-consent">
            <input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} disabled={busy || !!pending} data-testid="checkbox-custody" />
            <span>I agree this file will be sent to and processed by <strong>{cfg.target}</strong>. Stored copies are kept for up to {cfg.retentionHours} hours unless deleted sooner. Receipts remain after deletion.</span>
          </label>

          {pending ? <div role="alert" className="ncx-alert mt-5" data-testid="status-submission-lost">
            <p className="font-semibold">Submission outcome unknown</p>
            <p className="mt-1 text-sm">{submitErr}</p>
            <p className="mt-1 font-mono text-[11px] break-all">Request {pending.requestId}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className="ncx-btn" disabled={busy} onClick={() => void send(pending)} data-testid="button-retry-same-request">{busy ? 'Retrying' : 'Retry same request'}</button>
              <button type="button" className="ncx-btn ncx-btn-ghost" disabled={busy} onClick={startOver} data-testid="button-abandon-request">Discard and choose again</button>
            </div>
            <p className="mt-2 text-xs opacity-75">Retrying reuses the request identifier, so the service will not create a duplicate job.</p>
          </div> :
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button className="ncx-btn" disabled={!canSubmit} data-testid="button-submit-compression">{busy ? 'Submitting' : 'Submit for compression'}</button>
              {!modeInfo?.available && <span className="text-xs">This mode is not available.</span>}
            </div>}
        </form>

        <section className="ncx-panel ncx-list" aria-label="Jobs">
          <div className="flex items-baseline justify-between"><p className="ncx-label">Jobs</p>
            <button type="button" className="text-xs underline" onClick={() => void load()} data-testid="button-refresh-jobs">Refresh</button></div>
          {jobs.length === 0 ? <div className="ncx-empty" data-testid="empty-jobs"><span className="ncx-mark" aria-hidden><span /><span /></span><p>No jobs yet. Submitted files and their receipts appear here.</p></div> :
            <ul className="mt-3 grid gap-2">{jobs.map(j => <li key={j.id}>
              <button type="button" onClick={() => setSelected(j.id)} data-testid={`row-job-${j.id}`} className={`ncx-row ${selected === j.id ? 'is-on' : ''}`}>
                <span className="truncate font-semibold">{j.name}</span>
                <span className="ncx-pill" style={{ color: STATE_TONE[j.state] }}>{ACTIVE.has(j.state) && <i className="ncx-pulse" />}{j.state}</span>
                <span className="col-span-2 font-mono text-[11px] opacity-70">{j.mode}{j.crf != null ? ` / CRF ${j.crf}` : ''} / {fmtDate(j.createdAt)}</span>
              </button></li>)}</ul>}
        </section>

        {actionErr && <p role="alert" className="ncx-alert ncx-full">{actionErr}</p>}
        {current && <JobDetail job={current} onCancel={() => void act(current.id, 'cancel')} onDownload={k => void download(current, k)}
          confirming={confirmDelete === current.id} onAskDelete={() => setConfirmDelete(current.id)} onKeep={() => setConfirmDelete(null)}
          onDelete={() => void act(current.id, 'delete')} onNewAttempt={startOver} />}
      </div>}
    </div>
  );
}

function JobDetail({ job, onCancel, onDownload, confirming, onAskDelete, onKeep, onDelete, onNewAttempt }: {
  job: CompressionJob; onCancel: () => void; onDownload: (k: 'output' | 'restored' | 'receipt' | 'decoder') => void;
  confirming: boolean; onAskDelete: () => void; onKeep: () => void; onDelete: () => void; onNewAttempt: () => void;
}) {
  const r = job.receipt?.result;
  const active = ACTIVE.has(job.state);
  const failed = ['failed', 'rejected', 'interrupted', 'cancelled'].includes(job.state);
  const filesAvailable = job.state === 'succeeded' && Date.parse(job.expiresAt) > Date.now();
  const claim = MODES.find(m => m.id === job.mode)?.claim;
  const neg = r ? r.netSavingsBytes < 0 : false;
  return <section className="ncx-panel ncx-full ncx-detail" data-testid="panel-job-detail" aria-live="polite">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><p className="ncx-label">{claim}</p><h4 className="text-lg font-semibold break-all">{job.name}</h4>
        <p className="font-mono text-xs opacity-75">State <strong style={{ color: STATE_TONE[job.state] }}>{job.state}</strong> / phase {job.phase || 'none reported'} / expires {fmtDate(job.expiresAt)}</p></div>
      <div className="flex flex-wrap gap-2">
        {active && <button type="button" className="ncx-btn ncx-btn-ghost" onClick={onCancel} data-testid="button-cancel-job">Cancel</button>}
        {filesAvailable && <button type="button" className="ncx-btn" onClick={() => onDownload('output')} data-testid="button-download-output">Output</button>}
        {filesAvailable && r?.restoredSha256 && <button type="button" className="ncx-btn ncx-btn-ghost" onClick={() => onDownload('restored')} data-testid="button-download-restored">Restored data</button>}
        {job.mode === 'data-lossless' && typeof r?.details.decoderSha256 === 'string' && <button type="button" className="ncx-btn ncx-btn-ghost" onClick={() => onDownload('decoder')}>Offline decoder</button>}
        {job.receipt && <button type="button" className="ncx-btn ncx-btn-ghost" onClick={() => onDownload('receipt')} data-testid="button-download-receipt">Receipt</button>}
        {!active && job.state !== 'deleted' && (confirming ?
          <span className="flex gap-2"><button type="button" className="ncx-btn ncx-btn-danger" onClick={onDelete} data-testid="button-confirm-delete">Delete stored copies</button>
            <button type="button" className="ncx-btn ncx-btn-ghost" onClick={onKeep}>Keep</button></span> :
          <button type="button" className="ncx-btn ncx-btn-ghost" onClick={onAskDelete} data-testid="button-delete-job">Delete copies</button>)}
      </div>
    </div>
    {confirming && <p className="mt-2 text-xs">Deletes the submitted copy and generated output after blocking downloads. It does not touch your original file. The receipt is retained.</p>}
    {active && <div className="ncx-progress mt-4" aria-hidden><span /></div>}
    {job.error && <div role="alert" className="ncx-alert mt-4"><p>{job.error}</p></div>}
    {failed && <div className="mt-3 flex items-center gap-3 text-sm"><span>A new attempt requires choosing the file again.</span>
      <button type="button" className="ncx-btn ncx-btn-ghost" onClick={onNewAttempt} data-testid="button-new-attempt">New attempt</button></div>}
    {job.state === 'deleted' && <p className="mt-3 text-sm">{job.phase === 'files-deleted'
      ? 'Stored copies were deleted.' : 'Downloads are blocked. Deletion of stored copies is pending.'} {job.receipt && 'The receipt remains.'}</p>}

    {r && job.receipt && <div className="mt-5 grid gap-4">
      <div className={`ncx-verdict ${neg ? 'is-neg' : ''}`} data-testid="text-net-savings">
        <span className="ncx-label">Net savings including decoder overhead</span>
        <span className="ncx-big">{r.netSavingsBytes.toLocaleString()} B</span>
        <span className="font-mono text-sm">{r.netSavingsPercent.toFixed(2)}%{neg ? ' / output is larger than input' : ''}</span>
      </div>
      <dl className="ncx-grid">
        <Cell k="Encoder" v={r.encoder} /><Cell k="Scope" v={r.scope} /><Cell k="Nucleus" v={r.nucleus} /><Cell k="Policy" v={r.policyId} />
        <Cell k="PCM policy disposition" v={r.pcmVerdict} /><Cell k="Codebook" v="none" />
        <Cell k="Input" v={fmtBytes(r.inputBytes)} /><Cell k="Output" v={fmtBytes(r.outputBytes)} />
        <Cell k="Decoder overhead" v={fmtBytes(r.decoderOverheadBytes)} />
        <Cell k="Encode" v={fmtMs(r.encodeMs)} /><Cell k="Verify" v={fmtMs(r.verifyMs)} /><Cell k="Elapsed" v={fmtMs(r.elapsedMs)} />
      </dl>
      <div className="ncx-baseline"><span className="ncx-label">Baseline comparison</span>
        <p className="font-mono text-sm">{r.baseline.encoder}: {fmtBytes(r.baseline.bytes)} in {fmtMs(r.baseline.encodeMs)}</p></div>
      <p className="text-xs">Encode and verify are process wall times. Elapsed includes input read, checks, baseline and output storage, excluding queue wait and downloads.</p>
      <p className="text-xs">Receipt digest: server-retained SHA-256 checksum, not a signature. This policy result is not encryption, independent PCM approval, release acceptance or a compliance verdict.</p>
      {typeof r.details.decoder === 'string' && <p className="text-sm"><strong>Decoder requirement:</strong> {r.details.decoder}</p>}
      <dl className="ncx-hashes">
        <Hash k="Input SHA-256" v={r.inputSha256} /><Hash k="Output SHA-256" v={r.outputSha256} />
        {r.restoredSha256 && <Hash k="Restored SHA-256" v={r.restoredSha256} match={r.restoredSha256 === r.inputSha256} />}
        <Hash k="Receipt digest" v={job.receipt.digest} />
      </dl>
      {job.mode === 'video-lossless' && <p className="text-xs">Equivalence covers decoded canonical samples, not the original container file.</p>}
      {job.mode === 'video-lossy' && <p className="text-sm"><strong>Measured lossy quality:</strong> {qualityText(r.details.quality)} ·
        reference {qualityText(r.details.baselineQuality)}. No original-byte or lossless verdict.</p>}
      {Object.keys(r.details).length > 0 && <details className="ncx-details"><summary>Result details</summary>
        <pre data-testid="text-result-details">{JSON.stringify(r.details, null, 2)}</pre></details>}
    </div>}
  </section>;
}

function qualityText(value: unknown) {
  if (!value || typeof value !== 'object') return 'not measured';
  const { psnrDb, ssim } = value as { psnrDb?: number | string; ssim?: number };
  if ((typeof psnrDb !== 'number' && psnrDb !== 'infinite') || typeof ssim !== 'number') return 'not measured';
  return `PSNR ${psnrDb === 'infinite' ? 'infinite' : psnrDb.toFixed(2) + ' dB'} / SSIM ${ssim.toFixed(4)}`;
}

function Cell({ k, v }: { k: string; v: string }) { return <div><dt>{k}</dt><dd>{v}</dd></div>; }
function Hash({ k, v, match }: { k: string; v: string; match?: boolean }) {
  return <div><dt>{k}{match !== undefined && <span className={match ? 'ncx-ok' : 'ncx-bad'}>{match ? 'matches input' : 'differs from input'}</span>}</dt><dd>{v}</dd></div>;
}

const CSS = `
.ncx{--y:${YELLOW};--g:${GREEN};--ink:${INK};--paper:${PAPER};font-family:system-ui,sans-serif;color:var(--ink);background:var(--paper);border:1px solid #18201b22;border-radius:14px;overflow:hidden}
.ncx .font-mono,.ncx pre,.ncx dd,.ncx-label,.ncx-eyebrow{font-family:ui-monospace,monospace}
.ncx-head{position:relative;padding:18px 20px;background:linear-gradient(90deg,#f6e9a8,#e4efd9);border-bottom:1px solid #18201b1f}
.ncx-stripe{position:absolute;left:0;right:0;bottom:-1px;height:3px;background:linear-gradient(90deg,var(--y) 0 33%,var(--g) 33% 66%,var(--brand) 66%)}
.ncx-eyebrow{font-size:11px;letter-spacing:.18em;text-transform:uppercase;color:var(--g)}
.ncx-title{font-size:1.3rem;font-weight:700;line-height:1.15;margin-top:2px}
.ncx-mark{display:inline-grid;grid-template-columns:1fr 1fr;width:34px;height:34px;border-radius:8px;overflow:hidden;flex:none}
.ncx-mark span:first-child{background:var(--y)}.ncx-mark span:last-child{background:var(--g)}
.ncx-body{display:grid;gap:16px;padding:16px}@media(min-width:900px){.ncx-body{grid-template-columns:1.5fr 1fr}}
.ncx-full{grid-column:1/-1}
.ncx-panel{background:#fffdf4;border:1px solid #18201b1a;border-radius:12px;padding:18px}
.ncx-label{font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#4b5a50;display:block}
.ncx-modes{display:grid;gap:8px;margin-top:10px}@media(min-width:640px){.ncx-modes{grid-template-columns:repeat(3,1fr)}}
.ncx-mode{text-align:left;display:flex;flex-direction:column;gap:4px;padding:12px;border-radius:10px;border:1.5px solid #18201b22;background:#fff;transition:transform .15s,border-color .15s}
.ncx-mode:hover{transform:translateY(-1px)}.ncx-mode.is-on{border-color:var(--g);background:#f1f7e6;box-shadow:inset 0 3px 0 var(--y)}
.ncx-mode-claim{font-weight:700;font-size:.95rem}.ncx-mode-label{font-family:'Spline Sans Mono',monospace;font-size:11px;color:var(--g)}
.ncx-mode-detail{font-size:12px;line-height:1.4;opacity:.8}.ncx-mode-off{font-size:11px;color:#8a3b12;font-weight:600}
.ncx-note{margin-top:12px;font-size:12.5px;padding:10px 12px;border-left:3px solid var(--y);background:#fbf3cf;border-radius:0 8px 8px 0}
.ncx-crf{display:grid;gap:6px;margin-top:14px}.ncx-crf input{accent-color:var(--g)}
.ncx-drop{display:flex;flex-direction:column;gap:2px;margin-top:10px;padding:16px;border:1.5px dashed #18201b44;border-radius:10px;cursor:pointer;background:#fff}
.ncx-drop:hover{border-color:var(--g)}.ncx-drop input{font-size:12px;margin-bottom:6px}
.ncx-consent{display:flex;gap:10px;align-items:flex-start;margin-top:10px;font-size:13px;line-height:1.45}
.ncx-consent input{margin-top:3px;width:18px;height:18px;accent-color:var(--g);flex:none}
.ncx-btn{min-height:42px;padding:0 16px;border-radius:9px;font-weight:700;font-size:14px;background:var(--g);color:#fbf8ec;border:1.5px solid var(--g);transition:transform .12s}
.ncx-btn:hover:not(:disabled){transform:translateY(-1px)}.ncx-btn:disabled{opacity:.45;cursor:not-allowed}
.ncx-btn-ghost{background:transparent;color:var(--ink);border-color:#18201b40}.ncx-btn-danger{background:#9b1c1c;border-color:#9b1c1c}
.ncx-warn{font-size:12px;color:#9b1c1c;margin-top:6px}
.ncx-alert{border:1px solid #9b1c1c44;background:#fbeae4;color:#5c1414;border-radius:10px;padding:12px;font-size:14px}
.ncx-row{width:100%;display:grid;grid-template-columns:1fr auto;gap:2px 8px;text-align:left;padding:10px 12px;border-radius:9px;border:1px solid #18201b14;background:#fff}
.ncx-row.is-on{border-color:var(--g);box-shadow:inset 3px 0 0 var(--y)}
.ncx-pill{font-family:'Spline Sans Mono',monospace;font-size:11px;font-weight:600;text-transform:uppercase;display:flex;align-items:center;gap:5px}
.ncx-pulse{width:7px;height:7px;border-radius:9px;background:currentColor;animation:ncxp 1.2s infinite}
@keyframes ncxp{50%{opacity:.25;transform:scale(.7)}}
.ncx-empty{display:flex;flex-direction:column;align-items:center;gap:10px;text-align:center;padding:28px 10px;font-size:13px;opacity:.85}
.ncx-progress{height:4px;border-radius:4px;background:#18201b14;overflow:hidden}.ncx-progress span{display:block;height:100%;width:35%;background:linear-gradient(90deg,var(--y),var(--g));animation:ncxs 1.4s ease-in-out infinite}
@keyframes ncxs{from{transform:translateX(-100%)}to{transform:translateX(300%)}}
.ncx-verdict{display:flex;flex-direction:column;gap:2px;padding:14px 16px;border-radius:10px;background:#e8f2dc;border-left:5px solid var(--g)}
.ncx-verdict.is-neg{background:#fbf0d0;border-left-color:#b07800}
.ncx-big{font-size:2rem;font-weight:700;line-height:1.1}
.ncx-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:1px;background:#18201b14;border:1px solid #18201b14;border-radius:10px;overflow:hidden}
@media(min-width:640px){.ncx-grid{grid-template-columns:repeat(4,1fr)}}
.ncx-grid div{background:#fffdf4;padding:10px}.ncx dt{font-size:11px;text-transform:uppercase;letter-spacing:.1em;opacity:.65;display:flex;gap:8px;align-items:center}
.ncx-grid dd{font-size:13px;font-weight:600;word-break:break-word}
.ncx-hashes{display:grid;gap:8px}.ncx-hashes dd{font-size:11.5px;word-break:break-all}
.ncx-ok,.ncx-bad{font-size:10px;padding:1px 6px;border-radius:5px;letter-spacing:.04em}.ncx-ok{background:var(--g);color:#fbf8ec}.ncx-bad{background:#9b1c1c;color:#fbf8ec}
.ncx-baseline{padding:10px 12px;border:1px dashed #18201b33;border-radius:10px}
.ncx-details summary{cursor:pointer;font-weight:600;font-size:13px}.ncx-details pre{margin-top:8px;font-size:11.5px;background:#18201b;color:#eef3df;padding:12px;border-radius:8px;overflow:auto;max-height:320px}
.ncx-skel{border-radius:8px;background:linear-gradient(90deg,#18201b0f,#18201b1f,#18201b0f);background-size:200% 100%;animation:ncxk 1.3s infinite}
@keyframes ncxk{to{background-position:-200% 0}}
`;
