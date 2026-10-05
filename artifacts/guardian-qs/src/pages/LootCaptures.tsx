/**
 * LootCaptures.tsx — Field Capture Auditor View
 * Guardian Posse™ · /loot
 *
 * Displays HaK5 / OMG Cable / Bash Bunny loot artifacts
 * ingested by Pi2 field nodes via /api/loot/ingest.
 * Each artifact is AI-mapped to CMMC L2 + NIST SP 800-171 controls.
 * Includes a live Compliance Auditor Assistant (AI Q&A).
 */

import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Usb, ShieldCheck, AlertTriangle, ChevronRight,
  Clock, Server, FileText, RefreshCw, MessageSquare,
  Send, CheckCircle2, X, Tag, Activity, Cpu,
} from "lucide-react";
import { useAuth } from "@/lib/authContext";
import { getApiBase, apiHeaders } from "@/lib/api";
import { AI_SLOW_MODEL_NOTICE, useAiLoadingMessage } from "@/lib/aiConfig";

const API = getApiBase();

interface LootArtifact {
  id: string;
  timestamp: string;
  device: string;
  fileCount: number;
  nodeId: string;
  summary: string;
  complianceFlags: string[];
  cmmc: string[];
  nist: string[];
  crtaTag: string;
  createdAt: string;
}

const FLAG_COLORS: Record<string, string> = {
  "credential-exposure":         "bg-red-900/40 text-red-300 border-red-700/40",
  "network-map":                 "bg-orange-900/40 text-orange-300 border-orange-700/40",
  "unauthorized-access-attempt": "bg-red-900/40 text-red-300 border-red-700/40",
  "pii-risk":                    "bg-yellow-900/40 text-yellow-300 border-yellow-700/40",
  "configuration-data":          "bg-blue-900/40 text-blue-300 border-blue-700/40",
  "manual-review-required":      "bg-slate-800/60 text-slate-400 border-slate-600/40",
};

