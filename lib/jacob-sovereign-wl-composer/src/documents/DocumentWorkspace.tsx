import { useEffect, useMemo, useRef, useState, type ButtonHTMLAttributes, type FormEvent, type ReactNode } from 'react';
import { useClerk, useUser } from '@clerk/react';
import { useQueryClient } from '@tanstack/react-query';
import {
  useGetWhiteLabelDocuments,
  useChangeWhiteLabelDocuments,
  useRequestWhiteLabelDocumentUpload,
  useCompleteWhiteLabelDocumentUpload,
  getGetWhiteLabelDocumentsQueryKey,
} from '@workspace/api-client-react/documents';
import type {
  DocumentWorkspace as Workspace,
  DocumentWorkspaceChange,
  DocumentMember,
  WorkspaceDocument,
} from '@workspace/api-client-react/documents-types';
import { notificationLabels } from './notification-labels';

const ACCENTS = [
  { id: 'navy', swatch: 'hsl(218 52% 24%)' },
  { id: 'teal', swatch: 'hsl(184 72% 22%)' },
  { id: 'plum', swatch: 'hsl(298 32% 30%)' },
] as const;

const STATUS_LABEL: Record<string, string> = {
  pending_upload: 'Pending upload', available: 'Available', quarantined: 'Quarantined',
  deletion_pending: 'Deletion pending', deleted: 'Deleted',
  invited: 'Invited', active: 'Active', revoked: 'Revoked',
};

function errText(e: unknown): string {
  if (!e) return 'Something went wrong.';
  const anyE = e as { data?: { error?: string; message?: string }; message?: string };
  return anyE.data?.error || anyE.data?.message || anyE.message || 'The request failed.';
}
function bytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1048576) return `${(n / 1024).toFixed(1)} KiB`;
  return `${(n / 1048576).toFixed(2)} MiB`;
}
function when(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}
function ext(name: string) { const i = name.lastIndexOf('.'); return i >= 0 ? name.slice(i).toLowerCase() : ''; }
async function sha256Hex(file: File) {
  const buf = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}
function workspaceUrl() { return `${window.location.origin}${import.meta.env.BASE_URL}documents.html`; }

