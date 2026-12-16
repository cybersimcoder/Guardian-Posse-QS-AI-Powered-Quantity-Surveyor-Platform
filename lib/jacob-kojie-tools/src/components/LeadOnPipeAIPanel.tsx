/**
 * Lead-on-Pipe AI Engineering Reviewer Panel
 *
 * Drop-in for the Lead-on-Pipe calculator. Sends the active inputs +
 * deterministic results to /api/lead-on-pipe-ai (Grok-4 Fast → GPT-5 fallback)
 * and returns an engineering-review narrative with severity-tagged findings
 * and concrete next steps. Math is unchanged; this is a second opinion.
 */
import { useState } from "react";
import { Sparkles, ChevronUp, ChevronDown, Wrench, AlertTriangle, XCircle, CheckCircle2, ArrowRight, ShieldCheck } from "lucide-react";
import { safeFetchJson } from "@/lib/aiFetch";
import { useIsLocalAiMode } from "@/lib/aiConfig";
import { flagAndRedact } from "@workspace/nucleus-pcm";

const BASE = ((import.meta as any).env?.BASE_URL ?? "").replace(/\/$/, "");
const API_BASE = import.meta.env.PROD ? "" : BASE.replace("/kojie-tools", "/api-server");

interface Finding { severity: "info" | "warning" | "critical"; title: string; body: string; }
interface ReviewResult {
  summary:   string;
  findings:  Finding[];
  nextSteps: string[];
  provider:  string;
  model:     string;
}

interface Props {
  mode:     "pipe" | "pump";
  inputs:   Record<string, unknown>;
  results:  Record<string, unknown>;
  context?: string;
}

const card     = "#0f1316";
const cardDeep = "#0a0d10";
const muted    = "rgba(255,255,255,0.72)";
const mutedHi  = "rgba(255,255,255,0.88)";
const border   = "rgba(255,255,255,0.08)";
// Panel brand-identity accent — Electric Blue. Purple is reserved for the
// single small SEV.info badge below (tertiary accent, never a button/panel
// fill) per the Guardian Posse "neon-sign" palette (2026-07-02).
const brandAccent = "#0AA6F1";

const SEV: Record<Finding["severity"], { fg: string; bg: string; bd: string; label: string; Icon: typeof AlertTriangle }> = {
  info:     { fg: "#976ef7", bg: "rgba(139,92,246,0.07)", bd: "rgba(139,92,246,0.30)", label: "NOTE",     Icon: CheckCircle2  }, // lightened from base #8b5cf6 purple to hit 5:1 AA text contrast on the dark panel bg
  warning:  { fg: "#F2A900", bg: "rgba(242,169,0,0.08)",  bd: "rgba(242,169,0,0.35)",  label: "WARNING",  Icon: AlertTriangle },
  critical: { fg: "#ef6b6b", bg: "rgba(239,107,107,0.08)", bd: "rgba(239,107,107,0.35)", label: "CRITICAL", Icon: XCircle       },
};

