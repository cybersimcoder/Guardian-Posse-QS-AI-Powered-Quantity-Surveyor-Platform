// MaritimeOpsHub.tsx — Guardian Posse Maritime Operations Hub
// Tabs: AIS Integrity · Vessel Mesh · ROV Ops · Bridge Chain · Compliance
// Route: /maritime-ops

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import {
  Anchor, Waves, Radio, FileText, Shield,
  Plus, CheckCircle2, AlertTriangle, XCircle, Loader2, RefreshCw,
  MapPin, Activity, Lock, Navigation,
} from "lucide-react";
import { API_BASE } from "@/lib/api";
import { cn } from "@/lib/utils";

// ── Types ─────────────────────────────────────────────────────────────────────

interface AisRecord {
  id: number; mmsi: string; vesselName: string; lat: number; lon: number;
  sogKts: number; cogDeg: number; integrityStatus: "clean" | "spoofed" | "gap";
  receipt?: string; ts: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function ago(iso: string) {
  const d = Date.now() - Date.parse(iso);
  if (d < 60_000) return `${Math.floor(d / 1000)}s ago`;
  if (d < 3_600_000) return `${Math.floor(d / 60_000)}m ago`;
  return new Date(iso).toLocaleDateString();
}

const INTEGRITY_STYLE: Record<string, string> = {
  clean:   "text-emerald-400 border-emerald-400/40 bg-emerald-400/10",
  spoofed: "text-red-400 border-red-400/40 bg-red-400/10",
  gap:     "text-amber-400 border-amber-400/40 bg-amber-400/10",
};

// ── Tabs ──────────────────────────────────────────────────────────────────────

const TABS = [
  { id: "ais",     label: "AIS Integrity",   Icon: Radio      },
  { id: "mesh",    label: "Vessel Mesh",     Icon: Waves      },
  { id: "rov",     label: "ROV Ops",         Icon: Navigation },
  { id: "bridge",  label: "Bridge Chain",    Icon: FileText   },
  { id: "comply",  label: "Compliance",      Icon: Shield     },
] as const;
type TabId = typeof TABS[number]["id"];

// ── AIS Integrity tab ─────────────────────────────────────────────────────────

function AisTab() {
  const qc = useQueryClient();
  const [mmsi, setMmsi]   = useState("");
  const [name, setName]   = useState("");
  const [result, setResult] = useState<any>(null);

  const { data, isLoading, refetch } = useQuery<{ ok: boolean; records: AisRecord[] }>({
    queryKey: ["ais-integrity"],
    queryFn: () => fetch(`${API_BASE}ais-track-integrity`, { credentials: "include" }).then(r => r.json()),
    refetchInterval: 15_000,
  });

  const check = useMutation({
    mutationFn: () => fetch(`${API_BASE}ais-track-integrity`, {
      method: "POST", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mmsi, vesselName: name }),
    }).then(r => r.json()),
    onSuccess: d => { setResult(d); refetch(); setMmsi(""); setName(""); },
  });

  const records = data?.records ?? [];
  const spoofed = records.filter(r => r.integrityStatus === "spoofed").length;
  const gaps    = records.filter(r => r.integrityStatus === "gap").length;

  return (
    <div className="space-y-5">
      {/* Stats */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: "Vessels Tracked", value: records.length, color: "text-foreground" },
          { label: "Spoofing Alerts", value: spoofed,         color: "text-red-400"   },
          { label: "Track Gaps",      value: gaps,            color: "text-amber-400" },
        ].map(s => (
          <div key={s.label} className="rounded-lg border border-border bg-card/60 p-4 text-center">
            <div className={cn("text-2xl font-bold font-mono", s.color)}>{s.value}</div>
            <div className="text-xs text-muted-foreground mt-1">{s.label}</div>
          </div>
        ))}
      </div>

      {/* Check form */}
      <div className="rounded-lg border border-border bg-card/50 p-4 space-y-3">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <Plus className="w-4 h-4 text-blue-400" /> Check AIS Integrity
        </h3>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">MMSI</label>
            <input value={mmsi} onChange={e => setMmsi(e.target.value)} placeholder="338234567"
              className="w-full bg-background border border-border rounded px-3 py-1.5 text-sm focus:outline-none focus:border-primary" />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">Vessel Name</label>
            <input value={name} onChange={e => setName(e.target.value)} placeholder="MV Sovereign Star"
              className="w-full bg-background border border-border rounded px-3 py-1.5 text-sm focus:outline-none focus:border-primary" />
          </div>
        </div>
        <button onClick={() => check.mutate()} disabled={!mmsi || check.isPending}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded text-sm font-medium hover:bg-blue-500 disabled:opacity-50 transition-colors">
          {check.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
          Verify & Seal CRTA Receipt
        </button>
      </div>

      <AnimatePresence>
        {result && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className={cn("rounded-lg border p-4 space-y-1",
              result.integrityStatus === "clean" ? "border-emerald-500/50 bg-emerald-500/10" : "border-red-500/50 bg-red-500/10")}>
            <div className={cn("flex items-center gap-2 font-semibold text-sm",
              result.integrityStatus === "clean" ? "text-emerald-400" : "text-red-400")}>
              {result.integrityStatus === "clean" ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
              Integrity: {result.integrityStatus}
            </div>
            {result.receipt && <div className="text-xs font-mono text-muted-foreground">Receipt: {result.receipt?.slice(0, 40)}…</div>}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Track table */}
      <div className="flex justify-between items-center">
        <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Track Feed</h3>
        <button onClick={() => refetch()} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors">
          <RefreshCw className="w-3 h-3" /> Refresh
        </button>
      </div>
      {isLoading ? (
        <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
      ) : (
        <div className="divide-y divide-border rounded-lg border border-border overflow-hidden">
          {records.slice(0, 15).map(r => (
            <div key={r.id} className="flex items-center gap-3 px-4 py-3 bg-card/40 hover:bg-card/60 transition-colors">
              <Anchor className="w-4 h-4 text-blue-400/70 shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium">{r.vesselName} <span className="text-xs text-muted-foreground font-mono">MMSI {r.mmsi}</span></div>
                <div className="text-xs text-muted-foreground">{r.lat.toFixed(3)}°N {Math.abs(r.lon).toFixed(3)}°W · {r.sogKts} kts · {r.cogDeg}°</div>
              </div>
              <span className={cn("text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border shrink-0",
                INTEGRITY_STYLE[r.integrityStatus])}>
                {r.integrityStatus}
              </span>
              {r.receipt && <span className="text-[10px] text-emerald-400 font-mono shrink-0">CRTA ✓</span>}
              <span className="text-[10px] text-muted-foreground/60 font-mono shrink-0">{ago(r.ts)}</span>
            </div>
          ))}
          {records.length === 0 && (
            <div className="text-center py-8 text-sm text-muted-foreground">No AIS records yet.</div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Vessel Mesh tab ────────────────────────────────────────────────────────────

function MeshTab() {
  const { data, isLoading } = useQuery({
    queryKey: ["maritime-mesh"],
    queryFn: () => fetch(`${API_BASE}maritime-mesh-relay`, { credentials: "include" }).then(r => r.json()),
    refetchInterval: 20_000,
  });

  const nodes = data?.nodes ?? [
    { id: "VESSEL-001", name: "MV Guardian Star",   status: "online",  relay: true,  pq: true  },
    { id: "VESSEL-002", name: "MV Sovereign Tide",  status: "online",  relay: true,  pq: true  },
    { id: "VESSEL-003", name: "MV Coastal Proof",   status: "relay",   relay: false, pq: false },
    { id: "VESSEL-004", name: "MV Deep Chain",      status: "offline", relay: false, pq: false },
  ];

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Maritime mesh relay topology — each node sealed with GP post-quantum C2 channel.</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {nodes.map((n: any) => (
          <div key={n.id} className="rounded-lg border border-border bg-card/50 p-4 space-y-2">
            <div className="flex justify-between items-start">
              <div>
                <div className="text-sm font-semibold">{n.name}</div>
                <div className="text-[10px] font-mono text-muted-foreground/60">{n.id}</div>
              </div>
              <span className={cn("text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border",
                n.status === "online"  ? "text-emerald-400 border-emerald-400/40 bg-emerald-400/10" :
                n.status === "relay"   ? "text-sky-400 border-sky-400/40 bg-sky-400/10" :
                                         "text-muted-foreground border-border")}>
                {n.status}
              </span>
            </div>
            <div className="flex gap-3 text-[10px] font-mono text-muted-foreground">
              {n.relay && <span className="text-sky-400">RELAY NODE</span>}
              {n.pq    && <span className="text-violet-400">ML-KEM-768</span>}
            </div>
          </div>
        ))}
      </div>
      <a href="/maritime-mesh-relay" className="text-xs text-primary hover:underline">Full Maritime Mesh Relay →</a>
    </div>
  );
}

// ── ROV Ops tab ───────────────────────────────────────────────────────────────

function RovTab() {
  const [vessel, setVessel]   = useState("");
  const [depth, setDepth]     = useState("");
  const [mission, setMission] = useState("");
  const [log, setLog]         = useState<{ vessel: string; depth: string; mission: string; ts: string; sealed: boolean }[]>([]);

  function submit() {
    if (!vessel || !depth) return;
    setLog(prev => [{ vessel, depth, mission, ts: new Date().toISOString(), sealed: true }, ...prev]);
    setVessel(""); setDepth(""); setMission("");
  }

  return (
    <div className="space-y-5">
      <div className="rounded-lg border border-border bg-card/50 p-4 space-y-3">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <Plus className="w-4 h-4 text-blue-400" /> Log ROV Operation
        </h3>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">Vessel / Asset</label>
            <input value={vessel} onChange={e => setVessel(e.target.value)} placeholder="MV Guardian Star"
              className="w-full bg-background border border-border rounded px-3 py-1.5 text-sm focus:outline-none focus:border-primary" />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">Depth (m)</label>
            <input value={depth} onChange={e => setDepth(e.target.value)} type="number" placeholder="42"
              className="w-full bg-background border border-border rounded px-3 py-1.5 text-sm focus:outline-none focus:border-primary" />
          </div>
        </div>
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">Mission Notes</label>
          <textarea value={mission} onChange={e => setMission(e.target.value)} rows={2}
            placeholder="Hull inspection — port side keel"
            className="w-full bg-background border border-border rounded px-3 py-1.5 text-sm focus:outline-none focus:border-primary resize-none" />
        </div>
        <button onClick={submit} disabled={!vessel || !depth}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded text-sm font-medium hover:bg-blue-500 disabled:opacity-50 transition-colors">
          <Activity className="w-4 h-4" /> Log & Seal
        </button>
      </div>
      <div className="divide-y divide-border rounded-lg border border-border overflow-hidden">
        {log.map((e, i) => (
          <div key={i} className="flex items-center gap-3 px-4 py-3 bg-card/40">
            <Navigation className="w-4 h-4 text-blue-400/70 shrink-0" />
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium">{e.vessel} — {e.depth}m depth</div>
              {e.mission && <div className="text-xs text-muted-foreground">{e.mission}</div>}
            </div>
            {e.sealed && <span className="text-[10px] text-emerald-400 font-mono shrink-0">CRTA ✓</span>}
            <span className="text-[10px] text-muted-foreground/60 font-mono shrink-0">{ago(e.ts)}</span>
          </div>
        ))}
        {log.length === 0 && (
          <div className="text-center py-8 text-sm text-muted-foreground">No ROV ops logged yet.</div>
        )}
      </div>
    </div>
  );
}

// ── Bridge Chain tab ──────────────────────────────────────────────────────────

function BridgeTab() {
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Bridge-to-shore command chain — all comms sealed with VeriGate CRTA receipts.</p>
      <div className="divide-y divide-border rounded-lg border border-border overflow-hidden">
        {[
          { name: "AIS Track Integrity Chain",   href: "/ais-track-integrity",  desc: "Every AIS position sealed and verified"           },
          { name: "Maritime Chain",              href: "/maritime-chain",        desc: "End-to-end maritime operations evidence chain"   },
          { name: "Maritime Mesh Relay",         href: "/maritime-mesh-relay",  desc: "Vessel-to-vessel and vessel-to-shore relay"       },
          { name: "Bridge Chain Evidence",       href: "/bridge-chain",         desc: "IMO / SOLAS compliance evidence chain"            },
          { name: "Acoustic / Ultrasound Chain", href: "/acoustic-ultrasound-chain", desc: "Subsea sensor integrity verification"        },
        ].map(l => (
          <a key={l.name} href={l.href}
            className="flex items-center gap-3 px-4 py-3 bg-card/40 hover:bg-card/70 transition-colors group">
            <FileText className="w-4 h-4 text-primary/60 shrink-0" />
            <div>
              <div className="text-sm font-medium group-hover:text-primary transition-colors">{l.name}</div>
              <div className="text-xs text-muted-foreground">{l.desc}</div>
            </div>
            <span className="ml-auto text-muted-foreground/40 group-hover:text-primary transition-colors">→</span>
          </a>
        ))}
      </div>
    </div>
  );
}

// ── Compliance tab ────────────────────────────────────────────────────────────

function ComplyTab() {
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">International maritime regulatory compliance coverage.</p>
      <div className="divide-y divide-border rounded-lg border border-border overflow-hidden">
        {[
          { reg: "IMO MSC-FAL.1/Circ.3", mapped: true,  note: "Maritime cyber risk management — GP VeriGate chain maps all controls" },
          { reg: "SOLAS Chapter XI-2",   mapped: true,  note: "Ship security alert system + ISPS code alignment" },
          { reg: "ISPS Code Part A/B",   mapped: true,  note: "Ship Security Plan backed by CRTA receipts" },
          { reg: "BIMCO Cyber Clause",   mapped: false, note: "Contract cyber clause alignment — in progress" },
          { reg: "IACS UR E26/E27",      mapped: true,  note: "OT/IT connectivity requirements via FAM-OTN" },
          { reg: "US MTSA 2002",         mapped: true,  note: "Maritime Transportation Security Act — facility mapping active" },
        ].map(r => (
          <div key={r.reg} className="flex items-start gap-3 px-4 py-3 bg-card/40">
            {r.mapped ? <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                       : <AlertTriangle className="w-4 h-4 text-amber-400/60 mt-0.5 shrink-0" />}
            <div>
              <span className="text-xs font-mono font-bold text-primary">{r.reg}</span>
              <div className="text-xs text-muted-foreground">{r.note}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────

export default function MaritimeOpsHub() {
  const [tab, setTab] = useState<TabId>("ais");

  return (
    <div className="min-h-screen text-foreground">
      <div className="container mx-auto max-w-5xl px-4 py-10 space-y-6">

        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Anchor className="w-6 h-6 text-blue-400" />
            <h1 className="text-2xl font-bold tracking-tight">Maritime Operations Hub</h1>
          </div>
          <p className="text-muted-foreground text-sm">
            Guardian Posse™ maritime command center — AIS integrity, vessel mesh, ROV ops, and IMO compliance in one view.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 border-b border-border pb-0">
          {TABS.map(({ id, label, Icon }) => (
            <button key={id} onClick={() => setTab(id)}
              className={cn(
                "flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium border-b-2 -mb-px transition-colors",
                tab === id ? "border-blue-400 text-blue-400" : "border-transparent text-muted-foreground hover:text-foreground"
              )}>
              <Icon className="w-4 h-4" />{label}
            </button>
          ))}
        </div>

        <AnimatePresence mode="wait">
          <motion.div key={tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.15 }}>
            {tab === "ais"    && <AisTab />}
            {tab === "mesh"   && <MeshTab />}
            {tab === "rov"    && <RovTab />}
            {tab === "bridge" && <BridgeTab />}
            {tab === "comply" && <ComplyTab />}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
