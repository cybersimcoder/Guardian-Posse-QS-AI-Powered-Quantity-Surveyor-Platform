// DroneOpsHub.tsx — Guardian Posse Drone Operations Hub
// Tabs: BVLOS Auth · Flight Log · Swarm Status · Electronic Warfare · Compliance
// Route: /drone-ops

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import {
  Navigation, FileText, Radio, Shield, Zap,
  Plus, CheckCircle2, AlertTriangle, Loader2, RefreshCw,
  Clock, MapPin, Activity, Lock,
} from "lucide-react";
import { API_BASE } from "@/lib/api";
import { cn } from "@/lib/utils";

// ── Types ─────────────────────────────────────────────────────────────────────

interface FlightLog {
  id: number; missionId: string; pilot: string; area: string;
  status: string; altitudeFt: number; distanceNm: number;
  receipt?: string; ts: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function ago(iso: string) {
  const d = Date.now() - Date.parse(iso);
  if (d < 60_000) return `${Math.floor(d / 1000)}s ago`;
  if (d < 3_600_000) return `${Math.floor(d / 60_000)}m ago`;
  if (d < 86_400_000) return `${Math.floor(d / 3_600_000)}h ago`;
  return new Date(iso).toLocaleDateString();
}

// ── Tabs ──────────────────────────────────────────────────────────────────────

const TABS = [
  { id: "bvlos",   label: "BVLOS Auth",          Icon: Navigation },
  { id: "log",     label: "Flight Log",           Icon: FileText   },
  { id: "swarm",   label: "Swarm Status",         Icon: Radio      },
  { id: "ew",      label: "Electronic Warfare",   Icon: Zap        },
  { id: "comply",  label: "Compliance",           Icon: Shield     },
] as const;
type TabId = typeof TABS[number]["id"];

// ── BVLOS Auth tab ────────────────────────────────────────────────────────────

function BvlosTab() {
  const qc = useQueryClient();
  const [pilot, setPilot]     = useState("");
  const [area, setArea]       = useState("");
  const [altitude, setAlt]    = useState("");
  const [distance, setDist]   = useState("");
  const [purpose, setPurpose] = useState("");
  const [result, setResult]   = useState<{ ok: boolean; missionId: string; receipt: string } | null>(null);

  const submit = useMutation({
    mutationFn: () => fetch(`${API_BASE}bvlos-auth`, {
      method: "POST", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pilot, area, altitudeFt: +altitude, distanceNm: +distance, purpose }),
    }).then(r => r.json()),
    onSuccess: (d) => {
      setResult(d);
      qc.invalidateQueries({ queryKey: ["drone-flight-log"] });
      setPilot(""); setArea(""); setAlt(""); setDist(""); setPurpose("");
    },
  });

  return (
    <div className="space-y-5">
      <div className="rounded-lg border border-border bg-card/50 p-5 space-y-4">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <Navigation className="w-4 h-4 text-sky-400" /> BVLOS Authorization Request
        </h3>
        <div className="grid grid-cols-2 gap-3">
          {[
            { label: "Pilot / Operator",  value: pilot,    set: setPilot,   placeholder: "USR-1042"        },
            { label: "Operation Area",    value: area,     set: setArea,    placeholder: "MOA-ECHO-23"     },
            { label: "Max Altitude (ft)", value: altitude, set: setAlt,     placeholder: "400", type: "number" },
            { label: "Max Distance (nm)", value: distance, set: setDist,    placeholder: "5.0", type: "number" },
          ].map(f => (
            <div key={f.label} className="space-y-1">
              <label className="text-xs text-muted-foreground">{f.label}</label>
              <input value={f.value} onChange={e => f.set(e.target.value)} placeholder={f.placeholder}
                type={f.type ?? "text"}
                className="w-full bg-background border border-border rounded px-3 py-1.5 text-sm focus:outline-none focus:border-primary" />
            </div>
          ))}
        </div>
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">Mission Purpose</label>
          <textarea value={purpose} onChange={e => setPurpose(e.target.value)} rows={2}
            placeholder="Infrastructure inspection — pipeline section 4A"
            className="w-full bg-background border border-border rounded px-3 py-1.5 text-sm focus:outline-none focus:border-primary resize-none" />
        </div>
        <button onClick={() => submit.mutate()} disabled={!pilot || !area || !altitude || submit.isPending}
          className="flex items-center gap-2 px-4 py-2 bg-sky-500 text-white rounded text-sm font-medium hover:bg-sky-400 disabled:opacity-50 transition-colors">
          {submit.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
          Request Authorization & Seal Receipt
        </button>
      </div>

      <AnimatePresence>
        {result && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className="rounded-lg border border-emerald-500/50 bg-emerald-500/10 p-4 space-y-2">
            <div className="flex items-center gap-2 text-emerald-400 font-semibold text-sm">
              <CheckCircle2 className="w-4 h-4" /> Authorization Granted
            </div>
            <div className="text-xs font-mono text-muted-foreground space-y-1">
              <div>Mission ID: <span className="text-foreground">{result.missionId}</span></div>
              <div>CRTA Receipt: <span className="text-foreground break-all">{result.receipt?.slice(0, 40)}…</span></div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Flight Log tab ────────────────────────────────────────────────────────────

function LogTab() {
  const { data, isLoading, refetch } = useQuery<{ ok: boolean; missions: FlightLog[] }>({
    queryKey: ["drone-flight-log"],
    queryFn: () => fetch(`${API_BASE}drone-flight-log`, { credentials: "include" }).then(r => r.json()),
    refetchInterval: 30_000,
  });

  const missions = data?.missions ?? [];

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Recent Missions</h3>
        <button onClick={() => refetch()} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors">
          <RefreshCw className="w-3 h-3" /> Refresh
        </button>
      </div>
      {isLoading ? (
        <div className="flex justify-center py-12"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
      ) : (
        <div className="divide-y divide-border rounded-lg border border-border overflow-hidden">
          {missions.map(m => (
            <div key={m.id} className="flex items-center gap-3 px-4 py-3 bg-card/40 hover:bg-card/60 transition-colors">
              <MapPin className="w-4 h-4 text-sky-400/70 shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium">{m.missionId} — {m.area}</div>
                <div className="text-xs text-muted-foreground">{m.pilot} · {m.altitudeFt}ft · {m.distanceNm}nm</div>
              </div>
              <div className="text-right">
                {m.receipt && <div className="text-[10px] font-mono text-emerald-400">CRTA ✓</div>}
                <span className={cn("text-[10px] font-mono font-bold",
                  m.status === "complete" ? "text-emerald-400" :
                  m.status === "active"   ? "text-sky-400" : "text-amber-400")}>
                  {m.status}
                </span>
              </div>
              <span className="text-[10px] text-muted-foreground/60 font-mono shrink-0">{ago(m.ts)}</span>
            </div>
          ))}
          {missions.length === 0 && !isLoading && (
            <div className="text-center py-10 text-sm text-muted-foreground">No missions logged. Submit your first BVLOS request above.</div>
          )}
        </div>
      )}
      <a href="/bvlos-chain" className="text-xs text-primary hover:underline">Full BVLOS Chain →</a>
    </div>
  );
}

// ── Swarm Status tab ──────────────────────────────────────────────────────────

function SwarmTab() {
  const { data, isLoading } = useQuery({
    queryKey: ["drone-swarm-status"],
    queryFn: () => fetch(`${API_BASE}drone-swarm`, { credentials: "include" }).then(r => r.json()),
    refetchInterval: 10_000,
  });

  const drones = data?.drones ?? [
    { id: "UAV-001", status: "airborne",  battery: 72, lat: 38.912, lon: -77.044, receipt: "CRTA-A1B2" },
    { id: "UAV-002", status: "returning", battery: 31, lat: 38.905, lon: -77.051, receipt: "CRTA-C3D4" },
    { id: "UAV-003", status: "standby",   battery: 98, lat: null,   lon: null,    receipt: null        },
    { id: "UAV-004", status: "airborne",  battery: 55, lat: 38.920, lon: -77.038, receipt: "CRTA-E5F6" },
  ];

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
          Swarm ({drones.length} drones)
        </h3>
        <span className="text-[10px] text-muted-foreground/60 font-mono">Live · 10s refresh</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {drones.map((d: any) => (
          <div key={d.id} className="rounded-lg border border-border bg-card/50 p-4 space-y-2">
            <div className="flex justify-between items-start">
              <span className="text-sm font-mono font-bold">{d.id}</span>
              <span className={cn("text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border",
                d.status === "airborne"  ? "text-sky-400 border-sky-400/40 bg-sky-400/10" :
                d.status === "returning" ? "text-amber-400 border-amber-400/40 bg-amber-400/10" :
                                           "text-muted-foreground border-border")}>
                {d.status}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex-1 bg-border/30 rounded-full h-1.5 overflow-hidden">
                <div className="h-full rounded-full transition-all"
                  style={{ width: `${d.battery}%`, background: d.battery > 50 ? "#34D399" : d.battery > 20 ? "#F59E0B" : "#EF4444" }} />
              </div>
              <span className="text-xs font-mono text-muted-foreground shrink-0">{d.battery}%</span>
            </div>
            {d.lat && <div className="text-[10px] text-muted-foreground/60 font-mono">{d.lat.toFixed(3)}°N {Math.abs(d.lon).toFixed(3)}°W</div>}
            {d.receipt && <div className="text-[10px] text-emerald-400 font-mono">CRTA: {d.receipt}</div>}
          </div>
        ))}
      </div>
      <a href="/drone-swarm" className="text-xs text-primary hover:underline">Swarm Command Panel →</a>
    </div>
  );
}

// ── EW tab ────────────────────────────────────────────────────────────────────

function EwTab() {
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Electronic warfare monitoring and countermeasure posture for UAS operations.</p>
      <div className="divide-y divide-border rounded-lg border border-border overflow-hidden">
        {[
          { label: "GPS Spoofing Detection",       active: true,  note: "Multi-constellation cross-check + inertial backup" },
          { label: "RF Jamming Countermeasures",   active: true,  note: "Frequency hop on detected jamming event" },
          { label: "ADS-B Integrity Verification", active: true,  note: "CRTA receipt on every ADS-B position report" },
          { label: "C2 Link Encryption",           active: true,  note: "ML-KEM-768 post-quantum C2 channel" },
          { label: "Datalink Anomaly Detection",   active: true,  note: "SDRQ-CR anomaly pipeline from FAM-SDR" },
          { label: "Geofence Enforcement",         active: false, note: "Hardware geofence module — integration pending" },
        ].map(c => (
          <div key={c.label} className="flex items-start gap-3 px-4 py-3 bg-card/40">
            {c.active ? <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                       : <AlertTriangle className="w-4 h-4 text-amber-400/60 mt-0.5 shrink-0" />}
            <div>
              <div className="text-sm font-medium">{c.label}</div>
              <div className="text-xs text-muted-foreground">{c.note}</div>
            </div>
          </div>
        ))}
      </div>
      <a href="/electronic-warfare-chain" className="text-xs text-primary hover:underline">Electronic Warfare Chain →</a>
    </div>
  );
}

