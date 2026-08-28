import { useState } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { getApiBase, apiHeaders } from "@/lib/api";
import { ClusterAdminReport } from "@/components/ClusterAdminReport";

interface ConvergenceSummary {
  generatedAt?: string;
  agents?: {
    agentId: string;
    eventId: string | number;
    eventType: string;
    receipt: string;
    source: string;
    observedAt: string | null;
  }[];
  events?: {
    eventId: string | number;
    eventType: string;
    receipt: string | null;
    hash: string | null;
    source: string;
    time: string | null;
  }[];
  hiveMindWatchback?: {
    provenance: "live" | "local-evidence" | "curated-reference" | "stale" | "unavailable";
    observedAt: string | null;
    receiptBackedEventCount?: number;
    events?: {
      eventId: string | number;
      eventType: string;
      observedAt: string | null;
      receiptReference: string;
    }[];
  };
}

// ── Agent definitions ─────────────────────────────────────────────────────────

const AGENTS = [
  { id: "GPGV-01", label: "Intake", code: "ILC-CR",  color: "#7c3aed", angle: 0,   desc: "ILC intake correlation — expected to ingest decision context from all sovereignty layers" },
  { id: "GPGV-02", label: "Signal", code: "PSW-CR",  color: "#6d28d9", angle: 30,  desc: "PSW sovereign weighting — expected to assign priority weight per sovereignty layer signal" },
  { id: "GPGV-03", label: "Threat",  code: "STA-BR", color: "#9333ea", angle: 60,  desc: "STA bridge reader — expected to pull live governance signals from FAM-STA threat analytics" },
  { id: "GPGV-04", label: "Vuln",    code: "SVC-BR", color: "#a855f7", angle: 90,  desc: "SVC bridge reader — expected to read open vulnerability posture from FAM-SVC" },
  { id: "GPGV-05", label: "Config",  code: "SCM-BR", color: "#c026d3", angle: 120, desc: "SCM bridge reader — expected to read config drift events from FAM-SCM" },
  { id: "GPGV-06", label: "Verify",  code: "GGAV",   color: "#db2777", angle: 150, desc: "GGAV peer vetting — expected to cross-verify agent verdicts for consensus integrity" },
  { id: "GPGV-07", label: "Memory",  code: "GGAM",   color: "#e11d48", angle: 180, desc: "GGAM memory integrity — expected to validate consistency across council epochs" },
  { id: "GPGV-08", label: "Watch",   code: "GGAW",   color: "#dc2626", angle: 210, desc: "GGAW watchdog — expected to detect outlier agent behavior and flag for escalation" },
  { id: "GPGV-09", label: "Council", code: "GGAC",   color: "#ea580c", angle: 240, desc: "GGAC council verdict — expected to issue binding governance decision with CRTA seal" },
  { id: "GPGV-10", label: "Platform",code: "GGAP",   color: "#d97706", angle: 270, desc: "GGAP platform attestation — expected to seal platform SW+HW hash into verdict chain" },
  { id: "GPGV-11", label: "Handoff", code: "GGAH",   color: "#65a30d", angle: 300, desc: "GGAH handoff receipt — expected to pass sealed verdict to FAM-GPCR relay" },
  { id: "GPGV-12", label: "Declare", code: "GGASD",  color: "#16a34a", angle: 330, desc: "GGASD service declaration — expected to generate constitutional governance service receipt" },
];

const EXPECTED_RECEIPT_TYPES = [
  { code: "GPHM-CR",  label: "Hive Mind Receipt",      desc: "Expected master receipt sealing all 12-agent orbital outputs into a single Merkle root." },
  { code: "GPMC-CR",  label: "Multi-Agent Consensus",  desc: "Expected consensus receipt: threshold agreement requirement. Dissenting votes will be individually hashed if present." },
  { code: "GPSD-CR",  label: "Sovereign Dispatch",     desc: "Expected dispatch receipt: GPHM-CR root broadcast to Pi fleet via FAM-GPCR FCC command." },
  { code: "ILC-CR",   label: "Intake Correlation",     desc: "Expected per-epoch intake log binding layer signals to the agent orbital context." },
];

const ORBITAL_R = 160;
const CX = 200;
const CY = 200;

function toXY(angleDeg: number, r: number) {
  const rad = (angleDeg - 90) * (Math.PI / 180);
  return { x: CX + r * Math.cos(rad), y: CY + r * Math.sin(rad) };
}

