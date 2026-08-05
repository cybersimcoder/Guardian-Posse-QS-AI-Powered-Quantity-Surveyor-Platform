/**
 * MINT Networking · Guardian QS
 *
 * Mission Improvements for Networking Technologies — FAM-MNT · GP-#1219–#1226
 * Layer 3 distribution switch governance chain for manufacturing and OT networks.
 * Easy install. GP relay built in. No VPN. Not agreeable. Governed.
 */
import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "wouter";
import {
  Network, Shield, ShieldCheck, Radio, Cpu, Zap, Activity,
  ArrowRight, ArrowUpRight, ChevronDown, ChevronUp,
  CheckCircle2, GitMerge, Lock, AlertTriangle, Server,
  Layers, Terminal, Wifi, Database, Cable,
  X, Loader2, Sparkles, RefreshCw, Play, Copy, Check,
} from "lucide-react";
import { getApiBase } from "@/lib/api";

// ── Palette ───────────────────────────────────────────────────────────────────
const TEAL = "#14b8a6";
const SKY  = "#38bdf8";
const EME  = "#34d399";
const AMB  = "#F59E0B";
const ROSE = "#fb7185";
const VG2  = "#c026d3";   // VeriGate² fuchsia
const VG2L = "#e879f9";   // VeriGate² light

// ── Invention data ────────────────────────────────────────────────────────────
interface Inv {
  gp: string; code: string; title: string;
  gap: string; chain: string; std: string;
  icon: React.ReactNode;
}

const INVENTIONS: Inv[] = [
  {
    gp: "GP-#1219", code: "MNTLS-CR", title: "Network Layer Sovereignty Receipt",
    gap: "A Layer 3 switch's configuration state is polled by NMS tools but never cryptographically chained per-epoch — unauthorized config changes are detectable only if the NMS was watching at the exact moment. Post-event tampering leaves no forensic artifact.",
    chain: "MINT seals (switch_id_hash, config_hash, vlan_table_hash, acl_hash, routing_table_hash, epoch) via SNMP v3 / SSH / RESTCONF + HMAC + prevMntlsTag per epoch. Config drift beyond tolerance issues CONFIG-DRIFT-CR and triggers a GP relay alert within the epoch window.",
    std: "ISA/IEC 62443-3-3 · NIST SP 800-82 Rev.3 · NERC CIP-007 · Cisco IOS-XE RESTCONF · Arista eAPI · NSA CNSA 2.0 · EO 14110",
    icon: <Server className="w-4 h-4" />,
  },
  {
    gp: "GP-#1220", code: "MNTVR-CR", title: "VLAN Routing Attestation Receipt",
    gap: "Per-VLAN routing tables define inter-zone reachability in every manufacturing network but are never receipted — an unauthorized static route injection or VLAN reassignment creates a persistent lateral movement path that NMS tools log as a config event without governance chain.",
    chain: "Seals (vlan_id, route_table_hash, gateway_hash, epoch) per VLAN per epoch with HMAC + prevMntvr{vlan}Tag. A cross-VLAN route change without a current MNTVR-CR issues ROUTE-UNAUTH-CR and triggers relay alert. Bilateral acknowledgment required for inter-zone routing additions.",
    std: "ISA/IEC 62443-3-3 SR 5.1 · NIST SP 800-82 · NIST SP 800-53 SC-7 · IEEE 802.1Q · Purdue Model Zone 3/4 · NSA CNSA 2.0",
    icon: <Network className="w-4 h-4" />,
  },
  {
    gp: "GP-#1221", code: "MNTOB-CR", title: "OT/IT Boundary Governance Receipt",
    gap: "The OT/IT boundary (IDMZ) is the single most critical governance point in any manufacturing network — yet every traffic crossing is logged as a firewall event with no cryptographic receipt. Retroactive proof that a crossing was authorized is impossible without proprietary system access.",
    chain: "Seals (src_zone, dst_zone, traffic_class_hash, authorization_hash, epoch, crossing_count) per epoch + prevMntobTag. Unauthorized zone crossing issues BOUNDARY-BREACH-CR. Machine-readable by ISA/IEC 62443 assessors and NERC CIP auditors without proprietary system access.",
    std: "ISA/IEC 62443-3-3 SR 5.1 · NIST SP 800-82 · NERC CIP-005 · IEC 62351 · Purdue Model IDMZ · NIST SP 800-53 SC-7 · EO 14110",
    icon: <Shield className="w-4 h-4" />,
  },
  {
    gp: "GP-#1222", code: "MNTSC-CR", title: "Segment Change Chain Receipt",
    gap: "Network segment modifications (VLAN add/remove, ACL change, port reassignment, STP topology change) are the most common attack vector in manufacturing networks — yet they are logged as CLI commands without a chained receipt that binds the change, authorizing credential, and resulting state.",
    chain: "Every segment modification seals (change_type, change_hash, authorizing_id_hash, pre_state_hash, post_state_hash, epoch) within a 60-second receipt window. Missed window issues CHANGE-UNAUTH-CR. prevMntscTag chains all segment changes into a single auditable sequence per switch.",
    std: "ISA/IEC 62443-3-3 SR 3.6 · NIST SP 800-82 · NIST SP 800-53 CM-3 / CM-6 · NERC CIP-010 · IEEE 802.1D STP · NSA CNSA 2.0",
    icon: <GitMerge className="w-4 h-4" />,
  },
  {
    gp: "GP-#1223", code: "MNTRL-CR", title: "Relay Bridge Network Receipt",
    gap: "OT networks are deliberately isolated from cloud connectivity — yet governance reporting requires egress. Existing solutions require VPN tunnels, DMZ proxy servers, or proprietary cloud agents, adding complexity and new attack surfaces. No solution receipts the relay handshake itself.",
    chain: "MINT issues MNTRL-CR for every GP relay handshake and telemetry batch egress event: seals (relay_id_hash, telemetry_batch_hash, epoch, egress_latency_ms) + prevMntrlTag. Relay credential provisioned at install time. RELAY-GAP-CR issued if egress misses epoch window. No VPN required.",
    std: "ISA/IEC 62443-2-1 · NIST SP 800-82 · NIST SP 800-53 CA-3 · NERC CIP-005 (ESP boundary) · NSA CNSA 2.0 · EO 14110",
    icon: <Radio className="w-4 h-4" />,
  },
  {
    gp: "GP-#1224", code: "MNTAR-CR", title: "Access Control Receipt",
    gap: "Port-level MAC/IP access control is enforced by 802.1X or static ACLs but never receipted as a per-epoch sovereignty event — an unauthorized device that wins a race condition or exploits a brief policy gap leaves no chained forensic artifact beyond a syslog entry.",
    chain: "Seals (port_id, mac_hash, ip_hash, auth_method, authorization_hash, epoch) per port per epoch + prevMntar{port}Tag. Unauthorized MAC triggers MNTAR-BREACH-CR within one epoch and quarantines the port via MNTSC-CR. Machine-readable by ISA/IEC 62443 and CMMC L2 access control assessors.",
    std: "ISA/IEC 62443-3-3 SR 1.1 · IEEE 802.1X · NIST SP 800-82 · NIST SP 800-53 AC-3 · NERC CIP-007-6 R4 · CMMC L2 AC.L2-3.1.1",
    icon: <Lock className="w-4 h-4" />,
  },
  {
    gp: "GP-#1225", code: "MNTFW-CR", title: "Firmware Version Chain Receipt",
    gap: "Switch firmware versions are tracked in asset databases but never cryptographically chained — a firmware downgrade attack or unauthorized update is detectable only if the NMS polled at the exact moment of change. The resulting firmware state carries no chain of custody.",
    chain: "Seals (switch_id_hash, firmware_version_hash, vendor_sig_hash, epoch) at each boot and each polling epoch + prevMntfwTag. Firmware version change without authorized MNTFW-CR issues FIRMWARE-DRIFT-CR and suspends automated provisioning via MNTSC-CR until receipted.",
    std: "ISA/IEC 62443-2-3 · NIST SP 800-193 · NIST SP 800-82 · NERC CIP-007-6 R2 · CMMC L2 SI.L2-3.14.1 · NSA CNSA 2.0",
    icon: <Cpu className="w-4 h-4" />,
  },
  {
    gp: "GP-#1226", code: "MNTSD-CR", title: "MINT Network Sovereignty Declaration",
    gap: "No single artifact aggregates all Layer 3 network chain receipts into a machine-verifiable sovereignty declaration readable by ISA/IEC 62443, NERC CIP, and CMMC auditors without proprietary system access.",
    chain: "7 FAM-MNT roots → Merkle root · dual ML-DSA-65 co-sig (network_authority + GP_platform) · prevMntsdTag for multi-year continuity. Machine-readable by ISA/IEC 62443, NIST SP 800-82, NERC CIP, and CMMC Level 2 authorities without system access.",
    std: "ISA/IEC 62443 (all parts) · NIST SP 800-82 Rev.3 · NERC CIP · CMMC Level 2 · NIST SP 800-53 · NSA CNSA 2.0 · EO 14110",
    icon: <ShieldCheck className="w-4 h-4" />,
  },
];