function FlagBadge({ flag }: { flag: string }) {
  const cls = FLAG_COLORS[flag] ?? "bg-slate-800/60 text-slate-400 border-slate-600/40";
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono border ${cls}`}>
      {flag}
    </span>
  );
}

function ControlChip({ label, color }: { label: string; color: string }) {
  return (
    <span
      className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono border"
      style={{ background: `${color}12`, color, borderColor: `${color}30` }}
    >
      {label}
    </span>
  );
}

function ArtifactCard({ a, onSelect, selected }: { a: LootArtifact; onSelect: () => void; selected: boolean }) {
  const ts = new Date(a.createdAt).toLocaleString();
  const riskLevel = a.complianceFlags.some(f => ["credential-exposure","unauthorized-access-attempt"].includes(f))
    ? "high" : a.complianceFlags.includes("pii-risk") ? "medium" : "low";
  const riskColor = { high: "#EF4444", medium: "#F59E0B", low: "#10B981" }[riskLevel];

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      onClick={onSelect}
      className={`rounded-xl border p-4 cursor-pointer transition-all ${
        selected
          ? "border-cyan-500/50 bg-cyan-950/10"
          : "border-slate-700/50 bg-slate-900/30 hover:border-slate-600/60"
      }`}
    >
      <div className="flex items-start gap-3">
        {/* Icon */}
        <div className="w-9 h-9 rounded-lg flex-shrink-0 flex items-center justify-center"
          style={{ background: `${riskColor}12`, border: `1px solid ${riskColor}30` }}>
          <Usb className="w-4 h-4" style={{ color: riskColor }} />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <span className="text-slate-100 font-bold text-sm truncate">{a.device}</span>
            <span className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-slate-800/60 border border-slate-700/40 text-slate-400">
              {a.nodeId}
            </span>
            <span className="ml-auto text-[10px] font-mono text-slate-500 whitespace-nowrap">{ts}</span>
          </div>

          <p className="text-slate-400 text-xs leading-relaxed mb-2">{a.summary}</p>

          <div className="flex flex-wrap gap-1 mb-2">
            {a.complianceFlags.map(f => <FlagBadge key={f} flag={f} />)}
          </div>

          <div className="flex flex-wrap gap-1">
            {a.cmmc.map(c => <ControlChip key={c} label={`CMMC ${c}`} color="#3B82F6" />)}
            {a.nist.map(n => <ControlChip key={n} label={`NIST ${n}`} color="#10B981" />)}
          </div>
        </div>

        <div className="flex-shrink-0 flex flex-col items-end gap-1">
          <span className="text-[10px] font-mono px-2 py-0.5 rounded"
            style={{ background: `${riskColor}12`, color: riskColor, border: `1px solid ${riskColor}25` }}>
            {riskLevel.toUpperCase()} RISK
          </span>
          <span className="text-[9px] font-mono text-slate-600">{a.fileCount} files</span>
        </div>
      </div>

      {selected && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          className="mt-3 pt-3 border-t border-slate-700/40"
        >
          <div className="font-mono text-[10px] text-slate-500 space-y-1">
            <div><span className="text-slate-600">ID:   </span>{a.id}</div>
            <div><span className="text-slate-600">CRTA: </span><span className="text-cyan-600">{a.crtaTag}</span></div>
            <div><span className="text-slate-600">Cap:  </span>{a.timestamp}</div>
          </div>
        </motion.div>
      )}
    </motion.div>
  );
}

interface ChatMessage { role: "user" | "assistant"; text: string }

function AuditorChat({ artifacts }: { artifacts: LootArtifact[] }) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      text: `I'm your Compliance Auditor Assistant. I have visibility into ${artifacts.length} field capture${artifacts.length !== 1 ? "s" : ""} from this session. Ask me anything about compliance posture, CMMC controls, or specific captures.`,
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const { loadingMessage } = useAiLoadingMessage(`${API}/api`, {
    fast: "Reviewing captures…",
    slow: `Reviewing captures… ${AI_SLOW_MODEL_NOTICE}`,
  });
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const send = async () => {
    const q = input.trim();
    if (!q || loading) return;
    setInput("");
    setMessages(m => [...m, { role: "user", text: q }]);
    setLoading(true);

    // Build context from artifacts
    const context = artifacts.slice(0, 10).map(a =>
      `[${a.device}] ${a.summary} | flags: ${a.complianceFlags.join(",")} | cmmc: ${a.cmmc.join(",")}`
    ).join("\n");

    try {
      const r = await fetch(`${API}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...apiHeaders() },
        body: JSON.stringify({
          messages: [
            {
              role: "system",
              content: `You are a CMMC Level 2 compliance auditor reviewing field penetration test captures from Guardian Posse Pi2 nodes.
You have access to the following loot capture summaries:
${context}

Answer questions concisely. Reference specific CMMC controls (e.g. "AC.L1-3.1.1") and NIST 800-171 sections when relevant.
Keep responses under 150 words. Be direct and technically precise.`,
            },
            { role: "user", content: q },
          ],
        }),
      });
      const data = await r.json();
      const reply = data?.reply ?? data?.message ?? data?.content ?? "Unable to get response.";
      setMessages(m => [...m, { role: "assistant", text: reply }]);
    } catch {
      setMessages(m => [...m, { role: "assistant", text: "AI assistant unavailable — check API server status." }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-xl border border-purple-700/40 bg-purple-950/5 flex flex-col" style={{ height: 400 }}>
      <div className="px-4 py-3 border-b border-purple-700/30 flex items-center gap-2 shrink-0">
        <MessageSquare className="w-4 h-4 text-purple-400" />
        <span className="text-purple-300 font-bold text-sm">Compliance Auditor Assistant</span>
        <span className="ml-auto px-2 py-0.5 rounded text-[9px] font-mono bg-purple-900/40 border border-purple-700/40 text-purple-400">
          AI · {artifacts.length} captures in context
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-0">
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[85%] px-3 py-2 rounded-xl text-sm leading-relaxed ${
                m.role === "user"
                  ? "bg-purple-900/40 border border-purple-700/40 text-purple-100"
                  : "bg-slate-800/50 border border-slate-700/40 text-slate-300"
              }`}
            >
              {m.text}
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex justify-start">
            <div className="px-3 py-2 rounded-xl bg-slate-800/50 border border-slate-700/40">
              <div className="flex gap-1">
                {[0,1,2].map(i => (
                  <motion.div key={i} className="w-1.5 h-1.5 rounded-full bg-slate-500"
                    animate={{ opacity: [0.3, 1, 0.3] }}
                    transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.2 }} />
                ))}
              </div>
              <p role="status" className="mt-2 text-xs text-slate-400">{loadingMessage}</p>
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <div className="p-3 border-t border-purple-700/30 flex gap-2 shrink-0">
        <input
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => e.key === "Enter" && !e.shiftKey && send()}
          placeholder="Ask about CMMC controls, risk posture, specific captures…"
          className="flex-1 bg-slate-900/60 border border-slate-700/50 rounded-lg px-3 py-2 text-sm text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-purple-500/60"
        />
        <button
          onClick={send}
          disabled={loading || !input.trim()}
          className="px-3 py-2 rounded-lg bg-purple-700/40 border border-purple-600/50 text-purple-300 hover:bg-purple-700/60 disabled:opacity-40 transition-all"
        >
          <Send className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

