/**
 * AuditLogExportModal — date-range audit log export.
 *
 * Accepts platform JWT (from localStorage) or a manually-entered Admin Key.
 * Two export formats: Plain Text (human-readable) and CSV (Excel-compatible).
 *
 * Usage:
 *   const [open, setOpen] = useState(false);
 *   <button onClick={() => setOpen(true)}>Export Logs</button>
 *   <AuditLogExportModal open={open} onClose={() => setOpen(false)} />
 */
import { useState, useEffect } from "react";
import { API_BASE } from "@/lib/api";

interface Props {
  open: boolean;
  onClose: () => void;
}

const EVENT_TYPES = [
  { value: "all",         label: "All event types" },
  { value: "nav",         label: "Page navigation" },
  { value: "api_request", label: "API requests" },
  { value: "signup",      label: "Sign-up / account" },
  { value: "signin",      label: "Sign-in" },
  { value: "forge",       label: "Idea engineering" },
];

function today() { return new Date().toISOString().slice(0, 10); }
function daysAgo(n: number) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
}

const PRESETS = [
  { label: "Today",       from: today,           to: today },
  { label: "Last 7 days", from: () => daysAgo(7), to: today },
  { label: "Last 30 days",from: () => daysAgo(30),to: today },
  { label: "Last 90 days",from: () => daysAgo(90),to: today },
];

