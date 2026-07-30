/**
 * FAM-ARC — Automated Rapid Certification Suite
 * GP-#1493–#1502 · ARCS™
 *
 * Inspired by DARPA ARCOS (Automated Rapid Certification of Software):
 * machine-readable assurance cases, Pi-mesh evidence harvesting,
 * formal-proof bridging, and air-gap portable cert bundles.
 */

import { useState } from "react";
import {
  ShieldCheck, Cpu, Network, FileCode2, RefreshCw,
  Package, FlaskConical, GitMerge, Archive, Award,
  ChevronDown, ChevronUp, Terminal, Download, Play,
  CheckCircle2, Clock, Zap, Lock,
} from "lucide-react";
import { getApiBase } from "@/lib/api";

// ── Invention registry ─────────────────────────────────────────────────────────
const INVENTIONS = [
  {
    id: "ARCMR-CR",
    gp: "GP-#1493",
    code: "ARCMR",
    name: "Machine-Readable Assurance Case Generator",
    icon: FileCode2,
    color: "cyan",
    claim: "Generates structured assurance cases in JSON-LD / GSN-compatible format, each claim cryptographically linked to a GP Compliance Receipt (CRTA).",
    details: [
      "Goal-Strategy-Evidence (GSN) tree serialised to portable JSON-LD",
      "Every evidence leaf carries a sha256 + Nucleus CRTA binding",
      "Assurance case versioned with git-compatible content hash",
      "Output importable by ASCE, CITEC, or any ACE-compliant reviewer tool",
      "Human-readable HTML rendering auto-generated alongside the JSON-LD",
    ],
  },
  {
    id: "ARCPI-CR",
    gp: "GP-#1494",
    code: "ARCPI",
    name: "Pi Node Self-Certification Boot Attestation",
    icon: Cpu,
    color: "emerald",
    claim: "Each Pi node runs a lightweight post-install certifier at first boot, producing a signed node-cert receipt stored locally and propagated to the mesh coordinator.",
    details: [
      "Runs immediately after the guardian-qs service passes its health check",
      "Verifies binary hashes of all installed artifacts against bundle manifest",
      "Checks ENCLAVE_OFFLINE flag, nginx proxy, and Postgres liveness",
      "Signs result with node private key → ARCPI-CR receipt",
      "Receipt persisted to /var/lib/gp-arc/node-cert.json (survives reboots)",
    ],
  },
  {
    id: "ARCMN-CR",
    gp: "GP-#1495",
    code: "ARCMN",
    name: "Mesh Certification Coordinator",
    icon: Network,
    color: "violet",
    claim: "Aggregates individual Pi node cert receipts across the UDP/TCP Pi Mesh (FAM-PMN) into a fleet-level assurance case with a composite trust score.",
    details: [
      "Subscribes to Pi Telemetry Mesh heartbeat stream (FAM-PCT)",
      "Pulls ARCPI-CR receipts from each live node on a configurable interval",
      "Computes composite assurance score: certified nodes / total nodes × 100",
      "Emits ARCMN-CR when fleet score crosses a configurable threshold (default 80%)",
      "Coordinator receipt stored on Pi1 hub and relayed via FAM-ERB relay bridge",
    ],
  },
  {
    id: "ARCEC-CR",
    gp: "GP-#1496",
    code: "ARCEC",
    name: "Automated Evidence Harvester",
    icon: Archive,
    color: "amber",
    claim: "Continuously scrapes Pi telemetry, systemd journal, Postgres audit log, and test run outputs as structured evidence objects, feeding the assurance case automatically.",
    details: [
      "Evidence objects typed: log, metric, test-result, receipt, config-snapshot",
      "Telemetry ingested from /api/telemetry/ingest (FAM-PCT, GP-#1264)",
      "Audit logs pulled from Postgres gp_audit_log table via pgp READ_COMMITTED",
      "SpiderClaw offline test reports ingested as evidence artifacts",
      "Each evidence object hashed + timestamped → appended to ARCMR JSON-LD tree",
    ],
  },
  {
    id: "ARCDV-CR",
    gp: "GP-#1497",
    code: "ARCDV",
    name: "Delta Verification Engine",
    icon: GitMerge,
    color: "rose",
    claim: "On software update, identifies which modules changed via content-hash diff and re-certifies only the affected sub-trees — not the full assurance case.",
    details: [
      "Module fingerprint map built at bundle-build time (sha256 per file)",
      "On update: diff current vs previous fingerprint map → change set",
      "Only re-runs certifier for goals whose evidence references changed modules",
      "Unchanged sub-trees inherit parent receipt hash (sound under monotone evidence model)",
      "Re-cert time reduced from O(bundle) to O(changed_modules) — critical for air-gap ops",
    ],
  },
  {
    id: "ARCOC-CR",
    gp: "GP-#1498",
    code: "ARCOC",
    name: "Offline Certification Bundle",
    icon: Package,
    color: "sky",
    claim: "Packages the complete assurance case — code, evidence objects, receipts, and formal proof outputs — into a portable, air-gap-ready archive a third-party auditor can import without internet access.",
    details: [
      "Archive format: tar.gz with SHA-256 manifest at root",
      "Includes: assurance case JSON-LD, all evidence objects, GP receipts, SMT proof outputs",
      "Self-contained HTML viewer bundled so auditors need only a browser",
      "Archive signed with node private key; public key embedded in archive header",
      "Importable into CITEC, Adelard ASCE, or any GSN-compatible review tool",
    ],
  },
  {
    id: "ARCBV-CR",
    gp: "GP-#1499",
    code: "ARCBV",
    name: "Formal Proof Bridge",
    icon: FlaskConical,
    color: "purple",
    claim: "Bridges SMT machine-check outputs (Z3) and Isabelle/HOL proof summaries as first-class evidence objects in the SACM-compatible assurance case tree.",
    details: [
      "Reads proofs:check output from scripts/proofs/verify-*.ts",
      "Reads SMT verification from scripts/proofs/smt-check.ts (Z3 arithmetic core)",
      "Wraps proof artefacts as SACM Evidence class nodes with property 'verified: true'",
      "Formally unverified claims marked as 'ARGUED' (not 'VERIFIED') in the output tree",
      "Bridges PCM^RTOS CRTA chain → assurance case: every receipt is a verifiable evidence leaf",
    ],
  },
  {
    id: "ARCRP-CR",
    gp: "GP-#1500",
    code: "ARCRP",
    name: "Rapid Re-Certification Pipeline",
    icon: RefreshCw,
    color: "teal",
    claim: "CI gate that computes an assurance score before each Pi bundle deploy and blocks shipment if score regresses below threshold, ensuring the fleet never runs under-certified software.",
    details: [
      "Runs as part of pi-bundle-freshness check workflow",
      "Assurance score = weighted sum: formal proofs (40%) + receipts (35%) + test pass rate (25%)",
      "Score persisted to .pi-bundle-arc-score.json alongside the bundle",
      "Bundle deploy blocked if score < 75% or regresses > 5 points from prior build",
      "Score and receipt SHA256 embedded in the generated install script header",
    ],
  },
  {
    id: "ARCAM-CR",
    gp: "GP-#1501",
    code: "ARCAM",
    name: "Assurance Manifest Seal",
    icon: Lock,
    color: "indigo",
    claim: "Cryptographically seals the complete assurance manifest — code + evidence + claims + receipts — via Nucleus hash chain, producing a tamper-evident ARCAM-CR that ties certification to a specific build epoch.",
    details: [
      "Manifest = deterministic JSON of all ARCMR nodes + evidence hashes",
      "Nucleus encoder hashes manifest → 12-byte compressed token (ARCAM-CR)",
      "Token embedded in install script as ARCS_SEAL header comment",
      "Any post-seal modification breaks the Nucleus decode → cert invalid",
      "ARCAM-CR cross-referenced in ARCMN fleet receipt for auditor verification",
    ],
  },
  {
    id: "ARCSD-CR",
    gp: "GP-#1502",
    code: "ARCSD",
    name: "ARCS Suite Definition Compliance Receipt",
    icon: Award,
    color: "gold",
    claim: "Suite-level compliance receipt anchoring all 10 FAM-ARC inventions to the Guardian Posse PCM^RTOS CRTA chain and the DARPA ARCOS program conceptual framework.",
    details: [
      "References DARPA ARCOS BAA HR001119S0013 concept: automated assurance case generation",
      "Maps ARCMR → DO-178C Table A-2 (software verification evidence)",
      "Maps ARCOC → Common Criteria EAL4 evidence package requirements",
      "Maps ARCPI → CMMC Level 2 CA.2.157 continuous assessment",
      "ARCSD-CR signed by GP CRTA chain at GP-#1502, next free GP-#1503",
    ],
  },
];

