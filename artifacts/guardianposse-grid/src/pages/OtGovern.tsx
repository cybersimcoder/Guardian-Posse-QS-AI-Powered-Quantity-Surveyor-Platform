/**
 * OtGovern.tsx — OT SCADA Command Authorization Gate
 *
 * Second vertical integration of the GP govern-gate pattern.
 * Three inspector gates (zone policy → safety interlock → operator provenance)
 * seal every SCADA command into a HMAC-chained SCART receipt before any field
 * actuator can be touched.
 *
 * NERC CIP-007 / IEC 62443-3-3 SR 2.1 / NIST SP 800-82 Rev.3
 */

import { useState } from "react";
import {
  ShieldCheck, ShieldX, AlertTriangle, Copy, Check,
  ExternalLink, Layers, Zap, Lock, Activity, ChevronRight,
} from "lucide-react";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
const API  = BASE.replace("/guardianposse-grid", "/api-server/api");

// ── Copy button ───────────────────────────────────────────────────────────────
function CopyBtn({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={() => { navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1800); }}
      className="p-1.5 rounded hover:bg-white/10 transition-colors shrink-0"
      title="Copy"
    >
      {copied ? <Check className="w-3.5 h-3.5 text-green-400" /> : <Copy className="w-3.5 h-3.5 text-white/40" />}
    </button>
  );
}

// ── Gate pill ─────────────────────────────────────────────────────────────────
function GatePill({ passed, label, reason }: { passed: boolean; label: string; reason?: string }) {
  return (
    <div className={`flex flex-col gap-0.5 rounded border px-2.5 py-1.5 text-[13px] font-mono ${
      passed ? "border-green-500/30 bg-green-500/8 text-green-400" : "border-red-500/30 bg-red-500/8 text-red-400"
    }`}>
      <span className="font-bold">{passed ? "✓" : "✗"} {label}</span>
      {reason && <span className="text-[8px] text-white/40 leading-tight">{reason}</span>}
    </div>
  );
}

// ── Purdue zone badge ─────────────────────────────────────────────────────────
const ZONE_COLORS: Record<string, string> = {
  L0: "bg-red-500/15 text-red-400 border-red-500/30",
  L1: "bg-orange-500/15 text-orange-400 border-orange-500/30",
  L2: "bg-yellow-500/15 text-yellow-400 border-yellow-500/30",
  L3: "bg-blue-500/15 text-blue-400 border-blue-500/30",
  L4: "bg-violet-500/15 text-violet-400 border-violet-500/30",
};
const ZONE_LABELS: Record<string, string> = {
  L0: "L0 Field Device", L1: "L1 Control", L2: "L2 Supervisory",
  L3: "L3 Operations", L4: "L4 Enterprise",
};
function ZoneBadge({ zone }: { zone: string }) {
  return (
    <span className={`text-[13px] font-mono font-bold border px-1.5 py-0.5 rounded ${ZONE_COLORS[zone] ?? "border-border/30 text-white/50"}`}>
      {ZONE_LABELS[zone] ?? zone}
    </span>
  );
}

