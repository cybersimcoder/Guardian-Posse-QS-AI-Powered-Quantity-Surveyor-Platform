/**
 * Isotope-ID AI Assist (Grok-Heavy reasoning)
 *
 * Drop-in companion for NDA Report Builder. The deterministic peak-matcher
 * already pairs energies to library nuclides within ±0.5 keV, but the analyst
 * still has to reason about interferences, background lines, branching ratios,
 * and the unknowns. This panel sends the active peak list to Grok-4 Fast (with
 * OpenAI fallback) and returns ranked candidates with regulatory notes.
 *
 * The math is unchanged — this is purely an AI assist. Analyst confirms.
 */
import { useState } from "react";
import { Atom, Sparkles, AlertTriangle, ChevronDown, ChevronUp, XCircle, Beaker, Lightbulb, ShieldCheck } from "lucide-react";
import { safeFetchJson } from "@/lib/aiFetch";
import { useIsLocalAiMode } from "@/lib/aiConfig";
import { flagAndRedact } from "@workspace/nucleus-pcm";

const BASE = ((import.meta as any).env?.BASE_URL ?? "").replace(/\/$/, "");
const API_BASE = import.meta.env.PROD ? "" : BASE.replace("/kojie-tools", "/api-server");

interface PeakIn { energyKev: number; netCounts: number; fwhmKev?: number; }

interface IsotopeCandidate {
  isotope: string;
  halfLife: string;
  principalPeaksKev: number[];
  matchedPeaksKev: number[];
  confidence: "high" | "medium" | "low";
  branchingNotes: string;
  regulatoryNotes: string;
}
interface AssistResult {
  candidates: IsotopeCandidate[];
  interferences: string[];
  recommendations: string[];
  provider: string;
  model: string;
}

interface Props {
  peaks:         PeakIn[];
  sampleContext?: string;     // optional: container ID, detector type, geometry, etc.
}

const CONF_COLOR = {
  high:   { fg: "#00c8a0", bg: "rgba(0,200,160,0.08)",  bd: "rgba(0,200,160,0.35)" },
  medium: { fg: "#d4a843", bg: "rgba(212,168,67,0.08)", bd: "rgba(212,168,67,0.35)" },
  low:    { fg: "#ef6b6b", bg: "rgba(239,107,107,0.07)", bd: "rgba(239,107,107,0.30)" },
};

const card     = "#0f1316";
const cardDeep = "#0a0d10";
const muted    = "rgba(255,255,255,0.72)";
const mutedHi  = "rgba(255,255,255,0.88)";
const border   = "rgba(255,255,255,0.08)";
const violet   = "#a78bfa";