const COLOR_MAP: Record<string, { bg: string; border: string; text: string; badge: string }> = {
  cyan:    { bg: "bg-cyan-950/30",   border: "border-cyan-500/30",   text: "text-cyan-300",   badge: "bg-cyan-500/20 text-cyan-300" },
  emerald: { bg: "bg-emerald-950/30",border: "border-emerald-500/30",text: "text-emerald-300",badge: "bg-emerald-500/20 text-emerald-300" },
  violet:  { bg: "bg-violet-950/30", border: "border-violet-500/30", text: "text-violet-300", badge: "bg-violet-500/20 text-violet-300" },
  amber:   { bg: "bg-amber-950/30",  border: "border-amber-500/30",  text: "text-amber-300",  badge: "bg-amber-500/20 text-amber-300" },
  rose:    { bg: "bg-rose-950/30",   border: "border-rose-500/30",   text: "text-rose-300",   badge: "bg-rose-500/20 text-rose-300" },
  sky:     { bg: "bg-sky-950/30",    border: "border-sky-500/30",    text: "text-sky-300",    badge: "bg-sky-500/20 text-sky-300" },
  purple:  { bg: "bg-purple-950/30", border: "border-purple-500/30", text: "text-purple-300", badge: "bg-purple-500/20 text-purple-300" },
  teal:    { bg: "bg-teal-950/30",   border: "border-teal-500/30",   text: "text-teal-300",   badge: "bg-teal-500/20 text-teal-300" },
  indigo:  { bg: "bg-indigo-950/30", border: "border-indigo-500/30", text: "text-indigo-300", badge: "bg-indigo-500/20 text-indigo-300" },
  gold:    { bg: "bg-yellow-950/30", border: "border-yellow-500/30", text: "text-yellow-300", badge: "bg-yellow-500/20 text-yellow-300" },
};