export default function LootCaptures() {
  const [artifacts, setArtifacts] = useState<LootArtifact[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "high" | "medium" | "low">("all");

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const r = await fetch(`${API}/api/loot/list`, { headers: apiHeaders() });
      if (!r.ok) throw new Error(`${r.status}`);
      const d = await r.json();
      setArtifacts(d.artifacts ?? []);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const getRisk = (a: LootArtifact) =>
    a.complianceFlags.some(f => ["credential-exposure","unauthorized-access-attempt"].includes(f)) ? "high"
    : a.complianceFlags.includes("pii-risk") ? "medium" : "low";

  const visible = filter === "all" ? artifacts : artifacts.filter(a => getRisk(a) === filter);

  const highCount   = artifacts.filter(a => getRisk(a) === "high").length;
  const mediumCount = artifacts.filter(a => getRisk(a) === "medium").length;
  const lowCount    = artifacts.filter(a => getRisk(a) === "low").length;
  const cmmcHits    = [...new Set(artifacts.flatMap(a => a.cmmc))];

  return (
    <div className="min-h-screen bg-[#070d1a] text-slate-100 p-4 md:p-8">
      {/* Header */}
      <div className="max-w-6xl mx-auto mb-8">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center"
            style={{ background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.3)" }}>
            <Usb className="w-5 h-5 text-red-400" />
          </div>
          <div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-slate-500">Guardian Posse™ · Pi2 Field Operations</div>
            <h1 className="text-xl font-bold text-white leading-tight">Field Capture Auditor</h1>
          </div>
          <button
            onClick={load}
            disabled={loading}
            className="ml-auto p-2 rounded-lg border border-slate-700/50 text-slate-400 hover:text-slate-200 hover:border-slate-600/60 transition-all disabled:opacity-40"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
        <p className="text-slate-500 text-sm ml-13">
          HaK5 · OMG Cable · Bash Bunny captures — AI-mapped to CMMC L2 controls in real time
        </p>
      </div>

      {/* Stats row */}
      <div className="max-w-6xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        {[
          { label: "Total Captures", value: artifacts.length, color: "#64748b", icon: Usb },
          { label: "High Risk",      value: highCount,        color: "#EF4444", icon: AlertTriangle },
          { label: "Medium Risk",    value: mediumCount,      color: "#F59E0B", icon: ShieldCheck },
          { label: "CMMC Controls Touched", value: cmmcHits.length, color: "#3B82F6", icon: FileText },
        ].map(({ label, value, color, icon: Icon }) => (
          <div key={label} className="rounded-xl border border-slate-700/40 bg-slate-900/30 p-4">
            <div className="flex items-center gap-2 mb-1">
              <Icon className="w-4 h-4" style={{ color }} />
              <span className="text-xs text-slate-500">{label}</span>
            </div>
            <div className="text-2xl font-bold" style={{ color }}>{value}</div>
          </div>
        ))}
      </div>

      <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Left: capture list */}
        <div className="lg:col-span-3 space-y-4">
          {/* Filter bar */}
          <div className="flex gap-2">
            {(["all","high","medium","low"] as const).map(f => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono border capitalize transition-all ${
                  filter === f
                    ? "bg-slate-700/60 border-slate-500/60 text-slate-200"
                    : "border-slate-700/40 text-slate-500 hover:border-slate-600/60 hover:text-slate-400"
                }`}
              >
                {f === "all" ? `all (${artifacts.length})` : f === "high" ? `high (${highCount})` : f === "medium" ? `medium (${mediumCount})` : `low (${lowCount})`}
              </button>
            ))}
          </div>

          {loading && (
            <div className="flex items-center justify-center py-16 text-slate-500">
              <Activity className="w-5 h-5 animate-pulse mr-2" />
              Loading captures…
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-700/40 bg-red-950/10 p-4 text-red-400 text-sm">
              {error} — API server may be starting up
            </div>
          )}

          {!loading && !error && visible.length === 0 && (
            <div className="rounded-xl border border-dashed border-slate-700/40 p-12 text-center text-slate-600">
              <Usb className="w-10 h-10 mx-auto mb-3 opacity-30" />
              <p className="font-medium text-slate-500 mb-1">No captures yet</p>
              <p className="text-sm text-slate-600">
                Plug a HaK5 device into Pi2 to trigger auto-sync,<br />
                or POST to <code className="bg-slate-800 px-1 rounded">/api/loot/ingest</code>
              </p>
            </div>
          )}

          <div className="space-y-3">
            {visible.map(a => (
              <ArtifactCard
                key={a.id}
                a={a}
                selected={selectedId === a.id}
                onSelect={() => setSelectedId(prev => prev === a.id ? null : a.id)}
              />
            ))}
          </div>
        </div>

        {/* Right: Auditor chat + CMMC summary */}
        <div className="lg:col-span-2 space-y-5">
          <AuditorChat artifacts={artifacts} />

          {/* CMMC control summary */}
          {cmmcHits.length > 0 && (
            <div className="rounded-xl border border-blue-700/40 bg-blue-950/5 p-4">
              <div className="flex items-center gap-2 mb-3">
                <ShieldCheck className="w-4 h-4 text-blue-400" />
                <span className="text-blue-300 font-bold text-sm">CMMC Controls Touched</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {cmmcHits.map(c => (
                  <span key={c} className="px-2 py-0.5 rounded text-[10px] font-mono bg-blue-900/30 border border-blue-700/40 text-blue-300">
                    {c}
                  </span>
                ))}
              </div>
              <p className="text-[10px] font-mono text-blue-800 mt-2">
                auto-mapped by AI from capture content · verify with assessor
              </p>
            </div>
          )}

          {/* How it works */}
          <div className="rounded-xl border border-slate-700/40 bg-slate-900/20 p-4">
            <div className="text-xs font-bold text-slate-400 mb-3 flex items-center gap-2">
              <Cpu className="w-3.5 h-3.5" /> How it works
            </div>
            <ol className="space-y-1.5 text-xs text-slate-500">
              <li className="flex gap-2"><span className="text-slate-600 font-mono">①</span> HaK5/OMG Cable plugs into Pi2</li>
              <li className="flex gap-2"><span className="text-slate-600 font-mono">②</span> udev fires <code className="bg-slate-800 px-1 rounded">loot-sync.sh</code> automatically</li>
              <li className="flex gap-2"><span className="text-slate-600 font-mono">③</span> /loot folder synced, summary POSTed here</li>
              <li className="flex gap-2"><span className="text-slate-600 font-mono">④</span> AI maps to CMMC L2 / NIST 800-171</li>
              <li className="flex gap-2"><span className="text-slate-600 font-mono">⑤</span> CRTA receipt issued · chain sealed</li>
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}
