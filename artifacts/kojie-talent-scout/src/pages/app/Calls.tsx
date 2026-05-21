import { useEffect, useMemo, useState } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { API_BASE, recruitingHeaders as apiHeaders } from "@/lib/recruitingApi";
import { teal, gold, card, border, muted, text as textColor, btnPrimary, inpStyle } from "@/lib/jobsShared";
import { Phone, Mic, Loader2, AlertCircle, CheckCircle2 } from "lucide-react";

type Voice = { id: string; name: string; category?: string };

type Call = {
  id: number;
  contactId: number | null;
  toNumber: string;
  fromNumber: string | null;
  status: string;
  durationSec: number | null;
  recordingUrl: string | null;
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

const DEFAULT_OPENER =
  "Hi, this is Kojie reaching out from Guardian Posse about a nuclear decommissioning role that fits your background. Do you have thirty seconds for me to share the highlights?";

export default function Calls() {
  const [voices, setVoices] = useState<Voice[]>([]);
  const [elevenConnected, setElevenConnected] = useState(false);
  const [calls, setCalls] = useState<Call[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  // Test-call form
  const [to, setTo] = useState("");
  const [opener, setOpener] = useState(DEFAULT_OPENER);
  const [voiceId, setVoiceId] = useState("twilio-say");
  const [placing, setPlacing] = useState(false);
  const [placeMsg, setPlaceMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  async function loadAll() {
    setLoading(true);
    setErr(null);
    try {
      const headers = apiHeaders();
      const [vRes, cRes, sRes] = await Promise.all([
        fetch(`${API_BASE}/api/voice/voices`, { headers }),
        fetch(`${API_BASE}/api/voice/calls?limit=100`, { headers }),
        fetch(`${API_BASE}/api/voice/stats`, { headers }),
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
          voiceId: voiceId === "twilio-say" ? undefined : voiceId,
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
        <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
          <ConnPill ok={true} label="Twilio connected" />
          <ConnPill ok={elevenConnected} label={elevenConnected ? "ElevenLabs connected" : "ElevenLabs not connected (using Twilio Polly fallback)"} />
        </div>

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
                <option value="twilio-say">Twilio Polly (Joanna) — no ElevenLabs needed</option>
                {voices.map((v) => (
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
              {calls.map((c) => <CallRow key={c.id} call={c} />)}
            </div>
          )}
        </section>
      </div>
    </AppLayout>
  );
}

function CallRow({ call }: { call: Call }) {
  const recUrl = call.recordingUrl
    ? `${API_BASE}/api/voice/recordings/${call.id}.mp3`
    : null;
  const dur = call.durationSec != null
    ? `${Math.floor(call.durationSec / 60)}:${String(call.durationSec % 60).padStart(2, "0")}`
    : "—";
  const when = new Date(call.createdAt).toLocaleString();
  return (
    <div style={{
      background: card, border: `1px solid ${border}`, borderRadius: 8, padding: 14,
      display: "grid", gridTemplateColumns: "160px 1fr 220px", gap: 14, alignItems: "center",
    }}>
      <div>
        <div style={{ fontWeight: 600 }}>{call.toNumber}</div>
        <div style={{ color: muted, fontSize: 12 }}>{when}</div>
        <StatusBadge status={call.status} />
      </div>
      <div>
        <div style={{ color: muted, fontSize: 12, marginBottom: 4 }}>
          {call.voiceProvider === "elevenlabs"
            ? `ElevenLabs voice ${call.voiceId ?? ""}`
            : "Twilio Polly fallback"}
        </div>
        <div style={{
          fontSize: 13, lineHeight: 1.4,
          maxHeight: 60, overflow: "hidden",
          display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical",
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
    </div>
  );
}

function ConnPill({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span style={{
      display: "inline-flex", alignItems: "center", gap: 6,
      padding: "4px 10px", borderRadius: 999,
      background: ok ? "rgba(0,200,160,0.12)" : "rgba(212,168,67,0.12)",
      color: ok ? teal : gold, fontSize: 12,
      border: `1px solid ${ok ? "rgba(0,200,160,0.3)" : "rgba(212,168,67,0.3)"}`,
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
