/**
 * FAM-LAP — Local Agent Protocol
 * GP-#2310–#2319 · GP-NP-140
 *
 * Protocol reference page — shows the versioned spec, the complete six-step
 * curl walkthrough, registered agents, and compliance receipts.
 * Any process that follows the walkthrough is LAP-certified by the end.
 */
import { useState, useEffect, useCallback } from "react";
import { apiHeaders, getApiBase } from "@/lib/api";
import { isOfflineHub } from "@/lib/hubUrl";
import SiteMeta from "@/components/SiteMeta";

// ─── types ────────────────────────────────────────────────────────────────────
interface LapAgent {
  agent_id: string;
  agent_name: string;
  capabilities: string[] | string;
  host: string | null;
  lap_version: string;
  status: string;
  registered_at: string;
  last_seen_at: string;
}

interface LapSession {
  id: number;
  agent_id: string;
  agent_name: string;
  status: string;
  started_at: string;
  last_heartbeat: string;
  ended_at: string | null;
  events_emitted: number;
  intents_submitted: number;
  intents_approved: number;
}

interface LapReceipt {
  id: number;
  agent_id: string;
  agent_name: string;
  session_id: number;
  session_duration_sec: number;
  events_emitted: number;
  intents_approved: number;
  intents_denied: number;
  crta_tag: string;
  sealed_at: string;
}