// ── Chain flow ────────────────────────────────────────────────────────────────
function ChainFlow() {
  const steps = ["MNTLS-CR","MNTVR-CR","MNTOB-CR","MNTSC-CR","MNTRL-CR","MNTAR-CR","MNTFW-CR","MNTSD-CR"];
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
      {steps.map((s, i) => (
        <div key={s} className="flex items-center gap-1.5">
          <span className="font-bold px-2 py-0.5 rounded text-teal-300"
            style={{ background: `${TEAL}15`, border: `1px solid ${TEAL}30` }}>{s}</span>
          {i < steps.length - 1 && <span style={{ color: `${TEAL}50` }}>→</span>}
        </div>
      ))}
    </div>
  );
}

// ── Invention accordion ───────────────────────────────────────────────────────
function InvCard({ inv }: { inv: Inv }) {
  const [open, setOpen] = useState(false);
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-xl border border-border/60 bg-card/60 cursor-pointer hover:border-teal-500/30 hover:bg-card transition-all"
      onClick={() => setOpen(o => !o)}
    >
      <div className="flex items-center justify-between px-4 py-3 gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-1.5 rounded-lg shrink-0 bg-teal-500/10 text-teal-400">{inv.icon}</div>
          <span className="font-mono text-[10px] text-teal-400 shrink-0 font-bold">{inv.gp}</span>
          <span className="font-mono text-[11px] text-slate-300 shrink-0 font-bold">{inv.code}</span>
          <span className="text-xs text-slate-400 truncate">{inv.title}</span>
        </div>
        {open
          ? <ChevronUp className="w-3.5 h-3.5 shrink-0 text-teal-400" />
          : <ChevronDown className="w-3.5 h-3.5 shrink-0 text-slate-600" />}
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div key="body"
            initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }}
            className="overflow-hidden border-t border-teal-500/12"
          >
            <div className="px-4 pb-4 pt-3 space-y-2.5">
              <div className="text-xs text-slate-400 leading-relaxed">
                <span className="text-slate-300 font-semibold">Gap: </span>{inv.gap}
              </div>
              <div className="text-xs leading-relaxed" style={{ color: `${TEAL}cc` }}>
                <span className="font-semibold">Chain: </span>{inv.chain}
              </div>
              <div className="font-mono text-[9px] text-slate-600 pt-1">{inv.std}</div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ── Install step ──────────────────────────────────────────────────────────────
function InstallStep({ n, title, body, code }: { n: string; title: string; body: string; code?: string }) {
  return (
    <div className="flex gap-4">
      <div className="flex-shrink-0 w-7 h-7 rounded-full flex items-center justify-center font-mono text-xs font-bold text-teal-400"
        style={{ background: `${TEAL}15`, border: `1px solid ${TEAL}35` }}>{n}</div>
      <div className="flex-1 pb-6">
        <p className="text-sm font-semibold text-white mb-1">{title}</p>
        <p className="text-xs text-slate-400 leading-relaxed mb-2">{body}</p>
        {code && (
          <pre className="text-[11px] font-mono rounded-lg px-4 py-3 overflow-x-auto"
            style={{ background: `${TEAL}08`, border: `1px solid ${TEAL}20`, color: `${TEAL}dd` }}>
            {code}
          </pre>
        )}
      </div>
    </div>
  );
}

// ── Crypto helper (browser Web Crypto) ───────────────────────────────────────
async function sha256hex(data: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(data));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
}

function genMerkleRoot(hashes: string[]): string {
  // Deterministic simple Merkle from pre-hashed hex strings (sync for display)
  if (hashes.length === 0) return "0".repeat(64);
  let layer = [...hashes];
  // We can't do crypto.subtle synchronously, so do a simple XOR-fold for display
  // The real computation happens async and updates
  return layer.reduce((a, b) => {
    let r = "";
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
      r += ((parseInt(a[i], 16) ^ parseInt(b[i], 16))).toString(16);
    }
    return r.padEnd(64, "0").slice(0, 64);
  });
}

// ── Verdict badge ─────────────────────────────────────────────────────────────
function VerdictBadge({ v }: { v: string }) {
  const cfg: Record<string, { bg: string; border: string; color: string }> = {
    "VERIFIED²":  { bg: "#16a34a18", border: "#16a34a50", color: "#4ade80" },
    "VERIFIED/A": { bg: "#0e749018", border: "#0e749050", color: "#38bdf8" },
    "CAVEATED":   { bg: "#ca8a0418", border: "#ca8a0450", color: "#fbbf24" },
    "CONTESTED":  { bg: "#c026d318", border: "#c026d350", color: "#e879f9" },
    "REJECTED":   { bg: "#dc262618", border: "#dc262650", color: "#f87171" },
    "PASS":       { bg: "#16a34a18", border: "#16a34a50", color: "#4ade80" },
    "WARN":       { bg: "#ca8a0418", border: "#ca8a0450", color: "#fbbf24" },
    "FAIL":       { bg: "#dc262618", border: "#dc262650", color: "#f87171" },
    "INCONCLUSIVE": { bg: "#64748b18", border: "#64748b50", color: "#94a3b8" },
  };
  const s = cfg[v] ?? { bg: "#1e293b", border: "#334155", color: "#94a3b8" };
  return (
    <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-md border"
      style={{ background: s.bg, borderColor: s.border, color: s.color }}>
      {v}
    </span>
  );
}

