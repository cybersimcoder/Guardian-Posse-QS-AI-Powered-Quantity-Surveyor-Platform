/**
 * LSOA Desktop Agent — Hub Dashboard
 * Live view of your agent's audit trail, chain integrity, and compliance coverage.
 * Pulls from the production LSOA API endpoints (all public, session-keyed).
 */

import { useState, useEffect, useCallback } from "react";
import SiteMeta from "@/components/SiteMeta";
import { getApiBase, apiHeaders } from "@/lib/api";

// ── Design tokens (matches SovereignDesktopAgent.tsx) ─────────────────────────
const bg       = "#080b0d";
const card     = "#0f1316";
const cardDeep = "#0a0d10";
const border   = "rgba(255,255,255,0.07)";
const fg       = "#eef2f6";
const muted    = "rgba(255,255,255,0.45)";
const mutedHi  = "rgba(255,255,255,0.80)";
const primary  = "#00c8a0";
const primaryDim    = "rgba(0,200,160,0.10)";
const primaryBorder = "rgba(0,200,160,0.22)";
const red    = "#f87171";
const redDim = "rgba(248,113,113,0.10)";
const yellow     = "#fbbf24";
const yellowDim  = "rgba(251,191,36,0.10)";
const blue       = "#60a5fa";
const blueDim    = "rgba(96,165,250,0.10)";
const violet     = "#a78bfa";
const violetDim  = "rgba(167,139,250,0.10)";

const SESSION_KEY = "lsoa_session_id";

// ── API types ──────────────────────────────────────────────────────────────────

interface ModelProvider { name: string; url: string; reachable: boolean }

interface AuditAction {
  action_id:      string;
  chain_seq:      number;
  action_type:    string;
  instruction:    string;
  status:         string;
  cmmc_controls?: string[];
  nist_controls?: string[];
  result_summary?: string;
  created_at:     string;
  executed_at?:   string;
}

interface AuditChain {
  sessionId:    string;
  total:        number;
  actions:      AuditAction[];
}

interface VerifyResult {
  valid:        boolean;
  totalRecords: number;
  brokenLinks:  { seq: number; actionId: string; reason?: string }[];
}

interface CmmcPractice {
  control:       string;
  label:         string;
  evidenceCount: number;
  actionIds:     string[];
}

interface CmmcCoverage {
  sessionId:         string;
  practicesCovered:  number;
  totalEvidenceRecords: number;
  practices:         CmmcPractice[];
}

interface RelayStatus {
  connected:  boolean;
  endpoint?:  string;
  sessionId?: string;
}

// ── Small components ──────────────────────────────────────────────────────────

function Tag({
  children, color = "primary",
}: { children: React.ReactNode; color?: "primary" | "yellow" | "red" | "blue" | "violet" | "muted" }) {
  const styles: Record<string, React.CSSProperties> = {
    primary: { background: primaryDim,   color: primary, border: `1px solid ${primaryBorder}` },
    yellow:  { background: yellowDim,    color: yellow,  border: "1px solid rgba(251,191,36,0.25)" },
    red:     { background: redDim,       color: red,     border: "1px solid rgba(248,113,113,0.25)" },
    blue:    { background: blueDim,      color: blue,    border: "1px solid rgba(96,165,250,0.25)" },
    violet:  { background: violetDim,    color: violet,  border: "1px solid rgba(167,139,250,0.25)" },
    muted:   { background: "rgba(255,255,255,0.06)", color: mutedHi, border: `1px solid ${border}` },
  };
  return (
    <span style={{
      ...styles[color],
      fontSize: "0.675rem",
      fontFamily: "monospace",
      padding: "2px 8px",
      borderRadius: 4,
      whiteSpace: "nowrap",
    }}>
      {children}
    </span>
  );
}