// ─── helpers ─────────────────────────────────────────────────────────────────
function timeAgo(iso: string) {
  if (!iso) return "—";
  const d = Date.now() - new Date(iso).getTime();
  if (d < 5_000)     return "just now";
  if (d < 60_000)    return `${Math.floor(d / 1_000)}s ago`;
  if (d < 3_600_000) return `${Math.floor(d / 60_000)}m ago`;
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function shortTag(t?: string) {
  if (!t) return "—";
  return t.slice(0, 12) + "…";
}

function caps(c: string[] | string | null | undefined): string[] {
  if (!c) return [];
  if (Array.isArray(c)) return c;
  try { return JSON.parse(c); } catch { return [String(c)]; }
}

// ─── CopyBlock ────────────────────────────────────────────────────────────────
function CopyBlock({ code, label }: { code: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="rounded-xl border border-[#2a2a3a] overflow-hidden">
      <div className="flex items-center justify-between px-3 py-2 bg-[#0a0d10] border-b border-[#2a2a3a]">
        <span className="text-[9px] font-mono text-slate-600 tracking-widest uppercase">{label}</span>
        <button
          onClick={() => {
            navigator.clipboard.writeText(code);
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
          }}
          className={`text-[9px] font-mono font-bold tracking-wider transition-colors ${copied ? "text-emerald-400" : "text-slate-600 hover:text-slate-400"}`}
        >
          {copied ? "✓ Copied" : "Copy"}
        </button>
      </div>
      <pre className="px-4 py-3 text-[11px] font-mono text-slate-400 bg-[#060809] overflow-x-auto whitespace-pre leading-relaxed">
        {code}
      </pre>
    </div>
  );
}

// ─── StepBadge ───────────────────────────────────────────────────────────────
function StepBadge({ n, active }: { n: number; active: boolean }) {
  return (
    <div className={`flex-shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-mono font-bold border ${
      active
        ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-400"
        : "bg-[#0f1316] border-[#2a2a3a] text-slate-700"
    }`}>
      {n}
    </div>
  );
}

// ─── page ─────────────────────────────────────────────────────────────────────
export default function LocalAgentProtocol() {
  const [tab, setTab] = useState<"walkthrough" | "spec" | "agents" | "sessions" | "receipts">("walkthrough");
  const [agents, setAgents]     = useState<LapAgent[]>([]);
  const [sessions, setSessions] = useState<LapSession[]>([]);
  const [receipts, setReceipts] = useState<LapReceipt[]>([]);
  const [spec, setSpec]         = useState<Record<string, unknown> | null>(null);
  const [activeStep, setActiveStep] = useState(1);
  const base = getApiBase();
  const localHub = isOfflineHub();
  const apiOrigin = localHub && typeof window !== "undefined"
    ? `http://${window.location.hostname}:8080`
    : base;

  // Derive display URL for curl examples (without trailing slash, without /api/)
  const origin = typeof window !== "undefined" ? window.location.origin : "https://your-hub";
  const apiRoot = localHub && typeof window !== "undefined"
    ? `http://${window.location.hostname}:8080`
    : `${origin}${base.includes("/api-server") ? "/api-server" : ""}`;

  const load = useCallback(async () => {
    try {
      const [aRes, sRes, rRes, specRes] = await Promise.all([
        fetch(`${apiOrigin}/api/lap/agents`, { credentials: "include", headers: apiHeaders() }),
        fetch(`${apiOrigin}/api/lap/sessions`, { credentials: "include", headers: apiHeaders() }),
        fetch(`${apiOrigin}/api/lap/receipts`, { credentials: "include", headers: apiHeaders() }),
        fetch(`${apiOrigin}/api/lap/spec`, { credentials: "include", headers: apiHeaders() }),
      ]);
      if (aRes.ok)   { const d = await aRes.json();   setAgents(d.agents ?? []); }
      if (sRes.ok)   { const d = await sRes.json();   setSessions(d.sessions ?? []); }
      if (rRes.ok)   { const d = await rRes.json();   setReceipts(d.receipts ?? []); }
      if (specRes.ok){ setSpec(await specRes.json()); }
    } catch { /* skip */ }
  }, [apiOrigin]);

  useEffect(() => { load(); const i = setInterval(load, 8_000); return () => clearInterval(i); }, [load]);
  useEffect(() => { if (tab === "agents" || tab === "sessions" || tab === "receipts") load(); }, [tab, load]);

  const activeAgents = agents.filter(a => a.status === "active").length;
  const activeSessions = sessions.filter(s => s.status === "active").length;

  // ── Curl walkthrough commands ──────────────────────────────────────────────
  const curlStep1 = `# LAPB · Step 1 — Register your agent
curl -s -X POST ${apiRoot}/api/lap/register \\
  -H "Content-Type: application/json" \\
  -H "LAP-Version: 1.0.0" \\
  -d '{
    "agentName": "my-scanner",
    "capabilities": ["scan","monitor"],
    "host": "192.168.1.100"
  }'

# Returns:
# {
#   "agentId":     "lap-a3f9c2b8...",
#   "sessionToken": "tok_xyz...",
#   "chainAnchor":  "e7f2a1...",
#   "lapVersion":   "1.0.0"
# }`;

  const curlStep2 = `# LAPC · Step 2 — Submit an intent through LAG
# Replace <agentId> with the value returned in Step 1
curl -s -X POST ${apiRoot}/api/lap/intent \\
  -H "Content-Type: application/json" \\
  -H "LAP-Version: 1.0.0" \\
  -H "LAP-Agent-Id: <agentId>" \\
  -H "X-LAP-Session: <sessionToken>" \\
  -d '{
    "action":     "scan subnet 192.168.1.0/24",
    "capability": "scan",
    "priority":   "normal"
  }'

# Returns: { "intentId": 42, "status": "approved", "riskScore": 15, "requiresApproval": false }
# Risk < 30 → auto-approved. Risk ≥ 30 → queued for LAG human review.`;

  const curlStep3 = `# LAPD · Step 3 — Poll for LAG decision (if requiresApproval was true)
curl -s ${apiRoot}/api/lap/decision/42 \\
  -H "LAP-Version: 1.0.0" \\
  -H "LAP-Agent-Id: <agentId>" \\
  -H "X-LAP-Session: <sessionToken>"

# Returns when approved:
# { "decision": "approved", "executionSteps": ["scan subnet 192.168.1.0/24"],
#   "crtaTag": "b4e2...", "decidedBy": "operator@org" }

# Poll every 5s until decision != "pending"
while true; do
  STATUS=$(curl -s ${apiRoot}/api/lap/decision/42 \\
    -H "LAP-Agent-Id: <agentId>" \\
    -H "X-LAP-Session: <sessionToken>" | jq -r '.decision')
  [ "$STATUS" != "pending" ] && echo "Decision: $STATUS" && break
  sleep 5
done`;

  const curlStep4 = `# LAPE · Step 4 — Send a heartbeat every 30 seconds
# Add this to your agent's background loop
curl -s -X POST ${apiRoot}/api/lap/heartbeat \\
  -H "LAP-Version: 1.0.0" \\
  -H "LAP-Agent-Id: <agentId>" \\
  -H "X-LAP-Session: <sessionToken>"

# Returns: { "ok": true, "continuityTag": "c5f1...", "uptimeSec": 30 }

# Shell loop pattern:
while true; do
  curl -sf -X POST ${apiRoot}/api/lap/heartbeat \\
    -H "LAP-Agent-Id: <agentId>" -H "X-LAP-Session: <sessionToken>" \\
    -H "LAP-Version: 1.0.0" > /dev/null
  sleep 30
done &`;

  const curlStep5 = `# LAPH · Step 5 — Push events to the SGG governance timeline
curl -s -X POST ${apiRoot}/api/lap/event \\
  -H "Content-Type: application/json" \\
  -H "LAP-Version: 1.0.0" \\
  -H "LAP-Agent-Id: <agentId>" \\
  -H "X-LAP-Session: <sessionToken>" \\
  -d '{
    "event":    "scan_complete",
    "summary":  "12 devices found, 0 rogues — LAN clean",
    "severity": "LOW",
    "channel":  "lap"
  }'

# High-severity alert:
curl -s -X POST ${apiRoot}/api/lap/event \\
  -H "Content-Type: application/json" \\
  -H "LAP-Agent-Id: <agentId>" \\
  -H "X-LAP-Session: <sessionToken>" \\
  -d '{"event":"rogue_detected","summary":"Unknown MAC aa:bb:cc on 192.168.1.221","severity":"HIGH"}'`;

  const curlStep6 = `# LAPQ · Step 6 — Deregister and receive compliance receipt
curl -s -X DELETE ${apiRoot}/api/lap/deregister \\
  -H "LAP-Version: 1.0.0" \\
  -H "LAP-Agent-Id: <agentId>" \\
  -H "X-LAP-Session: <sessionToken>"

# Returns your LAP Compliance Receipt:
# {
#   "receipt": {
#     "agentId":         "lap-a3f9c2b8...",
#     "sessionDuration": "847s",
#     "eventsEmitted":   3,
#     "intentsApproved": 1,
#     "crtaTag":         "d7a3...",
#     "certification":   "LAP-CERTIFIED · GP-#2310–#2319 · GP-NP-140"
#   }
# }
# This receipt IS the certification. Store it as your compliance evidence.`;

  const curlComplete = `#!/bin/bash
# Complete LAP-compliant agent in one script
HUB="${apiRoot}"
AGENT_NAME="my-agent-\$(hostname)"

# 1. Register
REG=\$(curl -sf -X POST \$HUB/api/lap/register \\
  -H "Content-Type: application/json" -H "LAP-Version: 1.0.0" \\
  -d "{\\"agentName\\":\\"$AGENT_NAME\\",\\"capabilities\\":[\\"scan\\",\\"monitor\\"]}")
AGENT_ID=\$(echo \$REG | jq -r '.agentId')
SESSION_TOKEN=\$(echo \$REG | jq -r '.sessionToken')
echo "[LAP] Registered as: \$AGENT_ID"

# 4. Start heartbeat in background
( while true; do
    curl -sf -X POST \$HUB/api/lap/heartbeat \\
      -H "LAP-Agent-Id: \$AGENT_ID" -H "X-LAP-Session: \$SESSION_TOKEN" \\
      -H "LAP-Version: 1.0.0" > /dev/null
    sleep 30
  done ) &
HB_PID=\$!

# 2. Submit intent
INTENT=\$(curl -sf -X POST \$HUB/api/lap/intent \\
  -H "Content-Type: application/json" -H "LAP-Version: 1.0.0" \\
  -H "LAP-Agent-Id: \$AGENT_ID" -H "X-LAP-Session: \$SESSION_TOKEN" \\
  -d "{\\"action\\":\\"scan subnet\\",\\"capability\\":\\"scan\\"}")
echo "[LAP] Intent: \$(echo \$INTENT | jq -r '.status')"

# 5. Emit an event
curl -sf -X POST \$HUB/api/lap/event \\
  -H "Content-Type: application/json" -H "LAP-Version: 1.0.0" \\
  -H "LAP-Agent-Id: \$AGENT_ID" -H "X-LAP-Session: \$SESSION_TOKEN" \\
  -d "{\\"event\\":\\"agent_cycle_complete\\",\\"summary\\":\\"Agent cycle complete\\",\\"severity\\":\\"LOW\\"}"

# 6. Deregister + get compliance receipt
kill \$HB_PID 2>/dev/null
RECEIPT=\$(curl -sf -X DELETE \$HUB/api/lap/deregister \\
  -H "LAP-Version: 1.0.0" -H "LAP-Agent-Id: \$AGENT_ID" \\
  -H "X-LAP-Session: \$SESSION_TOKEN")
echo "[LAP] Receipt: \$(echo \$RECEIPT | jq -r '.receipt.crtaTag')"
echo "[LAP] Certified: \$(echo \$RECEIPT | jq -r '.receipt.certification')"`;

  const STEPS = [
    { n: 1, label: "Register",   desc: "Declare your agent, get agentId + chainAnchor",  module: "LAPB", code: curlStep1 },
    { n: 2, label: "Intent",     desc: "Submit an action through LAG for risk scoring",    module: "LAPC", code: curlStep2 },
    { n: 3, label: "Decision",   desc: "Poll for LAG approval (auto if risk < 30)",        module: "LAPD", code: curlStep3 },
    { n: 4, label: "Heartbeat",  desc: "Keep the session alive every 30 seconds",          module: "LAPE", code: curlStep4 },
    { n: 5, label: "Event",      desc: "Push events to SGG governance timeline via LCH",   module: "LAPH", code: curlStep5 },
    { n: 6, label: "Deregister", desc: "Close session, receive CRTA compliance receipt",   module: "LAPQ", code: curlStep6 },
  ];

  return (
    <div className="command-readable min-h-screen bg-[#080b0d] text-slate-200 flex flex-col">
      <SiteMeta title="Local Agent Protocol — Guardian Posse" description="Review the Local Agent Protocol specification and registered agents." />

      {/* ── Header ──────────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-start gap-4 px-5 py-4 border-b border-[#1a1a24]">
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className="text-[9px] font-mono px-1.5 py-0.5 rounded border bg-emerald-500/10 border-emerald-500/20 text-emerald-500/70">FAM-LAP · GP-#2310–#2319</span>
            <span className="text-[9px] font-mono px-1.5 py-0.5 rounded border bg-amber-500/10 border-amber-500/15 text-amber-500/60">GP-NP-140 · Patent Pending</span>
            <span className="text-[9px] font-mono px-1.5 py-0.5 rounded border bg-violet-500/10 border-violet-500/20 text-violet-400/70">LAP v1.0.0</span>
          </div>
          <h1 className="text-sm font-mono font-bold text-slate-100 mb-0.5">Local Agent Protocol</h1>
          <p className="text-[10px] text-slate-600 font-mono max-w-xl">
            Six-step protocol · any local process that completes it is LAP-certified · CRTA receipt issued automatically
          </p>
        </div>
        <div className="grid grid-cols-3 gap-2 flex-shrink-0">
          {[
            { v: activeAgents,    l: "Active Agents",  c: "text-emerald-400" },
            { v: activeSessions,  l: "Live Sessions",  c: "text-blue-400" },
            { v: receipts.length, l: "Receipts Issued", c: "text-violet-400" },
          ].map(s => (
            <div key={s.l} className="bg-[#0f1316] border border-[#2a2a3a] rounded-lg px-3 py-2 text-center">
              <div className={`text-xl font-mono font-bold ${s.c}`}>{s.v}</div>
              <div className="text-[8px] font-mono text-slate-700 whitespace-nowrap">{s.l}</div>
            </div>
          ))}
        </div>
      </div>

      {/* ── Tabs ─────────────────────────────────────────────────────────────── */}
      <div className="flex gap-0 border-b border-[#1a1a24] px-5">
        {([
          ["walkthrough", "Curl Walkthrough"],
          ["spec",        "Protocol Spec"],
          ["agents",      `Agents (${agents.length})`],
          ["sessions",    `Sessions (${sessions.length})`],
          ["receipts",    `Receipts (${receipts.length})`],
        ] as const).map(([t, label]) => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-4 py-2.5 text-[10px] font-mono font-bold tracking-widest uppercase border-b-2 -mb-px transition-colors ${
              tab === t ? "border-emerald-500 text-emerald-400" : "border-transparent text-slate-600 hover:text-slate-400"
            }`}>
            {label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-5">

        {/* ── WALKTHROUGH ─────────────────────────────────────────────────────── */}
        {tab === "walkthrough" && (
          <div className="max-w-4xl">
            {/* Step selector */}
            <div className="flex flex-wrap gap-2 mb-6">
              {STEPS.map(s => (
                <button key={s.n} onClick={() => setActiveStep(s.n)}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-[10px] font-mono font-bold transition-all ${
                    activeStep === s.n
                      ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-400"
                      : "bg-[#0f1316] border-[#2a2a3a] text-slate-600 hover:text-slate-400"
                  }`}>
                  <StepBadge n={s.n} active={activeStep === s.n} />
                  {s.label}
                </button>
              ))}
            </div>

            {/* Active step */}
            {STEPS.filter(s => s.n === activeStep).map(step => (
              <div key={step.n}>
                <div className="flex items-center gap-3 mb-3">
                  <StepBadge n={step.n} active />
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-mono font-bold text-slate-100">{step.label}</span>
                      <span className="text-[9px] font-mono px-1.5 py-0.5 rounded border bg-violet-500/10 border-violet-500/20 text-violet-400">{step.module}</span>
                    </div>
                    <div className="text-[10px] text-slate-500 font-mono">{step.desc}</div>
                  </div>
                </div>
                <CopyBlock code={step.code} label={`Step ${step.n} — ${step.label}`} />

                {/* Navigation */}
                <div className="flex gap-2 mt-3">
                  {step.n > 1 && (
                    <button onClick={() => setActiveStep(step.n - 1)}
                      className="text-[9px] font-mono text-slate-600 hover:text-slate-400 transition-colors">
                      ← Step {step.n - 1}
                    </button>
                  )}
                  {step.n < 6 && (
                    <button onClick={() => setActiveStep(step.n + 1)}
                      className="ml-auto text-[9px] font-mono text-emerald-500 hover:text-emerald-400 transition-colors">
                      Step {step.n + 1} →
                    </button>
                  )}
                </div>
              </div>
            ))}

            {/* Complete agent script */}
            <div className="mt-8">
              <div className="text-[9px] font-mono tracking-widest uppercase text-slate-600 mb-2">
                Complete LAP-compliant agent — copy-paste, replace your-hub
              </div>
              <CopyBlock code={curlComplete} label="Full agent script (all 6 steps)" />
            </div>

            {/* Protocol guarantee */}
            <div className="mt-6 bg-[#0f1316] border border-emerald-500/15 rounded-xl p-4">
              <div className="text-[9px] font-mono tracking-widest uppercase text-emerald-500/60 mb-2">LAPQ · Protocol Guarantee</div>
              <p className="text-xs text-slate-500 leading-relaxed">
                Any local process that completes all six steps receives a{" "}
                <span className="text-slate-400 font-mono">LAP-CERTIFIED · GP-#2310–#2319 · GP-NP-140</span>{" "}
                compliance receipt. The receipt is a CRTA-sealed JSON document containing the agent name,
                session duration, intent count, event count, and a hash chain anchor.
                It can be handed directly to an auditor, submitted to the SGG evidence package,
                or stored as proof that this process operated within the certified sovereign governance stack.
              </p>
            </div>
          </div>
        )}

        {/* ── SPEC ────────────────────────────────────────────────────────────── */}
        {tab === "spec" && (
          <div className="max-w-3xl">
            {!spec ? (
              <div className="text-xs font-mono text-slate-600 p-6 text-center">Loading spec…</div>
            ) : (
              <div className="space-y-4">
                <div className="bg-[#0f1316] border border-[#2a2a3a] rounded-xl p-5">
                  <div className="text-[9px] font-mono tracking-widest uppercase text-slate-600 mb-3">LAPA · Protocol Document · {spec["version"] as string}</div>
                  <div className="grid grid-cols-2 gap-3 mb-4">
                    {[
                      ["Protocol",    spec["protocol"]],
                      ["Version",     spec["version"]],
                      ["Family",      spec["family"]],
                      ["Patent",      spec["patent"]],
                      ["Heartbeat",   `${spec["heartbeatIntervalSeconds"]}s`],
                      ["Session TTL", `${spec["sessionTimeoutSeconds"]}s`],
                    ].map(([k, v]) => (
                      <div key={k as string} className="bg-[#0a0d10] rounded-lg px-3 py-2">
                        <div className="text-[9px] font-mono text-slate-700 uppercase tracking-widest">{String(k)}</div>
                        <div className="text-xs font-mono text-slate-300">{v as string}</div>
                      </div>
                    ))}
                  </div>
                  <p className="text-[10px] text-slate-600 leading-relaxed">{spec["description"] as string}</p>
                </div>

                {/* Endpoints */}
                <div className="bg-[#0f1316] border border-[#2a2a3a] rounded-xl p-4">
                  <div className="text-[9px] font-mono tracking-widest uppercase text-slate-600 mb-3">Six-Step Endpoint Map</div>
                  <div className="space-y-1.5">
                    {(spec["steps"] as Array<{step:number;name:string;method:string;path:string;module:string}>).map(s => (
                      <div key={s.step} className="flex items-center gap-3">
                        <StepBadge n={s.step} active={false} />
                        <span className={`text-[9px] font-mono font-bold w-12 ${s.method === "DELETE" ? "text-red-400" : s.method === "POST" ? "text-blue-400" : "text-emerald-400"}`}>
                          {s.method}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400 flex-1">{s.path}</span>
                        <span className="text-[9px] font-mono text-violet-400">{s.module}</span>
                        <span className="text-[9px] font-mono text-slate-600">{s.name}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Headers */}
                <div className="bg-[#0f1316] border border-[#2a2a3a] rounded-xl p-4">
                  <div className="text-[9px] font-mono tracking-widest uppercase text-slate-600 mb-2">Required Headers</div>
                  {(spec["headers"] as {required:string[];optional:string[]}).required.map(h => (
                    <div key={h} className="font-mono text-[10px] text-slate-300 mb-1">{h}</div>
                  ))}
                  <div className="text-[9px] font-mono tracking-widest uppercase text-slate-700 mt-3 mb-1">Optional</div>
                  {(spec["headers"] as {required:string[];optional:string[]}).optional.map(h => (
                    <div key={h} className="font-mono text-[10px] text-slate-600 mb-1">{h}</div>
                  ))}
                </div>

                {/* Risk policy */}
                <div className="bg-[#0f1316] border border-[#2a2a3a] rounded-xl p-4">
                  <div className="text-[9px] font-mono tracking-widest uppercase text-slate-600 mb-2">LAPC · Risk Policy</div>
                  <div className="text-xs text-slate-500 leading-relaxed">
                    {(spec["riskPolicy"] as {description:string}).description}
                  </div>
                  <div className="flex gap-3 mt-3">
                    <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-3 py-2 text-center">
                      <div className="text-lg font-mono font-bold text-emerald-400">&lt;30</div>
                      <div className="text-[8px] font-mono text-slate-600">Auto-approve</div>
                    </div>
                    <div className="bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2 text-center">
                      <div className="text-lg font-mono font-bold text-red-400">≥30</div>
                      <div className="text-[8px] font-mono text-slate-600">Human LAG review</div>
                    </div>
                  </div>
                </div>

                {/* Raw JSON */}
                <div>
                  <div className="text-[9px] font-mono tracking-widest uppercase text-slate-700 mb-2">Raw Spec JSON</div>
                  <CopyBlock code={JSON.stringify(spec, null, 2)} label="GET /api/lap/spec" />
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── AGENTS ──────────────────────────────────────────────────────────── */}
        {tab === "agents" && (
          <div className="space-y-2 max-w-3xl">
            {agents.length === 0 ? (
              <div className="bg-[#0f1316] border border-[#2a2a3a] rounded-xl p-8 text-center text-xs font-mono text-slate-600">
                No agents registered yet. Run Step 1 from the Curl Walkthrough to register your first agent.
              </div>
            ) : agents.map(a => (
              <div key={a.agent_id} className={`bg-[#0f1316] border rounded-xl px-4 py-3 ${a.status === "active" ? "border-emerald-500/20" : "border-[#2a2a3a]"}`}>
                <div className="flex items-center gap-2 mb-1">
                  <div className={`h-2 w-2 rounded-full flex-shrink-0 ${a.status === "active" ? "bg-emerald-400 animate-pulse" : "bg-slate-600"}`} />
                  <span className="text-xs font-mono font-bold text-slate-200">{a.agent_name}</span>
                  <span className="text-[9px] font-mono text-slate-600">{a.agent_id}</span>
                  <span className={`ml-auto text-[8px] font-mono px-1.5 py-0.5 rounded border ${a.status === "active" ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-400" : "bg-slate-800 border-slate-700 text-slate-600"}`}>
                    {a.status}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1 mb-1">
                  {caps(a.capabilities).map(c => (
                    <span key={c} className="text-[8px] font-mono px-1 py-0.5 rounded bg-violet-500/10 border border-violet-500/20 text-violet-400">{c}</span>
                  ))}
                </div>
                <div className="text-[9px] font-mono text-slate-700">
                  {a.host && <span className="mr-3">{a.host}</span>}
                  LAP v{a.lap_version} · Last seen {timeAgo(a.last_seen_at)}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* ── SESSIONS ────────────────────────────────────────────────────────── */}
        {tab === "sessions" && (
          <div className="space-y-2 max-w-3xl">
            {sessions.length === 0 ? (
              <div className="bg-[#0f1316] border border-[#2a2a3a] rounded-xl p-8 text-center text-xs font-mono text-slate-600">No sessions yet.</div>
            ) : sessions.map(s => (
              <div key={s.id} className={`bg-[#0f1316] border rounded-xl px-4 py-3 ${s.status === "active" ? "border-blue-500/20" : "border-[#2a2a3a]"}`}>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xs font-mono text-slate-300">{s.agent_name ?? s.agent_id}</span>
                  <span className={`text-[8px] font-mono px-1.5 py-0.5 rounded border ml-auto ${
                    s.status === "active"   ? "bg-blue-500/10 border-blue-500/25 text-blue-400"   :
                    s.status === "closed"   ? "bg-slate-800 border-slate-700 text-slate-600"      :
                    "bg-red-500/10 border-red-500/25 text-red-400"
                  }`}>{s.status}</span>
                </div>
                <div className="grid grid-cols-3 gap-2 mb-1">
                  {[
                    { l: "Events",   v: s.events_emitted },
                    { l: "Intents",  v: s.intents_submitted },
                    { l: "Approved", v: s.intents_approved },
                  ].map(d => (
                    <div key={d.l} className="bg-[#0a0d10] rounded px-2 py-1">
                      <div className="text-[10px] font-mono font-bold text-slate-200">{d.v}</div>
                      <div className="text-[8px] font-mono text-slate-700">{d.l}</div>
                    </div>
                  ))}
                </div>
                <div className="text-[9px] font-mono text-slate-700">
                  Started {timeAgo(s.started_at)} · Last heartbeat {timeAgo(s.last_heartbeat)}
                  {s.ended_at && ` · Ended ${timeAgo(s.ended_at)}`}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* ── RECEIPTS ────────────────────────────────────────────────────────── */}
        {tab === "receipts" && (
          <div className="space-y-2 max-w-3xl">
            {receipts.length === 0 ? (
              <div className="bg-[#0f1316] border border-[#2a2a3a] rounded-xl p-8 text-center text-xs font-mono text-slate-600">
                No receipts yet — complete Step 6 (Deregister) to generate a compliance receipt.
              </div>
            ) : receipts.map(r => (
              <div key={r.id} className="bg-[#0f1316] border border-emerald-500/15 rounded-xl px-4 py-3">
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-[8px] font-mono font-bold px-1.5 py-0.5 rounded border bg-emerald-500/10 border-emerald-500/25 text-emerald-400">LAP-CERTIFIED</span>
                  <span className="text-xs font-mono text-slate-200">{r.agent_name ?? r.agent_id}</span>
                  <span className="text-[9px] font-mono text-slate-700 ml-auto">{timeAgo(r.sealed_at)}</span>
                </div>
                <div className="grid grid-cols-4 gap-2 mb-2">
                  {[
                    { l: "Duration",  v: `${r.session_duration_sec}s` },
                    { l: "Events",    v: r.events_emitted },
                    { l: "Approved",  v: r.intents_approved },
                    { l: "Denied",    v: r.intents_denied },
                  ].map(d => (
                    <div key={d.l} className="bg-[#0a0d10] rounded px-2 py-1">
                      <div className="text-[10px] font-mono font-bold text-slate-200">{d.v}</div>
                      <div className="text-[8px] font-mono text-slate-700">{d.l}</div>
                    </div>
                  ))}
                </div>
                <div title={r.crta_tag} className="text-[9px] font-mono text-emerald-500/50 cursor-help">CRTA {shortTag(r.crta_tag)}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── Invention footer ──────────────────────────────────────────────────── */}
      <div className="border-t border-[#1a1a24] px-5 py-3 flex-shrink-0">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="text-[8px] font-mono text-slate-800 tracking-widest">FAM-LAP · GP-#2310–#2319 · GP-NP-140</span>
          {["LAPA Spec","LAPB Register","LAPC Intent","LAPD Decision","LAPE Heartbeat","LAPF Capabilities","LAPG Cert Check","LAPH Event Push","LAPI Version Gate","LAPQ Compliance Receipt"].map(m => (
            <span key={m} className="text-[8px] font-mono text-slate-800">{m}</span>
          ))}
        </div>
      </div>
    </div>
  );
}
