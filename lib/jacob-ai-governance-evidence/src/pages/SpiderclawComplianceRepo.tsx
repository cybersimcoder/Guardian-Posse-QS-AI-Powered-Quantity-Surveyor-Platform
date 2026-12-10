/**
 * Compliance Posture Repository — VeriGate CRTA Document Integrity
 *
 * Every compliance document (SpiderClaw-gathered or OTComply-parsed) is
 * anchored with a CRTA receipt when approved. No document may change without
 * a formal Change Order — proven via hash-chain replay at any time.
 */
import { useState, useEffect, useCallback } from "react";
import { getApiBase, apiHeaders } from "@/lib/api";

const API = getApiBase();

// ── Types ────────────────────────────────────────────────────────────────────
interface AnchoredDoc {
  id: string;
  doc_id: string;
  doc_source: "spiderclaw" | "otcomply" | "manual";
  doc_label: string;
  framework: string;
  content_hash: string;
  crta_tag: string;
  crta_serial: number;
  crta_receipt: Record<string, unknown>;
  anchored_at: string;
  anchored_by: string;
  gp_synced: boolean;
  status: "anchored" | "drift" | "superseded";
}

interface ChangeOrder {
  id: string;
  doc_id: string;
  doc_label: string;
  reason: string;
  new_hash: string | null;
  requested_by: string;
  approved_by: string | null;
  status: "pending" | "approved" | "rejected" | "executed";
  created_at: string;
  resolved_at: string | null;
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function fmtTs(iso: string) {
  return new Date(iso).toLocaleString("en-US", {
    month: "short", day: "numeric", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}
function shortHash(h: string) { return h.slice(0, 8) + "…" + h.slice(-6); }

const SOURCE_LABELS: Record<string, string> = {
  spiderclaw: "SpiderClaw",
  otcomply:   "OTComply",
  manual:     "Manual",
};
const SOURCE_COLORS: Record<string, string> = {
  spiderclaw: "bg-emerald-900/50 text-emerald-300 border-emerald-700/50",
  otcomply:   "bg-blue-900/50 text-blue-300 border-blue-700/50",
  manual:     "bg-zinc-800 text-zinc-300 border-zinc-600",
};
const STATUS_COLORS: Record<string, string> = {
  anchored:   "bg-emerald-900/40 text-emerald-300 border-emerald-700/40",
  drift:      "bg-red-900/50 text-red-300 border-red-700/50",
  superseded: "bg-zinc-800 text-zinc-400 border-zinc-600",
};
const CO_STATUS_COLORS: Record<string, string> = {
  pending:  "bg-amber-900/40 text-amber-300 border-amber-700/40",
  approved: "bg-emerald-900/40 text-emerald-300 border-emerald-700/40",
  rejected: "bg-red-900/40 text-red-300 border-red-700/40",
  executed: "bg-blue-900/40 text-blue-300 border-blue-700/40",
};

const FRAMEWORKS = [
  "CMMC L1","CMMC L2","FedRAMP Moderate","NERC CIP","NRC 73.54",
  "cATO","SOC 2","ISO 42001","NIST AI RMF","General",
];

// ── Component ─────────────────────────────────────────────────────────────────
export default function SpiderclawComplianceRepo() {
  const [docs, setDocs]         = useState<AnchoredDoc[]>([]);
  const [orders, setOrders]     = useState<ChangeOrder[]>([]);
  const [tab, setTab]           = useState<"repo" | "orders">("repo");
  const [loading, setLoading]   = useState(true);
  const [syncing, setSyncing]   = useState(false);
  const [scanning, setScanning] = useState(false);
  const [syncMsg, setSyncMsg]   = useState("");
  const [expandedReceipt, setExpandedReceipt] = useState<string | null>(null);

  // Anchor modal
  const [showAnchor, setShowAnchor]   = useState(false);
  const [anchorDocId, setAnchorDocId] = useState("");
  const [anchorLabel, setAnchorLabel] = useState("");
  const [anchorSource, setAnchorSource] = useState("spiderclaw");
  const [anchorFramework, setAnchorFramework] = useState("CMMC L2");
  const [anchorContent, setAnchorContent] = useState("");
  const [anchorCoId, setAnchorCoId]   = useState("");
  const [anchorErr, setAnchorErr]     = useState("");
  const [anchorBusy, setAnchorBusy]   = useState(false);

  // Change order modal
  const [showCo, setShowCo]       = useState(false);
  const [coDocId, setCoDocId]     = useState("");
  const [coDocLabel, setCoDocLabel] = useState("");
  const [coReason, setCoReason]   = useState("");
  const [coErr, setCoErr]         = useState("");
  const [coBusy, setCoBusy]       = useState(false);

  const adminKey = () =>
    (document.cookie.match(/gp_admin_key=([^;]+)/) ?? [])[1] ?? "";

  const adminHeaders = (): Record<string, string> => {
    const key = adminKey();
    return key ? { "x-admin-key": key } : {};
  };

  const load = useCallback(async () => {
    try {
      const [dr, cr] = await Promise.all([
        fetch(`${API}api/compliance-repo/docs`,          { headers: apiHeaders() }),
        fetch(`${API}api/compliance-repo/change-orders`, { headers: apiHeaders() }),
      ]);
      if (dr.ok) { const d = await dr.json(); setDocs(d.docs ?? []); }
      if (cr.ok) { const d = await cr.json(); setOrders(d.changeOrders ?? []); }
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const id = setInterval(load, 30_000);
    return () => clearInterval(id);
  }, [load]);

  async function doAnchor() {
    setAnchorErr(""); setAnchorBusy(true);
    try {
      const r = await fetch(`${API}api/compliance-repo/anchor`, {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json", ...adminHeaders() },
        body: JSON.stringify({
          docId:         anchorDocId,
          docLabel:      anchorLabel,
          docSource:     anchorSource,
          framework:     anchorFramework,
          content:       anchorContent,
          changeOrderId: anchorCoId || undefined,
        }),
      });
      const d = await r.json();
      if (!r.ok) { setAnchorErr(d.error ?? "Anchor failed."); return; }
      setShowAnchor(false);
      setAnchorDocId(""); setAnchorLabel(""); setAnchorContent(""); setAnchorCoId("");
      await load();
    } finally { setAnchorBusy(false); }
  }

  async function doCreateCo() {
    setCoErr(""); setCoBusy(true);
    try {
      const r = await fetch(`${API}api/compliance-repo/change-order`, {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ docId: coDocId, reason: coReason }),
      });
      const d = await r.json();
      if (!r.ok) { setCoErr(d.error ?? "Failed."); return; }
      setShowCo(false); setCoDocId(""); setCoDocLabel(""); setCoReason("");
      await load();
    } finally { setCoBusy(false); }
  }

  async function approveOrder(id: string) {
    await fetch(`${API}api/compliance-repo/change-order/${id}/approve`, {
      method: "PUT", credentials: "include",
      headers: adminHeaders(),
    });
    await load();
  }

  async function rejectOrder(id: string) {
    await fetch(`${API}api/compliance-repo/change-order/${id}/reject`, {
      method: "PUT", credentials: "include",
      headers: adminHeaders(),
    });
    await load();
  }

  async function syncGp() {
    setSyncing(true); setSyncMsg("");
    try {
      const r = await fetch(`${API}api/compliance-repo/sync-gp`, {
        method: "POST", credentials: "include",
        headers: adminHeaders(),
      });
      const d = await r.json();
      setSyncMsg(
        d.message ??
        (d.ok
          ? `Synced ${d.synced} receipt(s) to gpcybersecurity.com`
          : `GP returned ${d.gpStatus} — receipts queued locally`)
      );
      await load();
    } finally { setSyncing(false); }
  }

  async function driftScan() {
    setScanning(true);
    try {
      await fetch(`${API}api/compliance-repo/drift-scan`, {
        method: "POST", credentials: "include",
        headers: adminHeaders(),
      });
      await load();
    } finally { setScanning(false); }
  }

  function openCo(doc: AnchoredDoc) {
    setCoDocId(doc.doc_id);
    setCoDocLabel(doc.doc_label);
    setCoReason("");
    setShowCo(true);
  }

  const anchoredCount = docs.filter(d => d.status === "anchored").length;
  const driftCount    = docs.filter(d => d.status === "drift").length;
  const pendingCount  = orders.filter(o => o.status === "pending").length;

  return (
    <div className="min-h-screen bg-background text-foreground">

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="border-b border-border bg-card/50 backdrop-blur-sm px-6 py-4">
        <div className="max-w-7xl mx-auto">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />
                <span className="text-[11px] font-mono uppercase tracking-[0.2em] text-primary">
                  SpiderClaw™ · VeriGate CRTA · ECO Change Management
                </span>
              </div>
              <h1 className="text-2xl font-display font-bold tracking-tight">
                Compliance Posture Repository
              </h1>
              <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
                SpiderClaw and OTComply evidence documents are hash-anchored via CRTA chain receipts.
                No document may change without a formal Change Order — posture provable via independent hash replay.
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                onClick={driftScan}
                disabled={scanning}
                className="px-3 py-1.5 text-xs font-mono uppercase tracking-widest border border-amber-700/50 text-amber-300 bg-amber-900/20 rounded hover:bg-amber-900/40 transition disabled:opacity-50"
              >
                {scanning ? "Scanning…" : "Drift Scan"}
              </button>
              <button
                onClick={syncGp}
                disabled={syncing}
                className="px-3 py-1.5 text-xs font-mono uppercase tracking-widest border border-primary/50 text-primary bg-primary/10 rounded hover:bg-primary/20 transition disabled:opacity-50"
              >
                {syncing ? "Syncing…" : "↑ Sync to GP"}
              </button>
              <button
                onClick={() => setShowAnchor(true)}
                className="px-3 py-1.5 text-xs font-mono uppercase tracking-widest border border-emerald-700/50 text-emerald-300 bg-emerald-900/20 rounded hover:bg-emerald-900/40 transition"
              >
                + Anchor Document
              </button>
            </div>
          </div>

          {syncMsg && (
            <div className="mt-3 px-3 py-2 rounded border border-primary/30 bg-primary/5 text-xs font-mono text-primary">
              {syncMsg}
            </div>
          )}

          {/* Stats */}
          <div className="mt-4 flex flex-wrap gap-3">
            {[
              { label: "Anchored", value: anchoredCount, color: "text-emerald-400" },
              { label: "Drift Detected", value: driftCount, color: driftCount > 0 ? "text-red-400" : "text-muted-foreground" },
              { label: "Pending Orders", value: pendingCount, color: pendingCount > 0 ? "text-amber-400" : "text-muted-foreground" },
              { label: "Total in Chain", value: docs.length, color: "text-foreground" },
            ].map(s => (
              <div key={s.label} className="bg-card border border-border rounded px-3 py-2 min-w-[110px]">
                <div className={`text-xl font-mono font-bold ${s.color}`}>{s.value}</div>
                <div className="text-[11px] font-mono uppercase tracking-widest text-muted-foreground">{s.label}</div>
              </div>
            ))}
          </div>

          {/* Tabs */}
          <div className="mt-4 flex gap-1 border-b border-border">
            {(["repo", "orders"] as const).map(t => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`px-4 py-2 text-xs font-mono uppercase tracking-widest border-b-2 transition -mb-px ${
                  tab === t
                    ? "border-primary text-primary"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                {t === "repo" ? `Repository (${docs.length})` : `Change Orders (${orders.length})`}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ── Body ─────────────────────────────────────────────────────────────── */}
      <div className="max-w-7xl mx-auto px-6 py-6">
        {loading && (
          <div className="text-center py-20 text-muted-foreground font-mono text-sm">
            Loading repository…
          </div>
        )}

        {/* ── Repository Tab ──────────────────────────────────────────────── */}
        {!loading && tab === "repo" && (
          <>
            {docs.length === 0 ? (
              <div className="border border-dashed border-border rounded-lg p-12 text-center">
                <div className="text-4xl mb-3">🔒</div>
                <div className="text-sm font-mono text-muted-foreground mb-4">
                  No documents anchored yet. Use "+ Anchor Document" to commit the first CRTA receipt.
                </div>
                <button
                  onClick={() => setShowAnchor(true)}
                  className="px-4 py-2 text-xs font-mono uppercase tracking-widest bg-emerald-900/30 border border-emerald-700/50 text-emerald-300 rounded hover:bg-emerald-900/50 transition"
                >
                  Anchor First Document
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                {docs.map(doc => (
                  <div
                    key={doc.doc_id}
                    className={`border rounded-lg bg-card/50 overflow-hidden transition ${
                      doc.status === "drift" ? "border-red-700/50" : "border-border"
                    }`}
                  >
                    <div className="px-4 py-3 flex items-center gap-3 flex-wrap">
                      {/* Source */}
                      <span className={`px-2 py-0.5 rounded-full border text-[11px] font-mono uppercase tracking-widest shrink-0 ${SOURCE_COLORS[doc.doc_source] ?? SOURCE_COLORS.manual}`}>
                        {SOURCE_LABELS[doc.doc_source] ?? doc.doc_source}
                      </span>

                      {/* Label + meta */}
                      <div className="flex-1 min-w-0">
                        <div className="font-mono font-semibold text-sm truncate">{doc.doc_label}</div>
                        <div className="text-[11px] font-mono text-muted-foreground flex items-center gap-2 flex-wrap mt-0.5">
                          <span className="opacity-70">{doc.doc_id}</span>
                          <span className="opacity-30">·</span>
                          <span>{doc.framework}</span>
                          <span className="opacity-30">·</span>
                          <span title={doc.content_hash}>SHA-256: {shortHash(doc.content_hash)}</span>
                          <span className="opacity-30">·</span>
                          <span>Serial #{doc.crta_serial}</span>
                        </div>
                      </div>

                      {/* Status */}
                      <span className={`px-2 py-0.5 rounded-full border text-[11px] font-mono uppercase tracking-widest shrink-0 ${STATUS_COLORS[doc.status] ?? ""}`}>
                        {doc.status === "anchored" ? "✓ Anchored" : doc.status === "drift" ? "⚠ Drift Detected" : "Superseded"}
                      </span>

                      {/* GP sync dot */}
                      <span
                        className={`h-2 w-2 rounded-full shrink-0 ${doc.gp_synced ? "bg-primary" : "bg-zinc-600"}`}
                        title={doc.gp_synced ? "Synced to gpcybersecurity.com" : "Not yet synced to GP"}
                      />

                      {/* Timestamp */}
                      <span className="text-[11px] font-mono text-muted-foreground whitespace-nowrap shrink-0">
                        {fmtTs(doc.anchored_at)}
                      </span>

                      {/* Actions */}
                      <div className="flex gap-1.5 shrink-0">
                        <button
                          onClick={() => setExpandedReceipt(expandedReceipt === doc.doc_id ? null : doc.doc_id)}
                          className="px-2 py-1 text-[11px] font-mono border border-border rounded hover:bg-muted transition"
                        >
                          {expandedReceipt === doc.doc_id ? "Hide Receipt" : "View Receipt"}
                        </button>
                        <button
                          onClick={() => openCo(doc)}
                          className="px-2 py-1 text-[11px] font-mono border border-amber-700/40 text-amber-300 bg-amber-900/10 rounded hover:bg-amber-900/30 transition"
                        >
                          Change Order
                        </button>
                      </div>
                    </div>

                    {/* CRTA receipt drawer */}
                    {expandedReceipt === doc.doc_id && (
                      <div className="border-t border-border bg-background/50 px-4 py-3">
                        <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-primary mb-2">
                          CRTA Chain Receipt — VeriGate Anchor
                        </div>
                        <pre className="text-xs font-mono text-muted-foreground bg-zinc-900/80 rounded p-3 overflow-x-auto whitespace-pre-wrap break-all">
                          {JSON.stringify(doc.crta_receipt, null, 2)}
                        </pre>
                        <div className="mt-2 text-[11px] font-mono text-muted-foreground">
                          root = SHA-256(docId | contentHash | anchoredAt) ·{" "}
                          tag = HMAC-SHA256(root | anchoredAt | prevTag) ·{" "}
                          prevTag = {String((doc.crta_receipt as Record<string, unknown>)?.prevTag ?? "GENESIS")}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* ── Change Orders Tab ─────────────────────────────────────────────── */}
        {!loading && tab === "orders" && (
          <>
            {orders.length === 0 ? (
              <div className="border border-dashed border-border rounded-lg p-12 text-center text-sm font-mono text-muted-foreground">
                No change orders submitted yet. Any modification to an anchored document requires one.
              </div>
            ) : (
              <div className="space-y-2">
                {orders.map(co => (
                  <div
                    key={co.id}
                    className={`border rounded-lg bg-card/50 px-4 py-3 flex items-start gap-3 flex-wrap ${
                      co.status === "pending" ? "border-amber-700/30" : "border-border"
                    }`}
                  >
                    <span className={`px-2 py-0.5 rounded-full border text-[11px] font-mono uppercase tracking-widest mt-0.5 shrink-0 ${CO_STATUS_COLORS[co.status] ?? ""}`}>
                      {co.status}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="font-mono font-semibold text-sm">{co.doc_label}</div>
                      <div className="text-xs text-muted-foreground mt-0.5">
                        <span className="font-mono opacity-70">{co.doc_id}</span>
                        {" · "}Requested by {co.requested_by.slice(0, 14)}…
                        {co.approved_by && ` · Approved by ${co.approved_by.slice(0, 14)}…`}
                      </div>
                      <div className="text-xs text-foreground/80 mt-1 italic">"{co.reason}"</div>
                      {co.new_hash && (
                        <div className="text-[11px] font-mono text-muted-foreground mt-1">
                          Proposed hash: {shortHash(co.new_hash)}
                        </div>
                      )}
                    </div>
                    <span className="text-[11px] font-mono text-muted-foreground whitespace-nowrap shrink-0">
                      {fmtTs(co.created_at)}
                    </span>
                    {co.status === "pending" && (
                      <div className="flex gap-1.5 shrink-0">
                        <button
                          onClick={() => approveOrder(co.id)}
                          className="px-2.5 py-1 text-[11px] font-mono bg-emerald-900/30 border border-emerald-700/50 text-emerald-300 rounded hover:bg-emerald-900/50 transition"
                        >
                          Approve
                        </button>
                        <button
                          onClick={() => rejectOrder(co.id)}
                          className="px-2.5 py-1 text-[11px] font-mono bg-red-900/20 border border-red-700/40 text-red-300 rounded hover:bg-red-900/40 transition"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* ── Anchor Document Modal ─────────────────────────────────────────────── */}
      {showAnchor && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-xl w-full max-w-lg p-6 space-y-4">
            <div>
              <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-primary mb-1">VeriGate CRTA</div>
              <h2 className="text-lg font-display font-bold">Anchor Compliance Document</h2>
              <p className="text-xs text-muted-foreground mt-1">
                Commits a SHA-256 + CRTA receipt to the chain. Re-anchoring an existing doc requires an approved Change Order.
              </p>
            </div>
            <div className="space-y-3">
              <div>
                <label className="text-[11px] font-mono uppercase tracking-widest text-muted-foreground">Document ID *</label>
                <input
                  className="w-full mt-1 px-3 py-2 bg-background border border-border rounded text-sm font-mono focus:outline-none focus:border-primary"
                  placeholder="e.g. cmmc-l2-access-control-policy-v3"
                  value={anchorDocId}
                  onChange={e => setAnchorDocId(e.target.value)}
                />
              </div>
              <div>
                <label className="text-[11px] font-mono uppercase tracking-widest text-muted-foreground">Label *</label>
                <input
                  className="w-full mt-1 px-3 py-2 bg-background border border-border rounded text-sm focus:outline-none focus:border-primary"
                  placeholder="e.g. CMMC L2 Access Control Policy"
                  value={anchorLabel}
                  onChange={e => setAnchorLabel(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-mono uppercase tracking-widest text-muted-foreground">Source</label>
                  <select
                    className="w-full mt-1 px-3 py-2 bg-background border border-border rounded text-sm font-mono focus:outline-none focus:border-primary"
                    value={anchorSource}
                    onChange={e => setAnchorSource(e.target.value)}
                  >
                    <option value="spiderclaw">SpiderClaw</option>
                    <option value="otcomply">OTComply</option>
                    <option value="manual">Manual</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-mono uppercase tracking-widest text-muted-foreground">Framework</label>
                  <select
                    className="w-full mt-1 px-3 py-2 bg-background border border-border rounded text-sm font-mono focus:outline-none focus:border-primary"
                    value={anchorFramework}
                    onChange={e => setAnchorFramework(e.target.value)}
                  >
                    {FRAMEWORKS.map(f => <option key={f} value={f}>{f}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="text-[11px] font-mono uppercase tracking-widest text-muted-foreground">Document Content *</label>
                <textarea
                  className="w-full mt-1 px-3 py-2 bg-background border border-border rounded text-xs font-mono focus:outline-none focus:border-primary h-32 resize-none"
                  placeholder="Paste the full document content to hash-anchor into the CRTA chain…"
                  value={anchorContent}
                  onChange={e => setAnchorContent(e.target.value)}
                />
              </div>
              <div>
                <label className="text-[11px] font-mono uppercase tracking-widest text-muted-foreground">
                  Change Order ID <span className="normal-case opacity-60">(required for re-anchoring)</span>
                </label>
                <input
                  className="w-full mt-1 px-3 py-2 bg-background border border-border rounded text-sm font-mono focus:outline-none focus:border-primary"
                  placeholder="Leave blank for first-time anchor"
                  value={anchorCoId}
                  onChange={e => setAnchorCoId(e.target.value)}
                />
              </div>
              {anchorErr && (
                <div className="px-3 py-2 rounded border border-red-700/50 bg-red-900/20 text-xs text-red-300 font-mono">
                  {anchorErr}
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setShowAnchor(false)}
                className="px-4 py-2 text-sm border border-border rounded hover:bg-muted transition"
              >
                Cancel
              </button>
              <button
                onClick={doAnchor}
                disabled={anchorBusy || !anchorDocId || !anchorLabel || !anchorContent}
                className="px-4 py-2 text-sm bg-emerald-700 text-white rounded hover:bg-emerald-600 transition disabled:opacity-50 font-mono"
              >
                {anchorBusy ? "Anchoring…" : "Commit CRTA Receipt"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Change Order Modal ────────────────────────────────────────────────── */}
      {showCo && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-xl w-full max-w-md p-6 space-y-4">
            <div>
              <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-amber-400 mb-1">Change Management · ECO Workflow</div>
              <h2 className="text-lg font-display font-bold">Request Change Order</h2>
              <p className="text-xs text-muted-foreground mt-1">
                A Change Order must be created and approved by an admin before any anchored document can be modified.
              </p>
            </div>
            <div className="space-y-3">
              <div>
                <label className="text-[11px] font-mono uppercase tracking-widest text-muted-foreground">Document</label>
                <div className="mt-1 px-3 py-2 bg-background/50 border border-border rounded text-sm font-mono text-foreground/80">
                  {coDocLabel} <span className="text-muted-foreground opacity-60">({coDocId})</span>
                </div>
              </div>
              <div>
                <label className="text-[11px] font-mono uppercase tracking-widest text-muted-foreground">Reason / Justification *</label>
                <textarea
                  className="w-full mt-1 px-3 py-2 bg-background border border-border rounded text-sm focus:outline-none focus:border-primary h-28 resize-none"
                  placeholder="Describe why this document needs to change — regulatory driver, corrective action, updated evidence, or authorized revision…"
                  value={coReason}
                  onChange={e => setCoReason(e.target.value)}
                />
              </div>
              {coErr && (
                <div className="px-3 py-2 rounded border border-red-700/50 bg-red-900/20 text-xs text-red-300 font-mono">{coErr}</div>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setShowCo(false)}
                className="px-4 py-2 text-sm border border-border rounded hover:bg-muted transition"
              >
                Cancel
              </button>
              <button
                onClick={doCreateCo}
                disabled={coBusy || !coReason}
                className="px-4 py-2 text-sm bg-amber-700 text-white rounded hover:bg-amber-600 transition disabled:opacity-50 font-mono"
              >
                {coBusy ? "Submitting…" : "Submit Change Order"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