// ── Purdue diagram ────────────────────────────────────────────────────────────
function PurdueDiagram() {
  const zones = [
    { zone: "L4", label: "Enterprise", desc: "Business planning, logistics, ERP", color: "border-violet-500/40 bg-violet-500/6" },
    { zone: "L3", label: "Operations", desc: "Site-wide ops, historian, SCADA server", color: "border-blue-500/40 bg-blue-500/6" },
    { zone: "L2", label: "Supervisory", desc: "HMI, DCS workstations, engineering", color: "border-yellow-500/40 bg-yellow-500/6" },
    { zone: "L1", label: "Control",    desc: "PLCs, RTUs, safety controllers",        color: "border-orange-500/40 bg-orange-500/6" },
    { zone: "L0", label: "Field Device", desc: "Sensors, actuators, valves, pumps",   color: "border-red-500/40 bg-red-500/6" },
  ];

  return (
    <div className="rounded-lg border border-border/25 bg-white/2 p-5">
      <p className="text-[13px] font-mono text-white/40 uppercase tracking-widest mb-3">Purdue Reference Model — command flows downward</p>
      <div className="space-y-1.5">
        {zones.map((z, i) => (
          <div key={z.zone} className={`flex items-center gap-3 rounded border px-3 py-2 ${z.color}`}>
            <span className={`w-6 h-6 rounded text-[13px] font-black flex items-center justify-center shrink-0 ${ZONE_COLORS[z.zone]}`}>{z.zone}</span>
            <div className="flex-1 min-w-0">
              <span className="text-[13px] font-bold text-white/90">{z.label}</span>
              <span className="text-[13px] text-white/40 ml-2">{z.desc}</span>
            </div>
            {i < zones.length - 1 && (
              <ChevronRight className="w-3 h-3 text-white/20 rotate-90 shrink-0" />
            )}
          </div>
        ))}
      </div>
      <p className="text-[13px] text-white/35 mt-3">
        GP gate intercepts every command that crosses a zone boundary.
        Max span configurable via <span className="font-mono text-cyan-300/60">OT_MAX_ZONE_SPAN</span> (default: 2 levels).
      </p>
    </div>
  );
}

// ── Command submission form ───────────────────────────────────────────────────
const PURDUE_ZONES = ["L0", "L1", "L2", "L3", "L4"] as const;
const COMMAND_TYPES = ["OPEN", "CLOSE", "START", "STOP", "SET_POINT", "READ", "RESET", "EMERGENCY_SHUTDOWN", "EMERGENCY_SHUTDOWN_OVERRIDE"];

interface ScartReceipt {
  authorized: boolean; verdict: string; scartSerial: number;
  scartTag: string | null; keyed: boolean;
  gates: {
    zone:       { passed: boolean; reason: string };
    interlock:  { passed: boolean; reason: string };
    provenance: { passed: boolean; reason: string };
  };
  issuedAt: string;
}

