/**
 * ConventionHub — Guardian Posse CRM Convention Trip Tracker
 *
 * Every booth interaction is:
 *   1. SpiderClaw AI Governor scored (lead classification 0-100)
 *   2. Nucleus-encoded (payload hash receipt ID)
 *   3. CRTA-chained (SHA-256 receipt linking all interactions)
 *
 * Pre-seeded: ETEBA, Knoxville, TN, Oct 27–29, 2026.
 */

import { useState, useEffect, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getListCrmContactsQueryKey } from "@workspace/api-client-react";
import { Link } from "wouter";
import { crmFetch } from "@/lib/crm-api";
import CrmTagInput from "@/components/tags/CrmTagInput";
import ConventionContactDetails from "@/components/tags/ConventionContactDetails";
import {
  MapPin, Calendar, Zap, Users, Star, Shield, Activity,
  ChevronRight, Loader2, Plus, CheckCircle2, Hash,
  Radio, Brain, Cpu, Waves, Wind, BarChart3, Lock,
  FileText, TrendingUp, AlertTriangle, RefreshCw,
} from "lucide-react";

// ── API base (same pattern as ProjectHub) ────────────────────────────────────
function getApiBase() {
  const base = import.meta.env.BASE_URL ?? "/";
  const parts = base.replace(/\/$/, "").split("/");
  parts.pop();
  return parts.join("/") || "";
}
const API = () => `${getApiBase()}/api/convention`;

// ── Types ─────────────────────────────────────────────────────────────────────
interface Trip {
  id: string;
  name: string;
  venue: string;
  city: string;
  startDate: string;
  endDate: string;
  boothNumber: string | null;
  description: string | null;
  status: string;
  crtaReceiptHash: string | null;
  createdAt: string;
}

interface TripStats {
  total: number;
  demos: number;
  leads: number;
  meetings: number;
  contacts: number;
  hot: number;
  warm: number;
  avgScore: number;
  receiptsIssued: number;
}

interface Interaction {
  id: string;
  tripId: string;
  interactionType: string;
  attendeeName: string | null;
  attendeeOrg: string | null;
  attendeeRole: string | null;
  attendeeEmail: string | null;
  attendeePhone: string | null;
  interestAreas: string | null;
  demoPageShown: string | null;
  notes: string | null;
  governorScore: number | null;
  governorClassification: string | null;
  nucleusReceiptId: string | null;
  nucleusPayloadHash: string | null;
  crtaReceiptHash: string | null;
  chainPosition: number | null;
  ts: string;
}

interface LogResult {
  ok: boolean;
  interaction: Interaction;
  governor: { score: number; classification: string };
  nucleus: { receiptId: string; payloadHash: string };
  chain: { position: number; hash: string; prevHash: string | null };
  crmContact?: { status: string; contactId: number | null };
}

// ── Helpers ───────────────────────────────────────────────────────────────────
const TYPE_COLORS: Record<string, string> = {
  demo:     "bg-cyan-500/15 text-cyan-300 border-cyan-500/30",
  lead:     "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  meeting:  "bg-violet-500/15 text-violet-300 border-violet-500/30",
  contact:  "bg-slate-500/15 text-slate-300 border-slate-500/30",
  keynote:  "bg-amber-500/15 text-amber-300 border-amber-500/30",
};

const CLASS_COLORS: Record<string, string> = {
  hot:     "bg-red-500/20 text-red-300",
  warm:    "bg-orange-500/20 text-orange-300",
  cold:    "bg-blue-500/15 text-blue-300",
  partner: "bg-violet-500/20 text-violet-300",
  agency:  "bg-slate-500/15 text-slate-300",
};

const INTEREST_LABELS: Record<string, string> = {
  power_efficiency: "Power Eff.",
  water:            "Water",
  air_quality:      "Air Quality",
  compliance:       "Compliance",
  pi_fleet:         "Pi Fleet",
  verigate:         "VeriGate",
  cmmc:             "CMMC",
  nuclear:          "Nuclear",
};