export function AuditLogExportModal({ open, onClose }: Props) {
  const [from, setFrom]       = useState(daysAgo(30));
  const [to, setTo]           = useState(today());
  const [eventType, setEventType] = useState("all");
  const [format, setFormat]   = useState<"txt" | "csv">("txt");
  const [adminKey, setAdminKey] = useState("");
  const [showKeyInput, setShowKeyInput] = useState(false);
  const [count, setCount]     = useState<number | string | null>(null);
  const [countLoading, setCountLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError]     = useState<string | null>(null);

  const platformToken = typeof window !== "undefined"
    ? (localStorage.getItem("platform_token") ?? "") : "";

  // Derive auth header — platform JWT takes priority, then admin key
  function authHeader(): Record<string, string> {
    if (platformToken) return { Authorization: `Bearer ${platformToken}` };
    if (adminKey)       return { "X-Admin-Key": adminKey };
    return {};
  }

  function hasAuth() { return !!platformToken || !!adminKey; }

  // Refresh count whenever date/type changes
  useEffect(() => {
    if (!open || !hasAuth()) return;
    setCount(null);
    setCountLoading(true);
    const params = new URLSearchParams({ from, to, type: eventType });
    fetch(`${API_BASE}audit/export/count?${params}`, { headers: authHeader() })
      .then(r => r.json())
      .then((d: { count: number | string }) => setCount(d.count))
      .catch(() => setCount(null))
      .finally(() => setCountLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, from, to, eventType, platformToken, adminKey]);

  async function handleExport() {
    if (!hasAuth()) { setError("Provide your Admin Key to export logs."); return; }
    setError(null);
    setDownloading(true);
    try {
      const params = new URLSearchParams({ from, to, type: eventType, format });
      const res = await fetch(`${API_BASE}audit/export?${params}`, { headers: authHeader() });
      if (res.status === 403) {
        setError("Access denied — check your admin credentials.");
        return;
      }
      if (!res.ok) { setError(`Export failed (HTTP ${res.status}).`); return; }
      const blob = await res.blob();
      const ext  = format === "csv" ? "csv" : "txt";
      const filename = `gp-audit-log-${from}-to-${to}.${ext}`;
      const url = URL.createObjectURL(blob);
      const a   = document.createElement("a");
      a.href = url; a.download = filename;
      document.body.appendChild(a); a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      setError("Network error — check your connection.");
    } finally {
      setDownloading(false);
    }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4 bg-background/80 backdrop-blur-sm">
      <div className="w-full max-w-lg border border-border bg-card rounded-lg shadow-2xl overflow-hidden">

        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-5 py-3">
          <div className="flex items-center gap-2.5">
            <div className="w-6 h-6 rounded border border-primary/50 bg-primary/10 flex items-center justify-center">
              <svg className="w-3.5 h-3.5 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
              </svg>
            </div>
            <div>
              <div className="text-sm font-semibold text-foreground">Export Verification Logs</div>
              <div className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest">Audit Trail · HMAC-keyed · AU-3.3</div>
            </div>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="px-5 py-5 space-y-5">

          {/* Date presets */}
          <div>
            <label className="block text-xs font-mono uppercase tracking-widest text-muted-foreground mb-2">
              Quick Select
            </label>
            <div className="flex flex-wrap gap-1.5">
              {PRESETS.map(p => {
                const active = from === p.from() && to === p.to();
                return (
                  <button
                    key={p.label}
                    onClick={() => { setFrom(p.from()); setTo(p.to()); }}
                    className={`text-xs px-3 py-1.5 rounded border transition-colors ${
                      active
                        ? "border-primary/60 bg-primary/10 text-primary"
                        : "border-border hover:border-primary/40 hover:bg-primary/5 text-muted-foreground"
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Date range */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-muted-foreground mb-1.5">From</label>
              <input
                type="date"
                value={from}
                max={to}
                onChange={e => setFrom(e.target.value)}
                className="w-full bg-background border border-border rounded px-3 py-2 text-sm text-foreground focus:outline-none focus:border-primary [color-scheme:dark]"
              />
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1.5">To</label>
              <input
                type="date"
                value={to}
                min={from}
                max={today()}
                onChange={e => setTo(e.target.value)}
                className="w-full bg-background border border-border rounded px-3 py-2 text-sm text-foreground focus:outline-none focus:border-primary [color-scheme:dark]"
              />
            </div>
          </div>

          {/* Filters row */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-muted-foreground mb-1.5">Event Type</label>
              <select
                value={eventType}
                onChange={e => setEventType(e.target.value)}
                className="w-full bg-background border border-border rounded px-3 py-2 text-sm text-foreground focus:outline-none focus:border-primary"
              >
                {EVENT_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1.5">Export Format</label>
              <div className="flex gap-2">
                {([["txt", "Plain Text"], ["csv", "CSV / Excel"]] as const).map(([val, lbl]) => (
                  <button
                    key={val}
                    onClick={() => setFormat(val)}
                    className={`flex-1 text-xs py-2 rounded border transition-colors ${
                      format === val
                        ? "border-primary/60 bg-primary/10 text-primary font-semibold"
                        : "border-border hover:border-primary/40 text-muted-foreground"
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Format description */}
          <div className="border border-border bg-background/50 rounded px-3.5 py-3 text-xs text-muted-foreground leading-relaxed">
            {format === "txt" ? (
              <>
                <span className="text-foreground font-mono">Plain Text</span> — Fixed-width columns: timestamp · event type · user · method · path · status · latency. Header includes date range, count, and chain integrity note. Opens in any text editor, terminal, or log viewer.
              </>
            ) : (
              <>
                <span className="text-foreground font-mono">CSV</span> — Columns: id, timestamp, event_type, user_email, ip_address, method, path, status_code, latency_ms. UTF-8 BOM included for direct Excel open. One row per log entry.
              </>
            )}
          </div>

          {/* Record count preview */}
          {hasAuth() && (
            <div className="flex items-center gap-2 text-xs">
              <span className="text-muted-foreground">Records in range:</span>
              {countLoading ? (
                <span className="text-muted-foreground animate-pulse">counting…</span>
              ) : count !== null ? (
                <span className={`font-mono font-semibold ${Number(count) === 0 ? "text-muted-foreground" : "text-primary"}`}>
                  {count.toLocaleString()}
                  {count === "5000+" && <span className="text-amber-400 ml-1">(capped — narrow range for full export)</span>}
                </span>
              ) : (
                <span className="text-muted-foreground">—</span>
              )}
            </div>
          )}

          {/* Auth — platform JWT is automatic; show key input for non-platform users */}
          {!platformToken && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs text-muted-foreground">Admin Access</label>
                <button
                  onClick={() => setShowKeyInput(v => !v)}
                  className="text-[11px] text-primary hover:text-primary/80"
                >
                  {showKeyInput ? "Hide" : "Enter Admin Key"}
                </button>
              </div>
              {showKeyInput ? (
                <input
                  type="password"
                  value={adminKey}
                  onChange={e => setAdminKey(e.target.value)}
                  placeholder="ADMIN_KEY from .env.offline"
                  className="w-full bg-background border border-border rounded px-3 py-2 text-sm text-foreground font-mono placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary"
                />
              ) : (
                <div className="text-[11px] text-muted-foreground/70">
                  Sign in to User Management to export without a key, or enter your Admin Key above.
                </div>
              )}
            </div>
          )}

          {platformToken && (
            <div className="flex items-center gap-1.5 text-[11px] text-emerald-400/80">
              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              Signed in as Hub platform user — export authorized
            </div>
          )}

          {error && (
            <div className="border border-red-500/40 bg-red-500/10 px-3 py-2 rounded text-sm text-red-300">
              {error}
            </div>
          )}

          {/* Action buttons */}
          <div className="flex gap-2 pt-1">
            <button
              onClick={onClose}
              className="flex-1 text-sm border border-border py-2.5 rounded hover:bg-muted/20 text-muted-foreground transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleExport}
              disabled={downloading || !hasAuth()}
              className="flex-1 text-sm bg-primary text-primary-foreground py-2.5 rounded hover:bg-primary/90 disabled:opacity-60 disabled:cursor-wait font-semibold transition-colors"
            >
              {downloading ? "Generating…" : `Export ${format === "csv" ? "CSV" : "Text"} ↓`}
            </button>
          </div>

        </div>
      </div>
    </div>
  );
}