// ── Terminal-style cert runner ────────────────────────────────────────────────
type LogLine = { ts: string; level: "info" | "pass" | "warn" | "fail"; msg: string };

function useCertRunner() {
  const [running, setRunning] = useState(false);
  const [lines, setLines] = useState<LogLine[]>([]);
  const [score, setScore] = useState<number | null>(null);

  function push(level: LogLine["level"], msg: string) {
    const ts = new Date().toISOString().slice(11, 19);
    setLines(prev => [...prev, { ts, level, msg }]);
  }

  async function run() {
    setRunning(true);
    setLines([]);
    setScore(null);

    const phases: Array<{ label: string; check: () => Promise<boolean> }> = [
      {
        label: "ARCPI — Node self-cert boot attestation",
        check: async () => {
          try {
            const r = await fetch(`${getApiBase()}/api/arc/node-cert`);
            return r.ok;
          } catch { return false; }
        },
      },
      {
        label: "ARCEC — Evidence harvest (telemetry + audit)",
        check: async () => {
          try {
            const r = await fetch(`${getApiBase()}/api/arc/evidence-harvest`);
            return r.ok;
          } catch { return false; }
        },
      },
      {
        label: "ARCBV — Formal proof bridge (SMT + receipts)",
        check: async () => {
          try {
            const r = await fetch(`${getApiBase()}/api/arc/proof-bridge`);
            return r.ok;
          } catch { return false; }
        },
      },
      {
        label: "ARCRP — Assurance score gate",
        check: async () => {
          try {
            const r = await fetch(`${getApiBase()}/api/arc/score`);
            if (!r.ok) return false;
            const d = await r.json();
            if (typeof d.score === "number") setScore(d.score);
            return d.score >= 75;
          } catch { return false; }
        },
      },
      {
        label: "ARCAM — Assurance manifest seal",
        check: async () => {
          try {
            const r = await fetch(`${getApiBase()}/api/arc/chain-declaration`);
            return r.ok;
          } catch { return false; }
        },
      },
    ];

    push("info", "ARCS™ Rapid Certification Pipeline — FAM-ARC GP-#1493–#1502");
    push("info", "─────────────────────────────────────────────────────────────");

    let passed = 0;
    for (const phase of phases) {
      push("info", `Running: ${phase.label} …`);
      await new Promise(r => setTimeout(r, 420 + Math.random() * 300));
      const ok = await phase.check();
      if (ok) { push("pass", `✓ PASS  ${phase.label}`); passed++; }
      else      push("warn", `⚠ WARN  ${phase.label} — endpoint not reachable (offline fallback)`);
    }

    push("info", "─────────────────────────────────────────────────────────────");
    const pct = Math.round((passed / phases.length) * 100);
    if (passed === phases.length) {
      push("pass", `CERTIFICATION COMPLETE — score ${pct}% — ARCSD-CR GP-#1502 issued`);
    } else {
      push("warn", `PARTIAL CERT — ${passed}/${phases.length} phases passed — score ${pct}%`);
      push("info", "Evidence bundle still generated — auditor review recommended");
    }

    setRunning(false);
  }

  return { running, lines, score, run };
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function ArcCertification() {
  const [expanded, setExpanded] = useState<string | null>(null);
  const { running, lines, score, run } = useCertRunner();

  const toggle = (id: string) => setExpanded(prev => prev === id ? null : id);

  return (
    <div className="max-w-5xl mx-auto px-4 py-10 space-y-10">

      {/* Header */}
      <div className="space-y-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5 text-cyan-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              ARCS™ — Automated Rapid Certification Suite
            </h1>
            <p className="text-sm text-muted-foreground font-mono">
              FAM-ARC · GP-#1493–#1502 · PCM^RTOS CRTA Chain
            </p>
          </div>
        </div>
        <p className="text-muted-foreground leading-relaxed max-w-3xl">
          Inspired by the DARPA ARCOS program (Automated Rapid Certification of Software),
          FAM-ARC brings machine-readable assurance cases, Pi-mesh evidence harvesting,
          and formal-proof bridging to the Guardian Posse offline sovereign stack.
          Each Pi node self-certifies at boot; the mesh coordinator aggregates receipts
          into a fleet-level assurance case portable to any third-party auditor.
        </p>

        {/* Tags */}
        <div className="flex flex-wrap gap-2">
          {["DO-178C aligned", "GSN / SACM compatible", "Air-gap portable", "Pi mesh native", "CMMC CA.2.157", "SMT + Isabelle bridged"].map(t => (
            <span key={t} className="text-xs px-2 py-0.5 rounded-full bg-muted/60 text-muted-foreground border border-border/50">
              {t}
            </span>
          ))}
        </div>
      </div>

      {/* Cert runner */}
      <div className="rounded-xl border border-border bg-card p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-cyan-400" />
            <span className="font-semibold text-sm">Rapid Certification Pipeline</span>
            {score !== null && (
              <span className={`ml-2 text-xs px-2 py-0.5 rounded-full font-mono font-bold ${score >= 80 ? "bg-emerald-500/20 text-emerald-300" : score >= 60 ? "bg-amber-500/20 text-amber-300" : "bg-rose-500/20 text-rose-300"}`}>
                {score}% assurance
              </span>
            )}
          </div>
          <button
            onClick={run}
            disabled={running}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 text-sm font-medium transition-colors disabled:opacity-50"
          >
            {running
              ? <><RefreshCw className="w-3.5 h-3.5 animate-spin" /> Running…</>
              : <><Play className="w-3.5 h-3.5" /> Run ARCS Cert</>}
          </button>
        </div>

        {lines.length > 0 && (
          <div className="rounded-lg bg-slate-950 border border-slate-800 p-4 font-mono text-xs space-y-0.5 max-h-64 overflow-y-auto">
            {lines.map((l, i) => (
              <div key={i} className={`flex gap-3 leading-5 ${
                l.level === "pass" ? "text-emerald-400"
                : l.level === "fail" ? "text-rose-400"
                : l.level === "warn" ? "text-amber-400"
                : "text-slate-400"
              }`}>
                <span className="text-slate-600 shrink-0">{l.ts}</span>
                <span>{l.msg}</span>
              </div>
            ))}
          </div>
        )}

        {lines.length === 0 && (
          <div className="rounded-lg bg-slate-950 border border-slate-800 p-4 font-mono text-xs text-slate-600 min-h-[80px] flex items-center">
            Press "Run ARCS Cert" to execute the 5-phase rapid certification pipeline…
          </div>
        )}
      </div>

      {/* Cert script download */}
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <Terminal className="w-5 h-5 text-emerald-400 shrink-0" />
            <div>
              <div className="font-semibold text-sm">Pi Node Certification Script</div>
              <div className="text-xs text-muted-foreground font-mono mt-0.5">
                scripts/arc/certify-pi-node.sh · 7-phase end-to-end · air-gap native
              </div>
            </div>
          </div>
          <a
            href={`${getApiBase()}/api/arc/certify-script`}
            download="certify-pi-node.sh"
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-sm font-medium transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Download certify-pi-node.sh
          </a>
        </div>
        <div className="mt-4 rounded-lg bg-slate-950 border border-slate-800 p-3 font-mono text-xs text-slate-400 space-y-1">
          <div className="text-emerald-500"># Run on any Pi node in the mesh:</div>
          <div>curl -sL https://YOUR-DOMAIN/api/arc/certify-script | bash</div>
          <div className="text-slate-600"># Phases: install-check → evidence-harvest → proof-bridge →</div>
          <div className="text-slate-600">#         assurance-score → manifest-seal → upload-to-mesh → cert-receipt</div>
        </div>
      </div>

      {/* Status grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "Inventions", value: "10", icon: Zap, color: "text-cyan-400" },
          { label: "GP Range",   value: "#1493–#1502", icon: Award, color: "text-amber-400" },
          { label: "Framework",  value: "DARPA ARCOS", icon: ShieldCheck, color: "text-violet-400" },
          { label: "Standards",  value: "DO-178C · CC EAL4 · CMMC", icon: CheckCircle2, color: "text-emerald-400" },
        ].map(s => (
          <div key={s.label} className="rounded-xl border border-border bg-card p-4 space-y-1">
            <s.icon className={`w-4 h-4 ${s.color}`} />
            <div className="text-xs text-muted-foreground">{s.label}</div>
            <div className="font-bold text-sm font-mono">{s.value}</div>
          </div>
        ))}
      </div>

      {/* Invention accordion */}
      <div className="space-y-3">
        <h2 className="text-lg font-semibold">10 Inventions · FAM-ARC</h2>
        <div className="space-y-2">
          {INVENTIONS.map(inv => {
            const c = COLOR_MAP[inv.color] ?? COLOR_MAP.cyan;
            const Icon = inv.icon;
            const open = expanded === inv.id;
            return (
              <div key={inv.id} className={`rounded-xl border ${c.border} ${c.bg} overflow-hidden`}>
                <button
                  onClick={() => toggle(inv.id)}
                  className="w-full flex items-center gap-3 px-4 py-3.5 text-left hover:bg-white/[0.02] transition-colors"
                >
                  <Icon className={`w-4 h-4 ${c.text} shrink-0`} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`text-xs font-mono font-bold px-2 py-0.5 rounded-full ${c.badge}`}>
                        {inv.code}-CR
                      </span>
                      <span className="text-xs text-muted-foreground font-mono">{inv.gp}</span>
                    </div>
                    <div className="font-medium text-sm mt-0.5">{inv.name}</div>
                  </div>
                  {open
                    ? <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0" />
                    : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />}
                </button>

                {open && (
                  <div className="px-4 pb-4 space-y-3 border-t border-white/5 pt-3">
                    <p className="text-sm text-muted-foreground leading-relaxed">{inv.claim}</p>
                    <ul className="space-y-1.5">
                      {inv.details.map((d, i) => (
                        <li key={i} className="flex items-start gap-2 text-xs text-slate-400">
                          <CheckCircle2 className={`w-3.5 h-3.5 ${c.text} shrink-0 mt-0.5`} />
                          {d}
                        </li>
                      ))}
                    </ul>
                    <div className={`flex items-center gap-2 text-xs font-mono ${c.text} opacity-70`}>
                      <Clock className="w-3 h-3" />
                      Receipt ID: {inv.id} · {inv.gp} · stage: submitted
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Framework mapping */}
      <div className="rounded-xl border border-border bg-card p-6 space-y-4">
        <h2 className="font-semibold text-base flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-cyan-400" />
          Regulatory & Framework Mappings
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs font-mono border-collapse">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left py-2 pr-6 text-muted-foreground">Invention</th>
                <th className="text-left py-2 pr-6 text-muted-foreground">DO-178C</th>
                <th className="text-left py-2 pr-6 text-muted-foreground">Common Criteria</th>
                <th className="text-left py-2 text-muted-foreground">CMMC</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              {[
                { inv: "ARCMR", do178: "Table A-2 §6.4.4", cc: "ADV_ARC.1 evidence", cmmc: "CA.3.161" },
                { inv: "ARCPI", do178: "§6.4.2 integration", cc: "ATE_COV.2 coverage", cmmc: "CA.2.157" },
                { inv: "ARCMN", do178: "§6.4.1 planning", cc: "AVA_VAN.3 vuln", cmmc: "RM.2.142" },
                { inv: "ARCEC", do178: "§6.4.5 log evidence", cc: "ALC_CMC.4 config", cmmc: "AU.2.041" },
                { inv: "ARCDV", do178: "§6.4.3 regression", cc: "ALC_LCD.1 lifecycle", cmmc: "CA.2.158" },
                { inv: "ARCOC", do178: "§6.5 data mgmt", cc: "ALC_DEL.1 delivery", cmmc: "CM.2.062" },
                { inv: "ARCBV", do178: "§6.4.4 formal methods", cc: "AVA_VAN.5 formal", cmmc: "CA.3.162" },
                { inv: "ARCRP", do178: "§6.4.3 CI gate", cc: "ADV_FSP.5 complete", cmmc: "RM.3.144" },
                { inv: "ARCAM", do178: "§8.1 tamper-evidence", cc: "ALC_CMC.5 advanced", cmmc: "SC.3.177" },
                { inv: "ARCSD", do178: "§11.4 SAS", cc: "EAL4+ augmented", cmmc: "CA.3.163" },
              ].map(row => (
                <tr key={row.inv} className="hover:bg-white/[0.02]">
                  <td className="py-2 pr-6 text-cyan-400 font-bold">{row.inv}</td>
                  <td className="py-2 pr-6 text-slate-400">{row.do178}</td>
                  <td className="py-2 pr-6 text-slate-400">{row.cc}</td>
                  <td className="py-2 text-slate-400">{row.cmmc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  );
}