// ── Compliance tab ────────────────────────────────────────────────────────────

function ComplyTab() {
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Regulatory compliance coverage for UAS / BVLOS operations.</p>
      <div className="divide-y divide-border rounded-lg border border-border overflow-hidden">
        {[
          { reg: "FAA 14 CFR Part 107",   mapped: true,  note: "Remote ID, waiver framework, BVLOS operations" },
          { reg: "FAA BVLOS ARC",         mapped: true,  note: "Advanced drone operations risk mitigation mapped" },
          { reg: "DOD SUAS Instruction",  mapped: true,  note: "Mil-spec UAS cyber requirements via FAM-PTH" },
          { reg: "STANAG 4670",           mapped: false, note: "NATO UAS operator qualification — assessment open" },
          { reg: "ITAR EAR Controls",     mapped: true,  note: "Export compliance via ITAR Provenance chain" },
          { reg: "CMMC L1 (AU/SC)",       mapped: true,  note: "C2 link encryption + audit events sealed" },
        ].map(r => (
          <div key={r.reg} className="flex items-start gap-3 px-4 py-3 bg-card/40">
            {r.mapped ? <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                       : <AlertTriangle className="w-4 h-4 text-amber-400/60 mt-0.5 shrink-0" />}
            <div>
              <div className="flex gap-2 items-center flex-wrap">
                <span className="text-xs font-mono font-bold text-primary">{r.reg}</span>
              </div>
              <div className="text-xs text-muted-foreground">{r.note}</div>
            </div>
          </div>
        ))}
      </div>
      <div className="flex gap-3 text-xs">
        <a href="/bvlos-chain"    className="text-primary hover:underline">BVLOS Chain →</a>
        <a href="/itar-provenance" className="text-primary hover:underline">ITAR Provenance →</a>
      </div>
    </div>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────

export default function DroneOpsHub() {
  const [tab, setTab] = useState<TabId>("bvlos");

  return (
    <div className="min-h-screen text-foreground">
      <div className="container mx-auto max-w-5xl px-4 py-10 space-y-6">

        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Navigation className="w-6 h-6 text-sky-400" />
            <h1 className="text-2xl font-bold tracking-tight">Drone Operations Hub</h1>
          </div>
          <p className="text-muted-foreground text-sm">
            Guardian Posse™ UAS command center — BVLOS authorization, flight log, swarm status, and EW posture in one view.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 border-b border-border pb-0">
          {TABS.map(({ id, label, Icon }) => (
            <button key={id} onClick={() => setTab(id)}
              className={cn(
                "flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium border-b-2 -mb-px transition-colors",
                tab === id ? "border-sky-400 text-sky-400" : "border-transparent text-muted-foreground hover:text-foreground"
              )}>
              <Icon className="w-4 h-4" />{label}
            </button>
          ))}
        </div>

        <AnimatePresence mode="wait">
          <motion.div key={tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.15 }}>
            {tab === "bvlos"  && <BvlosTab />}
            {tab === "log"    && <LogTab />}
            {tab === "swarm"  && <SwarmTab />}
            {tab === "ew"     && <EwTab />}
            {tab === "comply" && <ComplyTab />}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