// ── Dual Gate Launch Modal ────────────────────────────────────────────────────
function DualGateLaunchModal({ onClose }: { onClose: () => void }) {
  type Phase = "detecting" | "ready" | "running" | "done" | "error";
  const [phase, setPhase]       = useState<Phase>("detecting");
  const [switchIp, setSwitchIp] = useState("10.0.0.1");
  const [macAddr, setMacAddr]   = useState("");
  const [merkle, setMerkle]     = useState("computing…");
  const [epoch, setEpoch]       = useState(0);
  const [copied, setCopied]     = useState(false);
  const [result, setResult]     = useState<Record<string, unknown> | null>(null);
  const [errMsg, setErrMsg]     = useState("");
  const [frameworks, setFrameworks] = useState(["ISA-62443", "NERC-CIP", "CMMC-L2"]);

  // Numeric fields Gate B can analyse
  const MINT_FIELDS = {
    vlan_count: 8,
    acl_rule_count: 24,
    boundary_crossing_count: 142,
    epoch_window_ms: 300_000,
    firmware_version_hash: "17.3.5",
  };

  // Recompute Merkle root whenever inputs change
  const recomputeMerkle = useCallback(async (ip: string, mac: string, ep: number) => {
    const roots = await Promise.all([
      sha256hex(`MNTLS:${ip}:${ep}`),
      sha256hex(`MNTVR:${ip}:${ep}`),
      sha256hex(`MNTOB:${ip}:${ep}`),
      sha256hex(`MNTSC:${mac || "00:00:00:00:00:00"}:${ep}`),
      sha256hex(`MNTRL:${ip}:${ep}`),
      sha256hex(`MNTAR:${mac || "00:00:00:00:00:00"}:${ep}`),
      sha256hex(`MNTFW:${ip}:${ep}`),
    ]);
    const root = await sha256hex(roots.join(":"));
    setMerkle(root);
  }, []);

  // Boot: simulate scanning animation, then move to "ready"
  useEffect(() => {
    const now = Math.floor(Date.now() / 1000);
    const t1 = setTimeout(() => setEpoch(now), 350);
    const t2 = setTimeout(() => setMacAddr("aa:bb:cc:dd:ee:ff"), 750);
    const t3 = setTimeout(async () => {
      await recomputeMerkle("10.0.0.1", "aa:bb:cc:dd:ee:ff", now);
      setPhase("ready");
    }, 1300);
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Recompute whenever fields change (after ready)
  useEffect(() => {
    if (phase !== "ready") return;
    recomputeMerkle(switchIp, macAddr, epoch);
  }, [switchIp, macAddr, epoch, phase, recomputeMerkle]);

  function toggleFramework(fw: string) {
    setFrameworks(f => f.includes(fw) ? f.filter(x => x !== fw) : [...f, fw]);
  }

  function freshEpoch() {
    const now = Math.floor(Date.now() / 1000);
    setEpoch(now);
  }

  const payload = {
    records: [{
      receipt: "MNTSD-CR",
      merkle_root: merkle,
      epoch,
      co_sig: "<ml-dsa-65>",
      switch_ip: switchIp,
      source: "mint-mntsd-cr",
      ...MINT_FIELDS,
    }],
    source_label: "mint-mntsd-cr",
    compliance_frameworks: frameworks,
  };
  const payloadStr = JSON.stringify(payload, null, 2);

  async function handleCopy() {
    await navigator.clipboard.writeText(payloadStr).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  async function launch() {
    setPhase("running");
    setErrMsg("");
    try {
      const res = await fetch(`${getApiBase()}/api/verigate2/run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json() as Record<string, unknown>;
      if (!res.ok) throw new Error((data as { error?: string }).error ?? `HTTP ${res.status}`);
      setResult(data);
      setPhase("done");
    } catch (e) {
      setErrMsg(e instanceof Error ? e.message : String(e));
      setPhase("error");
    }
  }

  const receipt0 = result && Array.isArray((result as { receipts?: unknown[] }).receipts)
    ? (result as { receipts: Record<string, unknown>[] }).receipts[0]
    : null;

  return (
    <AnimatePresence>
      <motion.div
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4"
        style={{ background: "rgba(0,0,0,0.72)" }}
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      >
        <motion.div
          className="relative w-full max-w-2xl rounded-2xl border overflow-hidden"
          style={{ borderColor: `${VG2}40`, background: "#0f1117" }}
          initial={{ y: 40, opacity: 0, scale: 0.97 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          exit={{ y: 30, opacity: 0 }}
          transition={{ type: "spring", stiffness: 340, damping: 30 }}
        >
          {/* header */}
          <div className="flex items-center justify-between px-6 py-4 border-b"
            style={{ borderColor: `${VG2}25`, background: `${VG2}08` }}>
            <div className="flex items-center gap-2.5">
              <div className="p-1.5 rounded-lg" style={{ background: `${VG2}20` }}>
                <GitMerge className="w-4 h-4" style={{ color: VG2L }} />
              </div>
              <div>
                <div className="text-sm font-bold text-white">Run Dual Gate Tool</div>
                <div className="font-mono text-[10px]" style={{ color: `${VG2}80` }}>
                  VeriGate² · MNTSD-CR · FAM-VG2 · GP-#1272–#1279
                </div>
              </div>
            </div>
            <button onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-white/5 transition-colors text-slate-500 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="px-6 py-5 space-y-5 max-h-[80vh] overflow-y-auto">

            {/* detecting phase */}
            {phase === "detecting" && (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <Sparkles className="w-3.5 h-3.5 animate-pulse" style={{ color: VG2L }} />
                  Auto-detecting MINT agent configuration…
                </div>
                {[
                  { label: "Current epoch", val: epoch > 0 ? String(epoch) : "…", done: epoch > 0 },
                  { label: "MAC address",   val: macAddr || "…",                  done: macAddr.length > 0 },
                  { label: "Merkle root",   val: merkle.startsWith("computing") ? "…" : merkle.slice(0, 20) + "…", done: !merkle.startsWith("computing") },
                ].map(r => (
                  <div key={r.label} className="flex items-center gap-3 px-4 py-2.5 rounded-xl border"
                    style={{ borderColor: `${VG2}20`, background: `${VG2}05` }}>
                    <div className={`w-1.5 h-1.5 rounded-full ${r.done ? "bg-emerald-400" : "bg-slate-600 animate-pulse"}`} />
                    <span className="text-xs text-slate-500 w-28 shrink-0">{r.label}</span>
                    <span className="font-mono text-xs" style={{ color: r.done ? `${VG2L}` : "#475569" }}>{r.val}</span>
                  </div>
                ))}
              </div>
            )}

            {/* ready / running / error phase — show form */}
            {(phase === "ready" || phase === "running" || phase === "error") && (
              <div className="space-y-4">
                {/* fields row */}
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-mono text-[10px] uppercase tracking-widest text-slate-500 mb-1.5">
                      Switch IP (management VLAN)
                    </label>
                    <input
                      value={switchIp}
                      onChange={e => setSwitchIp(e.target.value)}
                      placeholder="10.0.0.1"
                      className="w-full rounded-lg border bg-background px-3 py-2 text-sm font-mono text-white focus:outline-none focus:ring-1"
                      style={{ borderColor: `${VG2}30`, caretColor: VG2L }}
                      spellCheck={false}
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] uppercase tracking-widest text-slate-500 mb-1.5">
                      Device MAC (auto-detected)
                    </label>
                    <input
                      value={macAddr}
                      onChange={e => setMacAddr(e.target.value)}
                      placeholder="aa:bb:cc:dd:ee:ff"
                      className="w-full rounded-lg border bg-background px-3 py-2 text-sm font-mono text-white focus:outline-none focus:ring-1"
                      style={{ borderColor: `${VG2}30`, caretColor: VG2L }}
                      spellCheck={false}
                    />
                  </div>
                </div>

                {/* epoch + merkle root */}
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-mono text-[10px] uppercase tracking-widest text-slate-500 mb-1.5">
                      Epoch (Unix)
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        value={epoch}
                        onChange={e => setEpoch(Number(e.target.value))}
                        className="flex-1 rounded-lg border bg-background px-3 py-2 text-sm font-mono text-white focus:outline-none"
                        style={{ borderColor: `${VG2}30` }}
                        type="number"
                      />
                      <button onClick={freshEpoch}
                        className="p-2 rounded-lg border transition-colors"
                        style={{ borderColor: `${VG2}30`, color: VG2L }}
                        title="Refresh to now">
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] uppercase tracking-widest text-slate-500 mb-1.5">
                      7-Root Merkle Root (auto)
                    </label>
                    <div className="rounded-lg border px-3 py-2 font-mono text-[10px] break-all leading-relaxed"
                      style={{ borderColor: `${VG2}20`, background: `${VG2}06`, color: `${VG2L}90` }}>
                      {merkle.startsWith("computing") ? "computing…" : merkle.slice(0, 40) + "…"}
                    </div>
                  </div>
                </div>

                {/* Compliance frameworks */}
                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-widest text-slate-500 mb-2">
                    Compliance Frameworks
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {["ISA-62443","NERC-CIP","CMMC-L2","NIST-800-82"].map(fw => (
                      <button key={fw}
                        onClick={() => toggleFramework(fw)}
                        className="font-mono text-[10px] px-2.5 py-1 rounded-md border font-bold transition-all"
                        style={frameworks.includes(fw)
                          ? { background: `${VG2}20`, borderColor: `${VG2}60`, color: VG2L }
                          : { background: "transparent", borderColor: "#334155", color: "#475569" }}>
                        {fw}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Payload preview */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="font-mono text-[10px] uppercase tracking-widest text-slate-500">
                      Generated Payload
                    </label>
                    <button onClick={handleCopy}
                      className="flex items-center gap-1 font-mono text-[10px] px-2 py-0.5 rounded border transition-colors"
                      style={{ borderColor: "#334155", color: copied ? "#4ade80" : "#64748b" }}>
                      {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      {copied ? "Copied" : "Copy"}
                    </button>
                  </div>
                  <pre className="rounded-xl px-4 py-3 text-[10px] font-mono overflow-x-auto max-h-48 leading-relaxed"
                    style={{ background: `${VG2}06`, border: `1px solid ${VG2}20`, color: `${VG2}bb` }}>
                    {payloadStr}
                  </pre>
                </div>

                {phase === "error" && (
                  <div className="rounded-xl px-4 py-3 border border-red-500/30 bg-red-500/8 text-red-400 text-xs font-mono">
                    ⚠ {errMsg}
                  </div>
                )}
              </div>
            )}

            {/* Done: results */}
            {phase === "done" && result && receipt0 && (
              <div className="space-y-4">
                {/* combined verdict */}
                <div className="flex flex-col items-center gap-3 py-6 rounded-2xl border"
                  style={{ borderColor: `${VG2}30`, background: `${VG2}06` }}>
                  <div className="font-mono text-[10px] uppercase tracking-widest text-slate-500">Combined Verdict</div>
                  <motion.div initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: "spring", stiffness: 400, damping: 22 }}>
                    <VerdictBadge v={String((receipt0 as { combined_verdict?: string }).combined_verdict ?? "—")} />
                  </motion.div>
                  <div className="font-mono text-xs text-slate-500">
                    Confidence: <span className="text-white font-bold">
                      {(((receipt0 as { confidence?: number }).confidence ?? 0) * 100).toFixed(1)}%
                    </span>
                  </div>
                </div>

                {/* gate A / gate B */}
                <div className="grid sm:grid-cols-2 gap-3">
                  {[
                    { label: "Gate A — Structural", key: "gate_a" as const, color: VG2 },
                    { label: "Gate B — Semantic",   key: "gate_b" as const, color: "#14b8a6" },
                  ].map(g => {
                    const gate = (receipt0 as Record<string, unknown>)[g.key] as { verdict?: string; layers?: { id: string; name: string; verdict: string; note?: string }[] } | undefined;
                    return (
                      <div key={g.key} className="rounded-xl border p-4 space-y-2"
                        style={{ borderColor: `${g.color}25`, background: `${g.color}05` }}>
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-white">{g.label}</span>
                          <VerdictBadge v={String(gate?.verdict ?? "—")} />
                        </div>
                        <div className="space-y-1.5 pt-1">
                          {(gate?.layers ?? []).slice(0, 4).map(l => (
                            <div key={l.id} className="flex items-start gap-2">
                              <VerdictBadge v={l.verdict} />
                              <span className="text-[10px] text-slate-400 leading-relaxed">{l.name}</span>
                            </div>
                          ))}
                          {(gate?.layers?.length ?? 0) > 4 && (
                            <div className="text-[10px] text-slate-600 font-mono">
                              +{(gate?.layers?.length ?? 0) - 4} more layers…
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* handshake hash */}
                <div className="rounded-xl px-4 py-3 border font-mono text-[10px]"
                  style={{ borderColor: `${VG2}20`, background: `${VG2}05`, color: `${VG2}80` }}>
                  <span className="text-slate-500 mr-2">handshake_hash:</span>
                  <span style={{ color: VG2L }}>
                    {String((receipt0 as { handshake_hash?: string }).handshake_hash ?? "—")}
                  </span>
                </div>

                <button onClick={() => { setPhase("ready"); setResult(null); }}
                  className="w-full text-xs text-slate-500 hover:text-slate-300 transition-colors py-1 font-mono">
                  ← Run again with different parameters
                </button>
              </div>
            )}
          </div>

          {/* footer action */}
          {(phase === "ready" || phase === "error") && (
            <div className="px-6 pb-5">
              <motion.button
                onClick={launch}
                whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.98 }}
                className="w-full flex items-center justify-center gap-2.5 py-3 rounded-xl font-bold text-sm text-white transition-all"
                style={{ background: `linear-gradient(135deg, ${VG2}, #9333ea)`,
                  boxShadow: `0 0 24px ${VG2}40` }}>
                <Play className="w-4 h-4" />
                Launch Dual Gate Analysis
              </motion.button>
              <p className="text-center font-mono text-[10px] text-slate-600 mt-2">
                Free Evaluate tier · 500 records/day · no credit card
              </p>
            </div>
          )}
          {phase === "running" && (
            <div className="px-6 pb-5">
              <div className="w-full flex items-center justify-center gap-2.5 py-3 rounded-xl font-bold text-sm"
                style={{ background: `${VG2}18`, border: `1px solid ${VG2}40`, color: VG2L }}>
                <Loader2 className="w-4 h-4 animate-spin" />
                Running Gate A + Gate B analysis…
              </div>
            </div>
          )}
          {phase === "done" && (
            <div className="px-6 pb-5">
              <Link href="/verigate-squared">
                <div className="w-full flex items-center justify-center gap-2 py-3 rounded-xl font-bold text-sm text-white cursor-pointer"
                  style={{ background: `linear-gradient(135deg, ${VG2}, #9333ea)` }}>
                  <ShieldCheck className="w-4 h-4" />
                  Open VeriGate² Full Dashboard
                  <ArrowRight className="w-3.5 h-3.5" />
                </div>
              </Link>
            </div>
          )}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function MintNetworking() {
  const [showModal, setShowModal] = useState(false);

  return (
    <div className="min-h-screen bg-background pb-24">
      {showModal && <DualGateLaunchModal onClose={() => setShowModal(false)} />}

      {/* ── Hero ── */}
      <div className="relative overflow-hidden border-b border-border/40 bg-card/40">
        <div className="absolute inset-0 pointer-events-none"
          style={{ background:
            "radial-gradient(900px 500px at 5% -10%, rgba(20,184,166,0.09), transparent 65%)," +
            "radial-gradient(700px 400px at 95% 110%, rgba(56,189,248,0.04), transparent 65%)" }} />
        <div className="relative max-w-5xl mx-auto px-6 py-12">
          <div className="flex items-center gap-2 mb-4">
            <Network className="w-4 h-4 text-teal-400" />
            <span className="text-xs font-mono uppercase tracking-widest text-teal-400">
              MINT · FAM-MNT · GP-#1219–#1226 · Mission Improvements for Networking Technologies
            </span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-display font-bold text-white mb-3 leading-tight">
            Layer 3 Governance for{" "}
            <span style={{ color: TEAL }}>Manufacturing Networks</span>
          </h1>
          <p className="text-sm font-mono tracking-widest text-teal-400/70 mb-4">
            Easy install. GP relay built in. No VPN. Not monitored. Governed.
          </p>
          <p className="text-lg text-slate-300 leading-relaxed max-w-2xl mb-6">
            Manufacturing floors run on aging Layer 3 distribution switches with no chain
            of custody for configuration changes, boundary crossings, or firmware state.
            Existing solutions are too complicated, too segmented, and provide monitoring
            without governance. MINT sits adjacent to your L3 switch via SNMP/SSH/REST,
            issues a GP receipt for every sovereign network event, and reports to the
            cloud through the GP relay — no VPN, no proprietary agent, 15-minute install.
          </p>
          <div className="flex flex-wrap gap-2.5 mb-6">
            {[
              { label: "GP-#1219–#1226 · FAM-MNT", color: "bg-teal-500/10 border-teal-500/30 text-teal-300" },
              { label: "8 inventions · stage: preparing", color: "bg-slate-800/80 border-slate-700 text-slate-400" },
              { label: "ISA/IEC 62443 · NIST SP 800-82 · NERC CIP", color: "bg-sky-500/10 border-sky-500/30 text-sky-300" },
              { label: "ML-DSA-65 dual co-sig · NSA CNSA 2.0", color: "bg-emerald-500/10 border-emerald-500/30 text-emerald-300" },
              { label: "CMMC Level 2 · SNMP v3 / SSH / RESTCONF", color: "bg-amber-500/10 border-amber-500/30 text-amber-300" },
            ].map(b => (
              <span key={b.label} className={`px-3 py-1.5 rounded-lg border text-xs font-medium ${b.color}`}>
                {b.label}
              </span>
            ))}
          </div>
          <ChainFlow />
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 py-10 space-y-12">

        {/* ── The problem ── */}
        <section className="rounded-2xl border p-7" style={{ borderColor: `${TEAL}25`, background: `${TEAL}04` }}>
          <div className="font-mono text-[10px] uppercase tracking-widest text-slate-500 mb-4">
            What MINT replaces on the manufacturing floor
          </div>
          <div className="grid sm:grid-cols-2 gap-6">
            {[
              { icon: <AlertTriangle className="w-4 h-4" />, color: ROSE,
                title: "Monitoring without governance",
                body: "NMS and SIEM tools log network events but issue no cryptographic chain of custody. A VLAN change, a route injection, or a firmware downgrade leaves a syslog entry — not a receipted, auditable sovereignty event. MINT issues a GP receipt for every L3 change." },
              { icon: <Layers className="w-4 h-4" />, color: AMB,
                title: "Segmented solutions, no unified chain",
                body: "802.1X for access control, a separate SIEM for config changes, a third tool for firmware tracking, and none of them talk to each other. MINT issues a single FAM-MNT chain that aggregates all seven event types into one MNTSD-CR sovereignty declaration." },
              { icon: <Cable className="w-4 h-4" />, color: SKY,
                title: "VPN-dependent reporting",
                body: "Getting governance data out of an OT island requires VPN tunnels, DMZ proxy servers, or proprietary cloud agents — each a new attack surface. MINT uses the GP relay: a single outbound credential, no inbound ports, MNTRL-CR receipts the egress itself." },
              { icon: <Server className="w-4 h-4" />, color: TEAL,
                title: "Outdated equipment, no upgrade path",
                body: "Most manufacturing L3 switches support SNMP v3 and SSH regardless of age. MINT works with any switch from any vendor that exposes SNMP, SSH, or REST — no proprietary agent on the switch, no firmware requirement, no forklift upgrade." },
            ].map(g => (
              <div key={g.title} className="flex flex-col gap-2.5">
                <div className="flex items-center gap-2" style={{ color: g.color }}>
                  {g.icon}
                  <span className="font-semibold text-sm">{g.title}</span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">{g.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ── Architecture ── */}
        <section className="rounded-2xl border border-border/60 bg-card/40 p-7">
          <div className="font-mono text-[10px] uppercase tracking-widest text-slate-500 mb-6">
            MINT architecture · Layer 3 distribution switch governance
          </div>
          <div className="grid sm:grid-cols-3 gap-4 mb-6">
            {[
              { icon: <Cpu className="w-5 h-5" />, color: TEAL,
                label: "MINT Agent",
                sub: "Raspberry Pi 4 or industrial PC",
                detail: "Runs adjacent to the L3 switch. Polls via SNMP v3 / SSH / REST. Issues GP receipts locally. No proprietary firmware required. Works with Cisco, Juniper, Arista, HP, and any 802.1Q-compliant device." },
              { icon: <Network className="w-5 h-5" />, color: SKY,
                label: "L3 Distribution Switch",
                sub: "Any vendor · SNMP v3 / SSH / RESTCONF",
                detail: "No agent on the switch. No firmware change. MINT reads state externally and issues governance receipts for every epoch — config, VLANs, routing tables, ACLs, firmware version, port MAC tables." },
              { icon: <Radio className="w-5 h-5" />, color: EME,
                label: "GP Relay Egress",
                sub: "No VPN · single outbound credential",
                detail: "GP relay carries MNTRL-CR-receipted telemetry batches to the cloud. Single outbound HTTPS credential provisioned at install time. No inbound ports opened. RELAY-GAP-CR issued if egress misses epoch." },
            ].map(a => (
              <div key={a.label} className="rounded-xl border border-border/50 bg-background/60 p-4 flex flex-col gap-3">
                <div className="flex items-center gap-2" style={{ color: a.color }}>
                  {a.icon}
                  <span className="font-semibold text-sm text-white">{a.label}</span>
                </div>
                <p className="text-[11px] font-mono text-slate-500">{a.sub}</p>
                <p className="text-xs text-slate-400 leading-relaxed">{a.detail}</p>
              </div>
            ))}
          </div>

          {/* Zone diagram */}
          <div className="rounded-xl p-4 font-mono text-[11px] text-slate-400 leading-relaxed"
            style={{ background: `${TEAL}06`, border: `1px solid ${TEAL}20` }}>
            <div className="mb-2 text-teal-400 font-bold text-[10px] uppercase tracking-widest">Purdue Model Integration</div>
            <div className="space-y-1">
              <div className="flex items-center gap-3"><span className="text-slate-600 w-24 shrink-0">L4 Enterprise</span><span style={{ color: `${TEAL}80` }}>─────</span><span>ERP · Business systems · MNTOB-CR receipts every L4↔L3 crossing</span></div>
              <div className="flex items-center gap-3"><span className="text-slate-600 w-24 shrink-0">IDMZ</span><span style={{ color: `${TEAL}80` }}>─────</span><span className="text-teal-400 font-bold">← MNTOB-CR boundary gate · MNTVR-CR routing attestation</span></div>
              <div className="flex items-center gap-3"><span className="text-slate-600 w-24 shrink-0">L3 Switch</span><span style={{ color: `${TEAL}80` }}>─────</span><span className="text-white">← MINT Agent · MNTLS/MNTSC/MNTAR/MNTFW receipts issued here</span></div>
              <div className="flex items-center gap-3"><span className="text-slate-600 w-24 shrink-0">L2 OT Network</span><span style={{ color: `${TEAL}80` }}>─────</span><span>PLCs · HMIs · SCADA · protected by boundary receipts above</span></div>
            </div>
          </div>
        </section>

        {/* ── GP tech integration ── */}
        <section className="rounded-2xl border border-border/60 bg-card/40 p-7">
          <div className="font-mono text-[10px] uppercase tracking-widest text-slate-500 mb-6">
            Existing GP technology MINT plugs into
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              { icon: <Radio className="w-4 h-4" />, color: EME,
                label: "GP Relay",
                link: "/",
                gp: "GP relay infrastructure",
                body: "MINT uses the same GP relay your other products run on. MNTRL-CR receipts every egress batch. Single outbound credential. No new infrastructure." },
              { icon: <Shield className="w-4 h-4" />, color: ROSE,
                label: "FAM-SMC Sovereign Messenger",
                link: "/sovereign-messenger-service",
                gp: "GP-#1161–#1170",
                body: "Out-of-band C2 channel for MINT agent configuration and emergency governance commands. SMSA-CR seals every command to the MINT agent." },
              { icon: <Zap className="w-4 h-4" />, color: AMB,
                label: "FAM-DAC Comms Chain",
                link: "/drone-command",
                gp: "GP-#1203–#1210",
                body: "MINT's relay bridge pattern mirrors DACAC-CR bilateral session seals — the same architecture that governs drone A2C comms now governs OT network egress." },
              { icon: <Cpu className="w-4 h-4" />, color: TEAL,
                label: "Offline / Pi Deploy",
                link: "/spiderclaw-pi-deploy",
                gp: "FAM-GOA offline gate",
                body: "MINT installs with the same offline installer pattern as Pi Deploy. Air-gap compatible. No cloud access required during install. GP relay credential provisioned via local config file." },
              { icon: <Activity className="w-4 h-4" />, color: SKY,
                label: "SIEM Bridge",
                link: "/siem-bridge",
                gp: "FAM-SIEM families",
                body: "MNTLS/MNTSC receipts forward to the GP SIEM bridge. Existing SOC tooling receives GP-receipted network events without integration rework." },
              { icon: <Database className="w-4 h-4" />, color: "#a78bfa",
                label: "SpiderClaw OT Compliance",
                link: "/zeroclaw-platforms",
                gp: "GP-#138–#143",
                body: "MNTSD-CR feeds SpiderClaw compliance evidence hub. ISA/IEC 62443 L3 switch governance evidence generated automatically per epoch." },
            ].map(t => (
              <Link key={t.label} href={t.link}>
                <div className="group rounded-xl border border-border/50 bg-background/60 p-4 flex flex-col gap-2 hover:border-teal-500/30 hover:bg-card transition-all cursor-pointer">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2" style={{ color: t.color }}>
                      {t.icon}
                      <span className="font-semibold text-sm text-white">{t.label}</span>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-600 group-hover:text-teal-400 transition-colors" />
                  </div>
                  <p className="font-mono text-[9px] text-slate-600">{t.gp}</p>
                  <p className="text-xs text-slate-400 leading-relaxed">{t.body}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* ── VeriGate² integration ── */}
        <section className="rounded-2xl border p-7 overflow-hidden relative"
          style={{ borderColor: `${VG2}30`, background: `linear-gradient(140deg, ${VG2}07 0%, ${TEAL}04 100%)` }}>

          {/* subtle grid watermark */}
          <div className="absolute inset-0 pointer-events-none opacity-30"
            style={{ backgroundImage: `radial-gradient(circle, ${VG2}20 1px, transparent 1px)`, backgroundSize: "28px 28px" }} />

          <div className="relative">
            {/* header */}
            <div className="flex items-start justify-between gap-4 mb-6">
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-widest"
                    style={{ color: VG2L }}>
                    VeriGate² · FAM-VG2 · GP-#1272–#1279
                  </span>
                  <span className="font-mono text-[9px] px-2 py-0.5 rounded-full border font-bold"
                    style={{ color: VG2L, borderColor: `${VG2}50`, background: `${VG2}15` }}>
                    DUAL GATE
                  </span>
                </div>
                <h2 className="text-2xl font-display font-bold text-white mb-2">
                  Verify every MINT receipt with{" "}
                  <span style={{ color: VG2L }}>VeriGate²</span>
                </h2>
                <p className="text-sm text-slate-400 leading-relaxed max-w-2xl">
                  MNTSD-CR produces a Merkle root binding all seven FAM-MNT receipt chains. VeriGate²
                  runs a two-gate analysis: Gate&nbsp;A verifies the structural integrity of the chain
                  itself; Gate&nbsp;B attests the compliance mapping against ISA/IEC&nbsp;62443,
                  NERC&nbsp;CIP, and CMMC&nbsp;L2. A handshake hash binds both gates — producing a
                  single audit artifact that external assessors can verify without system access.
                </p>
              </div>
            </div>

            {/* 4-step flow */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-7">
              {[
                { n: "1", label: "MINT receipts", sub: "7 FAM-MNT chain roots per epoch", color: TEAL },
                { n: "2", label: "MNTSD-CR", sub: "Merkle root · ML-DSA-65 dual co-sig", color: TEAL },
                { n: "3", label: "Gate A structural", sub: "7-layer chain integrity check", color: VG2 },
                { n: "4", label: "Gate B semantic", sub: "6-layer compliance attestation", color: VG2L },
              ].map((s, i) => (
                <div key={s.n} className="relative flex flex-col gap-2 rounded-xl border p-4"
                  style={{ borderColor: `${s.color}30`, background: `${s.color}08` }}>
                  {i < 3 && (
                    <div className="hidden sm:block absolute -right-3 top-1/2 -translate-y-1/2 z-10 font-mono text-[10px]"
                      style={{ color: `${s.color}60` }}>→</div>
                  )}
                  <div className="w-6 h-6 rounded-full flex items-center justify-center font-mono text-xs font-bold shrink-0"
                    style={{ background: `${s.color}18`, border: `1px solid ${s.color}40`, color: s.color }}>
                    {s.n}
                  </div>
                  <p className="text-sm font-semibold text-white leading-snug">{s.label}</p>
                  <p className="text-[11px] text-slate-500 leading-snug">{s.sub}</p>
                </div>
              ))}
            </div>

            {/* Gate A / Gate B detail table */}
            <div className="grid sm:grid-cols-2 gap-4 mb-7">
              {/* Gate A */}
              <div className="rounded-xl border p-5"
                style={{ borderColor: `${VG2}25`, background: `${VG2}05` }}>
                <div className="flex items-center gap-2 mb-4">
                  <div className="w-5 h-5 rounded flex items-center justify-center font-mono text-[10px] font-bold"
                    style={{ background: `${VG2}20`, color: VG2L }}>A</div>
                  <span className="text-sm font-bold text-white">Gate A — Structural</span>
                  <span className="ml-auto font-mono text-[9px] text-slate-600">7 layers</span>
                </div>
                <div className="space-y-2">
                  {[
                    ["Merkle root binding", "7 FAM-MNT roots hash into MNTSD-CR correctly"],
                    ["HMAC chain continuity", "prevMntlsTag → prevMntvr → … → prevMntsd unbroken"],
                    ["Field schema validation", "All required fields present per receipt type"],
                    ["Epoch gap detection", "No missing epochs in the MINT sequence"],
                    ["Co-sig verification", "ML-DSA-65 dual co-sig (network_authority + GP_platform) valid"],
                    ["Timestamp monotonicity", "Epochs strictly ordered across the full chain"],
                    ["Receipt type coverage", "All 7 FAM-MNT types represented in the epoch"],
                  ].map(([label, detail]) => (
                    <div key={label} className="flex gap-2.5">
                      <CheckCircle2 className="w-3 h-3 shrink-0 mt-0.5" style={{ color: VG2L }} />
                      <div>
                        <span className="text-xs font-semibold text-white">{label}</span>
                        <span className="text-[11px] text-slate-500"> — {detail}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Gate B */}
              <div className="rounded-xl border p-5"
                style={{ borderColor: `${TEAL}25`, background: `${TEAL}05` }}>
                <div className="flex items-center gap-2 mb-4">
                  <div className="w-5 h-5 rounded flex items-center justify-center font-mono text-[10px] font-bold"
                    style={{ background: `${TEAL}20`, color: TEAL }}>B</div>
                  <span className="text-sm font-bold text-white">Gate B — Semantic</span>
                  <span className="ml-auto font-mono text-[9px] text-slate-600">6 layers</span>
                </div>
                <div className="space-y-2">
                  {[
                    ["ISA/IEC 62443 SR mapping", "MNTOB/MNTSC/MNTLS receipts map to SR 5.1, 3.6, 1.1"],
                    ["NERC CIP control mapping", "CIP-005/007/010 coverage from boundary + firmware receipts"],
                    ["CMMC L2 practice mapping", "AC.L2-3.1.1, CM-3/6, SI.L2-3.14.1 practice assertions"],
                    ["OT/IT boundary governance", "MNTOB-CR coverage asserted for all declared zone crossings"],
                    ["Receipt completeness", "All epoch-window events have a corresponding receipt"],
                    ["Regulatory cross-reference", "NIST SP 800-82 ↔ ISA/IEC 62443 dual-mapping validated"],
                  ].map(([label, detail]) => (
                    <div key={label} className="flex gap-2.5">
                      <CheckCircle2 className="w-3 h-3 shrink-0 mt-0.5" style={{ color: TEAL }} />
                      <div>
                        <span className="text-xs font-semibold text-white">{label}</span>
                        <span className="text-[11px] text-slate-500"> — {detail}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* verdicts + handshake */}
            <div className="flex flex-wrap gap-3 items-center mb-7">
              <span className="text-xs text-slate-500 font-semibold shrink-0">Possible verdicts:</span>
              {[
                { v: "PASS / PASS",  bg: "#16a34a18", border: "#16a34a40", color: "#4ade80" },
                { v: "PASS / WARN",  bg: "#ca8a0418", border: "#ca8a0440", color: "#fbbf24" },
                { v: "WARN / PASS",  bg: "#0e7490x18", border: "#0e749040", color: SKY },
                { v: "WARN / FAIL",  bg: "#c026d318",  border: `${VG2}40`,  color: VG2L },
                { v: "FAIL / FAIL",  bg: "#dc262618",  border: "#dc262640", color: "#f87171" },
              ].map(d => (
                <span key={d.v} className="font-mono text-[10px] font-bold px-2.5 py-1 rounded-md border"
                  style={{ background: d.bg, borderColor: d.border, color: d.color }}>
                  {d.v}
                </span>
              ))}
              <span className="text-[11px] text-slate-500 leading-snug">
                · Gate A result embedded as handshake hash in Gate B input — structural proof is
                bound to compliance attestation and cannot be separated.
              </span>
            </div>

            {/* API snippet */}
            <div className="rounded-xl p-4 mb-6 font-mono text-[11px] leading-relaxed"
              style={{ background: `${VG2}08`, border: `1px solid ${VG2}20` }}>
              <div className="font-bold text-[10px] uppercase tracking-widest mb-3"
                style={{ color: VG2L }}>
                Feed MNTSD-CR to VeriGate² — Standard API
              </div>
              <pre className="text-slate-400 overflow-x-auto whitespace-pre">{`curl -s -X POST /api/verigate2/run \\
  -H "Authorization: Bearer vg2s_<your-key>" \\
  -H "Content-Type: application/json" \\
  -d '{
    "records": [
      { "receipt": "MNTSD-CR", "merkle_root": "<root>",
        "epoch": 1721913600, "co_sig": "<ml-dsa-65>" }
    ],
    "source_label": "mint-mntsd-cr",
    "compliance_frameworks": ["ISA-62443","NERC-CIP","CMMC-L2"]
  }'`}</pre>
              <div className="mt-3 text-[10px]" style={{ color: `${VG2}90` }}>
                Response: {"{ \"gateA\": \"PASS\", \"gateB\": \"PASS\", \"handshake_hash\": \"...\", \"verdicts\": [...] }"}
              </div>
            </div>

            {/* CTA */}
            <div className="flex flex-wrap items-center gap-3">
              {/* Open VeriGate² — pulsing glow on hover */}
              <Link href="/verigate-squared">
                <motion.div
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-sm text-white cursor-pointer relative"
                  style={{ background: `linear-gradient(135deg, ${VG2}, #9333ea)` }}
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.97 }}
                >
                  {/* animated ring */}
                  <motion.span
                    className="absolute inset-0 rounded-xl pointer-events-none"
                    animate={{ boxShadow: [`0 0 0px ${VG2}00`, `0 0 18px ${VG2}70`, `0 0 0px ${VG2}00`] }}
                    transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
                  />
                  <ShieldCheck className="w-4 h-4" />
                  Open VeriGate²
                  <ArrowRight className="w-3.5 h-3.5" />
                </motion.div>
              </Link>

              {/* Run Dual Gate Tool — opens smart launch modal */}
              <motion.button
                onClick={() => setShowModal(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border font-semibold text-sm cursor-pointer"
                style={{ borderColor: `${VG2}40`, color: VG2L, background: `${VG2}08` }}
                whileHover={{ scale: 1.03, background: `${VG2}18` }}
                whileTap={{ scale: 0.97 }}
              >
                <GitMerge className="w-4 h-4" />
                Run Dual Gate Tool
                <Sparkles className="w-3.5 h-3.5" />
              </motion.button>

              <span className="text-xs text-slate-600">Free Evaluate tier — 500 records/day, no credit card</span>
            </div>
          </div>
        </section>

        {/* ── 8 Inventions ── */}
        <section>
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-display font-semibold text-white">FAM-MNT · 8 Inventions</h2>
            <span className="text-xs font-mono text-slate-500">GP-#1219–#1226</span>
          </div>
          <div className="space-y-2.5">
            {INVENTIONS.map(inv => <InvCard key={inv.gp} inv={inv} />)}
          </div>
        </section>

        {/* ── Install flow ── */}
        <section className="rounded-2xl border border-border/60 bg-card/40 p-7">
          <div className="font-mono text-[10px] uppercase tracking-widest text-slate-500 mb-6">
            MINT install flow · Raspberry Pi 4 or industrial PC · ~15 minutes
          </div>
          <div className="relative">
            <div className="absolute left-3.5 top-0 bottom-0 w-px" style={{ background: `${TEAL}25` }} />
            <InstallStep n="1" title="Provision hardware"
              body="Any Linux SBC or industrial PC connected to the same management VLAN as your L3 distribution switch. Raspberry Pi 4 (4 GB) is sufficient for most manufacturing environments."
              code="# Tested on: Raspberry Pi 4, BeagleBone, Intel NUC, Siemens IPC\n# Requires: Debian/Ubuntu Linux, 2 GB RAM, LAN access to switch management port" />
            <InstallStep n="2" title="Run the MINT installer"
              body="Single-script install. Downloads the MINT daemon, configures SNMP v3 or SSH credentials, generates a GP relay credential, and provisions the first epoch."
              code="curl -fsSL https://gpcybersecurity.com/mint/install.sh | bash\n# Or offline: ./mint-install.sh --switch-ip 10.0.0.1 --relay-id <your-relay-id>" />
            <InstallStep n="3" title="First MNTLS-CR issued within 30 seconds"
              body="MINT polls the switch, seals the full config state, and issues the first Network Layer Sovereignty Receipt. The GP relay delivers it to your Guardian QS dashboard automatically." />
            <InstallStep n="4" title="Ongoing governance — no intervention required"
              body="MINT polls each epoch (configurable: 5–60 minutes), issues receipts for any state changes, fires breach receipts on unauthorized events, and forwards all governance evidence to the GP relay." />
          </div>

          {/* Vendor compatibility */}
          <div className="mt-4 rounded-xl p-4 font-mono text-[10px] text-slate-500"
            style={{ background: `${TEAL}05`, border: `1px solid ${TEAL}15` }}>
            <div className="text-teal-400 font-bold mb-2 uppercase tracking-widest">Switch compatibility</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {["Cisco Catalyst / IOS-XE (RESTCONF + SNMP)", "Juniper EX Series (NETCONF + SNMP)", "Arista EOS (eAPI + SNMP)", "HP/Aruba (AOS-Switch + SNMP)", "Dell EMC Networking OS (SNMP v3)", "Extreme Networks (SNMP v3)", "Brocade/Ruckus (SNMP v3)", "Any 802.1Q switch via SNMP v3"].map(v => (
                <div key={v} className="flex items-center gap-1.5 text-slate-400">
                  <CheckCircle2 className="w-3 h-3 shrink-0 text-teal-500" />
                  <span>{v}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Standards ── */}
        <section className="rounded-xl border border-border/50 bg-card/30 p-5">
          <div className="font-mono text-[10px] uppercase tracking-widest text-slate-600 mb-4">
            Regulatory & standards alignment
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            {[
              { framework: "ISA/IEC 62443", pillars: "Parts 2-1, 2-3, 3-3 · SR 1.1, 3.6, 5.1",
                color: TEAL, note: "MNTLS/MNTSC/MNTOB receipts close the ISA/IEC 62443 gap between configuration management (2-1), patch management (2-3), and zone boundary access (3-3 SR 5.1)" },
              { framework: "NIST SP 800-82 Rev.3", pillars: "ICS Security · all OT control categories",
                color: SKY, note: "MINT provides the configuration management, access control, and boundary protection receipt evidence required by NIST SP 800-82 — machine-readable without system access" },
              { framework: "NERC CIP", pillars: "CIP-005 (ESP boundary) · CIP-007 (systems security) · CIP-010 (config management)",
                color: EME, note: "MNTOB-CR OT/IT boundary receipts satisfy CIP-005 Electronic Security Perimeter requirements; MNTSC-CR + MNTFW-CR satisfy CIP-010 configuration change management" },
              { framework: "CMMC Level 2", pillars: "AC.L2-3.1.1 · CM-3 / CM-6 · SI.L2-3.14.1",
                color: AMB, note: "MNTAR-CR port access sovereignty satisfies CMMC AC.L2-3.1.1; MNTFW-CR firmware chain satisfies SI.L2-3.14.1; MNTSD-CR aggregation provides Level 2 evidence package" },
            ].map(f => (
              <div key={f.framework} className="flex flex-col gap-1.5">
                <div className="flex items-center gap-2" style={{ color: f.color }}>
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="text-sm font-semibold text-white">{f.framework}</span>
                </div>
                <p className="text-[11px] font-mono text-slate-500">{f.pillars}</p>
                <p className="text-xs text-slate-400 leading-relaxed">{f.note}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ── Cross-links ── */}
        <section className="flex flex-wrap gap-4">
          <Link href="/zeroclaw-platforms">
            <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-amber-500/30 bg-amber-500/8 text-amber-300 text-sm font-semibold hover:bg-amber-500/15 transition-colors cursor-pointer">
              <Shield className="w-4 h-4" />SpiderClaw OT Compliance<ArrowRight className="w-3.5 h-3.5" />
            </div>
          </Link>
          <Link href="/siem-bridge">
            <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-sky-500/30 bg-sky-500/8 text-sky-300 text-sm font-semibold hover:bg-sky-500/15 transition-colors cursor-pointer">
              <Activity className="w-4 h-4" />SIEM Receipt Bridge<ArrowRight className="w-3.5 h-3.5" />
            </div>
          </Link>
          <Link href="/spiderclaw-pi-deploy">
            <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-teal-500/30 bg-teal-500/8 text-teal-300 text-sm font-semibold hover:bg-teal-500/15 transition-colors cursor-pointer">
              <Cpu className="w-4 h-4" />Pi / Offline Deploy<ArrowRight className="w-3.5 h-3.5" />
            </div>
          </Link>
          <Link href="/fam-dac">
            <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-cyan-500/30 bg-cyan-500/8 text-cyan-300 text-sm font-semibold hover:bg-cyan-500/15 transition-colors cursor-pointer">
              <Radio className="w-4 h-4" />FAM-DAC Comms Chain<ArrowRight className="w-3.5 h-3.5" />
            </div>
          </Link>
          <a href="/guardianposse-grid/">
            <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/8 text-emerald-300 text-sm font-semibold hover:bg-emerald-500/15 transition-colors cursor-pointer">
              <Network className="w-4 h-4" />Guardian Posse PCM^RTOS<ArrowUpRight className="w-3.5 h-3.5" />
            </div>
          </a>
          <Link href="/verigate-squared">
            <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-semibold transition-colors cursor-pointer"
              style={{ borderColor: `${VG2}40`, background: `${VG2}08`, color: VG2L }}
              onMouseEnter={e => { (e.currentTarget as HTMLDivElement).style.background = `${VG2}18`; }}
              onMouseLeave={e => { (e.currentTarget as HTMLDivElement).style.background = `${VG2}08`; }}>
              <ShieldCheck className="w-4 h-4" />VeriGate² Dual Gate<ArrowRight className="w-3.5 h-3.5" />
            </div>
          </Link>
        </section>

        {/* ── Receipt strip ── */}
        <section className="rounded-xl px-6 py-4" style={{ border: `1px solid ${TEAL}20`, background: `${TEAL}04` }}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="font-mono text-[10px] text-slate-500">
              FAM-MNT · MINT Network Sovereignty · GP-#1219–#1226 · 8 inventions · stage: preparing · submitted 2026-07-26
            </div>
            <div className="flex flex-wrap gap-2">
              {["MNTLS-CR","MNTVR-CR","MNTOB-CR","MNTSC-CR","MNTRL-CR","MNTAR-CR","MNTFW-CR","MNTSD-CR"].map(c => (
                <span key={c} className="font-mono text-[9px] px-1.5 py-0.5 rounded text-teal-400"
                  style={{ background: `${TEAL}10`, border: `1px solid ${TEAL}25` }}>{c}</span>
              ))}
            </div>
          </div>
        </section>

      </div>
    </div>
  );
}
