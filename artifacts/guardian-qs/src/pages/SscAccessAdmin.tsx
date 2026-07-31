// SscAccessAdmin.tsx
// Admin inbox for Sovereign Site Composer bundle access requests.
// Only visible to admin emails (isAdminEmail gate).

import { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/lib/authContext";
import { isSuperAdminEmail } from "@workspace/admin-emails";
import { getApiBase } from "@/lib/api";
import {
  Package, Clock, CheckCircle2, XCircle, RefreshCw, AlertTriangle, Inbox,
} from "lucide-react";

interface AccessRequest {
  id: number;
  email: string;
  org: string;
  profile_id: string;
  reason: string;
  status: "pending" | "approved" | "denied";
  created_at: string;
  reviewed_at: string | null;
}

function fmt(ts: string) {
  try {
    return new Date(ts).toLocaleString(undefined, {
      month: "short", day: "numeric", year: "numeric",
      hour: "2-digit", minute: "2-digit",
    });
  } catch { return ts; }
}

const BG   = "#070711";
const CARD = "#0d0f1f";
const BORDER = "#1e2240";

export default function SscAccessAdmin() {
  const { userEmail } = useAuth();
  const isAdmin = isSuperAdminEmail(userEmail ?? "");

  const [requests, setRequests] = useState<AccessRequest[]>([]);
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState<string | null>(null);
  // Track per-row action state: "idle" | "approving" | "denying" | "done-approve" | "done-deny"
  const [rowStates, setRowStates] = useState<Record<number, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = localStorage.getItem("gp_token");
      const r = await fetch(`${getApiBase()}/api/ssc/bundle-access-requests`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: "include",
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const d = await r.json() as { ok: boolean; requests?: AccessRequest[]; error?: string };
      if (!d.ok) throw new Error(d.error ?? "Unknown error");
      setRequests(d.requests ?? []);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load requests");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { if (isAdmin) load(); }, [isAdmin, load]);

  async function act(id: number, action: "approve" | "deny") {
    setRowStates(s => ({ ...s, [id]: action === "approve" ? "approving" : "denying" }));
    try {
      const token = localStorage.getItem("gp_token");
      const r = await fetch(`${getApiBase()}/api/ssc/bundle-access-approve`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        credentials: "include",
        body: JSON.stringify({ id, action }),
      });
      const d = await r.json() as { ok: boolean; status?: string };
      if (d.ok) {
        setRequests(prev => prev.map(req =>
          req.id === id
            ? { ...req, status: d.status as AccessRequest["status"], reviewed_at: new Date().toISOString() }
            : req
        ));
        setRowStates(s => ({ ...s, [id]: action === "approve" ? "done-approve" : "done-deny" }));
      } else {
        setRowStates(s => ({ ...s, [id]: "idle" }));
      }
    } catch {
      setRowStates(s => ({ ...s, [id]: "idle" }));
    }
  }

  if (!isAdmin) {
    return (
      <div style={{ background: BG, minHeight: "100vh", color: "#e2e8f0", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ textAlign: "center" }}>
          <AlertTriangle size={40} style={{ color: "#f59e0b", margin: "0 auto 1rem" }} />
          <p style={{ color: "#94a3b8" }}>Admin access required.</p>
        </div>
      </div>
    );
  }

  const pending  = requests.filter(r => r.status === "pending");
  const reviewed = requests.filter(r => r.status !== "pending");

  return (
    <div style={{ background: BG, minHeight: "100vh", color: "#e2e8f0", fontFamily: "system-ui, sans-serif" }}>
      <div style={{ maxWidth: 900, margin: "0 auto", padding: "2rem 1.5rem 4rem" }}>

        {/* ── Header ─────────────────────────────────────────────────────── */}
        <div className="mb-8 flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div className="flex flex-wrap gap-2 mb-3">
              <span className="text-xs font-mono px-2 py-1 rounded border" style={{ borderColor: "#8b5cf6", color: "#8b5cf6", background: "rgba(139,92,246,0.08)" }}>
                FAM-VSF Admin
              </span>
              <span className="text-xs font-mono px-2 py-1 rounded border" style={{ borderColor: BORDER, color: "#94a3b8" }}>
                SSC Bundle Access Inbox
              </span>
            </div>
            <h1 className="text-3xl font-black mb-2" style={{ letterSpacing: "-0.02em" }}>
              <span style={{ color: "#8b5cf6" }}>Bundle Access</span> Requests
            </h1>
            <p className="text-sm text-gray-400">
              Approve or deny Sovereign Site Composer download requests. Approved users can generate and download their site bundle immediately.
            </p>
          </div>
          <button
            onClick={load}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all"
            style={{
              background: CARD, border: `1px solid ${BORDER}`, color: "#94a3b8",
              opacity: loading ? 0.6 : 1, cursor: loading ? "not-allowed" : "pointer",
            }}
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>
        </div>

        {/* ── Error ──────────────────────────────────────────────────────── */}
        {error && (
          <div className="mb-6 flex items-center gap-3 px-4 py-3 rounded-lg" style={{ background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.3)", color: "#fca5a5" }}>
            <AlertTriangle size={16} />
            <span className="text-sm">{error}</span>
          </div>
        )}

        {/* ── Stats strip ────────────────────────────────────────────────── */}
        <div className="grid grid-cols-3 gap-4 mb-8">
          {[
            { label: "Pending",  value: pending.length,                               color: "#f59e0b" },
            { label: "Approved", value: requests.filter(r => r.status === "approved").length, color: "#4ade80" },
            { label: "Denied",   value: requests.filter(r => r.status === "denied").length,   color: "#f43f5e" },
          ].map(s => (
            <div key={s.label} className="rounded-xl px-5 py-4" style={{ background: CARD, border: `1px solid ${BORDER}` }}>
              <div className="text-2xl font-black" style={{ color: s.color }}>{s.value}</div>
              <div className="text-xs font-mono mt-1" style={{ color: "#94a3b8" }}>{s.label}</div>
            </div>
          ))}
        </div>

        {/* ── Pending requests ───────────────────────────────────────────── */}
        <section className="mb-10">
          <h2 className="text-sm font-mono font-bold uppercase tracking-widest mb-4 flex items-center gap-2" style={{ color: "#f59e0b" }}>
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
            Pending Review ({pending.length})
          </h2>

          {loading && (
            <div className="text-center py-12 text-gray-500 text-sm font-mono">Loading…</div>
          )}

          {!loading && pending.length === 0 && (
            <div className="flex flex-col items-center justify-center py-12 rounded-xl" style={{ background: CARD, border: `1px solid ${BORDER}` }}>
              <Inbox size={32} style={{ color: "#4b5563", marginBottom: "0.75rem" }} />
              <p className="text-sm text-gray-500 font-mono">No pending requests</p>
            </div>
          )}

          {!loading && pending.map(req => (
            <RequestRow key={req.id} req={req} state={rowStates[req.id] ?? "idle"} onAct={act} />
          ))}
        </section>

        {/* ── Reviewed requests ──────────────────────────────────────────── */}
        {reviewed.length > 0 && (
          <section>
            <h2 className="text-sm font-mono font-bold uppercase tracking-widest mb-4 flex items-center gap-2" style={{ color: "#64748b" }}>
              <span className="w-2 h-2 rounded-full bg-slate-500" />
              Previously Reviewed ({reviewed.length})
            </h2>
            {reviewed.map(req => (
              <RequestRow key={req.id} req={req} state={rowStates[req.id] ?? "idle"} onAct={act} />
            ))}
          </section>
        )}
      </div>
    </div>
  );
}

// ── Row component ─────────────────────────────────────────────────────────────
function RequestRow({
  req, state, onAct,
}: {
  req: AccessRequest;
  state: string;
  onAct: (id: number, action: "approve" | "deny") => void;
}) {
  const BORDER = "#1e2240";
  const CARD   = "#0d0f1f";

  const isBusy    = state === "approving" || state === "denying";
  const isDoneApp = state === "done-approve";
  const isDoneDen = state === "done-deny";

  // Use the latest resolved status (may have been updated by action)
  const status = isDoneApp ? "approved" : isDoneDen ? "denied" : req.status;

  const statusColor = status === "approved" ? "#4ade80" : status === "denied" ? "#f43f5e" : "#f59e0b";
  const statusLabel = status === "approved" ? "Approved" : status === "denied" ? "Denied" : "Pending";

  return (
    <div
      className="mb-3 rounded-xl p-5"
      style={{
        background: CARD,
        border: `1px solid ${status === "approved" ? "rgba(74,222,128,0.2)" : status === "denied" ? "rgba(244,63,94,0.15)" : BORDER}`,
      }}
    >
      <div className="flex flex-wrap items-start gap-4">

        {/* Icon */}
        <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0" style={{ background: "rgba(139,92,246,0.12)" }}>
          <Package size={16} style={{ color: "#8b5cf6" }} />
        </div>

        {/* Main info */}
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-3 mb-1">
            <span className="font-mono text-sm font-bold text-white">{req.email}</span>
            <span
              className="text-xs font-mono px-2 py-0.5 rounded-full"
              style={{ background: `${statusColor}18`, color: statusColor, border: `1px solid ${statusColor}40` }}
            >
              {statusLabel}
            </span>
            {req.profile_id && (
              <span className="text-xs font-mono px-2 py-0.5 rounded" style={{ background: "rgba(139,92,246,0.1)", color: "#a78bfa" }}>
                {req.profile_id}
              </span>
            )}
          </div>

          {req.org && (
            <div className="text-xs text-gray-400 mb-1">
              <span className="text-gray-600 font-mono">org: </span>{req.org}
            </div>
          )}

          {req.reason && (
            <p className="text-xs text-gray-400 mt-1 leading-relaxed max-w-lg">
              <span className="text-gray-600 font-mono">reason: </span>{req.reason}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-4 mt-2">
            <span className="flex items-center gap-1 text-xs font-mono text-gray-600">
              <Clock size={11} /> {fmt(req.created_at)}
            </span>
            {req.reviewed_at && (
              <span className="text-xs font-mono text-gray-600">
                reviewed {fmt(req.reviewed_at)}
              </span>
            )}
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 shrink-0">
          {status === "pending" && (
            <>
              <button
                onClick={() => onAct(req.id, "approve")}
                disabled={isBusy}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all"
                style={{
                  background: isBusy && state === "approving" ? "rgba(74,222,128,0.2)" : "rgba(74,222,128,0.1)",
                  border: "1px solid rgba(74,222,128,0.4)",
                  color: "#4ade80",
                  opacity: isBusy ? 0.7 : 1,
                  cursor: isBusy ? "not-allowed" : "pointer",
                }}
              >
                <CheckCircle2 size={13} />
                {state === "approving" ? "Approving…" : "Approve"}
              </button>
              <button
                onClick={() => onAct(req.id, "deny")}
                disabled={isBusy}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all"
                style={{
                  background: isBusy && state === "denying" ? "rgba(244,63,94,0.2)" : "rgba(244,63,94,0.08)",
                  border: "1px solid rgba(244,63,94,0.3)",
                  color: "#f87171",
                  opacity: isBusy ? 0.7 : 1,
                  cursor: isBusy ? "not-allowed" : "pointer",
                }}
              >
                <XCircle size={13} />
                {state === "denying" ? "Denying…" : "Deny"}
              </button>
            </>
          )}

          {status === "approved" && (
            <span className="flex items-center gap-1.5 text-xs font-mono text-emerald-400">
              <CheckCircle2 size={14} /> Approved
            </span>
          )}

          {status === "denied" && (
            <span className="flex items-center gap-1.5 text-xs font-mono text-rose-400 line-through opacity-60">
              <XCircle size={14} /> Denied
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
