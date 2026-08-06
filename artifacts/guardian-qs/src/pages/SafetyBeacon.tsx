/**
 * SafetyBeacon.tsx — Guardian QS
 * Emergency Management × ARtrails Safety Beacon Bridge
 * FAM-EMGB · GP-NP-107 · GP-#1980–#1985
 *
 * Connects FAM-EMG (FEMA ICS Sovereignty) to DuckHuntingAR.com for hunter and
 * rider safety. Every beacon event is CRTA-receipted and ICS-bridged.
 *
 *   BCNR-CR — Safety Beacon Registration
 *   SARR-CR — Search & Rescue Relay
 *   RLOC-CR — Rider Last Known Location chain
 *   EMGN-CR — Emergency Notification Receipt
 *   HZAR-BR — Hazard Zone Bridge
 *   EMGB-CR — Emergency Management Bridge
 */

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { getApiBase } from "@/lib/api";
import {
  AlertTriangle, Shield, ShieldCheck, Radio, MapPin, Activity,
  Loader2, CheckCircle2, Users, Navigation, Siren, Lock,
  ArrowRight, Phone, Heart, Clock, X, ChevronDown, ChevronUp,
  Eye, Cpu, Zap,
} from "lucide-react";

// ── Types ─────────────────────────────────────────────────────────────────────

type BeaconSituation = "lost" | "injured" | "vehicle-breakdown" | "medical" | "other";

type BeaconStatus = "active" | "located" | "resolved" | "false-alarm";

type ActiveBeacon = {
  beaconId: string;
  personName: string;
  situation: BeaconSituation;
  status: BeaconStatus;
  icsIncidentId: string;
  sarTeamAssigned: string | null;
  lastKnown: { lat: number; lng: number; altitudeM?: number; reportedAt: string; receiptId: string } | null;
  positionCount: number;
  activatedAt: string;
  activationReceipt: string;
  sarRelayReceipt: string;
  crtaTag: string;
};

type BridgeStatus = {
  ok: boolean; stats: { totalBeacons: number; activeBeacons: number; resolvedBeacons: number; totalEvents: number };
};

type HazardZone = {
  id: string; label: string; type: string; warning: string; lat: number; lng: number; radiusM: number;
};

// ── Hooks ─────────────────────────────────────────────────────────────────────

function useBeaconStatus() {
  const [data, setData] = useState<BridgeStatus | null>(null);
  useEffect(() => {
    const base = getApiBase();
    const poll = async () => {
      try { const r = await fetch(`${base}/api/beacon/status`); if (r.ok) setData(await r.json()); } catch {}
    };
    poll();
    const id = setInterval(poll, 5000);
    return () => clearInterval(id);
  }, []);
  return data;
}

// ── Sub-components ────────────────────────────────────────────────────────────

function fade(delay = 0) {
  return { initial: { opacity: 0, y: 16 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.42, delay } };
}

const SITUATION_LABELS: Record<BeaconSituation, { label: string; icon: string; color: string }> = {
  lost:               { label: "Lost / Disoriented",      icon: "🧭", color: "text-amber-400" },
  injured:            { label: "Injured",                  icon: "🩹", color: "text-red-400" },
  "vehicle-breakdown":{ label: "Vehicle Breakdown",       icon: "🚗", color: "text-orange-400" },
  medical:            { label: "Medical Emergency",        icon: "💊", color: "text-red-500" },
  other:              { label: "Other Emergency",          icon: "⚠",  color: "text-yellow-400" },
};

const STATUS_BADGE: Record<BeaconStatus, { label: string; cls: string }> = {
  active:      { label: "ACTIVE",      cls: "border-red-500/50 bg-red-500/10 text-red-300" },
  located:     { label: "LOCATED",     cls: "border-amber-500/50 bg-amber-500/10 text-amber-300" },
  resolved:    { label: "RESOLVED",    cls: "border-emerald-500/40 bg-emerald-500/8 text-emerald-300" },
  "false-alarm":{ label: "FALSE ALARM", cls: "border-border/40 text-muted-foreground/50" },
};

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/50 mb-3">{children}</div>;
}

function Panel({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`rounded-xl border border-border/40 bg-card/60 p-5 ${className}`}>{children}</div>;
}

// ── Beacon Activation Form ────────────────────────────────────────────────────