export default function LeadOnPipeAIPanel({ mode, inputs, results, context }: Props) {
  const [result,  setResult]  = useState<ReviewResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState<string | null>(null);
  const [open,    setOpen]    = useState(true);
  const [redactedCount, setRedactedCount] = useState(0);
  const isLocalAiMode = useIsLocalAiMode(`${API_BASE}/api`);

  async function run() {
    setLoading(true); setError(null);
    try {
      // Field notes are freeform text (DCRA, GP-#58) — flag-and-redact any
      // likely PII/CUI before it leaves the browser toward the AI provider.
      // Deterministic inputs/results are structured numbers, not scanned.
      const { redactedText, totalFlagged } = context ? flagAndRedact(context) : { redactedText: context, totalFlagged: 0 };
      setRedactedCount(totalFlagged);
      const data = await safeFetchJson<Record<string, unknown>>(
        `${API_BASE}/api/lead-on-pipe-ai`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode, inputs, results, context: redactedText }),
        },
      );
      // Defensive: validate response shape before rendering — server
      // normalizes, but a CDN/proxy or future schema drift could ship junk.
      if (!data || typeof data !== "object") throw new Error("AI response was not an object");
      const safe: ReviewResult = {
        summary: typeof data.summary === "string" ? data.summary : "AI did not return a summary.",
        findings: Array.isArray(data.findings)
          ? data.findings
              .filter((f: unknown): f is Finding => !!f && typeof f === "object")
              .map((f: Finding) => ({
                severity: f.severity === "critical" || f.severity === "warning" ? f.severity : "info",
                title:    typeof f.title === "string" ? f.title : "Note",
                body:     typeof f.body  === "string" ? f.body  : "",
              }))
          : [],
        nextSteps: Array.isArray(data.nextSteps)
          ? data.nextSteps.filter((s: unknown): s is string => typeof s === "string")
          : [],
        provider: typeof data.provider === "string" ? data.provider : "unknown",
        model:    typeof data.model    === "string" ? data.model    : "unknown",
      };
      setResult(safe);
    } catch (e) {
      setError(e instanceof Error ? e.message : "AI review failed");
    } finally {
      setLoading(false);
    }
  }

  const counts = result ? result.findings.reduce((acc, f) => { acc[f.severity]++; return acc; }, { info: 0, warning: 0, critical: 0 } as Record<Finding["severity"], number>) : null;
  const headerColor = counts?.critical ? "#ef6b6b" : counts?.warning ? "#F2A900" : brandAccent;

  return (
    <div style={{ background: card, border: `1px solid ${brandAccent}33`, borderRadius: 14, marginTop: 16, overflow: "hidden" }}>
      <button
        onClick={() => setOpen(o => !o)}
        style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 22px", background: "transparent", border: "none", color: "white", cursor: "pointer" }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <Sparkles style={{ width: 18, height: 18, color: headerColor }} />
          <span style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 20, fontWeight: 600 }}>AI Engineering Reviewer</span>
          <span style={{ fontSize: 12.5, fontFamily: "'JetBrains Mono', monospace", color: brandAccent, letterSpacing: "0.14em", padding: "2px 8px", border: `1px solid ${brandAccent}55`, borderRadius: 4 }}>
            GROK-4 FAST · GPT-5 FALLBACK
          </span>
          {counts && (
            <span style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: mutedHi }}>
              · {counts.critical ? `${counts.critical} crit · ` : ""}{counts.warning ? `${counts.warning} warn · ` : ""}{counts.info} note{counts.info === 1 ? "" : "s"}
            </span>
          )}
        </div>
        {open ? <ChevronUp style={{ width: 16, height: 16, color: muted }} /> : <ChevronDown style={{ width: 16, height: 16, color: muted }} />}
      </button>

      {open && (
        <div style={{ padding: "0 22px 22px" }}>
          {!result && !loading && (
            <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
              <p style={{ flex: 1, minWidth: 220, margin: 0, fontSize: 13, color: mutedHi, lineHeight: 1.6 }}>
                Send the {mode === "pump" ? "API 610 nozzle" : "B31.1 / MSS SP-58 / ASCE 7"} load case to a senior piping &amp; structural engineer (Grok-4 Fast) for narrative review — margin analysis, missing-check call-outs, and next-action recommendations. The deterministic numbers above are unchanged.
              </p>
              <button
                onClick={run}
                style={{ padding: "10px 18px", background: brandAccent, color: "#0a0d10", border: "none", borderRadius: 8, fontWeight: 700, fontSize: 13, letterSpacing: "0.04em", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 8 }}
                data-testid="run-lop-ai-review"
              >
                <Wrench style={{ width: 14, height: 14 }} /> Run Review →
              </button>
            </div>
          )}

          {loading && (
            <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 0" }}>
              <div style={{ width: 14, height: 14, border: `2px solid ${brandAccent}`, borderTopColor: "transparent", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />
              <span style={{ fontSize: 13, color: mutedHi }}>
                {isLocalAiMode
                  ? "Reviewing… running on a local AI model, this can take up to 2 minutes."
                  : "Reviewing against ASME B31.1, MSS SP-58, ASCE 7-22, ICC-ES anchor data…"}
              </span>
              <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
            </div>
          )}

          {error && (
            <div style={{ display: "flex", alignItems: "center", gap: 10, color: "#ef6b6b", fontSize: 13 }}>
              <XCircle style={{ width: 16, height: 16, flexShrink: 0 }} />
              <span style={{ flex: 1 }}>{error}</span>
              <button onClick={run} style={{ background: "transparent", border: `1px solid #ef6b6b55`, color: "#ef6b6b", padding: "4px 10px", borderRadius: 6, fontSize: 12.5, cursor: "pointer" }}>Retry</button>
            </div>
          )}

          {result && (
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {redactedCount > 0 && (
                <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "#6ee7b7" }}>
                  <ShieldCheck style={{ width: 14, height: 14, flexShrink: 0 }} />
                  <span>Field notes were scanned before sending — {redactedCount} likely PII/CUI pattern{redactedCount === 1 ? "" : "s"} redacted (DCRA, GP-#58, regex-based first pass).</span>
                </div>
              )}
              <p style={{ margin: 0, fontSize: 13.5, color: mutedHi, lineHeight: 1.65, borderLeft: `2px solid ${headerColor}55`, paddingLeft: 12, fontStyle: "italic" }}>
                {result.summary}
              </p>

              {result.findings.length > 0 && (
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {result.findings.map((f, i) => {
                    const cfg = SEV[f.severity];
                    const Icon = cfg.Icon;
                    return (
                      <div key={i} style={{ background: cfg.bg, border: `1px solid ${cfg.bd}`, borderRadius: 8, padding: "12px 14px", display: "flex", gap: 10 }}>
                        <Icon style={{ width: 16, height: 16, color: cfg.fg, flexShrink: 0, marginTop: 2 }} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 4 }}>
                            <span style={{ fontSize: 12.5, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.12em", color: cfg.fg, border: `1px solid ${cfg.bd}`, padding: "2px 7px", borderRadius: 4, fontWeight: 700 }}>{cfg.label}</span>
                            <span style={{ fontSize: 13.5, fontWeight: 600, color: "white" }}>{f.title}</span>
                          </div>
                          <p style={{ margin: 0, fontSize: 13, color: mutedHi, lineHeight: 1.6 }}>{f.body}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {result.nextSteps.length > 0 && (
                <div style={{ background: cardDeep, border: `1px solid ${border}`, borderRadius: 8, padding: "12px 14px" }}>
                  <div style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: brandAccent, letterSpacing: "0.12em", fontWeight: 700, marginBottom: 8 }}>NEXT STEPS</div>
                  <ul style={{ margin: 0, paddingLeft: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 6 }}>
                    {result.nextSteps.map((s, i) => (
                      <li key={i} style={{ fontSize: 13, color: mutedHi, lineHeight: 1.55, display: "flex", gap: 8 }}>
                        <ArrowRight style={{ width: 13, height: 13, color: brandAccent, flexShrink: 0, marginTop: 3 }} />
                        <span>{s}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: muted, letterSpacing: "0.08em" }}>
                <span>provider · {result.provider} · {result.model}</span>
                <button onClick={run} style={{ background: "transparent", border: "none", color: brandAccent, cursor: "pointer", fontSize: 11 }}>↺ Re-review</button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