function Spinner() {
  return (
    <div style={{ display: "inline-block", width: 16, height: 16, border: `2px solid ${border}`, borderTop: `2px solid ${primary}`, borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />
  );
}

function statusColor(status: string): "primary" | "yellow" | "red" | "muted" {
  if (status === "executed") return "primary";
  if (status === "pending")  return "yellow";
  if (status === "failed" || status === "denied") return "red";
  return "muted";
}

function actionTypeIcon(type: string): string {
  const map: Record<string, string> = {
    chat: "💬", file_read: "📄", file_write: "✏️", email: "✉️",
    script: "⚙️", zap: "⚡", mcp: "🔌", pi_scan: "📡",
    key_access: "🔑", m365_read: "☁️", m365_write: "☁️",
    network_scan: "🌐", model_inference: "🤖", other: "◆",
  };
  return map[type] ?? "◆";
}

function fmtTs(ts: string) {
  try { return new Date(ts).toLocaleString(); }
  catch { return ts; }
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function LsoaDashboard() {
  const base = getApiBase();

  // Session state
  const [sessionId, setSessionId] = useState<string>(() =>
    localStorage.getItem(SESSION_KEY) ?? ""
  );
  const [sessionInput,  setSessionInput]  = useState("");
  const [modelProvider, setModelProvider] = useState("ollama");
  const [modelName,     setModelName]     = useState("llama3");
  const [os,            setOs]            = useState("macos");
  const [sessionBusy,   setSessionBusy]   = useState(false);
  const [sessionError,  setSessionError]  = useState("");

  // Data
  const [providers,    setProviders]    = useState<ModelProvider[]>([]);
  const [auditChain,   setAuditChain]   = useState<AuditChain | null>(null);
  const [verify,       setVerify]       = useState<VerifyResult | null>(null);
  const [cmmc,         setCmmc]         = useState<CmmcCoverage | null>(null);
  const [relay,        setRelay]        = useState<RelayStatus | null>(null);
  const [loading,      setLoading]      = useState(false);

  // ── Fetch helpers ────────────────────────────────────────────────────────────

  const fetchModels = useCallback(async () => {
    try {
      const r = await fetch(`${base}/lsoa/models`, { headers: apiHeaders() });
      if (r.ok) setProviders((await r.json()).providers ?? []);
    } catch { /* silent */ }
  }, [base]);

  const fetchSession = useCallback(async (sid: string) => {
    if (!sid) return;
    setLoading(true);
    try {
      const headers = { ...apiHeaders(), "x-lsoa-session-id": sid };
      const [chainR, verifyR, cmmcR, relayR] = await Promise.all([
        fetch(`${base}/lsoa/audit-chain`,        { headers }),
        fetch(`${base}/lsoa/audit-chain/verify`, { headers }),
        fetch(`${base}/lsoa/compliance/cmmc`,    { headers }),
        fetch(`${base}/lsoa/relay/status`,       { headers }),
      ]);
      if (chainR.ok)  setAuditChain(await chainR.json());
      if (verifyR.ok) setVerify(await verifyR.json());
      if (cmmcR.ok)   setCmmc(await cmmcR.json());
      if (relayR.ok)  setRelay(await relayR.json());
    } catch { /* silent */ }
    setLoading(false);
  }, [base]);

  useEffect(() => { fetchModels(); }, [fetchModels]);

  useEffect(() => {
    if (sessionId) fetchSession(sessionId);
  }, [sessionId, fetchSession]);

  // ── Session creation ─────────────────────────────────────────────────────────

  async function createSession() {
    const sid = sessionInput.trim() || crypto.randomUUID();
    setSessionBusy(true);
    setSessionError("");
    try {
      const r = await fetch(`${base}/lsoa/session`, {
        method: "POST",
        headers: apiHeaders(),
        body: JSON.stringify({ sessionId: sid, modelProvider, modelName, os }),
      });
      const d = await r.json();
      if (d.ok) {
        localStorage.setItem(SESSION_KEY, sid);
        setSessionId(sid);
        setSessionInput("");
      } else {
        setSessionError(d.error ?? "Session creation failed");
      }
    } catch {
      setSessionError("Could not reach the API");
    }
    setSessionBusy(false);
  }

  function clearSession() {
    localStorage.removeItem(SESSION_KEY);
    setSessionId("");
    setAuditChain(null);
    setVerify(null);
    setCmmc(null);
    setRelay(null);
  }

  // ── Export ───────────────────────────────────────────────────────────────────

  async function exportChain() {
    if (!sessionId) return;
    const r = await fetch(`${base}/lsoa/audit-chain/export`, {
      headers: { ...apiHeaders(), "x-lsoa-session-id": sessionId },
    });
    if (!r.ok) return;
    const blob = await r.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `lsoa-audit-${sessionId.slice(0, 8)}.jsonl`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function exportCompliance() {
    if (!sessionId) return;
    const r = await fetch(`${base}/lsoa/compliance/export`, {
      headers: { ...apiHeaders(), "x-lsoa-session-id": sessionId },
    });
    if (!r.ok) return;
    const blob = await r.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `lsoa-compliance-${sessionId.slice(0, 8)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // ── Render ───────────────────────────────────────────────────────────────────

  return (
    <div style={{ background: bg, minHeight: "100vh", color: fg, fontFamily: "system-ui, sans-serif" }}>
      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        * { box-sizing: border-box; }
        input, select { outline: none; }
        button:disabled { opacity: 0.45; cursor: not-allowed; }
      `}</style>

      <SiteMeta
        title="LSOA Desktop Agent — Hub Dashboard"
        description="Live audit trail, chain integrity, and CMMC compliance coverage for your LSOA Desktop Agent session."
      />

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div style={{ borderBottom: `1px solid ${border}`, padding: "16px 32px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ width: 32, height: 32, borderRadius: 8, background: primaryDim, border: `1px solid ${primaryBorder}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16 }}>⚡</div>
          <div>
            <div style={{ fontSize: "0.85rem", fontWeight: 600, color: fg }}>LSOA Desktop Agent</div>
            <div style={{ fontSize: "0.7rem", color: muted, fontFamily: "monospace" }}>HUB DASHBOARD · AUDIT TRAIL & COMPLIANCE</div>
          </div>
        </div>
        {sessionId && (
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Tag color="muted">SESSION {sessionId.slice(0, 8).toUpperCase()}</Tag>
            <button
              onClick={() => fetchSession(sessionId)}
              style={{ fontSize: "0.75rem", color: primary, background: "none", border: "none", cursor: "pointer", padding: "4px 8px" }}
            >
              {loading ? <Spinner /> : "↻ Refresh"}
            </button>
            <button
              onClick={clearSession}
              style={{ fontSize: "0.75rem", color: muted, background: "none", border: "none", cursor: "pointer", padding: "4px 8px" }}
            >
              Clear session
            </button>
          </div>
        )}
      </div>

      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "32px 24px" }}>

        {/* ── No session — start one ────────────────────────────────────────── */}
        {!sessionId && (
          <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: 32, maxWidth: 560, margin: "0 auto" }}>
            <div style={{ marginBottom: 24 }}>
              <p style={{ fontSize: "0.65rem", fontFamily: "monospace", color: primary, letterSpacing: "0.1em", marginBottom: 8 }}>START A SESSION</p>
              <h2 style={{ fontSize: "1.5rem", fontWeight: 700, marginBottom: 8 }}>Connect your agent</h2>
              <p style={{ color: muted, fontSize: "0.85rem", lineHeight: 1.6 }}>
                Create a session to start recording agent actions and generating compliance evidence. Your session ID is stored locally and links every action in the chain.
              </p>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div>
                <label style={{ fontSize: "0.75rem", color: muted, display: "block", marginBottom: 6 }}>Session ID (leave blank to generate)</label>
                <input
                  value={sessionInput}
                  onChange={e => setSessionInput(e.target.value)}
                  placeholder="auto-generated UUID"
                  style={{ width: "100%", background: cardDeep, border: `1px solid ${border}`, borderRadius: 6, padding: "8px 12px", color: fg, fontSize: "0.85rem", fontFamily: "monospace" }}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div>
                  <label style={{ fontSize: "0.75rem", color: muted, display: "block", marginBottom: 6 }}>Model provider</label>
                  <select
                    value={modelProvider}
                    onChange={e => setModelProvider(e.target.value)}
                    style={{ width: "100%", background: cardDeep, border: `1px solid ${border}`, borderRadius: 6, padding: "8px 12px", color: fg, fontSize: "0.85rem" }}
                  >
                    <option value="ollama">Ollama</option>
                    <option value="lmstudio">LM Studio</option>
                    <option value="gpt4all">GPT4All</option>
                    <option value="openai">OpenAI (cloud)</option>
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: "0.75rem", color: muted, display: "block", marginBottom: 6 }}>Model name</label>
                  <input
                    value={modelName}
                    onChange={e => setModelName(e.target.value)}
                    placeholder="llama3"
                    style={{ width: "100%", background: cardDeep, border: `1px solid ${border}`, borderRadius: 6, padding: "8px 12px", color: fg, fontSize: "0.85rem" }}
                  />
                </div>
              </div>

              <div>
                <label style={{ fontSize: "0.75rem", color: muted, display: "block", marginBottom: 6 }}>OS</label>
                <select
                  value={os}
                  onChange={e => setOs(e.target.value)}
                  style={{ width: "100%", background: cardDeep, border: `1px solid ${border}`, borderRadius: 6, padding: "8px 12px", color: fg, fontSize: "0.85rem" }}
                >
                  <option value="macos">macOS</option>
                  <option value="windows">Windows</option>
                  <option value="linux">Linux</option>
                </select>
              </div>

              {sessionError && (
                <div style={{ background: redDim, border: "1px solid rgba(248,113,113,0.2)", borderRadius: 6, padding: "8px 12px", fontSize: "0.8rem", color: red }}>
                  {sessionError}
                </div>
              )}

              <button
                onClick={createSession}
                disabled={sessionBusy}
                style={{ background: primary, color: "#000", border: "none", borderRadius: 8, padding: "10px 20px", fontWeight: 700, fontSize: "0.875rem", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}
              >
                {sessionBusy ? <Spinner /> : null}
                Start session
              </button>

              {/* Model availability summary */}
              {providers.length > 0 && (
                <div style={{ borderTop: `1px solid ${border}`, paddingTop: 14, display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {providers.map(p => (
                    <Tag key={p.name} color={p.reachable ? "primary" : "muted"}>
                      {p.reachable ? "●" : "○"} {p.name}
                    </Tag>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── Active session ───────────────────────────────────────────────── */}
        {sessionId && (
          <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>

            {/* Row 1: Chain integrity + Relay + Model availability */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16 }}>

              {/* Chain integrity */}
              <div style={{ background: card, border: `1px solid ${verify?.valid === false ? "rgba(248,113,113,0.3)" : verify?.valid ? primaryBorder : border}`, borderRadius: 12, padding: 20 }}>
                <p style={{ fontSize: "0.65rem", fontFamily: "monospace", color: muted, letterSpacing: "0.1em", marginBottom: 12 }}>CHAIN INTEGRITY</p>
                {!verify ? (
                  <div style={{ color: muted, fontSize: "0.85rem" }}>Loading…</div>
                ) : (
                  <>
                    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                      <span style={{ fontSize: "1.4rem" }}>{verify.valid ? "✅" : "⚠️"}</span>
                      <span style={{ fontWeight: 700, fontSize: "1rem", color: verify.valid ? primary : red }}>
                        {verify.valid ? "All records valid" : "Broken links found"}
                      </span>
                    </div>
                    <div style={{ fontSize: "0.78rem", color: muted }}>
                      {verify.totalRecords} record{verify.totalRecords !== 1 ? "s" : ""} verified
                      {verify.brokenLinks.length > 0 && (
                        <span style={{ color: red }}> · {verify.brokenLinks.length} broken</span>
                      )}
                    </div>
                    {verify.brokenLinks.map(b => (
                      <div key={b.actionId} style={{ marginTop: 8, fontSize: "0.75rem", background: redDim, border: "1px solid rgba(248,113,113,0.15)", borderRadius: 6, padding: "6px 10px", color: red }}>
                        Seq {b.seq}: {b.reason ?? "mismatch"}
                      </div>
                    ))}
                  </>
                )}
              </div>

              {/* Relay status */}
              <div style={{ background: card, border: `1px solid ${relay?.connected ? primaryBorder : border}`, borderRadius: 12, padding: 20 }}>
                <p style={{ fontSize: "0.65rem", fontFamily: "monospace", color: muted, letterSpacing: "0.1em", marginBottom: 12 }}>HUB RELAY</p>
                {!relay ? (
                  <div style={{ color: muted, fontSize: "0.85rem" }}>Loading…</div>
                ) : (
                  <>
                    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                      <span style={{ fontSize: "1.4rem" }}>{relay.connected ? "🔗" : "○"}</span>
                      <span style={{ fontWeight: 700, fontSize: "1rem", color: relay.connected ? primary : mutedHi }}>
                        {relay.connected ? "Connected" : "Disconnected"}
                      </span>
                    </div>
                    {relay.connected && relay.endpoint && (
                      <div style={{ fontSize: "0.75rem", color: muted, fontFamily: "monospace", wordBreak: "break-all" }}>
                        {relay.endpoint}
                      </div>
                    )}
                    {!relay.connected && (
                      <div style={{ fontSize: "0.78rem", color: muted }}>
                        Audit chain is local only. Connect the relay to sync to your Hub.
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Model availability */}
              <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: 20 }}>
                <p style={{ fontSize: "0.65rem", fontFamily: "monospace", color: muted, letterSpacing: "0.1em", marginBottom: 12 }}>LOCAL MODELS</p>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {providers.length === 0 ? (
                    <div style={{ color: muted, fontSize: "0.85rem" }}>Checking…</div>
                  ) : providers.map(p => (
                    <div key={p.name} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <span style={{ fontSize: "0.75rem", color: p.reachable ? primary : muted }}>
                        {p.reachable ? "●" : "○"}
                      </span>
                      <span style={{ fontSize: "0.82rem", color: p.reachable ? mutedHi : muted }}>{p.name}</span>
                      {p.reachable && <Tag color="primary">LIVE</Tag>}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Row 2: Audit action table */}
            <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: 24 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20, flexWrap: "wrap", gap: 10 }}>
                <div>
                  <p style={{ fontSize: "0.65rem", fontFamily: "monospace", color: muted, letterSpacing: "0.1em", marginBottom: 4 }}>AUDIT TRAIL</p>
                  <h3 style={{ fontWeight: 700, fontSize: "1rem", color: fg }}>
                    {auditChain ? `${auditChain.total} action${auditChain.total !== 1 ? "s" : ""} recorded` : "Loading…"}
                  </h3>
                </div>
                {auditChain && auditChain.total > 0 && (
                  <button
                    onClick={exportChain}
                    style={{ fontSize: "0.78rem", color: primary, background: primaryDim, border: `1px solid ${primaryBorder}`, borderRadius: 6, padding: "6px 14px", cursor: "pointer" }}
                  >
                    Export JSONL
                  </button>
                )}
              </div>

              {!auditChain || auditChain.total === 0 ? (
                <div style={{ textAlign: "center", padding: "40px 0", color: muted, fontSize: "0.85rem" }}>
                  <div style={{ fontSize: "2rem", marginBottom: 12 }}>◇</div>
                  <div>No actions recorded yet.</div>
                  <div style={{ marginTop: 6, fontSize: "0.75rem" }}>When your desktop agent runs actions, they appear here as sealed records.</div>
                </div>
              ) : (
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.82rem" }}>
                    <thead>
                      <tr style={{ borderBottom: `1px solid ${border}` }}>
                        {["#", "Type", "Instruction", "Status", "CMMC Controls", "When"].map(h => (
                          <th key={h} style={{ textAlign: "left", padding: "6px 10px", color: muted, fontWeight: 600, fontSize: "0.7rem", fontFamily: "monospace", letterSpacing: "0.05em", whiteSpace: "nowrap" }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {auditChain.actions.map((a, i) => (
                        <tr key={a.action_id} style={{ borderBottom: `1px solid ${border}`, background: i % 2 === 0 ? "transparent" : "rgba(255,255,255,0.015)" }}>
                          <td style={{ padding: "8px 10px", color: muted, fontFamily: "monospace", fontSize: "0.75rem" }}>
                            {a.chain_seq}
                          </td>
                          <td style={{ padding: "8px 10px", whiteSpace: "nowrap" }}>
                            <span style={{ marginRight: 6 }}>{actionTypeIcon(a.action_type)}</span>
                            <span style={{ color: mutedHi }}>{a.action_type.replace("_", " ")}</span>
                          </td>
                          <td style={{ padding: "8px 10px", color: mutedHi, maxWidth: 280 }}>
                            <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={a.instruction}>
                              {a.instruction}
                            </div>
                            {a.result_summary && (
                              <div style={{ color: muted, fontSize: "0.72rem", marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={a.result_summary}>
                                → {a.result_summary}
                              </div>
                            )}
                          </td>
                          <td style={{ padding: "8px 10px", whiteSpace: "nowrap" }}>
                            <Tag color={statusColor(a.status)}>{a.status}</Tag>
                          </td>
                          <td style={{ padding: "8px 10px" }}>
                            <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                              {(a.cmmc_controls ?? []).slice(0, 3).map(c => (
                                <Tag key={c} color="blue">{c}</Tag>
                              ))}
                              {(a.cmmc_controls ?? []).length > 3 && (
                                <Tag color="muted">+{(a.cmmc_controls ?? []).length - 3}</Tag>
                              )}
                              {!(a.cmmc_controls ?? []).length && (
                                <span style={{ color: muted, fontSize: "0.72rem" }}>—</span>
                              )}
                            </div>
                          </td>
                          <td style={{ padding: "8px 10px", color: muted, whiteSpace: "nowrap", fontSize: "0.75rem" }}>
                            {fmtTs(a.created_at)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Row 3: CMMC coverage grid */}
            <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: 24 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20, flexWrap: "wrap", gap: 10 }}>
                <div>
                  <p style={{ fontSize: "0.65rem", fontFamily: "monospace", color: muted, letterSpacing: "0.1em", marginBottom: 4 }}>CMMC 2.0 LEVEL 2 COVERAGE</p>
                  <h3 style={{ fontWeight: 700, fontSize: "1rem", color: fg }}>
                    {cmmc
                      ? `${cmmc.practicesCovered} practice${cmmc.practicesCovered !== 1 ? "s" : ""} with evidence · ${cmmc.totalEvidenceRecords} total records`
                      : "Loading…"}
                  </h3>
                </div>
                {cmmc && cmmc.practicesCovered > 0 && (
                  <button
                    onClick={exportCompliance}
                    style={{ fontSize: "0.78rem", color: blue, background: blueDim, border: "1px solid rgba(96,165,250,0.25)", borderRadius: 6, padding: "6px 14px", cursor: "pointer" }}
                  >
                    Export JSON
                  </button>
                )}
              </div>

              {!cmmc || cmmc.practicesCovered === 0 ? (
                <div style={{ textAlign: "center", padding: "32px 0", color: muted, fontSize: "0.85rem" }}>
                  <div style={{ fontSize: "2rem", marginBottom: 12 }}>◇</div>
                  <div>No compliance evidence yet.</div>
                  <div style={{ marginTop: 6, fontSize: "0.75rem" }}>Each completed agent action automatically maps to the controls it satisfies.</div>
                </div>
              ) : (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 10 }}>
                  {cmmc.practices.map(p => (
                    <div key={p.control} style={{ background: cardDeep, border: `1px solid ${primaryBorder}`, borderRadius: 8, padding: "12px 14px" }}>
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
                        <Tag color="blue">{p.control}</Tag>
                        <span style={{ fontSize: "0.72rem", color: muted }}>{p.evidenceCount} record{p.evidenceCount !== 1 ? "s" : ""}</span>
                      </div>
                      <div style={{ fontSize: "0.78rem", color: mutedHi, lineHeight: 1.4 }}>{p.label}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Row 4: NIST SP 800-53 coverage (compact) */}
            <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: 24 }}>
              <p style={{ fontSize: "0.65rem", fontFamily: "monospace", color: muted, letterSpacing: "0.1em", marginBottom: 16 }}>NIST SP 800-53 REV 5 CONTROLS TOUCHED</p>
              <NistCoverageRow base={base} sessionId={sessionId} />
            </div>

          </div>
        )}
      </div>
    </div>
  );
}

// ── NIST compact row ──────────────────────────────────────────────────────────

function NistCoverageRow({ base, sessionId }: { base: string; sessionId: string }) {
  const [data, setData] = useState<{ controlsCovered: number; controls: { control: string; label: string; evidenceCount: number }[] } | null>(null);

  useEffect(() => {
    if (!sessionId) return;
    fetch(`${base}/lsoa/compliance/nist`, {
      headers: { ...apiHeaders(), "x-lsoa-session-id": sessionId },
    })
      .then(r => r.ok ? r.json() : null)
      .then(d => d && setData(d))
      .catch(() => {});
  }, [base, sessionId]);

  if (!data) return <div style={{ color: muted, fontSize: "0.85rem" }}>Loading…</div>;

  if (data.controlsCovered === 0) {
    return <div style={{ color: muted, fontSize: "0.85rem" }}>No NIST controls mapped yet.</div>;
  }

  return (
    <div>
      <div style={{ fontSize: "0.82rem", color: mutedHi, marginBottom: 12 }}>
        {data.controlsCovered} control{data.controlsCovered !== 1 ? "s" : ""} covered
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {data.controls.map(c => (
          <div key={c.control} title={`${c.label} · ${c.evidenceCount} records`}>
            <Tag color="violet">{c.control}</Tag>
          </div>
        ))}
      </div>
    </div>
  );
}
