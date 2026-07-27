import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";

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
      <div className="max-w-5xl mx-auto space-y-6">

        {/* Header */}
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-bold text-white">Pi Deployment Package</h1>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full border border-emerald-700/50 text-emerald-400 bg-emerald-400/5 tracking-wider">AI GOVERNANCE THROUGH ALIGNMENT</span>
          </div>
          <p className="text-slate-400 text-sm mt-1">
            Deploy a governed offline agent on a Raspberry Pi — pre-certified with FAM-CTF character alignment receipts before the node goes air-gapped. Not agreeable. Aligned.
          </p>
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
