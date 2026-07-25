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
    <div className="min-h-screen bg-[#0D1117] text-white p-6">
      <div className="max-w-5xl mx-auto space-y-6">

        {/* Header */}
        <div>
          <h1 className="text-2xl font-bold text-white">Pi Deployment Package</h1>
          <p className="text-slate-400 text-sm mt-1">
            Generate a complete bootstrap script to deploy SpiderClaw as a governed offline agent on a Raspberry Pi.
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