export default function GpgvHiveMind() {
  const [selected, setSelected] = useState<typeof AGENTS[0] | null>(null);
  const [activeReceipt, setActiveReceipt] = useState<typeof EXPECTED_RECEIPT_TYPES[0] | null>(null);

  const { data, isLoading, isError, isFetching } = useQuery({
    queryKey: ["operational-convergence-summary"],
    queryFn: async () => {
      const res = await fetch(`${getApiBase()}/api/operational-convergence/summary`, {
        headers: apiHeaders(),
      });
      if (!res.ok) {
        if (res.status === 404 || res.status === 401 || res.status === 403) return null;
        throw new Error("Failed to fetch convergence summary");
      }
      return res.json() as Promise<ConvergenceSummary>;
    },
    refetchInterval: 15000,
    staleTime: 5000,
  });

  const connState = isError
    ? "ERROR"
    : isLoading
    ? "CONNECTING"
    : data
    ? isFetching
      ? "REFRESHING"
      : "CONNECTED"
    : "NO EVIDENCE";

  const stateColors = {
    CONNECTED: "text-emerald-500",
    CONNECTING: "text-blue-400",
    REFRESHING: "text-amber-400",
    ERROR: "text-red-500",
    "NO EVIDENCE": "text-slate-300",
  }[connState];

  const pulseColor = {
    CONNECTED: "bg-emerald-500",
    CONNECTING: "bg-blue-400",
    REFRESHING: "bg-amber-400",
    ERROR: "bg-red-500",
    "NO EVIDENCE": "bg-slate-500",
  }[connState];
  const watchbackEvents = data?.hiveMindWatchback?.events ?? [];
  const hasWatchbackEvidence = watchbackEvents.length > 0;
  const linkedEvents = (data?.events ?? []).filter(event => Boolean(event.receipt));

  return (
    <div className="min-h-screen bg-[#0a0a0f] text-slate-100 p-6 font-sans">
      <ClusterAdminReport
        pageTitle="Governor Hive Mind"
        getData={() => [
          { title: "Governor Hive Mind Summary", rows: [
            { label: "Selected Agent", value: (selected as any)?.id ?? "none" },
            { label: "Expected Receipt Reference", value: (activeReceipt as any)?.code ?? "none" },
            { label: "HiveMind Receipt Evidence", value: String(watchbackEvents.length) }
          ]},
        ]}
      />

      {/* Header */}
      <div className="mb-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className={`h-2 w-2 rounded-full ${pulseColor} ${connState === "CONNECTING" ? "animate-pulse" : ""}`} />
              <span className={`text-xs font-mono tracking-widest uppercase ${stateColors}`}>
                FAM-GPGV · GP-#870–#879 · Gov^rnd Governor × Hive Mind · {connState}
              </span>
            </div>
            <h1 className="text-3xl font-bold text-white mb-1">Governor Hive Mind</h1>
            <p className="text-sm text-slate-300 max-w-2xl">
               12-agent orbital architecture intended to execute in parallel orbits.
               The Hive Mind is designed to aggregate agent evidence into a consensus receipt.
              Receipt-linked audit evidence is displayed only when the API returns an exact agent ID and receipt reference.
            </p>
          </div>

          <div className="flex gap-3">
            <Link href="/govrnd-council"
              className="text-xs font-mono px-3 py-1.5 rounded-lg bg-fuchsia-500/10 border border-fuchsia-500/30 text-fuchsia-400 hover:bg-fuchsia-500/20 transition-colors">
              ← Council Hub
            </Link>
            <Link href="/gov-agent-chain"
              className="text-xs font-mono px-3 py-1.5 rounded-lg bg-[#161620] border border-[#3f3f55] text-slate-200 hover:text-white transition-colors">
              GGA Agent Chain →
            </Link>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        {/* Orbital diagram */}
        <div className="bg-[#161620] border border-[#2a2a3a] rounded-2xl p-4 flex flex-col items-center shadow-lg">
          <div className="text-xs font-mono text-slate-400 uppercase tracking-widest mb-4">
            12-Agent Orbital — Evidence View
          </div>
          <svg viewBox="0 0 400 400" className="w-full max-w-sm">
            {/* Orbit rings */}
            <circle cx={CX} cy={CY} r={ORBITAL_R} fill="none" stroke="#1e1e2e" strokeWidth="1" strokeDasharray="4 4" />
            <circle cx={CX} cy={CY} r={ORBITAL_R * 0.6} fill="none" stroke="#1e1e2e" strokeWidth="0.5" />

            {/* Gov^rnd center core */}
            <circle cx={CX} cy={CY} r={36} fill="#0e0e18" stroke={hasWatchbackEvidence ? "#7c3aed" : "#2a2a3a"} strokeWidth="1.5" />
            <text x={CX} y={CY - 6} textAnchor="middle" fill={hasWatchbackEvidence ? "#c4b5fd" : "#cbd5e1"} fontSize="8" fontFamily="monospace" fontWeight="bold">GOV^RND</text>
            <text x={CX} y={CY + 7} textAnchor="middle" fill={hasWatchbackEvidence ? "#a78bfa" : "#94a3b8"} fontSize="7" fontFamily="monospace">GPHM-CR</text>
            <text x={CX} y={CY + 18} textAnchor="middle" fill={hasWatchbackEvidence ? "#8b5cf6" : "#64748b"} fontSize="6" fontFamily="monospace">
              {hasWatchbackEvidence ? "Receipt Evidence" : "Awaiting Evidence"}
            </text>

            {/* Connection lines and Agent nodes */}
            {AGENTS.map(a => {
              const pos = toXY(a.angle, ORBITAL_R);
              const isSelected = selected?.id === a.id;

              // Only color as active if data.agents contains an exact matching GPGV ID
              const observedAgent = data?.agents?.find(da => da.agentId === a.id);
              const isActive = !!observedAgent;
              const drawColor = isActive ? a.color : "#2a2a3a";

              return (
                <g key={a.id}>
                  <line
                    x1={CX} y1={CY} x2={pos.x} y2={pos.y}
                    stroke={drawColor} strokeWidth={isActive ? "1" : "0.4"} strokeOpacity={isActive ? "0.6" : "0.25"}
                  />
                  <g onClick={() => setSelected(isSelected ? null : a)} className="cursor-pointer">
                    <circle cx={pos.x} cy={pos.y} r={isSelected ? 18 : 14}
                      fill="#0e0e18" stroke={drawColor}
                      strokeWidth={isSelected ? 2 : 1}
                      strokeOpacity={isSelected ? 1 : 0.6} />
                    <text x={pos.x} y={pos.y - 3} textAnchor="middle"
                      fill={isActive ? a.color : "#cbd5e1"} fontSize="6" fontFamily="monospace" fontWeight="bold">
                      {a.code.slice(0, 6)}
                    </text>
                    <text x={pos.x} y={pos.y + 7} textAnchor="middle"
                      fill={isActive ? "#e2e8f0" : "#94a3b8"} fontSize="5" fontFamily="monospace">
                      {a.label}
                    </text>
                  </g>
                </g>
              );
            })}
          </svg>

          {/* Selected agent detail */}
          <AnimatePresence mode="wait">
          {selected && (
            <motion.div
              key={selected.id}
              initial={{ opacity: 0, y: 16, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.98 }}
              transition={{ type: "spring", stiffness: 330, damping: 26 }}
              className="mt-4 w-full bg-[#0e0e18] border border-violet-400/35 rounded-xl p-3 shadow-[0_18px_50px_rgba(124,58,237,0.14)]"
            >
              <div className="flex items-center justify-between mb-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-bold" style={{ color: selected.color }}>{selected.code}</span>
                  <span className="text-xs text-slate-400">—</span>
                  <span className="text-xs text-slate-200">{selected.label}</span>
                </div>
                {(() => {
                  const ob = data?.agents?.find(a => a.agentId === selected.id);
                  if (ob) {
                    return (
                      <span className="text-[9px] font-mono uppercase tracking-widest text-emerald-500 border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 rounded">
                         Receipt Evidence
                      </span>
                    );
                  }
                  return (
                    <span className="text-[9px] font-mono uppercase tracking-widest text-slate-300 border border-slate-600 bg-slate-800 px-1.5 py-0.5 rounded">
                      Unobserved
                    </span>
                  );
                })()}
              </div>
              <p className="text-xs text-slate-300 mb-2">{selected.desc}</p>

              {(() => {
                  const ob = data?.agents?.find(a => a.agentId === selected.id);
                  if (ob) {
                    return (
                       <div className="bg-[#161620] rounded border border-[#3f3f55] p-2 text-[10px] font-mono text-slate-200 flex flex-col gap-1">
                          <div><span className="text-slate-400 w-16 inline-block">Status:</span> <span className="text-emerald-300">receipt observed</span></div>
                          <div><span className="text-slate-400 w-28 inline-block">Receipt event type:</span> <span className="text-slate-100">{ob.eventType}</span></div>
                        {ob.observedAt && (
                           <div><span className="text-slate-400 w-16 inline-block">Observed:</span> <span>{ob.observedAt}</span></div>
                        )}
                      </div>
                    );
                  }
                  return null;
              })()}
            </motion.div>
          )}
          </AnimatePresence>
        </div>

        {/* Receipts + live loop */}
        <div className="space-y-4 flex flex-col">

          {/* Receipts */}
          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-4 flex-none shadow-sm">
            <div className="text-xs font-mono text-slate-400 uppercase tracking-widest mb-3">Expected Receipt Types</div>
            <p className="text-[10px] text-slate-300 mb-3 leading-relaxed">
              The following receipt definitions establish the required cryptographic contract for full Hive Mind operation. Claims of consensus and service declaration are invalid unless these exact receipt types are observed in the event stream.
            </p>
            <div className="space-y-2">
              {EXPECTED_RECEIPT_TYPES.map(r => (
                <button key={r.code} onClick={() => setActiveReceipt(activeReceipt?.code === r.code ? null : r)}
                  className={`w-full text-left px-3 py-2 rounded-lg border transition-colors
                    ${activeReceipt?.code === r.code
                      ? "bg-purple-500/10 border-purple-500/30"
                      : "bg-[#0e0e18] border-[#2a2a3a] hover:border-[#3a3a4a]"}`}>
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-mono font-bold text-slate-200">{r.code}</span>
                    <span className="text-xs text-slate-300">{r.label}</span>
                    <motion.span animate={{ rotate: activeReceipt?.code === r.code ? 180 : 0 }} className="ml-auto text-slate-400 text-xs">▼</motion.span>
                  </div>
                  <AnimatePresence initial={false}>
                    {activeReceipt?.code === r.code && (
                      <motion.p
                        initial={{ opacity: 0, height: 0, y: -6 }}
                        animate={{ opacity: 1, height: "auto", y: 0 }}
                        exit={{ opacity: 0, height: 0, y: -4 }}
                        transition={{ duration: 0.24, ease: "easeOut" }}
                        className="mt-2 overflow-hidden text-[11px] text-slate-200 leading-relaxed"
                      >
                        {r.desc}
                      </motion.p>
                    )}
                  </AnimatePresence>
                </button>
              ))}
            </div>
          </div>

          {/* Gov^rnd Event Stream */}
          <div className="bg-[#161620] border border-purple-500/20 rounded-xl p-4 flex-1 flex flex-col min-h-[250px] shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <div className="text-xs font-mono text-purple-400/80 uppercase tracking-widest">
                Observed Event Log
              </div>
               <div className="text-[10px] font-mono text-slate-300 uppercase tracking-widest bg-[#0e0e18] px-2 py-1 rounded border border-[#3f3f55]">
                 {linkedEvents.length} linked events
              </div>
            </div>

            <div className="flex-1 overflow-y-auto bg-[#0e0e18] rounded-lg border border-[#2a2a3a]">
              {linkedEvents.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center p-6 text-center text-slate-300 text-[11px] font-mono uppercase tracking-widest space-y-2">
                  <div className="w-8 h-8 rounded-full border border-dashed border-slate-400 flex items-center justify-center mb-2">
                    ?
                  </div>
                  No receipt evidence observed
                  <span className="text-[9px] text-slate-400 block mt-1 normal-case tracking-normal">
                    Awaiting evidence of GPGV operations from the API
                  </span>
                </div>
              ) : (
                <div className="divide-y divide-[#2a2a3a]">
                  {linkedEvents.map((e, idx) => (
                    <div key={idx} className="p-3 hover:bg-[#12121a] transition-colors flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-mono text-purple-400 font-bold truncate">
                          {e.eventId}
                        </span>
                        <span className="text-[9px] font-mono text-slate-300 shrink-0">
                           {e.time ?? "Not observed"}
                        </span>
                      </div>
                      <div className="flex flex-col gap-1 min-w-0">
                        <span className="text-xs font-mono text-slate-100 truncate">
                           {e.eventType} · {e.receipt}
                        </span>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[9px] font-mono text-slate-300 truncate" title={e.hash ?? "No stored receipt hash"}>
                            {e.hash ? `SHA·${e.hash.substring(0, 16)}` : "NO STORED HASH"}
                          </span>
                          <span className="text-[9px] font-mono text-slate-400 truncate max-w-[80px] text-right">
                            {e.source}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Linked families */}
          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-4 flex-none shadow-sm">
            <div className="text-xs font-mono text-slate-400 uppercase tracking-widest mb-2">Connected Families</div>
            <div className="grid grid-cols-3 gap-2">
              {[
                { label: "FAM-GGA",  path: "/gov-agent-chain",    desc: "#1195–#1202" },
                { label: "FAM-GPCR", path: "/govrnd-council",     desc: "#2190–#2199" },
                { label: "FAM-GPCC", path: "/govrnd-cross-chain", desc: "#880–#884" },
                { label: "FAM-STA",  path: "/sovereign-threat",   desc: "STAG bridge" },
                { label: "FAM-SVC",  path: "/sovereign-vulnerability", desc: "SVC bridge" },
                { label: "FAM-SCM",  path: "/sovereign-config",   desc: "SCM bridge" },
              ].map(f => (
                <Link key={f.label} href={f.path}
                  className="bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-2 py-2 hover:border-purple-500/30 transition-colors block">
                  <div className="text-[10px] font-mono text-purple-400">{f.label}</div>
                  <div className="text-[9px] text-slate-400">{f.desc}</div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
