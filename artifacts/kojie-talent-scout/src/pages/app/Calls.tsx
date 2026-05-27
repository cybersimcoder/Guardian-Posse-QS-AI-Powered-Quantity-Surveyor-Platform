import { useEffect, useState } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { API_BASE, recruitingHeaders as apiHeaders } from "@/lib/recruitingApi";
import { teal, gold, card, border, muted, text as textColor, btnPrimary, btnSecondary, inpStyle } from "@/lib/jobsShared";
import { Phone, Mic, Loader2, AlertCircle, CheckCircle2, ChevronDown, ChevronUp, Sparkles, MessageSquare, Brain, ShieldCheck, ShieldAlert, BookOpen } from "lucide-react";

type Voice = { id: string; name: string; category?: string };

type Call = {
  id: number;
  contactId: number | null;
  toNumber: string;
  fromNumber: string | null;
  status: string;
  durationSec: number | null;
  recordingUrl: string | null;
  transcript: string | null;
  aiSummary: string | null;
  openerScript: string;
  voiceProvider: string | null;
  voiceId: string | null;
  startedAt: string | null;
  endedAt: string | null;
  createdAt: string;
};

type Stats = {
  total: number;
  today: number;
  avgDurationSec: number;
  completed: number;
  withRecording: number;
};

type Compliance = {
  identified: boolean;
  consent_given: boolean;
  time_window_ok: boolean;
  dnc_respected: boolean;
  protected_class_clean: boolean;
  honesty_clean: boolean;
  callback_promise_clear: boolean;
  notes: string;
};

type Insights = {
  sentiment: "positive" | "neutral" | "negative";
  interest_level: number;
  key_topics: string[];
  objections: string[];
  next_action: string;
  summary: string;
  compliance: Compliance | null;
  compliance_fail: boolean;
};

// Mirror of callComplianceGuide.ts isComplianceFail — the first five fields
// are hard fails (block re-dial), the others are softer flags.
const HARD_FAIL_KEYS: Array<keyof Compliance> = [
  "identified", "consent_given", "time_window_ok", "dnc_respected", "protected_class_clean",
];

const COMPLIANCE_LABELS: Record<keyof Compliance, string> = {
  identified: "Identification",
  consent_given: "Recording consent",
  time_window_ok: "Calling hours",
  dnc_respected: "Opt-out honored",
  protected_class_clean: "EEOC-clean",
  honesty_clean: "Honesty",
  callback_promise_clear: "Callback clarity",
  notes: "Notes",
};

type TrainingInsights = {
  analyzed: number;
  avgInterest: number;
  sentiment: { positive: number; neutral: number; negative: number };
  topTopics: Array<{ label: string; count: number }>;
  topObjections: Array<{ label: string; count: number }>;
};

// Defensive parse: backend normalizes before persist, but we still guard
// here so a row written by an older codepath (or future schema drift)
// cannot crash the render path. Returns null when the payload isn't a
// recognizable insights object — UI then falls back to "no insights yet".
function parseInsights(aiSummary: string | null): Insights | null {
  if (!aiSummary) return null;
  let o: any;
  try { o = JSON.parse(aiSummary); } catch { return null; }
  if (!o || typeof o !== "object" || o.raw) return null;
  const s = String(o.sentiment ?? "").toLowerCase();
  const sentiment: Insights["sentiment"] =
    s === "positive" || s === "negative" ? s : "neutral";
  const iN = Number(o.interest_level);
  const compliance = parseCompliance(o.compliance);
  return {
    sentiment,
    interest_level: Number.isFinite(iN) ? Math.max(0, Math.min(10, Math.round(iN))) : 0,
    key_topics: Array.isArray(o.key_topics)
      ? o.key_topics.map((x: unknown) => String(x ?? "").trim()).filter(Boolean)
      : [],
    objections: Array.isArray(o.objections)
      ? o.objections.map((x: unknown) => String(x ?? "").trim()).filter(Boolean)
      : [],
    next_action: String(o.next_action ?? "").trim(),
    summary: String(o.summary ?? "").trim(),
    compliance,
    compliance_fail: typeof o.compliance_fail === "boolean"
      ? o.compliance_fail
      : compliance ? HARD_FAIL_KEYS.some((k) => compliance[k] === false) : false,
  };
}