function fmt(dt: string) {
  return new Date(dt).toLocaleString("en-US", {
    month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
  });
}

function fmtDate(d: string) {
  return new Date(d + "T12:00:00").toLocaleDateString("en-US", {
    month: "long", day: "numeric", year: "numeric",
  });
}

function daysUntil(date: string) {
  const diff = new Date(date + "T00:00:00").getTime() - Date.now();
  const days = Math.ceil(diff / 86400000);
  return days;
}

// ── Score bar ─────────────────────────────────────────────────────────────────
function ScoreBar({ score }: { score: number }) {
  const color = score >= 80 ? "bg-red-400" : score >= 62 ? "bg-orange-400" : score >= 45 ? "bg-cyan-400" : "bg-slate-500";
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-1.5 rounded-full bg-white/10">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${score}%` }} />
      </div>
      <span className="text-xs font-mono text-white/60 w-7">{score}</span>
    </div>
  );
}

// ── Interaction card ──────────────────────────────────────────────────────────
function InteractionCard({ r }: { r: Interaction }) {
  const [open, setOpen] = useState(false);
  const interests = (r.interestAreas ?? "").split(",").filter(Boolean);
  return (
    <div className="border border-white/10 rounded-lg bg-white/3 hover:bg-white/5 transition-all">
      <button
        className="w-full text-left px-4 py-3 flex items-start gap-3"
        onClick={() => setOpen(v => !v)}
      >
        {/* Chain position */}
        <div className="mt-0.5 text-xs font-mono text-white/30 w-7 shrink-0">
          #{r.chainPosition ?? "—"}
        </div>

        {/* Type badge */}
        <span className={`text-[10px] font-mono uppercase tracking-widest px-2 py-0.5 rounded border shrink-0 ${TYPE_COLORS[r.interactionType] ?? TYPE_COLORS.contact}`}>
          {r.interactionType}
        </span>

        {/* Name + org */}
        <div className="flex-1 min-w-0">
          <div className="text-sm font-semibold text-white/90 truncate">
            {r.attendeeName ?? "Anonymous"}
            {r.attendeeOrg && <span className="text-white/40 font-normal ml-1.5">· {r.attendeeOrg}</span>}
          </div>
          {interests.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-1">
              {interests.map(i => (
                <span key={i} className="text-[9px] font-mono uppercase tracking-wide px-1.5 py-0.5 rounded bg-white/8 text-white/50">
                  {INTEREST_LABELS[i] ?? i}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Governor badge */}
        {r.governorClassification && (
          <span className={`text-[10px] font-mono uppercase tracking-widest px-2 py-0.5 rounded shrink-0 ${CLASS_COLORS[r.governorClassification] ?? ""}`}>
            {r.governorClassification}
          </span>
        )}

        {/* Timestamp */}
        <span className="text-[10px] text-white/25 font-mono shrink-0 ml-2">{fmt(r.ts)}</span>
        <ChevronRight className={`w-3.5 h-3.5 text-white/25 mt-0.5 shrink-0 transition-transform ${open ? "rotate-90" : ""}`} />
      </button>

      {open && (
        <div className="px-4 pb-4 space-y-3 border-t border-white/8 pt-3">
          {(r.attendeePhone || r.attendeeEmail) && (
            <div className="flex flex-wrap gap-4 text-sm">
              {r.attendeePhone && <a className="text-cyan-300 hover:underline" href={`tel:${r.attendeePhone}`}>{r.attendeePhone}</a>}
              {r.attendeeEmail && <a className="text-cyan-300 hover:underline" href={`mailto:${r.attendeeEmail}`}>{r.attendeeEmail}</a>}
            </div>
          )}
          {r.governorScore != null && (
            <div>
              <div className="text-[9px] font-mono uppercase tracking-widest text-white/30 mb-1.5">SpiderClaw Governor Score</div>
              <ScoreBar score={r.governorScore} />
            </div>
          )}
          {r.notes && (
            <div>
              <div className="text-[9px] font-mono uppercase tracking-widest text-white/30 mb-1">Notes</div>
              <p className="text-xs text-white/60 leading-relaxed">{r.notes}</p>
            </div>
          )}
          {r.nucleusReceiptId && (
            <div className="font-mono text-[9px] text-white/25 space-y-0.5">
              <div className="text-[9px] uppercase tracking-widest text-white/30 mb-1">Nucleus Receipt</div>
              <div>ID: <span className="text-cyan-400/70">{r.nucleusReceiptId}</span></div>
              <div>Hash: <span className="text-white/40">{r.nucleusPayloadHash?.slice(0, 32)}…</span></div>
              <div>CRTA: <span className="text-emerald-400/60">{r.crtaReceiptHash?.slice(0, 32)}…</span></div>
            </div>
          )}
          {r.demoPageShown && (
            <div className="text-[9px] font-mono text-white/30">
              Demo shown: <span className="text-cyan-400/60">{r.demoPageShown}</span>
            </div>
          )}
          <ConventionContactDetails interactionId={r.id} />
        </div>
      )}
    </div>
  );
}

// ── Log Interaction Modal ─────────────────────────────────────────────────────
function LogModal({
  tripId,
  onClose,
  onSuccess,
}: {
  tripId: string;
  onClose: () => void;
  onSuccess: (r: LogResult) => void;
}) {
  const [form, setForm] = useState({
    interactionType: "demo",
    attendeeName: "",
    attendeeOrg: "",
    attendeeRole: "",
    attendeeEmail: "",
    attendeePhone: "",
    interestAreas: [] as string[],
    demoPageShown: "/doe-demo",
    notes: "",
  });
  const [tags, setTags] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<LogResult | null>(null);

  const toggle = (key: string) =>
    setForm(f => ({
      ...f,
      interestAreas: f.interestAreas.includes(key)
        ? f.interestAreas.filter(x => x !== key)
        : [...f.interestAreas, key],
    }));

  const submit = async () => {
    setLoading(true);
    try {
      const res = await crmFetch(`${API()}/trips/${tripId}/interactions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, interestAreas: form.interestAreas.join(","), ...(tags.length ? { tags } : {}) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed");
      setResult(data);
      onSuccess(data);
    } catch (e: any) {
      alert(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(4,10,20,0.88)" }}>
      <div className="w-full max-w-lg bg-[#0b1628] border border-white/12 rounded-xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-cyan-500/15 border border-cyan-500/25">
              <Radio className="w-4 h-4 text-cyan-400" />
            </div>
            <div>
              <div className="text-sm font-semibold text-white">Log Booth Interaction</div>
              <div className="text-[10px] font-mono text-white/30">SpiderClaw · Nucleus · CRTA</div>
            </div>
          </div>
          <button onClick={onClose} className="text-white/30 hover:text-white/60 text-lg leading-none">×</button>
        </div>

        {result ? (
          /* Success view */
          <div className="px-5 py-6 space-y-4">
            <div className="flex items-center gap-2 text-emerald-400">
              <CheckCircle2 className="w-5 h-5" />
              <span className="font-semibold">Interaction logged</span>
            </div>
            <div className="rounded-lg bg-white/4 border border-white/8 p-4 space-y-3 font-mono text-xs">
              <div className="flex items-center justify-between">
                <span className="text-white/40">SpiderClaw score</span>
                <span className="text-cyan-300 font-bold">{result.governor.score} / 100</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-white/40">Classification</span>
                <span className={`uppercase font-bold ${CLASS_COLORS[result.governor.classification]?.split(" ")[1] ?? "text-white"}`}>
                  {result.governor.classification}
                </span>
              </div>
              <div className="border-t border-white/8 pt-3 space-y-1.5 text-[10px] text-white/35">
                <div>Nucleus ID: <span className="text-cyan-400/70">{result.nucleus.receiptId}</span></div>
                <div>Payload hash: {result.nucleus.payloadHash.slice(0, 32)}…</div>
                <div>Chain pos: #{result.chain.position}</div>
                <div>CRTA: <span className="text-emerald-400/60">{result.chain.hash.slice(0, 32)}…</span></div>
              </div>
            </div>
            <button
              onClick={onClose}
              className="w-full py-2.5 rounded-lg bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-sm font-semibold hover:bg-cyan-500/25 transition-colors"
            >
              Done
            </button>
          </div>
        ) : (
          /* Form */
          <div className="px-5 py-4 space-y-4 max-h-[70vh] overflow-y-auto">
            {/* Type */}
            <div>
              <label className="block text-[10px] font-mono uppercase tracking-widest text-white/40 mb-2">Interaction Type</label>
              <div className="flex gap-2 flex-wrap">
                {["demo", "lead", "meeting", "contact", "keynote"].map(t => (
                  <button
                    key={t}
                    onClick={() => setForm(f => ({ ...f, interactionType: t }))}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-mono uppercase tracking-wide transition-all ${
                      form.interactionType === t
                        ? (TYPE_COLORS[t] ?? "bg-white/10 text-white border-white/20")
                        : "bg-white/4 border-white/10 text-white/40 hover:text-white/70"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            {/* Attendee */}
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: "Name", key: "attendeeName", placeholder: "Jane Smith" },
                { label: "Organization", key: "attendeeOrg", placeholder: "Electric utility / energy company" },
                { label: "Role / Title", key: "attendeeRole", placeholder: "CISO, Director…" },
                { label: "Email", key: "attendeeEmail", placeholder: "jane@example.com" },
                { label: "Phone Number", key: "attendeePhone", placeholder: "+1 865 555 0100 ext. 12" },
              ].map(({ label, key, placeholder }) => (
                <div key={key}>
                  <label htmlFor={`conference-${key}`} className="block text-[10px] font-mono uppercase tracking-widest text-white/40 mb-1.5">{label}</label>
                  <input
                    id={`conference-${key}`}
                    name={key}
                    type={key === "attendeePhone" ? "tel" : key === "attendeeEmail" ? "email" : "text"}
                    autoComplete={key === "attendeePhone" ? "tel" : undefined}
                    maxLength={key === "attendeePhone" ? 80 : undefined}
                    value={(form as any)[key]}
                    onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))}
                    placeholder={placeholder}
                    className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white/80 placeholder-white/20 focus:outline-none focus:border-cyan-500/40"
                  />
                </div>
              ))}
            </div>

            {/* Interest areas */}
            <div>
              <label className="block text-[10px] font-mono uppercase tracking-widest text-white/40 mb-2">Interest Areas</label>
              <div className="flex flex-wrap gap-2">
                {Object.entries(INTEREST_LABELS).map(([key, label]) => (
                  <button
                    key={key}
                    onClick={() => toggle(key)}
                    className={`px-2.5 py-1 rounded-lg border text-[10px] font-mono uppercase tracking-wide transition-all ${
                      form.interestAreas.includes(key)
                        ? "bg-cyan-500/20 border-cyan-500/40 text-cyan-300"
                        : "bg-white/4 border-white/10 text-white/35 hover:text-white/60"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Shared CRM contact tags (separate from interest areas) */}
            <div className="rounded-lg border border-white/10 bg-white/[0.02] p-3">
              <CrmTagInput id="conference-tags" label="CRM contact tags (optional)" value={tags} onChange={setTags} disabled={loading}
                hint="Applied to the shared CRM contact on save, not to this event receipt or its interest areas." />
            </div>

            {/* Demo page */}
            <div>
              <label className="block text-[10px] font-mono uppercase tracking-widest text-white/40 mb-1.5">Demo Page Shown</label>
              <select
                value={form.demoPageShown}
                onChange={e => setForm(f => ({ ...f, demoPageShown: e.target.value }))}
                className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white/70 focus:outline-none focus:border-cyan-500/40"
              >
                <option value="/doe-demo">Electric Utilities &amp; Power Demo</option>
                <option value="/data-center-chain">Data Center Chain</option>
                <option value="/pi-fleet">Pi Fleet Dashboard</option>
                <option value="/nucleus-testbed">PCM^RTOS Testbed</option>
                <option value="/visualizer">Grid Visualizer</option>
                <option value="/brown-ai-fde">Brown AI FDE</option>
                <option value="none">None / Verbal only</option>
              </select>
            </div>

            {/* Notes */}
            <div>
              <label className="block text-[10px] font-mono uppercase tracking-widest text-white/40 mb-1.5">Notes</label>
              <textarea
                value={form.notes}
                onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
                placeholder="Key topics discussed, follow-up actions, referrals…"
                rows={3}
                className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white/80 placeholder-white/20 focus:outline-none focus:border-cyan-500/40 resize-none"
              />
            </div>

            {/* Submit */}
            <button
              onClick={submit}
              disabled={loading}
              className="w-full py-3 rounded-lg bg-cyan-500/20 border border-cyan-500/35 text-cyan-300 font-semibold text-sm hover:bg-cyan-500/30 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
              Log · Score · Encode · Chain
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function ConventionHub() {
  const queryClient = useQueryClient();
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState("");
  const [syncError, setSyncError] = useState("");
  const syncSavedContacts = async () => {
    setSyncing(true);
    setSyncError("");
    setSyncMessage("");
    try {
      const res = await crmFetch(`${API()}/trips/${activeTripId}/sync-contacts`, { method: "POST" });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.summary) throw new Error(data.error ?? "Contacts sync failed.");
      const s = data.summary;
      setSyncMessage(`Contacts: ${s.created} created, ${s.updated} updated, ${s.unchanged} already synced, ${s.skipped} unnamed, ${s.needs_review} need review.`);
      await queryClient.invalidateQueries({ queryKey: getListCrmContactsQueryKey() });
    } catch (error) {
      setSyncError(error instanceof Error ? error.message : "Contacts sync failed.");
    } finally {
      setSyncing(false);
    }
  };
  const [trips, setTrips] = useState<Trip[]>([]);
  const [activeTripId, setActiveTripId] = useState("doe-oct-2026");
  const [tripDetail, setTripDetail] = useState<{ trip: Trip; stats: TripStats } | null>(null);
  const [interactions, setInteractions] = useState<Interaction[]>([]);
  const [tab, setTab] = useState<"log" | "chain">("log");
  const [showModal, setShowModal] = useState(false);
  const [bootstrapped, setBootstrapped] = useState(false);
  const [loading, setLoading] = useState(true);
  const [lastReceipt, setLastReceipt] = useState<LogResult | null>(null);
  const [loadError, setLoadError] = useState("");

  // Bootstrap corrects conference metadata without replacing its retained history.
  const bootstrap = useCallback(async () => {
    try {
      const res = await fetch(`${API()}/bootstrap`, { method: "POST" });
      if (!res.ok) throw new Error("Conference setup failed");
      setBootstrapped(true);
    } catch {
      setLoadError("Unable to load the ETEBA conference. Your saved records have not been cleared. Please retry.");
      throw new Error("Conference setup failed");
    }
  }, []);

  const loadTrips = useCallback(async () => {
    try {
      const res = await fetch(`${API()}/trips`);
      if (!res.ok) throw new Error("Conference list unavailable");
      const data = await res.json();
      if (Array.isArray(data)) setTrips(data);
    } catch { setLoadError("Unable to refresh the conference list. Previously loaded records are retained."); }
  }, []);

  const loadDetail = useCallback(async (id: string) => {
    setLoading(true);
    setLoadError("");
    try {
      const [detailRes, intRes] = await Promise.all([
        fetch(`${API()}/trips/${id}`),
        fetch(`${API()}/trips/${id}/interactions`),
      ]);
      if (!detailRes.ok || !intRes.ok) throw new Error("Conference records unavailable");
      const detail = await detailRes.json();
      const ints   = await intRes.json();
      if (detail.trip) setTripDetail(detail);
      if (Array.isArray(ints)) setInteractions(ints);
    } catch { setLoadError("Unable to refresh conference records. Previously loaded records are retained; do not assume the list is empty."); }
    setLoading(false);
  }, []);

  useEffect(() => {
    bootstrap().then(() => loadTrips().then(() => loadDetail(activeTripId))).catch(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (bootstrapped) loadDetail(activeTripId);
  }, [activeTripId, bootstrapped]);

  const handleLogSuccess = (r: LogResult) => {
    setLastReceipt(r);
    void queryClient.invalidateQueries({ queryKey: getListCrmContactsQueryKey() });
    setSyncMessage(r.crmContact?.contactId != null
      ? `Contact ${r.crmContact.status} in Contacts. Existing CRM details were preserved; convention details are in the contact notes.`
      : "");
    setSyncError(r.crmContact?.status === "needs_review"
      ? "Interaction saved. The Contacts match needs review; no contact was merged."
      : r.crmContact?.status === "skipped" ? "Interaction saved without a Contacts record because no attendee name was supplied." : "");
    setShowModal(false);
    loadDetail(activeTripId);
    loadTrips();
  };

  const trip = tripDetail?.trip;
  const stats = tripDetail?.stats;
  const days = trip ? daysUntil(trip.startDate) : null;

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {loadError && <div role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">{loadError}</div>}
      {syncMessage && <div role="status" className="text-sm text-emerald-300">{syncMessage}</div>}
      {syncError && <div role="alert" className="text-sm text-amber-300">{syncError}</div>}
      {lastReceipt?.crmContact?.contactId != null && (
        <Link href={`/contacts/${lastReceipt.crmContact.contactId}`} className="text-sm text-primary underline">Open contact</Link>
      )}
      {/* ── Page header ─────────────────────────────────────────────────── */}
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <div className="p-1.5 rounded-lg bg-cyan-500/15 border border-cyan-500/25">
              <MapPin className="w-4 h-4 text-cyan-400" />
            </div>
            <h1 className="text-xl font-bold text-foreground">Convention Trip Tracker</h1>
          </div>
          <p className="text-sm text-muted-foreground">
            SpiderClaw AI Governor · Nucleus Encoder · CRTA Receipt Chain
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={syncSavedContacts} disabled={syncing || !trip}
            className="text-xs px-3 py-2 rounded-lg border border-border disabled:opacity-50">
            {syncing ? "Syncing contacts…" : "Sync saved contacts"}
          </button>
          {trips.length > 1 && (
            <select
              value={activeTripId}
              onChange={e => setActiveTripId(e.target.value)}
              className="text-xs bg-background border border-border rounded-lg px-3 py-2 text-foreground"
            >
              {trips.map(t => (
                <option key={t.id} value={t.id}>{t.name.slice(0, 40)}</option>
              ))}
            </select>
          )}
          <button
            onClick={() => loadDetail(activeTripId)}
            className="p-2 rounded-lg border border-border text-muted-foreground hover:text-foreground transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            onClick={() => setShowModal(true)}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Log Interaction
          </button>
        </div>
      </div>

      {/* ── Trip banner ──────────────────────────────────────────────────── */}
      {trip && (
        <div className="rounded-xl border border-primary/20 bg-gradient-to-r from-primary/8 to-transparent p-5">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className={`text-[10px] font-mono uppercase tracking-widest px-2 py-0.5 rounded border ${
                  trip.status === "active"    ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30" :
                  trip.status === "complete"  ? "bg-slate-500/15 text-slate-300 border-slate-500/30"      :
                                                "bg-cyan-500/15 text-cyan-300 border-cyan-500/25"
                }`}>{trip.status}</span>
                {days !== null && days > 0 && (
                  <span className="text-[10px] font-mono text-muted-foreground">T−{days} days</span>
                )}
                {days !== null && days <= 0 && Math.ceil(daysUntil(trip.endDate)) >= 0 && (
                  <span className="text-[10px] font-mono text-emerald-400 animate-pulse">● LIVE</span>
                )}
              </div>
              <h2 className="text-base font-bold text-foreground">{trip.name}</h2>
              <div className="flex items-center gap-4 text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <MapPin className="w-3 h-3" />{trip.venue}, {trip.city}
                </span>
                <span className="flex items-center gap-1.5">
                  <Calendar className="w-3 h-3" />{fmtDate(trip.startDate)} – {fmtDate(trip.endDate)}
                </span>
                {trip.boothNumber && (
                  <span className="font-mono text-primary">Booth {trip.boothNumber}</span>
                )}
              </div>
            </div>

            {/* Compliance badges */}
            <div className="flex flex-wrap gap-2 shrink-0">
              {["DOE Order 205.1C", "FEMP", "NIST SP 800-53", "10 CFR 433"].map(b => (
                <span key={b} className="text-[9px] font-mono uppercase tracking-wide px-2 py-1 rounded-lg bg-white/4 border border-white/10 text-white/40">
                  {b}
                </span>
              ))}
            </div>
          </div>
          {trip.description && (
            <p className="mt-3 text-xs text-muted-foreground leading-relaxed">{trip.description}</p>
          )}
          {trip.crtaReceiptHash && (
            <div className="mt-3 font-mono text-[9px] text-muted-foreground/40">
              Trip CRTA: {trip.crtaReceiptHash.slice(0, 48)}…
            </div>
          )}
        </div>
      )}

      {/* ── Stats row ────────────────────────────────────────────────────── */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
          {[
            { label: "Total",    val: stats.total,          icon: Activity,  color: "text-white" },
            { label: "Demos",    val: stats.demos,          icon: Zap,       color: "text-cyan-400" },
            { label: "Leads",    val: stats.leads,          icon: TrendingUp, color: "text-emerald-400" },
            { label: "Meetings", val: stats.meetings,       icon: Users,     color: "text-violet-400" },
            { label: "Hot",      val: stats.hot,            icon: Star,      color: "text-red-400" },
            { label: "Warm",     val: stats.warm,           icon: BarChart3, color: "text-orange-400" },
            { label: "Avg Score",val: stats.avgScore,       icon: Brain,     color: "text-cyan-300" },
            { label: "Receipts", val: stats.receiptsIssued, icon: Shield,    color: "text-emerald-300" },
          ].map(({ label, val, icon: Icon, color }) => (
            <div key={label} className="rounded-lg border border-border bg-background px-3 py-3 flex flex-col items-center gap-1 col-span-1">
              <Icon className={`w-4 h-4 ${color}`} />
              <div className={`text-xl font-bold font-mono ${color}`}>{val}</div>
              <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">{label}</div>
            </div>
          ))}
        </div>
      )}

      {/* ── Tabs ─────────────────────────────────────────────────────────── */}
      <div className="flex gap-1 border-b border-border">
        {[
          { id: "log",   label: "Interaction Log",    icon: Activity },
          { id: "chain", label: "Receipt Chain",      icon: Hash },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id as any)}
            className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors -mb-px ${
              tab === id
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* ── Content ──────────────────────────────────────────────────────── */}
      {loading ? (
        <div className="flex items-center justify-center py-16 text-muted-foreground">
          <Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading…
        </div>
      ) : tab === "log" ? (
        <div className="space-y-2">
          {interactions.length === 0 ? (
            <div className="text-center py-16 space-y-3">
              <Radio className="w-8 h-8 text-muted-foreground mx-auto opacity-40" />
              <p className="text-sm text-muted-foreground">No interactions logged yet.</p>
              <button
                onClick={() => setShowModal(true)}
                className="px-4 py-2 rounded-lg border border-primary/30 text-primary text-sm hover:bg-primary/10 transition-colors"
              >
                Log the first booth interaction
              </button>
            </div>
          ) : (
            interactions.map(r => <InteractionCard key={r.id} r={r} />)
          )}
        </div>
      ) : (
        /* Receipt chain view */
        <div className="space-y-2 font-mono text-xs">
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground mb-3">
            {interactions.length} receipts · Nucleus Encoder · CRTA Hash Chain
          </div>
          {interactions.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground text-sm">No receipts yet</div>
          ) : (
            [...interactions].reverse().map((r, i) => (
              <div key={r.id} className="flex gap-3 items-start">
                {/* Vertical chain line */}
                <div className="flex flex-col items-center shrink-0 w-8">
                  <div className={`w-6 h-6 rounded-full border flex items-center justify-center text-[9px] font-bold ${
                    r.governorClassification === "hot"  ? "border-red-500/40 text-red-400 bg-red-500/10" :
                    r.governorClassification === "warm" ? "border-orange-500/40 text-orange-400 bg-orange-500/10" :
                                                          "border-cyan-500/30 text-cyan-400/70 bg-cyan-500/8"
                  }`}>{r.chainPosition ?? i + 1}</div>
                  {i < interactions.length - 1 && (
                    <div className="w-px flex-1 mt-1 bg-border min-h-[20px]" />
                  )}
                </div>

                {/* Receipt card */}
                <div className="flex-1 rounded-lg border border-white/8 bg-white/2 px-4 py-3 mb-2 space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`text-[9px] uppercase tracking-widest px-1.5 py-0.5 rounded border ${TYPE_COLORS[r.interactionType] ?? TYPE_COLORS.contact}`}>
                      {r.interactionType}
                    </span>
                    <span className="text-white/60">{r.attendeeName ?? "Anonymous"}</span>
                    {r.attendeeOrg && <span className="text-white/30">· {r.attendeeOrg}</span>}
                    <span className="ml-auto text-white/20 text-[9px]">{fmt(r.ts)}</span>
                  </div>
                  {r.nucleusReceiptId && (
                    <div className="text-[10px] space-y-0.5">
                      <div className="text-white/25">NUC·ID <span className="text-cyan-400/60">{r.nucleusReceiptId}</span></div>
                      <div className="text-white/20">payload  {r.nucleusPayloadHash?.slice(0, 40)}…</div>
                      <div className="text-white/20">crta     <span className="text-emerald-400/50">{r.crtaReceiptHash?.slice(0, 40)}…</span></div>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* ── Last receipt toast ────────────────────────────────────────────── */}
      {lastReceipt && (
        <div className="fixed bottom-6 right-6 z-40 w-72 rounded-xl border border-emerald-500/30 bg-[#071520] shadow-2xl p-4 space-y-2 animate-in slide-in-from-bottom-2 duration-300">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold">
              <CheckCircle2 className="w-4 h-4" /> Receipt Issued
            </div>
            <button onClick={() => setLastReceipt(null)} className="text-white/25 hover:text-white/60 text-sm">×</button>
          </div>
          <div className="font-mono text-[10px] text-white/40 space-y-0.5">
            <div>Score: <span className="text-cyan-300 font-bold">{lastReceipt.governor.score}</span> · <span className="uppercase">{lastReceipt.governor.classification}</span></div>
            <div className="text-white/25">NUC: {lastReceipt.nucleus.receiptId}</div>
            <div className="text-white/20">Chain #{lastReceipt.chain.position}</div>
          </div>
        </div>
      )}

      {/* ── Log modal ─────────────────────────────────────────────────────── */}
      {showModal && (
        <LogModal
          tripId={activeTripId}
          onClose={() => setShowModal(false)}
          onSuccess={handleLogSuccess}
        />
      )}
    </div>
  );
}
