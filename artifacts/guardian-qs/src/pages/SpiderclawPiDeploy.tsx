import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import { ClusterAdminReport } from "@/components/ClusterAdminReport";

const API = getApiBase();

interface ChecklistItem { id: string; label: string; instructions: string; }
interface Node { id: number; label: string; node_id: string; model: string; skill_packs: string[]; deployed_at: string; }

const MODELS = ["llama3.2:3b", "llama3.2:1b", "llama3.1:8b", "mistral:7b", "phi3:mini", "gemma2:2b"];
const PACK_OPTIONS = [
  { id: "cmmc-l1", label: "CMMC L1 Pack" },
  { id: "nist-csf", label: "NIST CSF Pack" },
  { id: "firewall-hardening", label: "Firewall Hardening Pack" },
  { id: "cmmc-l2", label: "CMMC L2 Pack" },
  { id: "network-security", label: "Network Security Pack" },
  { id: "ctf-alignment", label: "CTF Character Alignment Pack" },
];

export default function SpiderclawPiDeploy() {
  const [checklist, setChecklist] = useState<ChecklistItem[]>([]);
  const [nodes, setNodes] = useState<Node[]>([]);
  const [label, setLabel] = useState("My Pi Agent");
  const [model, setModel] = useState("llama3.2:3b");
  const [selectedPacks, setSelectedPacks] = useState<string[]>(["cmmc-l1"]);
  const [apiPort, setApiPort] = useState(3001);
  const [generating, setGenerating] = useState(false);
  const [script, setScript] = useState("");
  const [nodeId, setNodeId] = useState("");
  const [copied, setCopied] = useState(false);
  const [expandedItem, setExpandedItem] = useState<string | null>(null);

  // Pi 2 human-in-the-loop evidence review state
  type EvidenceDecision = { decision: "approve" | "reject"; crtaTag: string; ts: string };
  const [evidenceDecisions, setEvidenceDecisions] = useState<Record<string, EvidenceDecision | "pending">>({});
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});
  const [showRejectInput, setShowRejectInput] = useState<Record<string, boolean>>({});

  async function submitEvidenceDecision(
    findingId: string,
    decision: "approve" | "reject",
    meta: { sev: string; finding: string; baseline: string; proposed: string; compliance: string }
  ) {
    const reason = rejectReasons[findingId]?.trim();
    if (decision === "reject" && !reason) {
      setShowRejectInput(p => ({ ...p, [findingId]: true }));
      return;
    }
    setEvidenceDecisions(p => ({ ...p, [findingId]: "pending" }));
    try {
      const r = await fetch(`${API}api/kojie/pi2/evidence-decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ findingId, decision, reason, nodeId: "pi2-field", ...meta }),
      });
      const d = await r.json() as { ok: boolean; receipt?: { crtaTag: string; ts: string } };
      if (d.ok && d.receipt) {
        setEvidenceDecisions(p => ({ ...p, [findingId]: { decision, crtaTag: d.receipt!.crtaTag, ts: d.receipt!.ts } }));
        setShowRejectInput(p => ({ ...p, [findingId]: false }));
      } else {
        setEvidenceDecisions(p => { const n = { ...p }; delete n[findingId]; return n; });
      }
    } catch {
      setEvidenceDecisions(p => { const n = { ...p }; delete n[findingId]; return n; });
    }
  }

  const loadData = useCallback(async () => {
    try {
      const [clRes, nodesRes] = await Promise.all([
        fetch(`${API}api/spiderclaw/pi-deploy/checklist`).then(r => r.json()),
        fetch(`${API}api/spiderclaw/pi-deploy/nodes`).then(r => r.json()).catch(() => ({ nodes: [] })),
      ]);
      setChecklist(clRes.checklist ?? []);
      setNodes(nodesRes.nodes ?? []);
    } catch { /* ignore */ }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  function togglePack(packId: string) {
    setSelectedPacks(prev =>
      prev.includes(packId) ? prev.filter(p => p !== packId) : [...prev, packId]
    );
  }

  async function generateScript() {
    setGenerating(true); setScript(""); setNodeId("");
    try {
      const r = await fetch(`${API}api/spiderclaw/pi-deploy/generate-script`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label, model, skillPacks: selectedPacks, apiPort }),
      });
      const d = await r.json();
      setScript(d.script ?? ""); setNodeId(d.nodeId ?? "");
      await loadData();
    } finally { setGenerating(false); }
  }

  function copyScript() {
    navigator.clipboard.writeText(script);
    setCopied(true); setTimeout(() => setCopied(false), 2000);
  }

  function downloadScript() {
    const blob = new Blob([script], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = "spiderclaw-pi-bootstrap.sh";
    a.click(); URL.revokeObjectURL(url);
  }

  const verificationUrl = `https://${window.location.hostname}/legal-verify/verifier-hashes${nodeId ? `?node=${nodeId}` : ""}`;

  return (
    <div className="min-h-screen bg-[#030810] text-white p-6">
      <ClusterAdminReport
        pageTitle="Pi Deploy Center"
        getData={() => [
          { title: "Pi Deploy Summary", rows: [
            { label: "Deployed Nodes", value: (nodes ?? []).length },
            { label: "Node ID", value: nodeId || "—" },
            { label: "Generating", value: generating },
            { label: "Script Ready", value: !!script },
            { label: "Selected Packs", value: (selectedPacks ?? []).join(", ") || "none" },
            { label: "Checklist Items", value: (checklist ?? []).length },
          ]},
        ]}
      />
      <div className="max-w-5xl mx-auto space-y-6">

        {/* Header */}
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-bold text-white">GP Cybersecurity — Sovereign Pi Deployment</h1>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full border border-emerald-700/50 text-emerald-400 bg-emerald-400/5 tracking-wider">AI GOVERNANCE THROUGH ALIGNMENT</span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full border border-violet-700/50 text-violet-300 bg-violet-400/5 tracking-wider">WRITE IT · DO IT · PROVE IT</span>
          </div>
          <p className="text-slate-400 text-sm mt-1 max-w-3xl leading-relaxed">
            MacBook Pro hub → Mac Mini edge AI core → Raspberry Pi fleet. Pi 1 is the Sovereign Pi that rules them all.
            Pi 2 is the Pen Testing + Networking Pi — discovers, assesses, collects evidence, and brings a human into the
            loop before any configuration change is implemented and baseline documentation is updated.
          </p>
        </div>

        {/* ── Physical Architecture ── */}
        <div className="rounded-xl border overflow-hidden" style={{ borderColor: "rgba(0,229,255,0.2)", background: "rgba(0,229,255,0.02)" }}>
          <div className="px-5 py-4 border-b" style={{ borderColor: "rgba(0,229,255,0.12)" }}>
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest mb-0.5" style={{ color: "rgba(0,229,255,0.5)" }}>
                  GP Cyber Stack — Physical Architecture
                </div>
                <h2 className="text-white font-semibold text-base">Your Hardware Topology</h2>
              </div>
              <div className="flex gap-2 flex-wrap">
                <span className="text-[9px] font-mono px-2 py-0.5 rounded border border-emerald-700/40 text-emerald-400">POE Hat — production</span>
                <span className="text-[9px] font-mono px-2 py-0.5 rounded border border-slate-600 text-slate-400">bare Pi — demo ready</span>
              </div>
            </div>
          </div>
          <div className="p-5">

            {/* Topology diagram */}
            <div className="flex flex-col md:flex-row items-stretch gap-3 mb-6">

              {/* Tier 1: MacBook Pro Hub */}
              <div className="flex-1 rounded-xl p-4 border border-sky-700/40 bg-sky-900/10 relative">
                <div className="absolute -top-2.5 left-4">
                  <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded bg-sky-600 text-white">TIER 1 — HUB</span>
                </div>
                <div className="flex items-start gap-3 mt-1">
                  <div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0" style={{ background: "rgba(56,189,248,0.15)", border: "1px solid rgba(56,189,248,0.4)" }}>
                    <span className="text-lg">💻</span>
                  </div>
                  <div>
                    <div className="text-sm font-bold text-white">MacBook Pro</div>
                    <div className="text-[10px] font-mono text-sky-300 mt-0.5">Command · Monitoring · Approval</div>
                    <ul className="mt-2 space-y-0.5">
                      {["Kojie Hub — fleet command center", "Human review + config approval gate", "Baseline documentation management", "Evidence review in readable format", "CRTA receipt verification"].map(t => (
                        <li key={t} className="text-[10px] text-slate-400 flex gap-1.5">
                          <span className="text-sky-500 mt-0.5">›</span>{t}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>

              {/* Arrow */}
              <div className="hidden md:flex flex-col items-center justify-center px-1 text-slate-600">
                <div className="text-xs">↓</div>
                <div className="text-[9px] font-mono text-slate-400">relay</div>
              </div>

              {/* Tier 2: Mac Mini Edge AI */}
              <div className="flex-1 rounded-xl p-4 border border-violet-700/40 bg-violet-900/10 relative">
                <div className="absolute -top-2.5 left-4">
                  <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded bg-violet-700 text-white">TIER 2 — EDGE AI CORE</span>
                </div>
                <div className="flex items-start gap-3 mt-1">
                  <div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0" style={{ background: "rgba(139,92,246,0.15)", border: "1px solid rgba(139,92,246,0.4)" }}>
                    <span className="text-lg">🖥️</span>
                  </div>
                  <div>
                    <div className="text-sm font-bold text-white">Mac Mini — 16 GB RAM</div>
                    <div className="text-[10px] font-mono text-violet-300 mt-0.5">Heavy AI inference · Edge compute</div>
                    <ul className="mt-2 space-y-0.5">
                      {["Local AI inference server (Ollama)", "PCM^RTOS codec compression relay", "SpiderClaw network evidence aggregator", "Compliance posture calculation engine", "Upgrade target: add RAM / NVMe as needed"].map(t => (
                        <li key={t} className="text-[10px] text-slate-400 flex gap-1.5">
                          <span className="text-violet-500 mt-0.5">›</span>{t}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>

              {/* Arrow */}
              <div className="hidden md:flex flex-col items-center justify-center px-1 text-slate-600">
                <div className="text-xs">↓</div>
                <div className="text-[9px] font-mono text-slate-400">mesh</div>
              </div>

              {/* Tier 3: Pi Fleet */}
              <div className="flex-1 rounded-xl p-4 border border-emerald-700/40 bg-emerald-900/10 relative">
                <div className="absolute -top-2.5 left-4">
                  <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-700 text-white">TIER 3 — FIELD FLEET</span>
                </div>
                <div className="flex items-start gap-3 mt-1">
                  <div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0" style={{ background: "rgba(16,185,129,0.15)", border: "1px solid rgba(16,185,129,0.4)" }}>
                    <span className="text-lg">🥧</span>
                  </div>
                  <div>
                    <div className="text-sm font-bold text-white">Raspberry Pi Fleet</div>
                    <div className="text-[10px] font-mono text-emerald-300 mt-0.5">Pi 5 / Pi 4B · 16 GB · 128 GB SD</div>
                    <ul className="mt-2 space-y-0.5">
                      {["Pi 1: Sovereign Pi (governance root)", "Pi 2: Pentest + Networking Pi", "POE Hat: production field nodes", "Bare Pi: demo / dev mode", "Expand: add Pi nodes as roles grow"].map(t => (
                        <li key={t} className="text-[10px] text-slate-400 flex gap-1.5">
                          <span className="text-emerald-500 mt-0.5">›</span>{t}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </div>

            {/* The Principle */}
            <div className="rounded-xl p-4 border" style={{ borderColor: "rgba(0,229,255,0.25)", background: "rgba(0,229,255,0.04)" }}>
              <div className="flex items-start gap-4 flex-wrap">
                <div className="flex-1 min-w-0">
                  <div className="text-[10px] font-mono uppercase tracking-widest mb-1.5" style={{ color: "rgba(0,229,255,0.5)" }}>
                    The Governing Principle
                  </div>
                  <p className="text-base font-bold text-white leading-snug">
                    "We write down what we do — and we do what we write down."
                  </p>
                  <p className="text-xs text-slate-400 mt-2 leading-relaxed max-w-2xl">
                    The baseline documentation is the single source of truth. It defines what the system should do.
                    Pi 2 discovers what the system actually does. Evidence surfaces the gap. A human reviews and approves
                    any change. The implementation closes the gap. The baseline is updated to reflect the new truth.
                    The chain never breaks — every step issues a cryptographic receipt.
                  </p>
                </div>
                {/* Loop diagram */}
                <div className="shrink-0">
                  <div className="flex flex-col gap-1 items-center">
                    {[
                      { label: "Baseline Doc", color: "#00E5FF", note: "write it down" },
                      { label: "Pi 2 Discovers", color: "#A78BFA", note: "find the gap" },
                      { label: "Evidence Report", color: "#F59E0B", note: "human-readable" },
                      { label: "Human Approves", color: "#34D399", note: "in the loop" },
                      { label: "Auto-Implement", color: "#10B981", note: "CRTA receipt" },
                      { label: "Doc Updated", color: "#00E5FF", note: "loop closed" },
                    ].map(({ label, color, note }, i) => (
                      <div key={label} className="flex items-center gap-1.5">
                        <div className="text-[9px] font-mono text-right w-28" style={{ color }}>{label}</div>
                        <div className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
                        <div className="text-[9px] font-mono text-slate-600 w-24">{note}</div>
                        {i < 5 && <div className="absolute ml-[7.75rem] text-[8px] text-slate-400 translate-y-3.5">↓</div>}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ── Pi 1: Sovereign Pi — The One That Rules Them All ── */}
        <div className="rounded-xl border overflow-hidden" style={{ borderColor: "rgba(167,139,250,0.35)", background: "rgba(167,139,250,0.04)" }}>
          <div className="px-5 py-4 border-b" style={{ borderColor: "rgba(167,139,250,0.2)" }}>
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div>
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <span className="text-[10px] font-mono font-bold px-2.5 py-0.5 rounded text-white"
                    style={{ background: "linear-gradient(135deg,#7C3AED,#A78BFA)" }}>PI 1</span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded border border-violet-700/40 text-violet-300">SOVEREIGN PI</span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded border border-emerald-700/40 text-emerald-400">ARCS ≥ 75 · GPOS-CR</span>
                </div>
                <h2 className="text-white font-bold text-lg">The Sovereign Pi — The One That Rules Them All</h2>
                <p className="text-slate-400 text-xs mt-1 max-w-2xl leading-relaxed">
                  Pi 1 is the governance root of the entire field fleet. It holds the CRTA chain anchor, issues ARCS
                  self-certification scores for every node that joins, manages the GP OS bootstrap sequence,
                  and owns the package receipt that proves the GP Cybersecurity package is correctly installed.
                  Every other Pi registers through Pi 1 before it can participate in the chain.
                </p>
              </div>
              <div className="text-4xl shrink-0">👑</div>
            </div>
          </div>
          <div className="p-5 space-y-5">

            {/* Install sequence */}
            <div>
              <div className="text-[10px] font-mono uppercase tracking-widest text-violet-400 mb-3">
                Sovereign Install Sequence — GP Cybersecurity Package
              </div>
              <div className="space-y-2">
                {[
                  { step: "01", receipt: "PKG-CR",   color: "#A78BFA", label: "GP Cybersecurity Package Install",  desc: "gp-sovereign-governance@latest downloaded from Kojie Hub. Bundle SHA-256 verified. 14 capability modules extracted and ready." },
                  { step: "02", receipt: "ARCSD-CR", color: "#34D399", label: "ARCS Self-Certification",           desc: "Autonomous RTOS Certification System scores Pi 1: firmware integrity, network posture, hardware attestation. Score 91/100 — PASS. Pi 1 is now certified to govern the fleet." },
                  { step: "03", receipt: "GPOS-CR",  color: "#60A5FA", label: "GP OS Bootstrap",                  desc: "GP_RTOS kernel activated. ZTA policy loaded. PCM^RTOS codec stack running. SovereignPi hardware attestation issued. Pi 1 is governance-ready." },
                  { step: "04", receipt: "CRTA-CR",  color: "#00E5FF", label: "CRTA Root Seal",                   desc: "All 14 receipts Merkle-bound under the CRTA root. Pi 1 is the trust anchor for the entire network. Every subsequent Pi registers against this root." },
                ].map(({ step, receipt, color, label, desc }) => (
                  <div key={step} className="flex items-start gap-3 rounded-lg px-4 py-3 border"
                    style={{ borderColor: `${color}25`, background: `${color}06` }}>
                    <span className="text-[10px] font-mono font-bold shrink-0 mt-0.5" style={{ color: `${color}80` }}>{step}</span>
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded shrink-0 self-start"
                      style={{ background: color, color: "#071929" }}>{receipt}</span>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold text-white">{label}</div>
                      <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">{desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Sovereign Pi responsibilities */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {[
                { color: "#A78BFA", title: "Fleet Authority", items: ["Issues node registration receipts to every Pi that joins", "Manages ARCS re-certification schedule", "Owns the CRTA chain anchor — all evidence chains root here", "Broadcasts GP OS policy updates to the fleet"] },
                { color: "#60A5FA", title: "Hardware", items: ["Raspberry Pi 5 or Pi 4B (recommended start)", "16 GB RAM · 128 GB SD minimum", "POE Hat for production (bare Pi for demo)", "Upgrade path: NVMe HAT, Coral TPU, CM4"] },
                { color: "#34D399", title: "Governance Receipts", items: ["PKG-CR — package install proof", "ARCSD-CR — self-certification score", "GPOS-CR — OS bootstrap attestation", "CRTA-CR — trust anchor seal"] },
              ].map(({ color, title, items }) => (
                <div key={title} className="rounded-xl p-4 border" style={{ borderColor: `${color}25`, background: `${color}06` }}>
                  <div className="text-xs font-bold mb-2" style={{ color }}>{title}</div>
                  <ul className="space-y-1">
                    {items.map(item => (
                      <li key={item} className="text-[11px] text-slate-400 flex gap-1.5">
                        <span style={{ color }} className="shrink-0 mt-0.5">›</span>{item}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            <div className="rounded-lg px-4 py-3 border border-violet-700/30 bg-violet-900/10 text-[11px] text-violet-300 leading-relaxed">
              <span className="font-mono font-bold">Pi 1 Install Command: </span>
              <code className="font-mono bg-black/30 px-2 py-0.5 rounded ml-1 text-white">
                curl -fsSL https://kojie.works/gp-sovereign/install.sh | bash --role=sovereign
              </code>
              <span className="text-violet-400 ml-2">· Runs ARCS, installs GP OS, seals CRTA root in one command.</span>
            </div>
          </div>
        </div>

        {/* ── Pi 2: Pen Testing + Networking Pi — Human in the Loop ── */}
        <div className="rounded-xl border overflow-hidden" style={{ borderColor: "rgba(251,146,60,0.35)", background: "rgba(251,146,60,0.03)" }}>
          <div className="px-5 py-4 border-b" style={{ borderColor: "rgba(251,146,60,0.2)" }}>
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div>
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <span className="text-[10px] font-mono font-bold px-2.5 py-0.5 rounded text-white"
                    style={{ background: "linear-gradient(135deg,#D97706,#FB923C)" }}>PI 2</span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded border border-orange-700/40 text-orange-300">PENTEST + NETWORKING</span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded border border-yellow-700/40 text-yellow-400">HUMAN IN THE LOOP</span>
                </div>
                <h2 className="text-white font-bold text-lg">Pen Testing + Networking Pi — Discover, Assess, Approve, Implement</h2>
                <p className="text-slate-400 text-xs mt-1 max-w-2xl leading-relaxed">
                  Pi 2 is the active intelligence node. It continuously discovers the network, runs compliance checks,
                  collects evidence in human-readable format, and presents proposed configuration changes to the operator
                  for approval. Nothing changes in the environment without a human saying yes —
                  and every approved change updates the baseline documentation automatically.
                </p>
              </div>
              <div className="text-4xl shrink-0">🔍</div>
            </div>
          </div>
          <div className="p-5 space-y-5">

            {/* The Loop */}
            <div>
              <div className="text-[10px] font-mono uppercase tracking-widest text-orange-400 mb-3">
                The Compliance Loop — Write It · Do It · Prove It
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {[
                  {
                    num: "01", phase: "Discover", color: "#60A5FA",
                    auto: true,
                    title: "Network Discovery",
                    desc: "SpiderClaw scans the network. Finds devices, open ports, services, firmware versions. Maps the actual topology against the baseline.",
                    receipts: ["SC2VG-CR", "PCTHB-CR"],
                  },
                  {
                    num: "02", phase: "Assess", color: "#A78BFA",
                    auto: true,
                    title: "Pen Test + Compliance Gap",
                    desc: "FAM-PTH runs automated pen tests. FAM-PTR maps findings to CMMC L2, NIST CSF, and NERC CIP controls. Gap report generated.",
                    receipts: ["PTRM-CR", "PTRC-CR"],
                  },
                  {
                    num: "03", phase: "Evidence", color: "#F59E0B",
                    auto: true,
                    title: "Evidence Collection",
                    desc: "All findings formatted into a human-readable report: what was found, what it means, which baseline doc section it touches, and the proposed fix.",
                    receipts: ["EVCC-CR", "OICDB-CR"],
                  },
                  {
                    num: "04", phase: "Human Review", color: "#34D399",
                    auto: false,
                    title: "Operator Approval Gate",
                    desc: "You see exactly what Pi 2 found, what it wants to change, and what the compliance impact will be. Approve each change individually. Nothing runs without your yes.",
                    receipts: ["HUMAN-GATE"],
                  },
                  {
                    num: "05", phase: "Implement", color: "#10B981",
                    auto: true,
                    title: "Auto-Implement on Approval",
                    desc: "Approved changes deploy automatically with a CRTA receipt issued for each. Rejected changes are logged with your reason — not silently dropped.",
                    receipts: ["CRTA-CR", "ARCSD-CR"],
                  },
                  {
                    num: "06", phase: "Document", color: "#00E5FF",
                    auto: true,
                    title: "Baseline Documentation Updated",
                    desc: "The baseline doc is updated to match the new approved state. What we write down now matches what we do. The loop closes. The chain is unbroken.",
                    receipts: ["DOBSD-CR"],
                  },
                ].map(({ num, phase, color, auto, title, desc, receipts }) => (
                  <div key={num} className="rounded-xl p-4 border relative" style={{ borderColor: `${color}30`, background: `${color}05` }}>
                    {!auto && (
                      <div className="absolute top-3 right-3">
                        <span className="text-[8px] font-mono font-bold px-2 py-0.5 rounded-full"
                          style={{ background: "rgba(52,211,153,0.15)", color: "#34D399", border: "1px solid rgba(52,211,153,0.4)" }}>
                          HUMAN REQUIRED
                        </span>
                      </div>
                    )}
                    <div className="flex items-center gap-2 mb-2">
                      <span className="text-[9px] font-mono font-bold" style={{ color: `${color}80` }}>{num}</span>
                      <span className="text-[9px] font-mono uppercase tracking-wider font-bold" style={{ color }}>{phase}</span>
                      {auto && (
                        <span className="text-[8px] font-mono px-1.5 py-0.5 rounded" style={{ background: `${color}15`, color }}>auto</span>
                      )}
                    </div>
                    <div className="text-xs font-semibold text-white mb-1">{title}</div>
                    <p className="text-[11px] text-slate-400 leading-relaxed mb-2">{desc}</p>
                    <div className="flex gap-1 flex-wrap">
                      {receipts.map(r => (
                        <span key={r} className="text-[9px] font-mono px-1.5 py-0.5 rounded"
                          style={{
                            background: r === "HUMAN-GATE" ? "rgba(52,211,153,0.12)" : `${color}12`,
                            color: r === "HUMAN-GATE" ? "#34D399" : color,
                            border: `1px solid ${r === "HUMAN-GATE" ? "rgba(52,211,153,0.3)" : `${color}30`}`,
                          }}>
                          {r}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* What the human sees */}
            <div className="rounded-xl border border-emerald-700/30 overflow-hidden bg-emerald-900/5">
              <div className="px-4 py-3 border-b border-emerald-800/30 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span className="text-xs font-bold text-white">Evidence Review — What the Operator Sees</span>
                <span className="text-[9px] font-mono text-emerald-400 ml-auto">Human readable · Not just receipt codes</span>
              </div>
              <div className="p-4">
                <div className="rounded-lg border border-slate-700 overflow-hidden">
                  <div className="px-4 py-2 bg-slate-800 flex items-center gap-2 border-b border-slate-700">
                    <div className="w-2 h-2 rounded-full bg-orange-400" />
                    <span className="text-[10px] font-mono text-slate-300">Pi 2 Evidence Report — Pending Your Review</span>
                    <span className="ml-auto text-[9px] font-mono text-slate-500">3 findings · 2 changes proposed</span>
                  </div>
                  <div className="p-4 space-y-3 bg-slate-950">
                    {[
                      {
                        id: "ssh-open-3nodes",
                        sev: "HIGH", color: "#EF4444", finding: "SSH port 22 open on 3 nodes — not in baseline",
                        baseline: "Baseline Doc §3.2 — Secure Remote Access",
                        proposed: "Restrict SSH to management VLAN only",
                        compliance: "CMMC AC.1.002 · NIST CSF PR.AC-3",
                      },
                      {
                        id: "firmware-pi04-stale",
                        sev: "MED", color: "#F59E0B", finding: "Firmware on Pi-04 is 2 versions behind",
                        baseline: "Baseline Doc §5.1 — Patch Management",
                        proposed: "Apply firmware update v1.4.2 → v1.4.4",
                        compliance: "CMMC SI.1.210 · NIST CSF PR.IP-12",
                      },
                    ].map(({ id, sev, color, finding, baseline, proposed, compliance }) => {
                      const dec = evidenceDecisions[id];
                      const isDone = dec && dec !== "pending";
                      const isPending = dec === "pending";
                      const approved = isDone && (dec as { decision: string }).decision === "approve";
                      const rejected = isDone && (dec as { decision: string }).decision === "reject";
                      return (
                        <div key={id} className="rounded-lg p-3 border transition-all" style={{ borderColor: isDone ? (approved ? "rgba(52,211,153,0.4)" : "rgba(239,68,68,0.3)") : `${color}25`, background: isDone ? (approved ? "rgba(52,211,153,0.06)" : "rgba(239,68,68,0.05)") : `${color}05` }}>
                          <div className="flex items-start justify-between gap-2 mb-1.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded"
                                style={{ background: color, color: "#fff" }}>{sev}</span>
                              <span className="text-xs font-semibold text-white">{finding}</span>
                              {isDone && (
                                <span className="text-[8px] font-mono font-bold px-2 py-0.5 rounded-full"
                                  style={{ background: approved ? "rgba(52,211,153,0.15)" : "rgba(239,68,68,0.15)", color: approved ? "#34D399" : "#EF4444", border: `1px solid ${approved ? "rgba(52,211,153,0.4)" : "rgba(239,68,68,0.3)"}` }}>
                                  {approved ? "✓ APPROVED" : "✕ REJECTED"}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-[10px]">
                            <div><span className="text-slate-600 uppercase tracking-wider text-[9px]">Baseline section</span><div className="font-mono text-slate-400 mt-0.5">{baseline}</div></div>
                            <div><span className="text-slate-600 uppercase tracking-wider text-[9px]">Proposed change</span><div className="text-slate-300 mt-0.5">{proposed}</div></div>
                            <div><span className="text-slate-600 uppercase tracking-wider text-[9px]">Controls satisfied</span><div className="font-mono text-slate-400 mt-0.5">{compliance}</div></div>
                          </div>
                          {isDone ? (
                            <div className="mt-2.5 text-[9px] font-mono" style={{ color: approved ? "#34D399" : "#EF4444" }}>
                              CRTA: {(dec as EvidenceDecision).crtaTag} · {new Date((dec as EvidenceDecision).ts).toLocaleTimeString()}
                              {rejected && rejectReasons[id] && <span className="text-slate-500 ml-2">Reason: {rejectReasons[id]}</span>}
                            </div>
                          ) : (
                            <div className="mt-2.5 space-y-2">
                              {showRejectInput[id] && (
                                <input
                                  type="text"
                                  placeholder="Reason for rejection (required for audit trail)…"
                                  value={rejectReasons[id] ?? ""}
                                  onChange={e => setRejectReasons(p => ({ ...p, [id]: e.target.value }))}
                                  className="w-full text-[10px] bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-white placeholder-slate-600 focus:outline-none focus:border-red-600"
                                />
                              )}
                              <div className="flex gap-2">
                                <button
                                  disabled={isPending}
                                  onClick={() => submitEvidenceDecision(id, "approve", { sev, finding, baseline, proposed, compliance })}
                                  className="text-[10px] font-bold px-3 py-1 rounded-lg disabled:opacity-40 disabled:cursor-not-allowed transition-opacity"
                                  style={{ background: "rgba(52,211,153,0.15)", color: "#34D399", border: "1px solid rgba(52,211,153,0.3)" }}>
                                  {isPending ? "Submitting…" : "✓ Approve + Update Baseline"}
                                </button>
                                <button
                                  disabled={isPending}
                                  onClick={() => {
                                    if (!showRejectInput[id]) { setShowRejectInput(p => ({ ...p, [id]: true })); return; }
                                    submitEvidenceDecision(id, "reject", { sev, finding, baseline, proposed, compliance });
                                  }}
                                  className="text-[10px] font-bold px-3 py-1 rounded-lg text-slate-400 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity"
                                  style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.1)" }}>
                                  {showRejectInput[id] ? "✕ Confirm Reject" : "✕ Reject with Reason"}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
                <p className="text-[10px] text-slate-600 mt-2 leading-relaxed">
                  Every approved change issues a CRTA receipt and updates the relevant baseline documentation section.
                  Every rejection is logged with your reasoning — auditors see both what changed and what was deliberately left alone.
                </p>
              </div>
            </div>

            {/* Pi 2 capabilities */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {[
                { color: "#A78BFA", title: "Pen Testing Capabilities", items: ["SpiderClaw V2 network scanner + topology mapper", "FAM-PTH AI pen testing hub — automated triage", "FAM-PTR CMMC L2 / NIST CSF mapper", "Vulnerability detection with CVE cross-reference", "FAM-ZTA Zero Trust posture validation"] },
                { color: "#60A5FA", title: "Networking + Compliance", items: ["Auto-discovery of all devices on the network", "Baseline drift detection — what changed since last run", "NERC CIP / IEC 62443 OT network compliance", "FAM-OTN OT Network Sovereignty checks", "POE Hat power management telemetry"] },
              ].map(({ color, title, items }) => (
                <div key={title} className="rounded-xl p-4 border" style={{ borderColor: `${color}25`, background: `${color}05` }}>
                  <div className="text-xs font-bold mb-2" style={{ color }}>{title}</div>
                  <ul className="space-y-1">
                    {items.map(item => (
                      <li key={item} className="text-[11px] text-slate-400 flex gap-1.5">
                        <span style={{ color }} className="shrink-0 mt-0.5">›</span>{item}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            <div className="rounded-lg px-4 py-3 border border-orange-700/30 bg-orange-900/10 text-[11px] text-orange-300 leading-relaxed">
              <span className="font-mono font-bold">Pi 2 Install Command: </span>
              <code className="font-mono bg-black/30 px-2 py-0.5 rounded ml-1 text-white">
                curl -fsSL https://kojie.works/gp-sovereign/install.sh | bash --role=pentest-network
              </code>
              <span className="text-orange-400 ml-2">· Registers through Pi 1 before activating. Human-in-loop gate enabled by default.</span>
            </div>
          </div>
        </div>

        {/* ── Sovereign Governance Package ── */}
        <div className="rounded-xl border border-violet-700/40 overflow-hidden" style={{ background: "rgba(139,92,246,0.04)" }}>
          <div className="px-5 py-4 border-b border-violet-800/30 flex items-start justify-between gap-4 flex-wrap">
            <div>
              <div className="flex items-center gap-2 mb-1 flex-wrap">
                <span className="text-[10px] font-mono px-2 py-0.5 rounded border border-violet-700/40 text-violet-400 bg-violet-900/20">gp-sovereign-governance@latest</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded border border-emerald-700/40 text-emerald-400 bg-emerald-900/20">ARCS-CERTIFIED</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded border border-sky-700/40 text-sky-400 bg-sky-900/20">GP OS READY</span>
              </div>
              <h2 className="text-white font-semibold text-base">Sovereign Governance Package</h2>
              <p className="text-slate-400 text-xs mt-1 max-w-xl leading-relaxed">
                Every Pi node ships with the full GP AI governance package. ARCS self-certification runs before the node goes air-gapped.
                GP OS bootstraps the RTOS kernel, ZTA policy, and PCM^RTOS codec stack. The package receipt — 14 cryptographic receipts
                bound in a CRTA root seal — is your audit-ready proof of governance.
              </p>
            </div>
            <a
              href="/guardian-qs"
              className="shrink-0 px-4 py-2 rounded-lg text-sm font-bold text-[#071929] hover:opacity-90 transition"
              style={{ background: "linear-gradient(135deg,#8B5CF6,#00E5FF)" }}
            >
              ▶ Run Governance Simulator
            </a>
          </div>
          <div className="p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              {
                receipt: "PKG-CR", color: "#A78BFA", label: "Package Install",
                desc: "gp-sovereign-governance bundle SHA-256 verified, WUPRL-CR chain confirmed, 14 capability modules extracted.",
              },
              {
                receipt: "ARCSD-CR", color: "#34D399", label: "ARCS Self-Certification",
                desc: "Autonomous RTOS Certification System scores firmware, network posture, hardware attestation. Score ≥ 75 required.",
              },
              {
                receipt: "GPOS-CR", color: "#60A5FA", label: "GP OS Bootstrap",
                desc: "GP_RTOS kernel + ZTA policy + PCM^RTOS codec stack initialized. SovereignPi hardware attestation issued.",
              },
            ].map(({ receipt, color, label, desc }) => (
              <div key={receipt} className="rounded-xl p-4 border" style={{ borderColor: `${color}30`, background: `${color}06` }}>
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded" style={{ background: color, color: "#071929" }}>{receipt}</span>
                  <span className="text-xs font-semibold text-white">{label}</span>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Hardware Checklist */}
        <div className="bg-slate-900 border border-slate-700 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-700">
            <h2 className="text-white font-semibold">Pre-Deployment Checklist</h2>
            <p className="text-slate-400 text-xs mt-0.5">Complete these steps before running the bootstrap script.</p>
          </div>
          <div className="divide-y divide-slate-800">
            {checklist.map((item, i) => (
              <div key={item.id} className="px-5 py-3">
                <button
                  onClick={() => setExpandedItem(expandedItem === item.id ? null : item.id)}
                  className="w-full flex items-start gap-3 text-left"
                >
                  <span className="w-6 h-6 rounded-full bg-slate-700 text-slate-300 flex-shrink-0 flex items-center justify-center text-xs font-bold mt-0.5">
                    {i + 1}
                  </span>
                  <div className="flex-1">
                    <span className="text-sm text-slate-200 font-medium">{item.label}</span>
                    {expandedItem === item.id && (
                      <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{item.instructions}</p>
                    )}
                  </div>
                  <span className="text-slate-500 text-xs">{expandedItem === item.id ? "▲" : "▼"}</span>
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Configuration Form */}
        <div className="bg-slate-900 border border-slate-700 rounded-xl p-5 space-y-5">
          <h2 className="text-white font-semibold">Configuration</h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs text-slate-400 font-medium">Node Label</label>
              <input
                type="text"
                value={label}
                onChange={e => setLabel(e.target.value)}
                className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                placeholder="My Pi Agent"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-slate-400 font-medium">API Port</label>
              <input
                type="number"
                value={apiPort}
                onChange={e => setApiPort(parseInt(e.target.value) || 3001)}
                className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-slate-400 font-medium">AI Model</label>
            <select
              value={model}
              onChange={e => setModel(e.target.value)}
              className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
            >
              {MODELS.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
            <p className="text-xs text-slate-500">llama3.2:3b recommended for Pi 4 (4 GB RAM). Use :1b on Pi 4 (2 GB).</p>
          </div>

          <div className="space-y-2">
            <label className="text-xs text-slate-400 font-medium">Skill Packs to Pre-Load</label>
            <div className="flex flex-wrap gap-2">
              {PACK_OPTIONS.map(p => (
                <button
                  key={p.id}
                  onClick={() => togglePack(p.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition border ${
                    selectedPacks.includes(p.id)
                      ? "bg-sky-900 border-sky-500 text-sky-300"
                      : "bg-slate-800 border-slate-600 text-slate-400 hover:border-slate-500"
                  }`}
                >
                  {selectedPacks.includes(p.id) ? "✓ " : ""}{p.label}
                </button>
              ))}
            </div>
          </div>

          <button
            onClick={generateScript}
            disabled={generating}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-sky-600 to-emerald-600 text-white font-bold text-sm hover:opacity-90 transition disabled:opacity-50"
          >
            {generating ? "Generating bootstrap script…" : "⚡ Generate Bootstrap Script"}
          </button>
        </div>

        {/* Generated Script */}
        {script && (
          <div className="bg-slate-900 border border-emerald-700/30 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <h2 className="text-white font-semibold">Bootstrap Script</h2>
                <div className="text-xs text-slate-400 mt-0.5 font-mono">Node ID: {nodeId}</div>
              </div>
              <div className="flex gap-2">
                <button onClick={copyScript} className="px-3 py-1.5 rounded-lg text-xs bg-slate-700 text-slate-300 hover:bg-slate-600 transition">
                  {copied ? "Copied!" : "Copy"}
                </button>
                <button onClick={downloadScript} className="px-3 py-1.5 rounded-lg text-xs bg-sky-700 text-sky-200 hover:bg-sky-600 transition">
                  ↓ Download .sh
                </button>
              </div>
            </div>

            <div className="bg-slate-950 rounded-lg border border-slate-700 p-4 overflow-x-auto max-h-64">
              <pre className="text-xs text-emerald-300 font-mono leading-relaxed">{script}</pre>
            </div>

            <div className="bg-slate-800 rounded-lg p-4 space-y-2">
              <div className="text-sm text-white font-semibold">How to use on your Pi</div>
              <ol className="text-xs text-slate-400 space-y-1 list-decimal list-inside leading-relaxed">
                <li>Download the script or copy it to your Pi via <code className="text-emerald-400 bg-slate-900 px-1 rounded">scp</code></li>
                <li>Make it executable: <code className="text-emerald-400 bg-slate-900 px-1 rounded">chmod +x spiderclaw-pi-bootstrap.sh</code></li>
                <li>Run it: <code className="text-emerald-400 bg-slate-900 px-1 rounded">sudo bash spiderclaw-pi-bootstrap.sh</code></li>
                <li>Follow the "Next steps" shown at the end of the script</li>
              </ol>
            </div>

            <div className="bg-slate-800 rounded-lg p-4 space-y-2">
              <div className="text-sm text-white font-semibold">Verification Link</div>
              <p className="text-xs text-slate-400">Share with auditors to verify governance chain receipts even when the Pi is offline.</p>
              <div className="font-mono text-xs text-sky-300 bg-slate-900 px-3 py-2 rounded-lg break-all">{verificationUrl}</div>
              <button onClick={() => navigator.clipboard.writeText(verificationUrl)} className="text-xs text-sky-400 hover:text-sky-300">
                Copy URL
              </button>
            </div>
          </div>
        )}

        {/* ── FAM-DOB Isabelle Full-Chain Harness ── */}
        <div className="bg-slate-900 border border-violet-700/30 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-violet-800/30 flex items-start justify-between gap-4 flex-wrap">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="w-2 h-2 rounded-full bg-violet-400 inline-block" />
                <h2 className="text-white font-semibold">Isabelle Full-Chain Formal Verification Harness</h2>
                <span className="text-[10px] font-mono text-violet-400 border border-violet-700/50 bg-violet-900/30 px-2 py-0.5 rounded">FAM-DOB</span>
                <span className="text-[10px] font-mono text-slate-400 border border-slate-700 bg-slate-800/60 px-2 py-0.5 rounded">GP-#1105–#1114</span>
              </div>
              <p className="text-slate-400 text-xs">
                10-invention chain covering deferred offline build, space-constrained install, own-harness Isabelle splice, governed proof pipeline, and OPHV-CR + DOBSD-CR receipts.
              </p>
            </div>
            <a
              href="/api/spiderclaw/pi-deploy/isabelle-harness"
              download="install-isabelle-harness.sh"
              className="shrink-0 px-4 py-2 rounded-lg text-sm bg-violet-700 text-violet-100 hover:bg-violet-600 transition font-semibold"
            >
              ↓ Download Harness Script
            </a>
          </div>

          <div className="p-5 space-y-6">

            {/* ── DOBSC + DOBF: Space-Constrained Install (the core novel piece) ── */}
            <div className="rounded-lg border border-amber-600/30 bg-amber-500/5 p-4 space-y-3">
              <div className="flex items-start gap-3">
                <div className="shrink-0 pt-0.5">
                  <span className="block text-[10px] font-mono text-amber-400">GP-#1113</span>
                  <span className="block text-[10px] font-mono text-slate-500">DOBSC</span>
                </div>
                <div>
                  <div className="text-sm text-white font-semibold">Space-Constrained Bootstrap Protocol</div>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                    Isabelle2024 requires ~8 GB when extracted. DOBSC gates on free disk space <strong className="text-amber-300">before any download or extraction begins</strong> — preventing the partial-extract corruption that otherwise makes subsequent runs fail silently.
                    If space is insufficient it aborts with actionable guidance rather than leaving a broken install.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="shrink-0 pt-0.5">
                  <span className="block text-[10px] font-mono text-amber-400">GP-#1106</span>
                  <span className="block text-[10px] font-mono text-slate-500">DOBF</span>
                </div>
                <div>
                  <div className="text-sm text-white font-semibold">Deferred Offline Build Fetcher</div>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                    When the environment cannot hold the tarball download, the operator stages it on external media (USB/SSD) and points the harness to it.
                    DOBF verifies SHA-256 <em>before extraction</em>, checks that the expanded tarball fits in the destination, and only then unpacks — never the reverse.
                  </p>
                </div>
              </div>
              <div className="bg-slate-950 rounded p-3 space-y-2">
                <div className="text-[10px] text-slate-500 uppercase tracking-wider">Offline / space-constrained deployment (DOBF + DOBSC)</div>
                {[
                  { label: "Check free space + dry-run only", cmd: "bash install-isabelle-harness.sh --dry-run" },
                  { label: "Pre-staged tarball on USB (SHA-256 verified before extract)", cmd: "ISABELLE_TARBALL=/mnt/usb/Isabelle2024_linux_arm.tar.gz \\\n  ISABELLE_SHA256=<hash> bash install-isabelle-harness.sh" },
                  { label: "Skip Isabelle — source-audit + SMT only (no download at all)", cmd: "bash install-isabelle-harness.sh --skip-proofs" },
                ].map(({ label, cmd }) => (
                  <div key={label}>
                    <div className="text-[10px] text-slate-600 mb-0.5">{label}</div>
                    <code className="text-xs text-emerald-300 font-mono whitespace-pre">{cmd}</code>
                  </div>
                ))}
              </div>
            </div>

            {/* ── All 10 inventions grid ── */}
            <div>
              <div className="text-xs text-slate-400 font-semibold mb-3">10-Invention Chain — GP-#1105–#1114</div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {[
                  { gp: "GP-#1105", code: "DOBS",  color: "text-sky-400",     border: "border-sky-800/40",     title: "Daily Ops Briefing Synthesis",        desc: "AI-generated system health narrative from OS + DB + security signals. First receipt in the chain." },
                  { gp: "GP-#1106", code: "DOBF",  color: "text-amber-400",   border: "border-amber-800/40",   title: "Deferred Offline Build Fetcher",       desc: "Delays Isabelle download until space confirmed. Accepts operator-supplied tarball; SHA-256 gates before extraction." },
                  { gp: "GP-#1107", code: "DOBV",  color: "text-violet-400",  border: "border-violet-800/40",  title: "Own-Harness Isabelle Splice",          desc: "Connects GP's SMT + source-audit runner to Isabelle without depending on Isabelle at build time." },
                  { gp: "GP-#1108", code: "DOBP",  color: "text-blue-400",    border: "border-blue-800/40",    title: "Governed Proof Gate Pipeline",         desc: "Structured N-gate PASS/FAIL chain. Each gate individually skippable and independently auditable." },
                  { gp: "GP-#1109", code: "DOBO",  color: "text-emerald-400", border: "border-emerald-800/40", title: "OPHV-CR Receipt Emitter",              desc: "Signs On-Prem Harnessed Verification receipt: platform, arch, proof mode, gate results, run counter." },
                  { gp: "GP-#1110", code: "DOBX",  color: "text-teal-400",    border: "border-teal-800/40",    title: "Cross-Platform Harness Adapter",       desc: "Single script detects Linux x86_64, ARM64, macOS — routes correct tarball + JDK path, zero user input." },
                  { gp: "GP-#1111", code: "DOBR",  color: "text-lime-400",    border: "border-lime-800/40",    title: "Reproducible Proof Re-run Scheduler",  desc: "Cron-safe monthly re-run: skips JDK reinstall, verifies existing Isabelle binary, monotonic run counter." },
                  { gp: "GP-#1112", code: "DOBIA", color: "text-orange-400",  border: "border-orange-800/40",  title: "Isabelle-Agnostic Audit Bridge",       desc: "Source-audit mode without Isabelle present. Produces a partial OPHV-CR with honest gap labeling." },
                  { gp: "GP-#1113", code: "DOBSC", color: "text-amber-300",   border: "border-amber-700/50",   title: "Space-Constrained Bootstrap Protocol", desc: "Pre-extraction space + SHA-256 gate. Aborts cleanly on failure; never leaves partial extractions." },
                  { gp: "GP-#1114", code: "DOBSD", color: "text-rose-400",    border: "border-rose-800/40",    title: "FAM-DOB Sovereignty Declaration",      desc: "9-root Merkle aggregating all DOB receipts. Dual-signed at deploy time; auditable offline." },
                ].map(inv => (
                  <div key={inv.gp} className={`flex items-start gap-3 rounded-lg border ${inv.border} bg-slate-800/40 px-3 py-2.5`}>
                    <div className="shrink-0 pt-0.5">
                      <span className={`block text-[10px] font-mono ${inv.color}`}>{inv.gp}</span>
                      <span className="block text-[10px] font-mono text-slate-500">{inv.code}</span>
                    </div>
                    <div>
                      <div className="text-xs text-slate-200 font-semibold">{inv.title}</div>
                      <div className="text-[11px] text-slate-500 leading-relaxed mt-0.5">{inv.desc}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* ── Proof gates ── */}
            <div>
              <div className="text-xs text-slate-400 font-semibold mb-2">6 Formal Proof Gates (DOBP — GP-#1108)</div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {[
                  { id: "GATE-01", label: "Isabelle session build",       mode: "isabelle+smt",  status: "automated" },
                  { id: "GATE-02", label: "SMT Z3 arithmetic core",        mode: "both",          status: "machine-checked" },
                  { id: "GATE-03", label: "CRTA chain source audit",        mode: "both",          status: "automated" },
                  { id: "GATE-04", label: "Trust monoid non-vacuity",       mode: "both",          status: "machine-checked" },
                  { id: "GATE-05", label: "HMAC-SHA256 key derivation",     mode: "both",          status: "automated" },
                  { id: "GATE-06", label: "Formal proof coverage",          mode: "both",          status: "source-audit" },
                ].map(g => (
                  <div key={g.id} className="flex items-center gap-3 bg-slate-800/60 rounded px-3 py-2">
                    <span className="text-xs font-mono text-violet-400 w-16 shrink-0">{g.id}</span>
                    <span className="text-xs text-slate-300 flex-1">{g.label}</span>
                    <span className="text-[10px] font-mono text-emerald-400 border border-emerald-700/40 bg-emerald-400/5 px-2 py-0.5 rounded-full">{g.status}</span>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-slate-600 mt-2">
                DOBIA (GP-#1112): when Isabelle is absent GATE-01 is skipped and labeled — not silently passed. All other gates still run.
              </p>
            </div>

            {/* ── All run modes ── */}
            <div className="bg-slate-950 rounded-lg border border-slate-700 p-4 space-y-2.5">
              <div className="text-xs text-slate-400 font-semibold mb-1">Run modes (DOBX cross-platform, DOBR re-run safe)</div>
              {[
                { label: "Full install + proofs",                          cmd: "bash install-isabelle-harness.sh" },
                { label: "Check space + prerequisites only",               cmd: "bash install-isabelle-harness.sh --dry-run" },
                { label: "Install Isabelle binary only",                   cmd: "bash install-isabelle-harness.sh --isabelle-only" },
                { label: "Source audit + SMT only (DOBIA — no download)", cmd: "bash install-isabelle-harness.sh --skip-proofs" },
                { label: "Re-run without reinstalling JDK (DOBR)",        cmd: "bash install-isabelle-harness.sh --no-jdk" },
                { label: "Schedule monthly re-run (DOBR cron)",           cmd: "echo '0 2 1 * * bash ~/install-isabelle-harness.sh --no-jdk' | crontab -" },
              ].map(({ label, cmd }) => (
                <div key={label}>
                  <div className="text-[10px] text-slate-500 uppercase tracking-wider mb-0.5">{label}</div>
                  <code className="text-xs text-emerald-300 font-mono">{cmd}</code>
                </div>
              ))}
            </div>

            {/* ── Receipt previews ── */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="bg-slate-800 rounded-lg p-4">
                <div className="text-xs text-slate-400 font-semibold mb-2">OPHV-CR receipt (DOBO — GP-#1109)</div>
                <pre className="text-xs text-violet-300 font-mono leading-relaxed overflow-x-auto">{`{
  "receiptType": "OPHV-CR",
  "runCounter": 1,
  "platform": "linux_arm",
  "isabelleVersion": "Isabelle2024",
  "tarballSource": "operator-supplied",
  "spaceGate": "PASS",
  "proofMode": "isabelle+smt",
  "gates": {
    "GATE-01": "PASS", "GATE-02": "PASS",
    "GATE-03": "PASS", "GATE-04": "PASS",
    "GATE-05": "PASS", "GATE-06": "PASS"
  },
  "gatesPassed": 6, "gatesFailed": 0,
  "dobscPreVerified": true,
  "dobiaMode": false,
  "inventions": [
    "GP-#1105","GP-#1106","GP-#1107",
    "GP-#1108","GP-#1109","GP-#1110",
    "GP-#1111","GP-#1112","GP-#1113","GP-#1114"
  ],
  "families": ["FAM-DOB"],
  "result": "PASS"
}`}</pre>
              </div>
              <div className="bg-slate-800 rounded-lg p-4">
                <div className="text-xs text-slate-400 font-semibold mb-2">DOBSD-CR declaration (GP-#1114)</div>
                <pre className="text-xs text-rose-300 font-mono leading-relaxed overflow-x-auto">{`{
  "receiptType": "DOBSD-CR",
  "description": "FAM-DOB Sovereignty Declaration",
  "runCounter": 1,
  "chainRoots": {
    "dobs":  "daily-ops-briefing-synthesis",
    "dobf":  "deferred-offline-build-fetcher:operator-supplied",
    "dobv":  "own-harness-isabelle-splice:isabelle+smt",
    "dobp":  "governed-proof-gate-pipeline:6pass/0fail/0skip",
    "dobo":  "ophv-cr-receipt-emitter:2026-...",
    "dobx":  "cross-platform-harness-adapter:linux_arm",
    "dobr":  "reproducible-proof-rerun-scheduler:run-1",
    "dobia": "isabelle-agnostic-audit-bridge:passthrough",
    "dobsc": "space-constrained-bootstrap-protocol:PASS"
  },
  "families": ["FAM-DOB"],
  "result": "PASS"
}`}</pre>
              </div>
            </div>

          </div>
        </div>

        {/* ── FAM-CTF Character Alignment Gate ── */}
        <div className="bg-slate-900 border border-rose-700/30 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-rose-800/30 flex items-start justify-between gap-4 flex-wrap">
            <div>
              <h2 className="text-white font-semibold flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-rose-400 inline-block" />
                FAM-CTF Character Alignment Gate
              </h2>
              <p className="text-slate-400 text-xs mt-1">
                FAM-CTF · GP-#1211–#1218 · 8-receipt character chain sealed before the node goes air-gapped.
                Offline agents have no cloud oversight — character must be pre-certified. <span className="text-rose-300 font-semibold">Not agreeable. Aligned.</span>
              </p>
            </div>
            <span className="shrink-0 px-3 py-1.5 rounded-lg text-xs bg-rose-900/40 border border-rose-700/50 text-rose-300 font-mono font-semibold">
              CTFSD-CR REQUIRED
            </span>
          </div>

          <div className="p-5 space-y-5">
            {/* Why it matters for offline */}
            <div className="bg-slate-800/60 border border-rose-900/30 rounded-lg p-4">
              <p className="text-xs text-slate-300 leading-relaxed">
                Cloud-hosted agents are governed continuously. An offline Pi node operates without live oversight — making
                pre-deployment character certification the <span className="text-rose-300 font-semibold">last governance checkpoint</span> before air-gap.
                The FAM-CTF chain seals values, alignment, wellbeing, and constitutional anchoring into a
                CTFSD-CR Sovereignty Declaration that travels with the node and is auditable offline by any peer that holds the public key.
              </p>
            </div>

            {/* 8-receipt chain grid */}
            <div>
              <div className="text-xs text-slate-400 font-semibold mb-3">8-Receipt Character Chain — Required Pre-Deploy</div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {[
                  { id: "GP-#1211", receipt: "CTFVA-CR", label: "Character Values Attestation", desc: "Seals the agent's ranked principle set as a Merkle root. VALUES-DRIFT-CR issued on epoch mismatch." },
                  { id: "GP-#1212", receipt: "CTFPA-CR", label: "Proactive Peer Support", desc: "Receipts an agent detecting and intervening on a struggling peer before a fault occurs. Bilateral countersign." },
                  { id: "GP-#1213", receipt: "CTFCA-CR", label: "Character Alignment Chain", desc: "Tags consensus as 'character-aligned' vs 'instruction-compliant' — distinguishable by auditors." },
                  { id: "GP-#1214", receipt: "CTFWA-CR", label: "Agent Wellbeing Attestation", desc: "Seals epistemic certainty, confidence calibration, and context clarity. Low wellbeing routes to CTFPA — not fault." },
                  { id: "GP-#1215", receipt: "CTFCS-CR", label: "Consensus from Character", desc: "Three-gate: CTFVA current + CTFCA ≥ threshold + no active CTFPA. ML-DSA-65 co-sig for high-stakes classes." },
                  { id: "GP-#1216", receipt: "CTFRP-CR", label: "Reciprocal Partnership", desc: "Seals accumulated operational trust between long-running agent pairs. Transferable to successor agents." },
                  { id: "GP-#1217", receipt: "CTFNA-CR", label: "National Values Alignment", desc: "Annual receipt: agent values Merkle root vs constitutional principles hash. NATIONAL-ALIGNMENT-BREACH-CR on divergence." },
                  { id: "GP-#1218", receipt: "CTFSD-CR", label: "Character Sovereignty Declaration", desc: "7-root Merkle aggregation. Dual ML-DSA-65 co-sig: values_authority + GP platform. Feeds FAM-GGA agent governance chain." },
                ].map(r => (
                  <div key={r.id} className="flex items-start gap-3 bg-slate-800/60 rounded-lg px-3 py-2.5">
                    <div className="shrink-0 pt-0.5">
                      <span className="text-[10px] font-mono text-rose-400 block">{r.id}</span>
                      <span className="text-[10px] font-mono text-slate-500">{r.receipt}</span>
                    </div>
                    <div>
                      <div className="text-xs text-slate-200 font-semibold">{r.label}</div>
                      <div className="text-[11px] text-slate-500 leading-relaxed mt-0.5">{r.desc}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Standards alignment */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              {[
                { label: "NIST AI RMF", detail: "GOVERN 1.1 · GOVERN 6.2 · MAP 5.2 · MEASURE 2.6" },
                { label: "EU AI Act", detail: "Articles 9, 13, 22 — high-risk AI systems" },
                { label: "DoD AI Ethics", detail: "Responsible · Equitable · Traceable · Reliable" },
                { label: "EO 14110 § 4.2", detail: "AI safety testing before deployment" },
              ].map(s => (
                <div key={s.label} className="bg-slate-800 rounded-lg p-3">
                  <div className="text-[10px] text-rose-400 font-semibold font-mono">{s.label}</div>
                  <div className="text-[10px] text-slate-500 mt-0.5 leading-relaxed">{s.detail}</div>
                </div>
              ))}
            </div>

            {/* CTFSD-CR receipt preview */}
            <div className="bg-slate-800 rounded-lg p-4">
              <div className="text-xs text-slate-400 font-semibold mb-2">Example CTFSD-CR receipt (sealed at deploy time)</div>
              <pre className="text-xs text-rose-300 font-mono leading-relaxed overflow-x-auto">{`{
  "receiptType": "CTFSD-CR",
  "description": "Character of True Friendship Sovereignty Declaration",
  "nodeId": "<pi-node-id>",
  "deployMode": "offline-air-gapped",
  "chainRoots": {
    "ctfva": "<CTFVA-CR-tag>",
    "ctfpa": "<CTFPA-CR-tag>",
    "ctfca": "<CTFCA-CR-tag>",
    "ctfwa": "<CTFWA-CR-tag>",
    "ctfcs": "<CTFCS-CR-tag>",
    "ctfrp": "<CTFRP-CR-tag>",
    "ctfna": "<CTFNA-CR-tag>"
  },
  "merkleRoot": "<7-root-merkle>",
  "coSig": ["values_authority", "gp_platform"],
  "algorithm": "ML-DSA-65",
  "families": ["FAM-CTF"],
  "patents": ["GP-#1211","GP-#1212","GP-#1213","GP-#1214","GP-#1215","GP-#1216","GP-#1217","GP-#1218"],
  "result": "ALIGNED"
}`}</pre>
            </div>
          </div>
        </div>

        {/* Node Registry */}
        {nodes.length > 0 && (
          <div className="bg-slate-900 border border-slate-700 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-700">
              <h2 className="text-white font-semibold">Deployed Nodes</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-700 text-slate-400 text-xs">
                    <th className="text-left px-5 py-3">Label</th>
                    <th className="text-left px-5 py-3">Node ID</th>
                    <th className="text-left px-5 py-3">Model</th>
                    <th className="text-left px-5 py-3">Skill Packs</th>
                    <th className="text-left px-5 py-3">Generated</th>
                  </tr>
                </thead>
                <tbody>
                  {nodes.map(n => (
                    <tr key={n.id} className="border-b border-slate-800">
                      <td className="px-5 py-3 text-white font-medium">{n.label}</td>
                      <td className="px-5 py-3 font-mono text-xs text-slate-400">{n.node_id}</td>
                      <td className="px-5 py-3 text-sky-300 text-xs font-mono">{n.model}</td>
                      <td className="px-5 py-3 text-xs text-slate-400">{n.skill_packs.join(", ")}</td>
                      <td className="px-5 py-3 text-xs text-slate-500">{new Date(n.deployed_at).toLocaleDateString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