export default function IsotopeIdAssist({ peaks, sampleContext }: Props) {
  const [result,  setResult]  = useState<AssistResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState<string | null>(null);
  const [open,    setOpen]    = useState(true);
  const [redactedCount, setRedactedCount] = useState(0);
  const isLocalAiMode = useIsLocalAiMode(`${API_BASE}/api`);

  const validPeaks = peaks.filter(p => p.energyKev > 0 && Number.isFinite(p.energyKev));
  const canRun = validPeaks.length > 0;

  async function run() {
    setLoading(true);
    setError(null);
    try {
      // sampleContext is freeform text (container ID, geometry notes, etc.) —
      // flag-and-redact likely PII/CUI before it leaves the browser (DCRA, GP-#58).
      // Peak energies/counts are structured spectral data, not scanned.
      const { redactedText, totalFlagged } = sampleContext ? flagAndRedact(sampleContext) : { redactedText: sampleContext, totalFlagged: 0 };
      setRedactedCount(totalFlagged);
      const data = await safeFetchJson<AssistResult>(
        `${API_BASE}/api/nda-isotope-id`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ peaks: validPeaks, sampleContext: redactedText }),
        },
      );
      setResult(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Isotope-ID assist failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ background: card, border: `1px solid ${violet}33`, borderRadius: 14, marginBottom: 22, overflow: "hidden" }}>
      <button
        onClick={() => setOpen(o => !o)}
        style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 22px", background: "transparent", border: "none", color: "white", cursor: "pointer" }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Sparkles style={{ width: 18, height: 18, color: violet }} />
          <span style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 20, fontWeight: 600 }}>AI Isotope-ID Assist</span>
          <span style={{ fontSize: 12.5, fontFamily: "'JetBrains Mono', monospace", color: violet, letterSpacing: "0.14em", padding: "2px 8px", border: `1px solid ${violet}55`, borderRadius: 4 }}>
            GROK-4 FAST · GPT-5 FALLBACK
          </span>
          {result && (
            <span style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: mutedHi }}>
              · {result.candidates.length} candidate{result.candidates.length === 1 ? "" : "s"}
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
                Send {validPeaks.length} peak{validPeaks.length === 1 ? "" : "s"} to Grok-4 Fast for candidate isotope identification with branching analysis, interference notes, and 10&nbsp;CFR&nbsp;61.55 / 49&nbsp;CFR&nbsp;173.435 regulatory context. The deterministic ±0.5&nbsp;keV match in the table above is unchanged — this is a second-opinion assist.
              </p>
              <button
                onClick={run}
                disabled={!canRun}
                style={{
                  padding: "10px 18px",
                  background: canRun ? violet : "rgba(255,255,255,0.06)",
                  color: canRun ? "#0a0d10" : muted,
                  border: "none", borderRadius: 8, fontWeight: 700, fontSize: 13,
                  cursor: canRun ? "pointer" : "not-allowed", letterSpacing: "0.04em",
                  display: "inline-flex", alignItems: "center", gap: 8,
                }}
                data-testid="run-isotope-id-assist"
              >
                <Atom style={{ width: 14, height: 14 }} /> Run AI Assist →
              </button>
            </div>
          )}

          {loading && (
            <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 0" }}>
              <div style={{ width: 14, height: 14, border: `2px solid ${violet}`, borderTopColor: "transparent", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />
              <span style={{ fontSize: 13, color: mutedHi }}>
                {isLocalAiMode
                  ? "Reasoning… running on a local AI model, this can take up to 2 minutes."
                  : `Reasoning over ${validPeaks.length} peaks against gamma library + interferences…`}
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
                  <span>Sample context was scanned before sending — {redactedCount} likely PII/CUI pattern{redactedCount === 1 ? "" : "s"} redacted (DCRA, GP-#58, regex-based first pass).</span>
                </div>
              )}
              {/* Candidate list */}
              {result.candidates.length === 0
                ? <p style={{ margin: 0, fontSize: 13, color: muted }}>No high-confidence candidates returned.</p>
                : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {result.candidates.map((c, i) => {
                      const conf = CONF_COLOR[c.confidence] ?? CONF_COLOR.low;
                      return (
                        <div key={i} style={{ background: conf.bg, border: `1px solid ${conf.bd}`, borderRadius: 8, padding: "12px 14px" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 6 }}>
                            <Beaker style={{ width: 14, height: 14, color: conf.fg, flexShrink: 0 }} />
                            <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 14, fontWeight: 700, color: conf.fg }}>{c.isotope}</span>
                            <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 12.5, color: muted }}>· t½ {c.halfLife}</span>
                            <span style={{ marginLeft: "auto", fontSize: 12.5, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.12em", color: conf.fg, border: `1px solid ${conf.bd}`, padding: "2px 7px", borderRadius: 4 }}>
                              {c.confidence.toUpperCase()}
                            </span>
                          </div>
                          <div style={{ display: "flex", gap: 18, fontSize: 12.5, fontFamily: "'JetBrains Mono', monospace", color: mutedHi, marginBottom: 8, flexWrap: "wrap" }}>
                            <span><span style={{ color: muted }}>principal:</span> {c.principalPeaksKev.map(k => k.toFixed(1)).join(", ")} keV</span>
                            <span><span style={{ color: muted }}>matched:</span> {c.matchedPeaksKev.map(k => k.toFixed(1)).join(", ")} keV</span>
                          </div>
                          <p style={{ margin: "0 0 6px", fontSize: 13, color: mutedHi, lineHeight: 1.55 }}>{c.branchingNotes}</p>
                          {c.regulatoryNotes && (
                            <p style={{ margin: 0, fontSize: 13, color: muted, lineHeight: 1.5, borderLeft: `2px solid ${conf.bd}`, paddingLeft: 8 }}>{c.regulatoryNotes}</p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

              {/* Interferences */}
              {result.interferences?.length > 0 && (
                <div style={{ background: cardDeep, border: `1px solid ${border}`, borderRadius: 8, padding: "12px 14px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                    <AlertTriangle style={{ width: 14, height: 14, color: "#d4a843" }} />
                    <span style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: "#d4a843", letterSpacing: "0.12em", fontWeight: 700 }}>INTERFERENCE NOTES</span>
                  </div>
                  <ul style={{ margin: 0, paddingLeft: 18, color: mutedHi, fontSize: 13, lineHeight: 1.6 }}>
                    {result.interferences.map((s, i) => <li key={i}>{s}</li>)}
                  </ul>
                </div>
              )}

              {/* Recommendations */}
              {result.recommendations?.length > 0 && (
                <div style={{ background: cardDeep, border: `1px solid ${border}`, borderRadius: 8, padding: "12px 14px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                    <Lightbulb style={{ width: 14, height: 14, color: "#00c8a0" }} />
                    <span style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: "#00c8a0", letterSpacing: "0.12em", fontWeight: 700 }}>RECOMMENDED NEXT STEPS</span>
                  </div>
                  <ul style={{ margin: 0, paddingLeft: 18, color: mutedHi, fontSize: 13, lineHeight: 1.6 }}>
                    {result.recommendations.map((s, i) => <li key={i}>{s}</li>)}
                  </ul>
                </div>
              )}

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: muted, letterSpacing: "0.08em" }}>
                <span>provider · {result.provider} · {result.model}</span>
                <button onClick={run} style={{ background: "transparent", border: "none", color: violet, cursor: "pointer", fontSize: 11 }}>↺ Re-run</button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