function ActivateForm({ apiKey }: { apiKey: string }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [emergency, setEmergency] = useState("");
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [situation, setSituation] = useState<BeaconSituation>("lost");
  const [notes, setNotes] = useState("");
  const [locating, setLocating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState("");

  function getLocation() {
    if (!navigator.geolocation) { setError("Geolocation unavailable — enter GPS manually"); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      pos => { setLat(pos.coords.latitude.toFixed(6)); setLng(pos.coords.longitude.toFixed(6)); setLocating(false); },
      () => { setError("GPS unavailable — enter coordinates manually"); setLocating(false); },
    );
  }

  async function activate() {
    if (!name.trim() || !lat || !lng) { setError("Name and GPS coordinates are required"); return; }
    setError(""); setSubmitting(true); setResult(null);
    const base = getApiBase();
    try {
      const r = await fetch(`${base}/api/beacon/activate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          personName: name.trim(),
          contactPhone: phone.trim() || undefined,
          emergencyContact: emergency.trim() || undefined,
          lat: parseFloat(lat),
          lng: parseFloat(lng),
          situation,
          notes: notes.trim() || undefined,
        }),
      });
      const d = await r.json();
      if (d.ok) setResult(d);
      else setError(d.error ?? "Activation failed");
    } catch (e) { setError(String(e)); }
    finally { setSubmitting(false); }
  }

  if (result) {
    return (
      <motion.div {...fade(0)} className="space-y-3">
        <div className="rounded-lg border border-red-500/40 bg-red-500/8 px-4 py-3 flex items-center gap-3">
          <Siren className="h-5 w-5 text-red-400 shrink-0 animate-pulse" />
          <div>
            <div className="text-sm font-bold text-red-300">BEACON ACTIVATED — SAR NOTIFIED</div>
            <div className="text-[11px] font-mono text-red-400/70">{result.beaconId}</div>
          </div>
        </div>
        <div className="rounded-lg border border-border/30 bg-background/40 p-4 space-y-2 font-mono text-[10px]">
          <div className="flex justify-between"><span className="text-muted-foreground/60">ICS Incident</span><span className="text-amber-300">{result.icsIncidentId}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground/60">BCNR Receipt</span><span className="text-emerald-400/80">{result.receipts?.activation}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground/60">SAR Relay</span><span className="text-cyan-400/80">{result.receipts?.sarRelay}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground/60">Notify</span><span className="text-violet-400/80">{result.receipts?.notify}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground/60">CRTA Tag</span><span className="text-muted-foreground/50">{result.receipts?.crtaTag?.slice(-16)}</span></div>
        </div>
        <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-[11px] text-amber-300/80">
          ⚠ Save your Update Token — needed to push location updates from your device:<br/>
          <span className="font-mono break-all">{result.updateToken}</span>
        </div>
        <button onClick={() => setResult(null)} className="text-[11px] font-mono text-muted-foreground/50 hover:text-foreground transition-colors">
          ← Activate another beacon
        </button>
      </motion.div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Name */}
      <div>
        <label className="text-[10px] font-mono text-muted-foreground/60 uppercase tracking-widest mb-1 block">Person Name *</label>
        <input value={name} onChange={e => setName(e.target.value)} placeholder="Full name of lost / injured person"
          className="w-full text-xs font-mono bg-background/60 border border-border/40 rounded px-3 py-2 text-foreground/80 placeholder:text-muted-foreground/30 focus:outline-none focus:border-red-500/40" />
      </div>

      {/* GPS */}
      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="text-[10px] font-mono text-muted-foreground/60 uppercase tracking-widest">Last Known GPS *</label>
          <button onClick={getLocation} disabled={locating}
            className="flex items-center gap-1 text-[10px] font-mono text-emerald-400/70 hover:text-emerald-400 transition-colors disabled:opacity-50">
            {locating ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : <Navigation className="h-2.5 w-2.5" />}
            {locating ? "Locating…" : "Use my GPS"}
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <input value={lat} onChange={e => setLat(e.target.value)} placeholder="Latitude (e.g. 38.5123)"
            className="text-xs font-mono bg-background/60 border border-border/40 rounded px-3 py-2 text-foreground/80 placeholder:text-muted-foreground/30 focus:outline-none focus:border-red-500/40" />
          <input value={lng} onChange={e => setLng(e.target.value)} placeholder="Longitude (e.g. -90.2456)"
            className="text-xs font-mono bg-background/60 border border-border/40 rounded px-3 py-2 text-foreground/80 placeholder:text-muted-foreground/30 focus:outline-none focus:border-red-500/40" />
        </div>
      </div>

      {/* Situation */}
      <div>
        <label className="text-[10px] font-mono text-muted-foreground/60 uppercase tracking-widest mb-1 block">Situation</label>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
          {(Object.entries(SITUATION_LABELS) as [BeaconSituation, typeof SITUATION_LABELS[BeaconSituation]][]).map(([key, { label, icon }]) => (
            <button key={key} onClick={() => setSituation(key)}
              className={`text-[11px] font-mono px-2 py-1.5 rounded border transition-colors text-left ${
                situation === key ? "border-red-500/50 bg-red-500/10 text-red-300" : "border-border/30 text-muted-foreground/60 hover:border-border/60"
              }`}>
              {icon} {label}
            </button>
          ))}
        </div>
      </div>

      {/* Contacts */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div>
          <label className="text-[10px] font-mono text-muted-foreground/60 uppercase tracking-widest mb-1 block">Contact Phone</label>
          <input value={phone} onChange={e => setPhone(e.target.value)} placeholder="+1 555 000 0000"
            className="w-full text-xs font-mono bg-background/60 border border-border/40 rounded px-3 py-2 text-foreground/80 placeholder:text-muted-foreground/30 focus:outline-none focus:border-border/60" />
        </div>
        <div>
          <label className="text-[10px] font-mono text-muted-foreground/60 uppercase tracking-widest mb-1 block">Emergency Contact</label>
          <input value={emergency} onChange={e => setEmergency(e.target.value)} placeholder="Name + phone"
            className="w-full text-xs font-mono bg-background/60 border border-border/40 rounded px-3 py-2 text-foreground/80 placeholder:text-muted-foreground/30 focus:outline-none focus:border-border/60" />
        </div>
      </div>

      {/* Notes */}
      <div>
        <label className="text-[10px] font-mono text-muted-foreground/60 uppercase tracking-widest mb-1 block">Situation Notes</label>
        <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2} placeholder="Last seen wearing… heading toward… last radio contact at…"
          className="w-full text-xs font-mono bg-background/60 border border-border/40 rounded px-3 py-2 text-foreground/80 placeholder:text-muted-foreground/30 focus:outline-none focus:border-border/60 resize-none" />
      </div>

      {error && <div className="text-[11px] text-red-400 font-mono">{error}</div>}

      <button onClick={activate} disabled={submitting}
        className="w-full flex items-center justify-center gap-2 py-3 rounded-lg border border-red-500/60 bg-red-500/15 text-red-300 font-bold text-sm hover:bg-red-500/25 transition-colors disabled:opacity-50">
        {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Siren className="h-4 w-4" />}
        {submitting ? "Activating Beacon…" : "⚠ ACTIVATE SAFETY BEACON"}
      </button>
      <p className="text-[10px] text-muted-foreground/40 text-center font-mono">
        No API key required — beacon activation is always public · BCNR-CR + SARR-CR + EMGN-CR issued
      </p>
    </div>
  );
}

// ── SAR Command View ──────────────────────────────────────────────────────────

function SarCommand({ apiKey }: { apiKey: string }) {
  const [data, setData] = useState<{ ok: boolean; count: number; beacons: ActiveBeacon[] } | null>(null);
  const [intel, setIntel] = useState<{ hazardZones?: HazardZone[]; bridgeStatus?: any } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [resolving, setResolving] = useState<string | null>(null);

  async function load() {
    if (!apiKey.trim()) { setError("Enter KOJIE_API_KEY to access SAR command"); return; }
    setLoading(true); setError("");
    const base = getApiBase();
    const headers = { "x-api-key": apiKey.trim() };
    try {
      const [r1, r2] = await Promise.all([
        fetch(`${base}/api/beacon/active`, { headers }),
        fetch(`${base}/api/beacon/intel`, { headers }),
      ]);
      if (r1.ok) setData(await r1.json());
      else setError("Access denied — check API key");
      if (r2.ok) setIntel(await r2.json());
    } catch (e) { setError(String(e)); }
    finally { setLoading(false); }
  }

  async function resolve(beaconId: string, outcome: string) {
    setResolving(beaconId);
    const base = getApiBase();
    try {
      await fetch(`${base}/api/beacon/resolve`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-api-key": apiKey.trim() },
        body: JSON.stringify({ beaconId, outcome, resolvedBy: "SAR command (guardian-qs)" }),
      });
      await load();
    } catch { /* ignored */ }
    finally { setResolving(null); }
  }

  useEffect(() => {
    if (!apiKey) return;
    load();
    const id = setInterval(load, 8000);
    return () => clearInterval(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiKey]);

  return (
    <div className="space-y-4">
      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/5 px-3 py-2 text-[11px] font-mono text-red-400">
          {error}
          {!apiKey && <button onClick={load} className="ml-2 underline text-red-300">Retry</button>}
        </div>
      )}

      {loading && !data && (
        <div className="flex items-center gap-2 text-[11px] font-mono text-muted-foreground/60 py-4 justify-center">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />Loading SAR picture…
        </div>
      )}

      {/* Active beacons */}
      {data && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/50">
              Active Beacons — {data.count} active
            </span>
            <button onClick={load} className="text-[10px] font-mono text-muted-foreground/40 hover:text-foreground transition-colors">↻ Refresh</button>
          </div>

          {data.beacons.length === 0 ? (
            <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-3 py-4 text-center">
              <CheckCircle2 className="h-5 w-5 text-emerald-400 mx-auto mb-1.5" />
              <div className="text-xs font-semibold text-emerald-300">All Clear</div>
              <div className="text-[10px] font-mono text-muted-foreground/50 mt-0.5">No active beacons — {data?.beacons ? "checking live" : "…"}</div>
            </div>
          ) : (
            <AnimatePresence>
              {data.beacons.map((b, i) => (
                <motion.div key={b.beaconId} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
                  className="rounded-lg border border-red-500/30 bg-red-500/5">
                  {/* Beacon header */}
                  <button className="w-full text-left px-4 py-3 flex items-center gap-3" onClick={() => setExpanded(expanded === b.beaconId ? null : b.beaconId)}>
                    <Siren className="h-4 w-4 text-red-400 shrink-0 animate-pulse" />
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold">{b.personName}</span>
                        <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded border ${STATUS_BADGE[b.status].cls}`}>
                          {STATUS_BADGE[b.status].label}
                        </span>
                        <span className={`text-[10px] font-mono ${SITUATION_LABELS[b.situation]?.color ?? ""}`}>
                          {SITUATION_LABELS[b.situation]?.icon} {SITUATION_LABELS[b.situation]?.label}
                        </span>
                      </div>
                      <div className="text-[10px] font-mono text-muted-foreground/50 mt-0.5 flex flex-wrap gap-3">
                        <span>{b.icsIncidentId}</span>
                        {b.lastKnown && <span>📍 {b.lastKnown.lat.toFixed(4)}, {b.lastKnown.lng.toFixed(4)}</span>}
                        <span>{b.positionCount} position{b.positionCount !== 1 ? "s" : ""}</span>
                      </div>
                    </div>
                    {expanded === b.beaconId ? <ChevronUp className="h-3.5 w-3.5 text-muted-foreground/40 shrink-0" /> : <ChevronDown className="h-3.5 w-3.5 text-muted-foreground/40 shrink-0" />}
                  </button>

                  {/* Expanded detail */}
                  <AnimatePresence>
                    {expanded === b.beaconId && (
                      <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                        className="border-t border-red-500/20 px-4 pb-3 overflow-hidden">
                        <div className="pt-3 space-y-3">
                          {/* Receipts */}
                          <div className="grid grid-cols-2 gap-1.5 font-mono text-[10px]">
                            {[
                              { l: "BCNR-CR Activation", v: b.activationReceipt },
                              { l: "SARR-CR SAR Relay",  v: b.sarRelayReceipt },
                              { l: "CRTA Tag",           v: b.crtaTag?.slice(-16) },
                              { l: "Activated",          v: new Date(b.activatedAt).toLocaleTimeString() },
                            ].map(({ l, v }) => (
                              <div key={l} className="rounded px-2 py-1 bg-background/40 border border-border/20">
                                <div className="text-muted-foreground/50">{l}</div>
                                <div className="text-foreground/70 truncate">{v}</div>
                              </div>
                            ))}
                          </div>

                          {/* SAR recommended zones */}
                          <div>
                            <div className="text-[10px] font-mono text-amber-400/70 mb-1.5">SAR Search Zones (ARtrails Intel)</div>
                            <div className="space-y-1">
                              {[
                                { z: "Primary", c: "text-red-300", note: "Last GPS fix — highest probability" },
                                { z: "Secondary", c: "text-amber-300", note: "500m buffer — movement range" },
                                { z: "Tertiary", c: "text-muted-foreground/60", note: "Wetland zone — check duck flight corridors" },
                              ].map(({ z, c, note }) => (
                                <div key={z} className={`text-[11px] font-mono ${c} flex gap-2`}>
                                  <span className="shrink-0">{z}:</span><span className="text-muted-foreground/70">{note}</span>
                                </div>
                              ))}
                            </div>
                          </div>

                          {/* Actions */}
                          <div className="flex gap-2">
                            <button onClick={() => resolve(b.beaconId, "resolved")} disabled={resolving === b.beaconId}
                              className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 text-[11px] font-mono hover:bg-emerald-500/20 transition-colors disabled:opacity-50">
                              {resolving === b.beaconId ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : <CheckCircle2 className="h-2.5 w-2.5" />}
                              Mark Resolved
                            </button>
                            <button onClick={() => resolve(b.beaconId, "false-alarm")} disabled={resolving === b.beaconId}
                              className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-border/40 text-muted-foreground/60 text-[11px] font-mono hover:border-border/70 transition-colors disabled:opacity-50">
                              <X className="h-2.5 w-2.5" /> False Alarm
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              ))}
            </AnimatePresence>
          )}
        </div>
      )}

      {/* Hazard zones */}
      {intel?.hazardZones && intel.hazardZones.length > 0 && (
        <div>
          <SectionLabel>HZAR-BR Hazard Zone Bridge — ARtrails + terrain intel</SectionLabel>
          <div className="space-y-1.5">
            {intel.hazardZones.map(z => (
              <div key={z.id} className="rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2">
                <div className="flex items-center gap-2 mb-0.5">
                  <AlertTriangle className="h-3 w-3 text-amber-400 shrink-0" />
                  <span className="text-xs font-semibold text-amber-300">{z.label}</span>
                  <span className="ml-auto text-[9px] font-mono text-muted-foreground/40">{z.radiusM}m radius</span>
                </div>
                <p className="text-[11px] text-muted-foreground/70 ml-5">{z.warning}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function SafetyBeacon() {
  const status = useBeaconStatus();
  const [apiKey, setApiKey] = useState("");
  const [tab, setTab] = useState<"activate" | "sar">("activate");

  const base = getApiBase();

  const INVENTIONS = [
    { id: "BCNR-CR", name: "Safety Beacon Registration", gp: "#1981", color: "text-red-400" },
    { id: "SARR-CR", name: "SAR Relay Receipt",          gp: "#1982", color: "text-orange-400" },
    { id: "RLOC-CR", name: "Last Known Location Chain",  gp: "#1983", color: "text-amber-400" },
    { id: "EMGN-CR", name: "Emergency Notification",     gp: "#1984", color: "text-yellow-400" },
    { id: "HZAR-BR", name: "Hazard Zone Bridge",         gp: "#1985", color: "text-cyan-400" },
    { id: "EMGB-CR", name: "EM Bridge Receipt",          gp: "#1980", color: "text-violet-400" },
  ];

  return (
    <div className="max-w-4xl mx-auto px-4 py-6 space-y-6">

      {/* ── Hero ──────────────────────────────────────────────────────────── */}
      <motion.div {...fade(0)} className="rounded-2xl border border-red-500/20 bg-gradient-to-br from-card/80 via-background/60 to-card/40 p-6 relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-0 right-0 w-56 h-56 rounded-full bg-red-500/5 blur-3xl" />
          <div className="absolute bottom-0 left-0 w-40 h-40 rounded-full bg-amber-500/5 blur-3xl" />
        </div>
        <div className="relative">
          {/* Tri-brand row */}
          <div className="flex flex-wrap items-center gap-3 mb-4">
            <div className="flex items-center gap-2">
              <div className="h-9 w-9 rounded-lg bg-red-500/15 border border-red-500/30 flex items-center justify-center">
                <Siren className="h-4.5 w-4.5 text-red-400" />
              </div>
              <div>
                <div className="text-xs font-bold">Safety Beacon</div>
                <div className="text-[9px] font-mono text-red-400/70 uppercase tracking-widest">FAM-EMGB</div>
              </div>
            </div>
            <ArrowRight className="h-3.5 w-3.5 text-muted-foreground/30" />
            <div className="flex items-center gap-2">
              <div className="h-9 w-9 rounded-lg bg-violet-500/15 border border-violet-500/30 flex items-center justify-center">
                <Shield className="h-4.5 w-4.5 text-violet-400" />
              </div>
              <div>
                <div className="text-xs font-bold">Emergency Mgmt</div>
                <div className="text-[9px] font-mono text-violet-400/70 uppercase tracking-widest">FAM-EMG · ICS</div>
              </div>
            </div>
            <ArrowRight className="h-3.5 w-3.5 text-muted-foreground/30" />
            <div className="flex items-center gap-2">
              <div className="h-9 w-9 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-lg">🦆</div>
              <div>
                <div className="text-xs font-bold">DuckHuntingAR.com</div>
                <div className="text-[9px] font-mono text-amber-400/70 uppercase tracking-widest">ARtrails Intel</div>
              </div>
            </div>

            <div className={`ml-auto flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[10px] font-mono ${
              status?.ok ? "border-emerald-500/30 bg-emerald-500/8 text-emerald-400" : "border-amber-500/30 bg-amber-500/8 text-amber-400"
            }`}>
              <span className={`h-1.5 w-1.5 rounded-full ${status?.ok ? "bg-emerald-400 animate-pulse" : "bg-amber-400"}`} />
              {status?.ok ? "BEACON LIVE" : "CONNECTING…"}
            </div>
          </div>

          <h1 className="text-2xl font-bold mb-1.5">Hunter & Rider Safety Beacon</h1>
          <p className="text-sm text-muted-foreground max-w-2xl mb-4">
            GP Emergency Management Bridge for lost and injured hunters and riders on{" "}
            <a href="https://ARtrails.replit.app" target="_blank" rel="noopener noreferrer" className="text-amber-400 hover:underline">DuckHuntingAR.com</a>.
            Every SOS activation is CRTA-receipted and bridged to the ICS command chain — no API key required to call for help.
          </p>

          {/* KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
            {[
              { v: status?.stats?.totalBeacons ?? 0,    l: "Total Beacons",    c: "text-foreground/80" },
              { v: status?.stats?.activeBeacons ?? 0,   l: "Active Now",       c: status?.stats?.activeBeacons ? "text-red-400" : "text-emerald-400" },
              { v: status?.stats?.resolvedBeacons ?? 0, l: "Resolved",         c: "text-emerald-400" },
              { v: status?.stats?.totalEvents ?? 0,     l: "Receipted Events", c: "text-cyan-400" },
            ].map(({ v, l, c }) => (
              <div key={l} className="rounded-lg border border-border/30 bg-background/40 px-3 py-2.5">
                <div className={`text-lg font-bold font-mono ${c}`}>{v}</div>
                <div className="text-[10px] text-muted-foreground/60">{l}</div>
              </div>
            ))}
          </div>

          {/* Invention badges */}
          <div className="flex flex-wrap gap-1.5">
            {INVENTIONS.map(inv => (
              <span key={inv.id} className="text-[9px] font-mono border border-border/30 bg-background/30 px-2 py-0.5 rounded">
                <span className={inv.color}>{inv.id}</span>
                <span className="text-muted-foreground/40 ml-1">{inv.gp}</span>
              </span>
            ))}
            <span className="text-[9px] font-mono border border-border/30 bg-background/30 px-2 py-0.5 rounded text-muted-foreground/50">GP-NP-107</span>
          </div>
        </div>
      </motion.div>

      {/* ── API Key (for SAR admin) ──────────────────────────────────────── */}
      <motion.div {...fade(0.05)}>
        <Panel>
          <SectionLabel>SAR Admin Key — Required for command view (not for activation)</SectionLabel>
          <input
            type="password"
            placeholder="KOJIE_API_KEY — SAR command, resolve beacons, view intel"
            value={apiKey}
            onChange={e => setApiKey(e.target.value)}
            className="w-full text-xs font-mono bg-background/60 border border-border/40 rounded px-3 py-2 text-foreground/80 placeholder:text-muted-foreground/30 focus:outline-none focus:border-emerald-500/50"
          />
        </Panel>
      </motion.div>

      {/* ── Tab switcher ─────────────────────────────────────────────────── */}
      <div className="flex gap-0 rounded-lg border border-border/40 overflow-hidden">
        {([ ["activate", "⚠ Activate Beacon (Public)", "border-red-500/40 bg-red-500/10 text-red-300"],
            ["sar",      "🛡 SAR Command (Admin)",       "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"] ] as const).map(([t, label, activeClass]) => (
          <button key={t} onClick={() => setTab(t)}
            className={`flex-1 text-xs font-mono py-2.5 transition-colors ${tab === t ? activeClass : "text-muted-foreground/60 hover:text-foreground bg-card/40"}`}>
            {label}
          </button>
        ))}
      </div>

      {/* ── Main content ─────────────────────────────────────────────────── */}
      <motion.div key={tab} {...fade(0)}>
        {tab === "activate" ? (
          <Panel>
            <SectionLabel>Emergency Beacon Activation — BCNR-CR + SARR-CR + EMGN-CR</SectionLabel>
            <div className="rounded-lg border border-red-500/20 bg-red-500/5 px-3 py-2 mb-4 flex items-center gap-2">
              <AlertTriangle className="h-3.5 w-3.5 text-red-400 shrink-0" />
              <p className="text-[11px] text-red-300/90 font-mono">
                For life-threatening emergencies call <strong>911</strong> first. This beacon supplements official emergency services — it does not replace them.
              </p>
            </div>
            <ActivateForm apiKey={apiKey} />
          </Panel>
        ) : (
          <Panel>
            <SectionLabel>SAR Command — Active Beacons + ARtrails Hazard Intel</SectionLabel>
            <SarCommand apiKey={apiKey} />
          </Panel>
        )}
      </motion.div>

      {/* ── Integration guide ─────────────────────────────────────────────── */}
      <motion.div {...fade(0.2)}>
        <Panel>
          <SectionLabel>Wire into ARtrails.replit.app — Beacon API Endpoints</SectionLabel>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <div className="text-xs font-semibold text-red-300 mb-2">1 · Activate SOS beacon (no key)</div>
              <pre className="text-[10px] font-mono bg-background/60 rounded p-3 border border-border/20 text-muted-foreground/80 overflow-x-auto whitespace-pre-wrap leading-relaxed">{`POST /api-server/api/beacon/activate
Content-Type: application/json

{
  "personName": "John Hunter",
  "lat": 38.5120, "lng": -90.2340,
  "situation": "lost",   // lost|injured|
                          // vehicle-breakdown|
                          // medical|other
  "contactPhone": "+1 555 000 0000",
  "notes": "last seen at duck blind"
}

← {
  "beaconId": "BCN-…",
  "updateToken": "…",   // save for position push
  "icsIncidentId": "ICS-20260806-…",
  "receipts": {
    "activation": "BCNR-…",
    "sarRelay":   "SARR-…",
    "notify":     "EMGN-…"
  }
}`}</pre>
            </div>
            <div>
              <div className="text-xs font-semibold text-cyan-300 mb-2">2 · Push live GPS updates</div>
              <pre className="text-[10px] font-mono bg-background/60 rounded p-3 border border-border/20 text-muted-foreground/80 overflow-x-auto whitespace-pre-wrap leading-relaxed">{`POST /api-server/api/beacon/position
Content-Type: application/json

{
  "beaconId": "BCN-…",
  "updateToken": "…",   // from activation
  "lat": 38.5125,
  "lng": -90.2355,
  "altitudeM": 92,
  "accuracyM": 5
}

← {
  "receiptId": "RLOC-…",
  "inventionRef": "RLOC-CR",
  "positionIndex": 3,
  "crtaTag": "…"
}`}</pre>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {[
              { href: `${base}/api/beacon/status`,  label: "Beacon Status ↗",   cls: "border-emerald-500/30 text-emerald-300" },
              { href: "/emergency-management",       label: "← Emergency Mgmt", cls: "border-violet-500/30 text-violet-300" },
              { href: "/artrails-bridge",            label: "← ARtrails Bridge", cls: "border-amber-500/30 text-amber-300" },
            ].map(({ href, label, cls }) => (
              <a key={label} href={href}
                className={`px-3 py-1.5 rounded border text-[11px] font-mono hover:opacity-80 transition-opacity ${cls}`}>
                {label}
              </a>
            ))}
          </div>
        </Panel>
      </motion.div>
    </div>
  );
}