function CommandAuthPanel() {
  const [form, setForm] = useState({
    commandId:   "scada-cmd-001",
    deviceId:    "VALVE-PV-101",
    commandType: "OPEN",
    targetZone:  "L0" as typeof PURDUE_ZONES[number],
    sourceZone:  "L2" as typeof PURDUE_ZONES[number],
    operatorId:  "operator-john-doe",
    systemId:    "scada-hmi-01",
    value:       "",
  });
  const [loading, setLoading] = useState(false);
  const [receipt, setReceipt] = useState<ScartReceipt | null>(null);
  const [err, setErr] = useState<string | null>(null);

  function set(k: string, v: string) { setForm(f => ({ ...f, [k]: v })); }

  async function authorize() {
    setLoading(true); setReceipt(null); setErr(null);
    try {
      const body = { ...form, value: form.value || undefined };
      const res = await fetch(`${API}/ot/authorize`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-api-key": "demo" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (res.status === 400) { setErr(json.error ?? "Bad request"); return; }
      setReceipt(json as ScartReceipt);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Network error");
    } finally { setLoading(false); }
  }

  const curlCmd = `curl -X POST ${API}/ot/authorize \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: <your-key>" \\
  -d '${JSON.stringify({ ...form, value: form.value || undefined }, null, 2)}'`;

  return (
    <div className="space-y-5">
      {/* Form */}
      <div className="rounded-lg border border-border/25 bg-white/2 p-5">
        <p className="text-[13px] font-mono text-white/40 uppercase tracking-widest mb-4">Command Parameters</p>
        <div className="grid sm:grid-cols-2 gap-3 mb-4">
          {[
            { key: "commandId",  label: "Command ID",    ph: "scada-cmd-001" },
            { key: "deviceId",   label: "Device ID",     ph: "VALVE-PV-101"  },
            { key: "operatorId", label: "Operator ID",   ph: "operator-john-doe" },
            { key: "systemId",   label: "System ID",     ph: "scada-hmi-01"  },
            { key: "value",      label: "Value (opt)",   ph: "72.5"          },
          ].map(({ key, label, ph }) => (
            <div key={key}>
              <p className="text-[13px] font-mono text-white/40 uppercase tracking-wider mb-1">{label}</p>
              <input
                type="text"
                placeholder={ph}
                value={(form as Record<string, string>)[key]}
                onChange={e => set(key, e.target.value)}
                className="w-full rounded border border-border/30 bg-black/30 px-2.5 py-1.5 text-xs font-mono text-white placeholder:text-white/25 focus:outline-none focus:border-primary/60"
              />
            </div>
          ))}

          <div>
            <p className="text-[13px] font-mono text-white/40 uppercase tracking-wider mb-1">Command Type</p>
            <select
              value={form.commandType}
              onChange={e => set("commandType", e.target.value)}
              className="w-full rounded border border-border/30 bg-black/30 px-2.5 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-primary/60"
            >
              {COMMAND_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-3 mb-4">
          {[
            { key: "sourceZone", label: "Source Zone" },
            { key: "targetZone", label: "Target Zone" },
          ].map(({ key, label }) => (
            <div key={key}>
              <p className="text-[13px] font-mono text-white/40 uppercase tracking-wider mb-1">{label}</p>
              <select
                value={(form as Record<string, string>)[key]}
                onChange={e => set(key, e.target.value)}
                className="w-full rounded border border-border/30 bg-black/30 px-2.5 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-primary/60"
              >
                {PURDUE_ZONES.map(z => (
                  <option key={z} value={z}>{z} — {ZONE_LABELS[z]}</option>
                ))}
              </select>
            </div>
          ))}
        </div>

        <div className="flex items-center gap-2 mt-1">
          <div className="flex items-center gap-1.5 text-[13px] font-mono text-white/40">
            Zone span:
            <ZoneBadge zone={form.sourceZone} />
            <span className="text-white/25">→</span>
            <ZoneBadge zone={form.targetZone} />
            <span className="ml-1">= {Math.abs(({"L0":0,"L1":1,"L2":2,"L3":3,"L4":4}[form.sourceZone]??0) - ({"L0":0,"L1":1,"L2":2,"L3":3,"L4":4}[form.targetZone]??0))} levels</span>
          </div>
        </div>
      </div>

      {/* Authorize button */}
      <button
        onClick={authorize}
        disabled={loading}
        className="w-full py-3 rounded border border-primary/50 bg-primary/10 text-primary text-xs font-mono font-bold hover:brightness-125 transition-all disabled:opacity-40"
      >
        {loading ? "Running 3-gate inspection…" : "Authorize Command →"}
      </button>

      {/* Curl */}
      <div className="rounded border border-border/20 bg-black/30 p-3 flex items-start justify-between gap-2">
        <pre className="font-mono text-[13px] text-green-300/60 overflow-x-auto flex-1 whitespace-pre">{curlCmd}</pre>
        <CopyBtn text={curlCmd} />
      </div>

      {/* Error */}
      {err && (
        <div className="rounded border border-red-500/30 bg-red-500/8 p-4">
          <p className="text-xs text-red-400 font-mono">{err}</p>
        </div>
      )}

      {/* Receipt */}
      {receipt && (
        <div className="space-y-3">
          {/* Verdict banner */}
          <div className={`rounded-lg border p-4 flex items-center gap-3 ${
            receipt.authorized ? "border-green-500/35 bg-green-500/6" : "border-red-500/35 bg-red-500/6"
          }`}>
            {receipt.authorized
              ? <ShieldCheck className="w-6 h-6 text-green-400 shrink-0" />
              : <ShieldX className="w-6 h-6 text-red-400 shrink-0" />}
            <div>
              <p className={`text-sm font-bold ${receipt.authorized ? "text-green-400" : "text-red-400"}`}>
                {receipt.authorized ? "AUTHORIZED" : "DENIED"} — SCART-{receipt.scartSerial}
              </p>
              <p className="text-[13px] text-white/55 mt-0.5">{receipt.verdict}</p>
            </div>
          </div>

          {/* Gate pills */}
          <div className="flex flex-wrap gap-2">
            <GatePill passed={receipt.gates.zone.passed}       label="Zone Policy"  reason={receipt.gates.zone.reason} />
            <GatePill passed={receipt.gates.interlock.passed}  label="Safety Interlock" reason={receipt.gates.interlock.reason} />
            <GatePill passed={receipt.gates.provenance.passed} label="Operator Provenance" reason={receipt.gates.provenance.reason} />
          </div>

          {/* Receipt tag */}
          <div className="rounded border border-border/20 bg-black/25 p-3">
            <p className="text-[13px] font-mono text-white/35 uppercase tracking-widest mb-1">scartTag (HMAC-SHA256)</p>
            <p className="font-mono text-[13px] text-cyan-400/80 break-all">{receipt.scartTag ?? "(null — unkeyed; set OT_RECEIPT_KEY to activate)"}</p>
          </div>

          {/* Meta */}
          <div className="flex items-center gap-4 text-[13px] font-mono text-white/40">
            <span>Serial: SCART-{receipt.scartSerial}</span>
            <span>Keyed: {receipt.keyed ? "yes" : "no"}</span>
            <span>Issued: {new Date(receipt.issuedAt).toLocaleString()}</span>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Public verifier ───────────────────────────────────────────────────────────
function ScartVerifyPanel() {
  const [serial, setSerial] = useState("");
  const [loading, setLoading] = useState(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [result, setResult] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);

  async function verify() {
    const n = parseInt(serial, 10);
    if (!n || n < 1) return;
    setLoading(true); setResult(null); setErr(null);
    try {
      const res = await fetch(`${API}/ot/verify/${n}`);
      const json = await res.json();
      if (!res.ok) { setErr(json.error ?? `HTTP ${res.status}`); return; }
      setResult(json);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Network error");
    } finally { setLoading(false); }
  }

  return (
    <div className="rounded-lg border border-primary/20 bg-primary/3 p-5">
      <div className="flex items-center gap-2 mb-3">
        <Zap className="w-4 h-4 text-yellow-400" />
        <p className="text-xs font-bold text-white/90">Verify any SCART receipt — no API key needed</p>
      </div>
      <p className="text-[13px] text-white/50 mb-4 leading-relaxed">
        Any regulator, auditor, or counterparty can confirm a SCART receipt is authentic.
        The server re-derives the HMAC and returns all signed fields.
      </p>
      <div className="flex gap-2 max-w-sm mb-3">
        <input
          type="number" min={1} placeholder="SCART serial e.g. 1"
          value={serial} onChange={e => setSerial(e.target.value)}
          onKeyDown={e => e.key === "Enter" && verify()}
          className="flex-1 rounded border border-border/40 bg-black/30 px-3 py-2 text-sm font-mono text-white placeholder:text-white/30 focus:outline-none focus:border-primary/60"
        />
        <button
          onClick={verify} disabled={loading || !serial}
          className="px-4 py-2 rounded border border-primary/50 bg-primary/10 text-primary text-xs font-mono font-bold hover:brightness-125 transition-all disabled:opacity-40"
        >{loading ? "…" : "Verify"}</button>
      </div>
      {err && <p className="text-xs text-red-400 font-mono mb-2">{err}</p>}
      {result && (
        <div className={`rounded border p-3 ${result.verified ? "border-green-500/30 bg-green-500/6" : result.verified === null ? "border-yellow-500/30 bg-yellow-500/6" : "border-red-500/30 bg-red-500/6"}`}>
          <p className={`text-xs font-bold font-mono ${result.verified ? "text-green-400" : result.verified === null ? "text-yellow-400" : "text-red-400"}`}>
            {result.verified === true  ? "✓ VERIFIED" :
             result.verified === false ? "✗ TAMPERED" : "⚠ UNKEYED"}
            {" "} — SCART-{result.serial} · {result.deviceId} · {result.commandType} · {result.authorized ? "authorized" : "denied"}
          </p>
          {result.hmacInputs && (
            <div className="mt-3 space-y-1">
              <p className="text-[13px] font-mono text-white/35 uppercase tracking-widest mb-2">HMAC inputs (canonical order)</p>
              {[
                "commandId", "deviceId", "commandType", "targetZone", "sourceZone",
                "operatorId", "systemId", "zoneTag", "interlockTag", "provenanceTag",
                "authorized/denied", "issuedAt", "prevScartTag",
              ].map((label, i) => (
                <div key={label} className="flex items-start gap-2 font-mono text-[13px]">
                  <span className="w-28 shrink-0 text-white/30">{label}</span>
                  <span className="text-cyan-300/75 break-all">{result.hmacInputs[i] || "(empty)"}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Regulatory mapping ────────────────────────────────────────────────────────
const REGS = [
  {
    std: "NERC CIP-007",
    title: "Systems Security Management",
    req: "CIP-007-6 R1–R5",
    how: "SCART receipt binds the authorizing system ID + operator ID, producing a tamper-evident log of every change to security-relevant OT systems.",
  },
  {
    std: "IEC 62443-3-3",
    title: "System Security Requirements",
    req: "SR 2.1 Authorization Enforcement",
    how: "Zone Policy Gate enforces Purdue-model access rules; only registered operators and systems may cross zone boundaries.",
  },
  {
    std: "NIST SP 800-82 Rev.3",
    title: "Guide to OT Security",
    req: "§6.2 Network Architecture",
    how: "Every cross-zone command is sealed with source + target zone in the HMAC; any unauthorized zone-span violation produces a Denied receipt.",
  },
  {
    std: "ISA/IEC 62443-2-1",
    title: "Security Management System",
    req: "§4.3.3.6 Patch Management",
    how: "Operator Provenance Gate requires systemId registration, creating a verifiable record of which systems touched which field devices.",
  },
];

// ── Main page ─────────────────────────────────────────────────────────────────
export default function OtGovern() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <main className="max-w-3xl mx-auto px-4 py-12">

        {/* Provenance pills */}
        <div className="flex flex-wrap gap-2 mb-8">
          {["OT Govern Gate", "SCART Receipt", "NERC CIP-007", "IEC 62443-3-3", "Purdue Model", "NIST SP 800-82"].map(p => (
            <span key={p} className="text-[13px] font-mono border border-border/30 px-2 py-1 rounded text-white/55">{p}</span>
          ))}
        </div>

        {/* Hero */}
        <div className="mb-10">
          <p className="text-[13px] uppercase tracking-[0.3em] text-primary/80 font-mono mb-2">Second Vertical Integration</p>
          <h1 className="text-4xl font-black text-white leading-tight mb-4">
            SCADA Command<br/>
            <span className="text-primary">Authorization Gate</span>
          </h1>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl">
            Three inspector gates intercept every SCADA command before it reaches a field device.
            Zone policy enforces Purdue model topology. Safety interlock blocks dual-authorization
            command classes. Operator provenance binds the originating system and operator identity.
            Every decision — authorized or denied — is sealed into a tamper-evident HMAC chain
            (SCART) that any auditor can verify without an API key.
          </p>
        </div>

        {/* Stat pills */}
        <div className="grid grid-cols-3 gap-3 mb-10">
          {[
            { icon: Layers,   label: "Purdue Zones", value: "L0–L4 enforced" },
            { icon: Lock,     label: "Gate Chain",   value: "Zone → Interlock → Provenance" },
            { icon: Activity, label: "Receipt",      value: "SCART · HMAC-SHA256 chain" },
          ].map(({ icon: Icon, label, value }) => (
            <div key={label} className="rounded-lg border border-border/25 bg-white/2 p-4 text-center">
              <Icon className="w-4 h-4 text-primary mx-auto mb-1.5" />
              <p className="text-[13px] font-mono text-white/40 uppercase tracking-widest mb-0.5">{label}</p>
              <p className="text-[13px] font-bold text-white/90">{value}</p>
            </div>
          ))}
        </div>

        {/* Purdue diagram */}
        <div className="mb-10">
          <p className="text-[13px] uppercase tracking-[0.3em] text-primary/70 font-mono mb-4">Architecture</p>
          <PurdueDiagram />
        </div>

        {/* Gate descriptions */}
        <div className="mb-10">
          <p className="text-[13px] uppercase tracking-[0.3em] text-primary/70 font-mono mb-4">Inspection Chain</p>
          <div className="space-y-3">
            {[
              {
                n: "1", label: "Zone Policy Gate",
                color: "border-blue-500/30 bg-blue-500/5",
                dot: "bg-blue-500",
                desc: "Validates the Purdue model zone transition. Commands may only cross up to OT_MAX_ZONE_SPAN levels (default: 2). A command from L3 Operations directly to L0 Field Device spans 3 levels and is denied. Command type must be in the registered allowlist.",
                regs: ["NERC CIP-007 R1", "IEC 62443-3-3 SR 2.1"],
              },
              {
                n: "2", label: "Safety Interlock Gate",
                color: "border-orange-500/30 bg-orange-500/5",
                dot: "bg-orange-500",
                desc: "Blocks command types that require dual-operator authorization (EMERGENCY_SHUTDOWN_OVERRIDE, RELIEF_VALVE_CLOSE_FORCE, INTERLOCK_BYPASS by default). Also blocks operationally ambiguous combinations — e.g. a STOP command to L0 that simultaneously carries a SET_POINT value.",
                regs: ["IEC 62443-3-3 SR 5.2", "NIST SP 800-82 §6.3"],
              },
              {
                n: "3", label: "Operator Provenance Gate",
                color: "border-green-500/30 bg-green-500/5",
                dot: "bg-green-500",
                desc: "Verifies the originating operator ID and system ID are registered. Empty operator or system ID is rejected. Configurable allowlists via OT_ALLOWED_OPERATORS and OT_ALLOWED_SYSTEMS. Closes the NERC CIP-007 R4 electronic access management gap.",
                regs: ["NERC CIP-007 R4", "IEC 62443-3-3 SR 1.3"],
              },
            ].map(gate => (
              <div key={gate.n} className={`rounded-lg border p-4 ${gate.color}`}>
                <div className="flex items-start gap-3">
                  <span className={`w-5 h-5 rounded-full ${gate.dot} flex items-center justify-center text-[13px] font-black text-white shrink-0 mt-0.5`}>{gate.n}</span>
                  <div>
                    <p className="text-xs font-bold text-white/95 mb-1">{gate.label}</p>
                    <p className="text-[13px] text-white/60 leading-relaxed mb-2">{gate.desc}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {gate.regs.map(r => (
                        <span key={r} className="text-[8px] font-mono border border-white/15 px-1.5 py-0.5 rounded text-white/50">{r}</span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Live command form */}
        <div className="mb-10">
          <p className="text-[13px] uppercase tracking-[0.3em] text-primary/70 font-mono mb-4">Live Command Authorization</p>
          <p className="text-[13px] text-white/50 mb-5 leading-relaxed">
            Submit a SCADA command through the 3-gate chain. Try{" "}
            <span className="font-mono text-cyan-300/70">EMERGENCY_SHUTDOWN_OVERRIDE</span> to see the
            Safety Interlock Gate fire, or set source zone to L4 and target to L0 to trip the Zone Policy Gate.
          </p>
          <CommandAuthPanel />
        </div>

        {/* Public verifier */}
        <div className="mb-10">
          <p className="text-[13px] uppercase tracking-[0.3em] text-primary/70 font-mono mb-4">Self-Verifiable Receipts</p>
          <ScartVerifyPanel />
        </div>

        {/* Regulatory mapping */}
        <div className="mb-10">
          <p className="text-[13px] uppercase tracking-[0.3em] text-primary/70 font-mono mb-4">Regulatory Mapping</p>
          <div className="space-y-3">
            {REGS.map(r => (
              <div key={r.std} className="rounded-lg border border-border/25 bg-white/2 p-4">
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div>
                    <p className="text-[13px] font-mono font-bold text-cyan-300/80">{r.std}</p>
                    <p className="text-xs font-bold text-white/90">{r.title}</p>
                  </div>
                  <span className="text-[8px] font-mono border border-border/30 px-1.5 py-0.5 rounded text-white/40 shrink-0">{r.req}</span>
                </div>
                <p className="text-[13px] text-white/55 leading-relaxed">{r.how}</p>
              </div>
            ))}
          </div>
        </div>

        {/* SCART token anatomy */}
        <div className="rounded-lg border border-border/25 bg-white/2 p-5 mb-10">
          <p className="text-[13px] font-mono text-white/40 uppercase tracking-widest mb-3">SCART Token — HMAC-SHA256 canonical input (13 fields)</p>
          <div className="space-y-1.5">
            {[
              ["commandId",       "unique command identifier"],
              ["deviceId",        "target field device"],
              ["commandType",     "OPEN | CLOSE | START | STOP | SET_POINT | …"],
              ["targetZone",      "destination Purdue level (L0–L4)"],
              ["sourceZone",      "originating Purdue level (L0–L4)"],
              ["operatorId",      "registered operator identity"],
              ["systemId",        "originating SCADA / DCS system"],
              ["zoneTag",         "gate-1 intermediate HMAC (or empty if unkeyed)"],
              ["interlockTag",    "gate-2 intermediate HMAC (or empty if unkeyed)"],
              ["provenanceTag",   "gate-3 intermediate HMAC (or empty if unkeyed)"],
              ["authorized/denied", "decision string"],
              ["issuedAt",        "ISO-8601 timestamp"],
              ["prevScartTag",    "previous receipt tag (genesis = 64×'0')"],
            ].map(([field, desc], i) => (
              <div key={field} className="flex items-start gap-2 font-mono text-[13px]">
                <span className="w-4 text-white/25 shrink-0 text-right">{i+1}.</span>
                <span className="w-32 shrink-0 text-cyan-300/75">{field}</span>
                <span className="text-white/45">{desc}</span>
              </div>
            ))}
          </div>
          <p className="text-[13px] text-white/30 mt-3 font-mono">
            scartTag = HMAC-SHA256(OT_RECEIPT_KEY, join(fields, "\x00"))
          </p>
        </div>

        {/* Related */}
        <section className="border-t border-border/20 pt-8">
          <p className="text-[13px] uppercase tracking-[0.3em] text-primary/70 font-mono mb-4">Related</p>
          <div className="grid sm:grid-cols-3 gap-3">
            {[
              { label: "VCG Trade Govern Gate", sub: "First vertical — financial signal 3-gate chain", href: "/vcg-integration" },
              { label: "OT Compliance L2",      sub: "Purdue zone map, CMMC+IEC 62443 posture",       href: "/ot-compliance-l2" },
              { label: "OT Network Defense",    sub: "Defense-in-depth architecture + gap analysis",   href: "/ot-network-defense" },
            ].map(l => (
              <a
                key={l.href}
                href={`${BASE}${l.href}`}
                className="flex items-start gap-3 rounded-lg border border-border/25 bg-white/2 p-4 hover:brightness-110 transition-all group"
              >
                <div className="flex-1">
                  <p className="text-xs font-bold text-white/90 mb-0.5">{l.label}</p>
                  <p className="text-[13px] text-muted-foreground/80 leading-relaxed">{l.sub}</p>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-white/30 shrink-0 mt-0.5 group-hover:text-white/60 transition-colors" />
              </a>
            ))}
          </div>
        </section>

      </main>
    </div>
  );
}