/* ---------- shared bits ---------- */
function Pill({ status, testId }: { status: string; testId?: string }) {
  return <span className={`gpd-pill ${status}`} data-testid={testId}>{STATUS_LABEL[status] ?? status}</span>;
}
function Btn({ busy, variant = '', children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { busy?: boolean; variant?: string }) {
  return <button type="button" {...rest} className={`gpd-btn ${variant}`} aria-busy={busy || undefined} disabled={rest.disabled || busy}>{children}</button>;
}
function Panel({ title, count, right, children, testId }: { title: string; count?: string; right?: ReactNode; children: ReactNode; testId?: string }) {
  return (
    <section className="gpd-panel" aria-label={title} data-testid={testId}>
      <header className="gpd-panel-head"><h2>{title}</h2>{count && <span className="gpd-count">{count}</span>}{right && <div className="gpd-right">{right}</div>}</header>
      {children}
    </section>
  );
}

type ConfirmState = { title: string; body: string; label: string; danger?: boolean; run: () => Promise<void> } | null;
function Confirm({ state, onClose }: { state: ConfirmState; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { setErr(null); setBusy(false); if (state) cancelRef.current?.focus(); }, [state]);
  useEffect(() => {
    if (!state) return;
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [state, busy, onClose]);
  if (!state) return null;
  return (
    <div className="gpd-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className="gpd-modal" role="alertdialog" aria-modal="true" aria-labelledby="gpd-confirm-title" data-testid="dialog-confirm">
        <h2 id="gpd-confirm-title">{state.title}</h2>
        <p>{state.body}</p>
        {err && <div className="gpd-note err" role="alert">{err}</div>}
        <div className="gpd-modal-actions">
          <button ref={cancelRef} type="button" className="gpd-btn ghost" onClick={onClose} disabled={busy} data-testid="button-confirm-cancel">Cancel</button>
          <Btn variant={state.danger ? 'danger' : ''} busy={busy} data-testid="button-confirm-ok" onClick={async () => {
            setBusy(true); setErr(null);
            try { await state.run(); onClose(); } catch (e) { setErr(errText(e)); setBusy(false); }
          }}>{state.label}</Btn>
        </div>
      </div>
    </div>
  );
}

/* ---------- main ---------- */
export default function DocumentWorkspace() {
  const qc = useQueryClient();
  const { signOut } = useClerk();
  const { user } = useUser();
  const query = useGetWhiteLabelDocuments({ query: { refetchInterval: 15000, queryKey: getGetWhiteLabelDocumentsQueryKey() } });
  const change = useChangeWhiteLabelDocuments();
  const [confirm, setConfirm] = useState<ConfirmState>(null);
  const [signingOut, setSigningOut] = useState(false);

  const refresh = () => qc.invalidateQueries({ queryKey: getGetWhiteLabelDocumentsQueryKey() });
  const send = async (body: Omit<DocumentWorkspaceChange, 'nonCuiAcknowledged'>) => {
    try { return await change.mutateAsync({ data: { ...body, nonCuiAcknowledged: true } }); }
    finally { await refresh(); }
  };

  const ws = query.data;
  const accent = ACCENTS.some((a) => a.id === ws?.accent) ? ws!.accent : 'navy';
  const email = user?.primaryEmailAddress?.emailAddress ?? ws?.me.email ?? '';

  const bar = (
    <header className="gpd-bar">
      <span className="gpd-mark" aria-hidden="true">{(ws?.name || 'GP').slice(0, 2).toUpperCase()}</span>
      <div className="gpd-bar-title">
        <strong data-testid="text-workspace-name">{ws?.name || 'Document room'}</strong>
        <span>CMMC White Label · private document room</span>
      </div>
      <div className="gpd-bar-spacer" />
      <div className="gpd-who">
        {ws && <span className="gpd-pill role" data-testid="text-my-role">{ws.me.role}</span>}
        <span className="gpd-who-email" data-testid="text-account-email">{email}</span>
        <Btn variant="ghost sm" busy={signingOut} data-testid="button-sign-out" onClick={async () => { setSigningOut(true); qc.clear(); try { await signOut(); } finally { setSigningOut(false); } }}>Sign out</Btn>
      </div>
    </header>
  );

  if (query.isLoading) {
    return (
      <div className="gpd" data-accent={accent}>{bar}
        <main className="gpd-main" aria-busy="true" data-testid="status-loading">
          <div className="gpd-col">{[0, 1].map((i) => <div key={i} className="gpd-panel"><div className="gpd-panel-body"><div className="gpd-skel w40" /><div className="gpd-skel w80" /><div className="gpd-skel w60" /><div className="gpd-skel w80" /></div></div>)}</div>
          <div className="gpd-col"><div className="gpd-panel"><div className="gpd-panel-body"><div className="gpd-skel w60" /><div className="gpd-skel w40" /></div></div></div>
        </main>
      </div>
    );
  }
  if (query.isError || !ws) {
    const status = (query.error as { status?: number } | null)?.status;
    const denied = status === 401 || status === 403;
    return (
      <div className="gpd" data-accent={accent}>{bar}
        <main className="gpd-gate" role="alert" data-testid="status-error">
          <div className="gpd-gate-card">
            <p className="gpd-eyebrow">{denied ? 'No access' : 'Unavailable'}</p>
            <h1>{denied ? 'This account has no access to the room' : 'The document room could not load'}</h1>
            <p>{denied ? `Signed in as ${email || 'this account'}. Ask the room owner to invite this exact email address, or sign out and use the invited account.` : errText(query.error)}</p>
            <div className="gpd-row">
              <Btn busy={query.isFetching} onClick={() => query.refetch()} data-testid="button-retry">Try again</Btn>
              <Btn variant="ghost" onClick={() => { qc.clear(); void signOut(); }} data-testid="button-switch-account">Use another account</Btn>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const isOwner = ws.me.role === 'owner';
  const canUpload = ws.me.role !== 'reader';

  return (
    <div className="gpd" data-accent={accent}>
      {bar}
      <main className="gpd-main">
        <div className="gpd-col">
          {ws.nonCuiOnly && <div className="gpd-note warn" data-testid="text-noncui-banner">This room accepts non-CUI material only. Do not upload or share Controlled Unclassified Information.</div>}
          {canUpload && <Uploader ws={ws} refresh={refresh} />}
          <Register ws={ws} send={send} setConfirm={setConfirm} />
        </div>
        <aside className="gpd-col">
          <Members ws={ws} isOwner={isOwner} send={send} setConfirm={setConfirm} />
          <NotificationStatus ws={ws} send={send} />
          {isOwner && <Branding ws={ws} send={send} />}
          <Activity ws={ws} />
        </aside>
      </main>
      <Confirm state={confirm} onClose={() => setConfirm(null)} />
    </div>
  );
}

type Send = (b: Omit<DocumentWorkspaceChange, 'nonCuiAcknowledged'>) => Promise<unknown>;

function NotifyButton({ ws, send, memberId, documentId }: { ws: Workspace; send: Send; memberId: string; documentId?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return <span>
    <Btn variant="ghost sm" busy={busy} disabled={!ws.notificationsConfigured} data-testid={`button-notify-${documentId ?? 'invite'}-${memberId}`}
      onClick={async () => {
        setBusy(true); setError('');
        try { await send({ action: 'notify', memberId, ...(documentId ? { id: documentId } : {}) }); }
        catch (e) { setError(errText(e)); } finally { setBusy(false); }
      }}>Request email notice</Btn>
    {error && <span role="alert" className="gpd-tiny">{error}</span>}
  </span>;
}

function NotificationStatus({ ws, send }: { ws: Workspace; send: Send }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  return <Panel title="Protected email notices" testId="panel-notifications">
    <div className="gpd-panel-body">
      <p className="gpd-tiny">{ws.notificationsConfigured
        ? 'Minimal notices contain only the sign-in address. Current membership and file permissions still apply.'
        : 'Email is not configured for this deployment. No message will be sent. Approved sender, dedicated credential, recipients and target egress are required.'}</p>
      <p className="gpd-tiny">Delivery/read evidence is not collected. A document download record means authorization, not confirmed receipt or reading. Failed/queued notices allow at most three attempts within one hour, at least one minute apart.</p>
      {error && <p role="alert" className="gpd-note err">{error}</p>}
      {(ws.notifications ?? []).slice().reverse().map(n => <div key={n.id} className="gpd-staged" data-testid={`notification-${n.id}`}>
        <strong>{n.documentId ? 'Document notice' : 'Invitation notice'}</strong>
        <div className="gpd-tiny">{ws.members.find(m => m.id === n.memberId)?.email ?? 'Authorized member'} · {when(n.createdAt)}</div>
        <p role="status">{notificationLabels[n.status]}</p>
        <span className="gpd-tiny">{n.attempts} attempts{n.failure ? ` · ${n.failure}` : ''}</span>
        {ws.me.role === 'owner' && n.status !== 'provider_accepted' && n.attempts < 3 &&
          Date.now() - Date.parse(n.createdAt) < 3600000 && <Btn variant="ghost sm" disabled={!ws.notificationsConfigured} busy={busy === n.id}
            data-testid={`button-retry-notification-${n.id}`} onClick={async () => {
              setBusy(n.id); setError('');
              try { await send({ action: 'retryNotification', notificationId: n.id }); }
              catch (e) { setError(errText(e)); } finally { setBusy(null); }
            }}>Retry queued/failed notice</Btn>}
      </div>)}
    </div>
  </Panel>;
}

/* ---------- upload ---------- */
const STEPS = ['Hash', 'Request', 'Transfer', 'Verify'] as const;
type Step = -1 | 0 | 1 | 2 | 3 | 4;

function Uploader({ ws, refresh }: { ws: Workspace; refresh: () => Promise<void> }) {
  const request = useRequestWhiteLabelDocumentUpload();
  const complete = useCompleteWhiteLabelDocumentUpload();
  const [file, setFile] = useState<File | null>(null);
  const [ack, setAck] = useState(false);
  const [returnFor, setReturnFor] = useState('');
  const [step, setStep] = useState<Step>(-1);
  const [msg, setMsg] = useState<{ kind: 'err' | 'ok'; text: string } | null>(null);
  const [over, setOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const busy = step >= 0 && step < 4;
  const allowed = ws.allowedExtensions.map((e) => (e.startsWith('.') ? e : `.${e}`).toLowerCase());

  const pick = (f: File | undefined | null) => {
    setMsg(null); setStep(-1);
    if (!f) return;
    if (!allowed.includes(ext(f.name))) { setFile(null); setMsg({ kind: 'err', text: `${f.name} is not accepted. Allowed: ${allowed.join(', ')}.` }); return; }
    if (f.size < 1) { setFile(null); setMsg({ kind: 'err', text: 'Empty files cannot be uploaded.' }); return; }
    if (f.size > ws.maxBytes) { setFile(null); setMsg({ kind: 'err', text: `${f.name} is ${bytes(f.size)}; the limit is ${bytes(ws.maxBytes)}.` }); return; }
    setFile(f);
  };

  const run = async () => {
    if (!file || !ack) return;
    setMsg(null);
    let id: string | null = null;
    try {
      setStep(0);
      const sha256 = await sha256Hex(file);
      setStep(1);
      const ticket = await request.mutateAsync({ data: { name: file.name, size: file.size, sha256, nonCuiAcknowledged: true,
        ...(returnFor ? { returnFor } : {}) } });
      id = ticket.id;
      await refresh();
      setStep(2);
      const put = await fetch(ticket.uploadUrl, { method: 'PUT', headers: ticket.headers, body: file, credentials: 'omit' });
      if (!put.ok) throw new Error(`Storage rejected the transfer (HTTP ${put.status}). The file is listed as pending; retry it there.`);
      setStep(3);
      const result = await complete.mutateAsync({ id });
      if (result.status === 'quarantined') throw new Error('Verification failed: integrity, file-type or malware checks did not pass. The file was quarantined and is not available.');
      if (result.status !== 'available') throw new Error(`Verification did not finish (status: ${result.status}).`);
      setStep(4);
      setMsg({ kind: 'ok', text: `${file.name} verified and available.` });
      setFile(null); setAck(false); setReturnFor('');
      if (inputRef.current) inputRef.current.value = '';
    } catch (e) {
      setStep(-1);
      setMsg({ kind: 'err', text: errText(e) + (id && !(e instanceof Error && e.message.startsWith('Verification failed')) ? ' Find it under pending uploads to finish or cancel.' : '') });
    } finally { await refresh(); }
  };

  return (
    <Panel title="Add an original" count={`${allowed.join(' ')} · up to ${bytes(ws.maxBytes)}`} testId="panel-upload">
      <div className="gpd-panel-body">
        <label className="gpd-label" htmlFor="return-for">Upload purpose</label>
        <select id="return-for" className="gpd-select" value={returnFor} disabled={busy} onChange={e => setReturnFor(e.target.value)} data-testid="select-return-document">
          <option value="">New original</option>
          {ws.documents.filter(d => d.status === 'available').map(d =>
            <option key={d.id} value={d.id}>Return a document for: {d.name}</option>)}
        </select>
        <p className="gpd-tiny">Returns are new scanned originals under your existing upload role. Owners can see them; no reader is upgraded and no file is overwritten.</p>
        <label className={`gpd-drop${over ? ' over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); if (!busy) pick(e.dataTransfer.files[0]); }}>
          <strong>{file ? file.name : 'Choose a file or drop it here'}</strong>
          <span>{file ? `${bytes(file.size)} · hashed in this browser before transfer` : 'The exact bytes are hashed, transferred, then verified by the server'}</span>
          <input ref={inputRef} className="gpd-sr" type="file" accept={allowed.join(',')} disabled={busy} onChange={(e) => pick(e.target.files?.[0])} data-testid="input-file" />
        </label>
        {(file || msg) && (
          <div className="gpd-staged">
            {file && (
              <>
                <label className="gpd-check">
                  <input type="checkbox" checked={ack} disabled={busy} onChange={(e) => setAck(e.target.checked)} data-testid="checkbox-noncui-upload" />
                  <span>I confirm this file contains no Controlled Unclassified Information (CUI).</span>
                </label>
                <div className="gpd-row">
                  <ol className="gpd-steps grow" aria-label="Upload progress">
                    {STEPS.map((s, i) => <li key={s} className={step === i ? 'on' : step > i ? 'done' : ''}>{s}</li>)}
                  </ol>
                  <Btn variant="ghost" disabled={busy} onClick={() => { setFile(null); setAck(false); setMsg(null); if (inputRef.current) inputRef.current.value = ''; }} data-testid="button-clear-file">Clear</Btn>
                  <Btn busy={busy} disabled={!ack} onClick={run} data-testid="button-upload">Upload and verify</Btn>
                </div>
              </>
            )}
            {msg && <div className={`gpd-note ${msg.kind}`} role={msg.kind === 'err' ? 'alert' : 'status'} data-testid="text-upload-message">{msg.text}</div>}
          </div>
        )}
      </div>
    </Panel>
  );
}

/* ---------- register ---------- */
type Filter = 'all' | 'available' | 'attention' | 'received' | 'shared';

function Register({ ws, send, setConfirm }: { ws: Workspace; send: Send; setConfirm: (c: ConfirmState) => void }) {
  const [filter, setFilter] = useState<Filter>('all');
  const [open, setOpen] = useState<string | null>(null);
  const docs = useMemo(() => ws.documents.filter((d) => d.status !== 'deleted'), [ws.documents]);
  const pending = docs.filter((d) => d.status === 'pending_upload');
  const attention = docs.filter((d) => d.status !== 'available');
  const shown = filter === 'received' ? docs.filter(d => d.status === 'available' && d.uploadedBy !== ws.me.id)
    : filter === 'shared' ? docs.filter(d => d.grants.length > 0)
    : filter === 'all' ? docs.filter((d) => d.status !== 'pending_upload') : filter === 'available' ? docs.filter((d) => d.status === 'available') : attention.filter((d) => d.status !== 'pending_upload');

  return (
    <>
      {pending.length > 0 && (
        <Panel title="Pending uploads" count={`${pending.length} unverified`} testId="panel-pending">
          <div className="gpd-panel-body" style={{ paddingBottom: 0 }}><div className="gpd-note warn">These were requested but not verified. They are not available to anyone until verification succeeds.</div></div>
          <ul className="gpd-docs">{pending.map((d) => <PendingRow key={d.id} doc={d} send={send} setConfirm={setConfirm} />)}</ul>
        </Panel>
      )}
      <Panel title="Documents" count={`${docs.length - pending.length} on record`} testId="panel-documents"
        right={<div className="gpd-filter" role="group" aria-label="Filter documents">
          {(['all', 'available', 'attention', 'received', ...(ws.me.role === 'owner' ? ['shared' as const] : [])] as Filter[]).map((f) => <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)} data-testid={`filter-${f}`}>{f === 'attention' ? 'Needs attention' : f[0].toUpperCase() + f.slice(1)}</button>)}
        </div>}>
        {shown.length === 0 ? (
          <div className="gpd-empty" data-testid="empty-documents">
            <div className="gpd-empty-glyph" aria-hidden="true" />
            <strong>{docs.length === 0 ? 'No documents yet' : 'Nothing in this view'}</strong>
            <p>{ws.me.role === 'reader' ? 'Files appear here once an owner grants you access to them.' : docs.length === 0 ? 'Add an original above. It becomes available once the server verifies its hash.' : 'Try another filter.'}</p>
          </div>
        ) : (
          <ul className="gpd-docs">
            {shown.map((d) => <DocRow key={d.id} doc={d} ws={ws} open={open === d.id} onToggle={() => setOpen(open === d.id ? null : d.id)} send={send} setConfirm={setConfirm} />)}
          </ul>
        )}
      </Panel>
    </>
  );
}

function PendingRow({ doc, send, setConfirm }: { doc: WorkspaceDocument; send: Send; setConfirm: (c: ConfirmState) => void }) {
  const qc = useQueryClient();
  const complete = useCompleteWhiteLabelDocumentUpload();
  const [err, setErr] = useState<string | null>(null);
  const finish = () => {
    setErr(null);
    complete.mutate({ id: doc.id }, {
      onSuccess: (r) => { if (r.status === 'quarantined') setErr('Verification failed: the stored bytes did not match the declared hash. The file was quarantined.'); else if (r.status !== 'available') setErr(`Not yet verified (status: ${r.status}). The transfer may not have finished; upload the file again if needed.`); },
      onError: (e) => setErr(errText(e)),
      onSettled: () => qc.invalidateQueries({ queryKey: getGetWhiteLabelDocumentsQueryKey() }),
    });
  };
  return (
    <li className="gpd-doc" data-testid={`row-pending-${doc.id}`}>
      <div className="gpd-doc-line">
        <span className="gpd-ext">{ext(doc.name).slice(1) || 'file'}</span>
        <div style={{ minWidth: 0 }}>
          <div className="gpd-doc-name">{doc.name}</div>
          <div className="gpd-doc-meta"><span>{bytes(doc.size)}</span><span>requested {when(doc.createdAt)}</span></div>
        </div>
        <Pill status={doc.status} />
        <div className="gpd-doc-actions">
          <Btn variant="sm" busy={complete.isPending} onClick={finish} data-testid={`button-finish-${doc.id}`}>{err ? 'Retry verification' : 'Finish verification'}</Btn>
          {doc.canManage && <Btn variant="ghost danger sm" data-testid={`button-cancel-${doc.id}`} onClick={() => setConfirm({ title: 'Cancel this upload?', body: `${doc.name} will be removed. The server will confirm when the deletion is complete.`, label: 'Cancel upload', danger: true, run: async () => { await send({ action: 'delete', id: doc.id }); } })}>Cancel</Btn>}
        </div>
      </div>
      {err && <div className="gpd-doc-detail"><div className="gpd-note err" role="alert">{err}</div></div>}
    </li>
  );
}

function DocRow({ doc, ws, open, onToggle, send, setConfirm }: { doc: WorkspaceDocument; ws: Workspace; open: boolean; onToggle: () => void; send: Send; setConfirm: (c: ConfirmState) => void }) {
  const [dl, setDl] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);
  const [name, setName] = useState(doc.name);
  const [renaming, setRenaming] = useState(false);
  const [grantTo, setGrantTo] = useState('');
  const [grantAck, setGrantAck] = useState(false);
  const [granting, setGranting] = useState(false);
  const [revoking, setRevoking] = useState<string | null>(null);
  const isOwner = ws.me.role === 'owner';
  useEffect(() => { setName(doc.name); }, [doc.name]);

  const memberLabel = (g: string) => ws.members.find((m) => m.id === g || m.email === g)?.email ?? g;
  const grantable = ws.members.filter((m) => m.status === 'active' && m.role !== 'owner' && m.id !== doc.uploadedBy &&
    (!doc.grants.includes(m.id) || Date.parse(doc.grantExpirations?.[m.id] ?? '') <= Date.now()));

  const download = async () => {
    setDl(true); setErr(null);
    try {
      const res = await fetch(`/api/white-label-documents/${encodeURIComponent(doc.id)}/download`, { credentials: 'include' });
      if (!res.ok) throw new Error(res.status === 403 ? 'You no longer have access to this file.' : `Download failed (HTTP ${res.status}).`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = doc.name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (e) { setErr(errText(e)); } finally { setDl(false); }
  };
  const act = async (fn: () => Promise<unknown>, setBusy: (b: boolean) => void, ok?: string) => {
    setBusy(true); setErr(null); setOkMsg(null);
    try { await fn(); if (ok) setOkMsg(ok); return true; } catch (e) { setErr(errText(e)); return false; } finally { setBusy(false); }
  };
  const del = () => setConfirm({
    title: doc.status === 'deletion_pending' ? 'Retry deletion?' : 'Delete this document?',
    body: `${doc.name} will become inaccessible immediately. Cleanup may stay pending for six minutes after upload; retry it here. Backup and provider-retained copies follow their retention policy.`,
    label: doc.status === 'deletion_pending' ? 'Retry deletion' : 'Delete', danger: true,
    run: async () => { await send({ action: 'delete', id: doc.id }); },
  });

  return (
    <li className="gpd-doc" data-open={open} data-testid={`row-document-${doc.id}`}>
      <div className="gpd-doc-line">
        <span className="gpd-ext">{ext(doc.name).slice(1) || 'file'}</span>
        <div style={{ minWidth: 0 }}>
          <div className="gpd-doc-name" data-testid={`text-document-name-${doc.id}`}>{doc.name}</div>
          {doc.returnFor && <div className="gpd-tiny">Returned for {ws.documents.find(d => d.id === doc.returnFor)?.name ?? 'an earlier authorized document'}</div>}
          <div className="gpd-doc-meta"><span>{bytes(doc.size)}</span><span>{ws.members.find(m => m.id === doc.uploadedBy)?.email ?? 'Organization member'}</span><span>{when(doc.createdAt)}</span>{isOwner && <span>{doc.grants.length} granted</span>}</div>
        </div>
        <Pill status={doc.status} testId={`status-document-${doc.id}`} />
        <div className="gpd-doc-actions">
          {doc.status === 'available' && <Btn variant="sm" busy={dl} onClick={download} data-testid={`button-download-${doc.id}`}>Download</Btn>}
          {doc.status === 'deletion_pending' && doc.canManage && <Btn variant="danger ghost sm" onClick={del} data-testid={`button-retry-delete-${doc.id}`}>Retry deletion</Btn>}
          <Btn variant="ghost sm" aria-expanded={open} onClick={onToggle} data-testid={`button-details-${doc.id}`}>{open ? 'Close' : 'Details'}</Btn>
        </div>
      </div>
      {err && !open && <div className="gpd-doc-detail"><div className="gpd-note err" role="alert">{err}</div></div>}
      {open && (
        <div className="gpd-doc-detail">
          <div>
            <span className="gpd-label">SHA-256 of original</span>
            <div className="gpd-hash" data-testid={`text-sha-${doc.id}`}>{doc.sha256}</div>
          </div>
          {doc.status === 'quarantined' && <div className="gpd-note err">This file failed verification and cannot be downloaded or shared.</div>}
          {doc.status === 'deletion_pending' && <div className="gpd-note warn">Deletion has been requested but not confirmed. The file is not yet removed.</div>}
          <div>
            <span className="gpd-label">Who can open this file</span>
            <div className="gpd-access">
              {ws.members.filter((m) => m.role === 'owner' && m.status === 'active').map((m) => <span key={m.id} className="gpd-chip static">{m.email} · owner</span>)}
              {doc.grants.map((g) => (
                <div key={g} className="gpd-access-member">
                <span className="gpd-chip" data-testid={`chip-grant-${doc.id}-${g}`}>{memberLabel(g)}
                  {doc.grantExpirations?.[g] && <span> · expires {when(doc.grantExpirations[g])}</span>}
                  {isOwner && <button type="button" aria-label={`Revoke access for ${memberLabel(g)}`} disabled={revoking === g} data-testid={`button-revoke-grant-${doc.id}-${g}`}
                    onClick={() => act(() => send({ action: 'revokeGrant', id: doc.id, memberId: ws.members.find((m) => m.id === g || m.email === g)?.id ?? g }), (b) => setRevoking(b ? g : null), 'Access revoked.')}>×</button>}
                </span>
                {isOwner && doc.status === 'available' && <NotifyButton ws={ws} send={send} memberId={g} documentId={doc.id} />}
                </div>
              ))}
              {isOwner && ws.members.filter(m => m.id === doc.uploadedBy && m.role === 'contributor' && m.status === 'active')
                .map(m => <span key={m.id} className="gpd-chip static">{m.email} · contributor who uploaded</span>)}
              {doc.grants.length === 0 && <span className="gpd-tiny">{isOwner
                ? 'No explicit member grants. Owners and the active contributor who uploaded retain access.'
                : 'You can open this file under your current access. Other member permissions are visible only to owners.'}</span>}
            </div>
          </div>
          {isOwner && doc.status === 'available' && (
            <div style={{ display: 'grid', gap: '.6rem' }}>
              <span className="gpd-label" style={{ marginBottom: 0 }}>Grant access for 7 days</span>
              {grantable.length === 0 ? <span className="gpd-tiny">No additional active members are eligible. Invited members must sign in first.</span> : (
                <>
                  <label className="gpd-check">
                    <input type="checkbox" checked={grantAck} onChange={(e) => setGrantAck(e.target.checked)} data-testid={`checkbox-noncui-grant-${doc.id}`} />
                    <span>I confirm this file contains no CUI and may be shared with the selected member.</span>
                  </label>
                  <div className="gpd-row">
                    <select className="gpd-select grow" value={grantTo} onChange={(e) => setGrantTo(e.target.value)} aria-label="Member to grant" data-testid={`select-grant-${doc.id}`}>
                      <option value="">Choose a member</option>
                      {grantable.map((m) => <option key={m.id} value={m.id}>{m.email} ({m.role}{m.status === 'invited' ? ', invited' : ''})</option>)}
                    </select>
                    <Btn busy={granting} disabled={!grantTo || !grantAck} data-testid={`button-grant-${doc.id}`}
                      onClick={async () => { if (await act(() => send({ action: 'grant', id: doc.id, memberId: grantTo }), setGranting, 'Access granted.')) { setGrantTo(''); setGrantAck(false); } }}>Grant</Btn>
                  </div>
                </>
              )}
            </div>
          )}
          {doc.canManage && doc.status !== 'deletion_pending' && (
            <form className="gpd-row" onSubmit={async (e) => { e.preventDefault(); const n = name.trim(); if (!n || n === doc.name) return; await act(() => send({ action: 'rename', id: doc.id, name: n }), setRenaming, 'Renamed.'); }}>
              <div className="grow"><label className="gpd-label" htmlFor={`rn-${doc.id}`}>Display name</label><input id={`rn-${doc.id}`} className="gpd-input" maxLength={160} value={name} onChange={(e) => setName(e.target.value)} data-testid={`input-rename-${doc.id}`} /></div>
              <Btn type="submit" variant="ghost" busy={renaming} disabled={!name.trim() || name.trim() === doc.name} data-testid={`button-rename-${doc.id}`}>Rename</Btn>
              <Btn variant="danger ghost" onClick={del} data-testid={`button-delete-${doc.id}`}>Delete</Btn>
            </form>
          )}
          {err && <div className="gpd-note err" role="alert">{err}</div>}
          {okMsg && <div className="gpd-note ok" role="status">{okMsg}</div>}
        </div>
      )}
    </li>
  );
}

/* ---------- members ---------- */
function Members({ ws, isOwner, send, setConfirm }: { ws: Workspace; isOwner: boolean; send: Send; setConfirm: (c: ConfirmState) => void }) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'reader' | 'contributor'>('reader');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [invited, setInvited] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const list: DocumentMember[] = isOwner ? ws.members : ws.members.filter((m) => m.id === ws.me.id);

  const invite = async (e: FormEvent) => {
    e.preventDefault();
    const v = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) { setErr('Enter a valid email address.'); return; }
    setBusy(true); setErr(null); setInvited(null); setCopied(false);
    try { await send({ action: 'invite', email: v, role }); setInvited(v); setEmail(''); }
    catch (x) { setErr(errText(x)); } finally { setBusy(false); }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(workspaceUrl()); setCopied(true); } catch { setErr('Copy failed. Select the address and copy it manually.'); }
  };

  return (
    <Panel title={isOwner ? 'Members' : 'Your membership'} count={isOwner ? `${ws.members.filter((m) => m.status !== 'revoked').length} with access` : undefined} testId="panel-members">
      <ul className="gpd-list">
        {list.map((m) => (
          <li key={m.id} className="gpd-member" data-testid={`row-member-${m.id}`}>
            <span className="gpd-avatar" aria-hidden="true">{m.email.slice(0, 2)}</span>
            <div style={{ minWidth: 0 }}>
              <div className="gpd-member-email">{m.email}{m.id === ws.me.id && <span className="gpd-tiny"> (you)</span>}</div>
              <div className="gpd-member-sub"><span className="gpd-pill role">{m.role}</span><Pill status={m.status} testId={`status-member-${m.id}`} /></div>
              {isOwner && m.status === 'invited' && <NotifyButton ws={ws} send={send} memberId={m.id} />}
            </div>
            {isOwner && m.role !== 'owner' && m.status !== 'revoked' && (
              <Btn variant="danger ghost sm" data-testid={`button-revoke-member-${m.id}`} onClick={() => setConfirm({ title: 'Revoke membership?', body: `${m.email} will lose access to this room and every file granted to them.`, label: 'Revoke', danger: true, run: async () => { await send({ action: 'revokeMember', memberId: m.id }); } })}>Revoke</Btn>
            )}
          </li>
        ))}
      </ul>
      {isOwner && (
        <div className="gpd-panel-body" style={{ borderTop: '1px solid hsl(var(--rule-soft))', display: 'grid', gap: '.65rem' }}>
          <form onSubmit={invite} style={{ display: 'grid', gap: '.6rem' }}>
            <div><label className="gpd-label" htmlFor="gpd-invite-email">Invite by verified email</label>
              <input id="gpd-invite-email" className="gpd-input" type="email" maxLength={254} autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="colleague@yourorg.example" data-testid="input-invite-email" /></div>
            <div className="gpd-row">
              <select className="gpd-select grow" value={role} onChange={(e) => setRole(e.target.value as 'reader' | 'contributor')} aria-label="Role" data-testid="select-invite-role">
                <option value="reader">Reader · opens granted files</option>
                <option value="contributor">Contributor · adds own files</option>
              </select>
              <Btn type="submit" busy={busy} disabled={!email.trim()} data-testid="button-invite">Record invite</Btn>
            </div>
          </form>
          <p className="gpd-tiny">Recording an invitation sends no email. Use its separate notice control if mail is configured. Invitations expire after 7 days. Revoke and invite again if needed.</p>
          {err && <div className="gpd-note err" role="alert">{err}</div>}
          {invited && (
            <div className="gpd-note info" role="status" data-testid="text-invite-recorded">
              Invitation recorded for <b>{invited}</b>. No email was sent. Send them this address and ask them to sign in with that exact email:
              <div className="gpd-row" style={{ marginTop: '.5rem' }}>
                <input className="gpd-input grow mono" readOnly value={workspaceUrl()} onFocus={(e) => e.currentTarget.select()} aria-label="Room address" data-testid="input-workspace-url" />
                <Btn variant="sm" onClick={copy} data-testid="button-copy-url">{copied ? 'Copied' : 'Copy'}</Btn>
              </div>
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}

/* ---------- branding ---------- */
function Branding({ ws, send }: { ws: Workspace; send: Send }) {
  const [name, setName] = useState(ws.name);
  const [accent, setAccent] = useState(ws.accent);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'err' | 'ok'; text: string } | null>(null);
  useEffect(() => { setName(ws.name); setAccent(ws.accent); }, [ws.name, ws.accent]);
  const dirty = name.trim() !== ws.name || accent !== ws.accent;
  return (
    <Panel title="Room identity" testId="panel-branding">
      <form className="gpd-panel-body" style={{ display: 'grid', gap: '.75rem' }} onSubmit={async (e) => {
        e.preventDefault(); if (!name.trim()) return;
        setBusy(true); setMsg(null);
        try { await send({ action: 'branding', name: name.trim(), accent }); setMsg({ kind: 'ok', text: 'Room identity saved.' }); }
        catch (x) { setMsg({ kind: 'err', text: errText(x) }); } finally { setBusy(false); }
      }}>
        <div><label className="gpd-label" htmlFor="gpd-org">Organization display name</label>
          <input id="gpd-org" className="gpd-input" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} data-testid="input-org-name" /></div>
        <div>
          <span className="gpd-label" id="gpd-accent-l">Accent</span>
          <div className="gpd-swatches" role="radiogroup" aria-labelledby="gpd-accent-l">
            {ACCENTS.map((a) => <button key={a.id} type="button" role="radio" aria-checked={accent === a.id} className="gpd-swatch" onClick={() => setAccent(a.id)} data-testid={`radio-accent-${a.id}`}><i style={{ background: a.swatch }} />{a.id}</button>)}
          </div>
        </div>
        <Btn type="submit" busy={busy} disabled={!dirty || !name.trim()} data-testid="button-save-branding">Save identity</Btn>
        {msg && <div className={`gpd-note ${msg.kind}`} role={msg.kind === 'err' ? 'alert' : 'status'}>{msg.text}</div>}
      </form>
    </Panel>
  );
}

/* ---------- activity ---------- */
function Activity({ ws }: { ws: Workspace }) {
  const items = useMemo(() => [...ws.activity].sort((a, b) => b.at.localeCompare(a.at)), [ws.activity]);
  return (
    <Panel title="Activity" count={`${items.length} recorded`} testId="panel-activity">
      {items.length === 0 ? (
        <div className="gpd-empty"><strong>No activity recorded</strong><p>Uploads, grants, invitations and deletions appear here as the server records them.</p></div>
      ) : (
        <ol className="gpd-list gpd-activity">
          {items.map((a) => (
            <li key={a.id} className="gpd-act" data-testid={`row-activity-${a.id}`}>
              <time dateTime={a.at}>{when(a.at)}</time>
              <div><b>{ws.members.find(m => m.id === a.actor)?.email ?? 'Organization member'}</b> {a.action.replaceAll('_', ' ')} <span className="t" title={a.target}>{ws.documents.find(d => d.id === a.target)?.name ?? ws.members.find(m => m.id === a.target)?.email ?? a.target}</span></div>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}