function parseCompliance(raw: unknown): Compliance | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  // Mirror server-side normalizeCompliance: silence on a topic = pass.
  const b = (k: string): boolean => {
    const v = o[k];
    if (typeof v === "boolean") return v;
    if (typeof v === "string") {
      const s = v.toLowerCase().trim();
      if (["false", "no", "fail", "violation", "0"].includes(s)) return false;
    }
    return true;
  };
  return {
    identified: b("identified"),
    consent_given: b("consent_given"),
    time_window_ok: b("time_window_ok"),
    dnc_respected: b("dnc_respected"),
    protected_class_clean: b("protected_class_clean"),
    honesty_clean: b("honesty_clean"),
    callback_promise_clear: b("callback_promise_clear"),
    notes: String(o.notes ?? "").trim(),
  };
}

const DEFAULT_OPENER =
  "Hi! This is Kojie calling from Guardian Posse — your background matched a job opening on our side, and I'd like to invite you to interview for the role. Is now a good time for a quick two-minute chat, or would you prefer I schedule a callback?";

export default function Calls() {
  const [voices, setVoices] = useState<Voice[]>([]);
  const [elevenConnected, setElevenConnected] = useState(false);
  const [calls, setCalls] = useState<Call[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [training, setTraining] = useState<TrainingInsights | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  // Test-call form
  const [to, setTo] = useState("");
  const [opener, setOpener] = useState(DEFAULT_OPENER);
  // Default to ElevenLabs "Adam" — premade professional American-English male
  // voice (included free with every ElevenLabs account). Falls back server-side
  // to Polly.Matthew if the ElevenLabs connector isn't reachable.
  const [voiceId, setVoiceId] = useState("pNInz6obpgDQGcFmaJgB");
  const [placing, setPlacing] = useState(false);
  const [placeMsg, setPlaceMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  // Regulations training drawer — lazy-load the guide markdown the first
  // time the recruiter opens it. The same content is what the analyzer
  // grades calls against, so keeping it visible builds the habit.
  const [guideOpen, setGuideOpen] = useState(false);
  const [guideMd, setGuideMd] = useState<string | null>(null);
  const [guideErr, setGuideErr] = useState<string | null>(null);
  async function toggleGuide() {
    const next = !guideOpen;
    setGuideOpen(next);
    if (next && !guideMd) {
      try {
        const r = await fetch(`${API_BASE}/api/voice/compliance/guide`, { headers: apiHeaders() });
        const b = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(b?.error || `HTTP ${r.status}`);
        setGuideMd(String(b?.guideMarkdown ?? ""));
      } catch (e: any) {
        setGuideErr(e?.message ?? "Failed to load guide");
      }
    }
  }

  async function loadAll() {
    setLoading(true);
    setErr(null);
    try {
      const headers = apiHeaders();
      const [vRes, cRes, sRes, tRes] = await Promise.all([
        fetch(`${API_BASE}/api/voice/voices`, { headers }),
        fetch(`${API_BASE}/api/voice/calls?limit=100`, { headers }),
        fetch(`${API_BASE}/api/voice/stats`, { headers }),
        fetch(`${API_BASE}/api/voice/training/insights`, { headers }),
      ]);
      const vBody = await vRes.json().catch(() => ({}));
      setVoices(Array.isArray(vBody?.voices) ? vBody.voices : []);
      setElevenConnected(!!vBody?.connected);
      if (cRes.status === 403) {
        setErr("Admin access required to view calls.");
      } else {
        const cBody = await cRes.json().catch(() => ({}));
        setCalls(Array.isArray(cBody?.calls) ? cBody.calls : []);
      }
      if (sRes.ok) {
        const sBody = await sRes.json().catch(() => null);
        if (sBody) setStats(sBody);
      }
      if (tRes.ok) {
        const tBody = await tRes.json().catch(() => null);
        if (tBody) setTraining(tBody);
      }
    } catch (e: any) {
      setErr(e?.message || "Failed to load calls");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
    const t = setInterval(loadAll, 8000); // light polling so status/recording arrive
    return () => clearInterval(t);
  }, []);

  async function placeCall(e: React.FormEvent) {
    e.preventDefault();
    setPlaceMsg(null);
    setPlacing(true);
    try {
      const res = await fetch(`${API_BASE}/api/voice/calls`, {
        method: "POST",
        headers: apiHeaders(),
        body: JSON.stringify({
          to: to.trim(),
          openerScript: opener,
          voiceId,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error || `HTTP ${res.status}`);
      setPlaceMsg({ kind: "ok", text: `Dialing ${to} (call #${body.id})` });
      loadAll();
    } catch (e: any) {
      setPlaceMsg({ kind: "err", text: e?.message || "Failed to place call" });
    } finally {
      setPlacing(false);
    }
  }

  const avgMin = stats ? (stats.avgDurationSec / 60).toFixed(1) : "0.0";

  return (
    <AppLayout>
      <div style={{ padding: 24, color: textColor, maxWidth: 1200, margin: "0 auto" }}>
        <header style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
          <Phone size={22} color={teal} />
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 600 }}>Calls</h1>
          <span style={{ color: muted, fontSize: 13 }}>Outbound voice — Twilio + ElevenLabs</span>
        </header>

        {/* Connection status */}
        <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap", alignItems: "center" }}>
          <ConnPill ok={true} label="Twilio connected" />
          <ConnPill ok={elevenConnected} label={elevenConnected ? "ElevenLabs connected" : "ElevenLabs not connected (using Twilio Polly fallback)"} />
          <button
            type="button"
            onClick={toggleGuide}
            style={{
              marginLeft: "auto",
              display: "inline-flex", alignItems: "center", gap: 6,
              padding: "6px 12px", borderRadius: 6,
              background: `${teal}12`, color: teal, border: `1px solid ${teal}44`,
              cursor: "pointer", fontSize: 12,
            }}
            title="Read the TCPA / DNC / EEOC / recording-consent rules the analyzer grades every call against."
          >
            <BookOpen size={12} />
            {guideOpen ? "Hide regulations training" : "Regulations training"}
          </button>
        </div>

        {guideOpen && (
          <section style={{
            ...section, marginBottom: 20,
            borderLeft: `3px solid ${teal}`,
          }}>
            <h2 style={{ ...h2, display: "flex", alignItems: "center", gap: 8 }}>
              <ShieldCheck size={16} color={teal} /> Recruiter call compliance — required conduct
              <span style={{ color: muted, fontSize: 12, fontWeight: 400, marginLeft: 6 }}>
                same rules the AI uses to grade every call
              </span>
            </h2>
            {guideErr && (
              <div style={{ color: "#ff7766", fontSize: 13 }}>{guideErr}</div>
            )}
            {!guideErr && !guideMd && (
              <div style={{ color: muted, fontSize: 13, display: "inline-flex", alignItems: "center", gap: 6 }}>
                <Loader2 size={12} className="animate-spin" /> Loading guide…
              </div>
            )}
            {guideMd && (
              <pre style={{
                margin: 0, padding: 0, whiteSpace: "pre-wrap", wordBreak: "break-word",
                fontFamily: "inherit", fontSize: 13, lineHeight: 1.55, color: textColor,
              }}>
                {guideMd}
              </pre>
            )}
          </section>
        )}

        {/* Stats */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12, marginBottom: 20 }}>
          <StatCard label="Total calls" value={stats?.total ?? 0} />
          <StatCard label="Today" value={stats?.today ?? 0} />
          <StatCard label="Completed" value={stats?.completed ?? 0} />
          <StatCard label="Avg duration" value={`${avgMin} min`} />
        </div>

        {/* Place test call */}
        <section style={section}>
          <h2 style={h2}>Place a call</h2>
          <form onSubmit={placeCall} style={{ display: "grid", gap: 12 }}>
            <Field label="To (E.164)">
              <input
                style={inpStyle}
                placeholder="+14155551234"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                required
              />
            </Field>
            <Field label="Voice">
              <select
                style={{ ...inpStyle, cursor: "pointer" }}
                value={voiceId}
                onChange={(e) => setVoiceId(e.target.value)}
              >
                <option value="pNInz6obpgDQGcFmaJgB">ElevenLabs — Adam (American male, professional) · default</option>
                <option value="twilio-say">Twilio Polly (Matthew, US male) — no ElevenLabs needed</option>
                {voices.filter((v) => v.id !== "pNInz6obpgDQGcFmaJgB").map((v) => (
                  <option key={v.id} value={v.id}>
                    ElevenLabs — {v.name}{v.category ? ` (${v.category})` : ""}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Opener script">
              <textarea
                style={{ ...inpStyle, minHeight: 100, fontFamily: "inherit", resize: "vertical" }}
                value={opener}
                onChange={(e) => setOpener(e.target.value)}
                required
              />
            </Field>
            <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
              <button type="submit" disabled={placing} style={{ ...btnPrimary, opacity: placing ? 0.6 : 1 }}>
                {placing ? <><Loader2 size={14} className="animate-spin" /> Placing…</> : <><Mic size={14} /> Call now</>}
              </button>
              {placeMsg && (
                <span style={{ color: placeMsg.kind === "ok" ? teal : "#ff7766", fontSize: 13 }}>
                  {placeMsg.text}
                </span>
              )}
            </div>
          </form>
        </section>

        {/* Training intelligence */}
        {training && training.analyzed > 0 && (
          <section style={{ ...section, marginTop: 20 }}>
            <h2 style={{ ...h2, display: "flex", alignItems: "center", gap: 8 }}>
              <Brain size={16} color={teal} /> Training intelligence
              <span style={{ color: muted, fontSize: 12, fontWeight: 400, marginLeft: 6 }}>
                across {training.analyzed} analyzed call{training.analyzed === 1 ? "" : "s"}
              </span>
            </h2>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12, marginBottom: 16 }}>
              <MiniStat label="Avg interest" value={`${training.avgInterest} / 10`} />
              <MiniStat label="Positive" value={training.sentiment.positive} accent="#2e9d83" />
              <MiniStat label="Neutral" value={training.sentiment.neutral} accent={muted} />
              <MiniStat label="Negative" value={training.sentiment.negative} accent="#ff7766" />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              <TagList title="Top topics" items={training.topTopics} accent={teal} />
              <TagList title="Top objections" items={training.topObjections} accent={gold} />
            </div>
          </section>
        )}

        {/* History */}
        <section style={{ ...section, marginTop: 20 }}>
          <h2 style={h2}>History</h2>
          {loading && calls.length === 0 ? (
            <div style={{ color: muted, padding: 16 }}>Loading…</div>
          ) : err ? (
            <div style={{ color: "#ff7766", padding: 16 }}>{err}</div>
          ) : calls.length === 0 ? (
            <div style={{ color: muted, padding: 16 }}>No calls placed yet.</div>
          ) : (
            <div style={{ display: "grid", gap: 10 }}>
              {calls.map((c) => <CallRow key={c.id} call={c} onChange={loadAll} />)}
            </div>
          )}
        </section>
      </div>
    </AppLayout>
  );
}

function CallRow({ call, onChange }: { call: Call; onChange: () => void }) {
  const [open, setOpen] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeErr, setAnalyzeErr] = useState<string | null>(null);

  const recUrl = call.recordingUrl
    ? `${API_BASE}/api/voice/recordings/${call.id}.mp3`
    : null;
  const dur = call.durationSec != null
    ? `${Math.floor(call.durationSec / 60)}:${String(call.durationSec % 60).padStart(2, "0")}`
    : "—";
  const when = new Date(call.createdAt).toLocaleString();
  const transcript = (call.transcript || "").trim();
  const transcriptFailed = transcript.startsWith("[");
  const insights = parseInsights(call.aiSummary);
  const hasTranscript = !!transcript && !transcriptFailed;

  async function rerunAnalysis() {
    setAnalyzeErr(null);
    setAnalyzing(true);
    try {
      const res = await fetch(`${API_BASE}/api/voice/calls/${call.id}/analyze`, {
        method: "POST",
        headers: apiHeaders(),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error || `HTTP ${res.status}`);
      onChange();
    } catch (e: any) {
      setAnalyzeErr(e?.message || "Analysis failed");
    } finally {
      setAnalyzing(false);
    }
  }

  return (
    <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 8 }}>
      <div style={{
        padding: 14,
        display: "grid", gridTemplateColumns: "160px 1fr 220px 36px", gap: 14, alignItems: "center",
      }}>
        <div>
          <div style={{ fontWeight: 600 }}>{call.toNumber}</div>
          <div style={{ color: muted, fontSize: 12 }}>{when}</div>
          <StatusBadge status={call.status} />
        </div>
        <div>
          <div style={{ color: muted, fontSize: 12, marginBottom: 4, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <span>
              {call.voiceProvider === "elevenlabs"
                ? `ElevenLabs voice ${call.voiceId ?? ""}`
                : "Twilio Polly fallback"}
            </span>
            {insights && <InsightPill insights={insights} />}
            {insights?.compliance && <ComplianceBadge compliance={insights.compliance} fail={insights.compliance_fail} />}
            {!insights && hasTranscript && (
              <span style={{ color: muted, fontSize: 11 }}>· transcript ready · AI pending</span>
            )}
            {!hasTranscript && call.status === "completed" && (
              <span style={{ color: muted, fontSize: 11 }}>· awaiting transcript</span>
            )}
          </div>
          <div style={{
            fontSize: 13, lineHeight: 1.4,
            maxHeight: 40, overflow: "hidden",
            display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical",
          }}>
            {call.openerScript}
          </div>
        </div>
        <div style={{ textAlign: "right" }}>
          <div style={{ color: muted, fontSize: 12, marginBottom: 6 }}>Duration: {dur}</div>
          {recUrl ? (
            <audio controls preload="none" src={recUrl} style={{ width: 200, height: 32 }} />
          ) : (
            <span style={{ color: muted, fontSize: 12 }}>
              {call.status === "completed" ? "Awaiting recording…" : "No recording yet"}
            </span>
          )}
        </div>
        <button
          aria-label={open ? "Collapse details" : "Expand details"}
          onClick={() => setOpen((v) => !v)}
          style={{
            background: "transparent", border: `1px solid ${border}`, borderRadius: 6,
            color: textColor, cursor: "pointer", padding: 6,
            display: "inline-flex", alignItems: "center", justifyContent: "center",
          }}
        >
          {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>
      </div>

      {open && (
        <div style={{
          borderTop: `1px solid ${border}`,
          padding: 14,
          display: "grid", gap: 14,
          gridTemplateColumns: "1fr 1fr",
        }}>
          {/* Transcript */}
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 6, color: muted, fontSize: 12, marginBottom: 6 }}>
              <MessageSquare size={12} /> Transcript
            </div>
            {transcriptFailed ? (
              <div style={{ color: "#ff7766", fontSize: 13 }}>Twilio could not transcribe this recording.</div>
            ) : hasTranscript ? (
              <div style={{ fontSize: 13, lineHeight: 1.5, whiteSpace: "pre-wrap" }}>{transcript}</div>
            ) : (
              <div style={{ color: muted, fontSize: 13 }}>
                {call.status === "completed"
                  ? "Awaiting Twilio transcription (usually 1–3 minutes after the call ends)…"
                  : "Will appear after the call completes."}
              </div>
            )}
            <div style={{ marginTop: 10, fontSize: 11, color: muted }}>
              Opener: <span style={{ color: textColor }}>{call.openerScript}</span>
            </div>
          </div>

          {/* AI insights */}
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 6, color: muted, fontSize: 12, marginBottom: 6, justifyContent: "space-between" }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <Sparkles size={12} /> AI training insights
              </span>
              {hasTranscript && (
                <button
                  onClick={rerunAnalysis}
                  disabled={analyzing}
                  style={{ ...btnSecondary, padding: "4px 10px", fontSize: 11, opacity: analyzing ? 0.6 : 1 }}
                >
                  {analyzing
                    ? <><Loader2 size={11} className="animate-spin" /> Analyzing…</>
                    : insights ? "Re-analyze" : "Analyze now"}
                </button>
              )}
            </div>
            {insights ? (
              <InsightsPanel insights={insights} />
            ) : (
              <div style={{ color: muted, fontSize: 13 }}>
                {hasTranscript
                  ? "Click \"Analyze now\" to generate sentiment + objections + recommended next step."
                  : "Insights are generated automatically once the transcript arrives."}
              </div>
            )}
            {analyzeErr && (
              <div style={{ color: "#ff7766", fontSize: 12, marginTop: 8 }}>{analyzeErr}</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function InsightPill({ insights }: { insights: Insights }) {
  const color =
    insights.sentiment === "positive" ? teal :
    insights.sentiment === "negative" ? "#ff7766" : muted;
  return (
    <span style={{
      display: "inline-flex", alignItems: "center", gap: 4,
      padding: "2px 8px", borderRadius: 999,
      border: `1px solid ${color}55`, color,
      fontSize: 11, textTransform: "uppercase", letterSpacing: 0.4,
    }}>
      <Sparkles size={10} /> {insights.sentiment} · interest {insights.interest_level}/10
    </span>
  );
}

function InsightsPanel({ insights }: { insights: Insights }) {
  return (
    <div style={{ display: "grid", gap: 10, fontSize: 13 }}>
      <div style={{ lineHeight: 1.5 }}>{insights.summary}</div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <KVBlock label="Sentiment" value={insights.sentiment} />
        <KVBlock label="Interest" value={`${insights.interest_level} / 10`} />
      </div>
      {insights.key_topics?.length > 0 && (
        <div>
          <div style={{ color: muted, fontSize: 11, marginBottom: 4 }}>Key topics</div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {insights.key_topics.map((t, i) => (
              <span key={i} style={chipStyle(teal)}>{t}</span>
            ))}
          </div>
        </div>
      )}
      {insights.objections?.length > 0 && (
        <div>
          <div style={{ color: muted, fontSize: 11, marginBottom: 4 }}>Objections raised</div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {insights.objections.map((t, i) => (
              <span key={i} style={chipStyle(gold)}>{t}</span>
            ))}
          </div>
        </div>
      )}
      {insights.next_action && (
        <div style={{
          padding: "8px 10px", borderRadius: 6,
          background: `${teal}12`, border: `1px solid ${teal}33`,
        }}>
          <div style={{ color: muted, fontSize: 11, marginBottom: 2 }}>Recommended next action</div>
          <div style={{ color: textColor }}>{insights.next_action}</div>
        </div>
      )}
      {insights.compliance && (
        <ComplianceSection compliance={insights.compliance} fail={insights.compliance_fail} />
      )}
    </div>
  );
}

function ComplianceBadge({ compliance, fail }: { compliance: Compliance; fail: boolean }) {
  const color = fail ? "#ff7766" : teal;
  const label = fail ? "compliance: review" : "compliance: ok";
  return (
    <span title={compliance.notes || "All audited rules passed in this call."} style={{
      display: "inline-flex", alignItems: "center", gap: 4,
      padding: "2px 8px", borderRadius: 999,
      border: `1px solid ${color}55`, color,
      fontSize: 11, textTransform: "uppercase", letterSpacing: 0.4,
    }}>
      {fail ? <ShieldAlert size={10} /> : <ShieldCheck size={10} />} {label}
    </span>
  );
}

function ComplianceSection({ compliance, fail }: { compliance: Compliance; fail: boolean }) {
  const rows = (Object.keys(COMPLIANCE_LABELS) as Array<keyof Compliance>)
    .filter((k) => k !== "notes");
  const headerColor = fail ? "#ff7766" : teal;
  return (
    <div style={{
      padding: "8px 10px", borderRadius: 6,
      background: `${headerColor}10`, border: `1px solid ${headerColor}33`,
    }}>
      <div style={{
        color: headerColor, fontSize: 11, textTransform: "uppercase",
        letterSpacing: 0.4, marginBottom: 6, display: "flex", alignItems: "center", gap: 6,
      }}>
        {fail ? <ShieldAlert size={12} /> : <ShieldCheck size={12} />}
        Regulatory compliance scorecard
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4 }}>
        {rows.map((k) => {
          const pass = compliance[k] as boolean;
          const isHard = HARD_FAIL_KEYS.includes(k);
          const c = pass ? muted : (isHard ? "#ff7766" : "#d4a52b");
          return (
            <div key={k} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: c }}>
              <span style={{ fontFamily: "monospace" }}>{pass ? "✓" : "✗"}</span>
              <span>{COMPLIANCE_LABELS[k]}{isHard && !pass ? " (hard fail)" : ""}</span>
            </div>
          );
        })}
      </div>
      {compliance.notes && (
        <div style={{ marginTop: 6, fontSize: 12, color: muted, lineHeight: 1.4 }}>
          {compliance.notes}
        </div>
      )}
    </div>
  );
}

function KVBlock({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ background: `${border}`, borderRadius: 6, padding: "6px 10px" }}>
      <div style={{ color: muted, fontSize: 11 }}>{label}</div>
      <div style={{ fontSize: 13, textTransform: "capitalize" }}>{value}</div>
    </div>
  );
}

function chipStyle(color: string): React.CSSProperties {
  return {
    padding: "2px 8px", borderRadius: 999,
    background: `${color}12`, color, border: `1px solid ${color}44`,
    fontSize: 11,
  };
}

function MiniStat({ label, value, accent }: { label: string; value: string | number; accent?: string }) {
  return (
    <div style={{ background: bg2, border: `1px solid ${border}`, borderRadius: 8, padding: 10 }}>
      <div style={{ color: muted, fontSize: 11, marginBottom: 2 }}>{label}</div>
      <div style={{ fontSize: 18, fontWeight: 600, color: accent || textColor }}>{value}</div>
    </div>
  );
}

function TagList({ title, items, accent }: { title: string; items: Array<{ label: string; count: number }>; accent: string }) {
  return (
    <div>
      <div style={{ color: muted, fontSize: 12, marginBottom: 6 }}>{title}</div>
      {items.length === 0 ? (
        <div style={{ color: muted, fontSize: 12 }}>None yet.</div>
      ) : (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {items.map((it) => (
            <span key={it.label} style={{
              ...chipStyle(accent),
              display: "inline-flex", gap: 6, alignItems: "center",
            }}>
              {it.label}
              <span style={{ color: muted, fontSize: 10 }}>×{it.count}</span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

const bg2 = "rgba(255,255,255,0.02)";

function ConnPill({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span style={{
      display: "inline-flex", alignItems: "center", gap: 6,
      padding: "4px 10px", borderRadius: 999,
      background: ok ? "rgba(46,157,131,0.12)" : "rgba(212,168,67,0.12)",
      color: ok ? teal : gold, fontSize: 12,
      border: `1px solid ${ok ? "rgba(46,157,131,0.3)" : "rgba(212,168,67,0.3)"}`,
    }}>
      {ok ? <CheckCircle2 size={12} /> : <AlertCircle size={12} />} {label}
    </span>
  );
}

function StatCard({ label, value }: { label: string; value: number | string }) {
  return (
    <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 8, padding: 14 }}>
      <div style={{ color: muted, fontSize: 12, marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 600, color: teal }}>{value}</div>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const isOk = status === "completed" || status === "in-progress" || status === "ringing" || status === "answered";
  const isBad = status === "failed" || status === "busy" || status === "no-answer" || status === "canceled";
  const color = isOk ? teal : isBad ? "#ff7766" : muted;
  return (
    <span style={{
      display: "inline-block", marginTop: 4,
      fontSize: 11, color, textTransform: "uppercase", letterSpacing: 0.5,
    }}>
      {status}
    </span>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label style={{ display: "grid", gap: 6 }}>
      <span style={{ color: muted, fontSize: 12 }}>{label}</span>
      {children}
    </label>
  );
}

const section: React.CSSProperties = {
  background: card,
  border: `1px solid ${border}`,
  borderRadius: 10,
  padding: 18,
};
const h2: React.CSSProperties = {
  margin: "0 0 12px 0",
  fontSize: 15,
  fontWeight: 600,
  color: textColor,
};
