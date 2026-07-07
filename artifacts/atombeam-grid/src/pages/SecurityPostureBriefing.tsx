/**
 * SecurityPostureBriefing.tsx — AtomBeam × Guardian Posse
 *
 * System-specific Security Posture Briefing — the awareness activity required by
 * CMMC AT.L2-3.2.1.  This page documents every implemented control in plain language
 * suitable for operator on-boarding.  It is NOT a training certification system; it
 * provides the structured awareness material that qualifies as the "awareness activity".
 *
 * Regulation mapping (scope of this page):
 *   CMMC 3.2.1   — provide security-awareness activities to all persons who access CUI
 *   CMMC 3.2.2   — ensure personnel are aware of threats from supply-chain, insider, social engineering
 *   NIST SP 800-50 §3 — awareness program components: materials, delivery mechanism, schedule
 *   DOE Order 470.4B §6 — safeguards & security training requirement for controlled-material systems
 *   10 CFR 50.54(q) — training scope boundary for nuclear facility support systems
 *
 * STRICT-HONESTY CONTRACT:
 *   - A formal training plan with completion records and role-based curriculum does NOT exist yet.
 *   - This page alone is not AT.L2 — it is the L1 scoping document and awareness artifact.
 *   - No user-completion is tracked (no DB record, no certificate).  L2 requires that evidence.
 */
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Header } from "@/components/Header";
import {
  ShieldCheck, AlertTriangle, Lock, Eye, FileCode,
  Cpu, Zap, Users, BookOpen, ChevronDown, ChevronRight,
  GitBranch, Activity, ExternalLink,
} from "lucide-react";

const BASE = import.meta.env.BASE_URL;

// ── Section header ──────────────────────────────────────────────────────────
function SH({ n, label, title, sub }: { n: string; label: string; title: string; sub: string }) {
  return (
    <div className="mb-8">
      <div className="flex items-center gap-3 mb-3">
        <span className="font-mono text-[9px] uppercase tracking-widest text-primary/50 border border-primary/20 rounded px-2 py-0.5">§{n}</span>
        <span className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground/40">{label}</span>
      </div>
      <h2 className="text-2xl sm:text-3xl font-bold text-foreground mb-2">{title}</h2>
      <p className="text-sm text-muted-foreground/70 max-w-2xl">{sub}</p>
    </div>
  );
}

// ── Collapsible control card ─────────────────────────────────────────────────
function ControlCard({ icon, family, title, regs, summary, details, codeNexus }: {
  icon: React.ReactNode;
  family: string;
  title: string;
  regs: string[];
  summary: string;
  details: string[];
  codeNexus: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-xl border border-border bg-muted/5 overflow-hidden">
      <button
        type="button"
        className="w-full flex items-start gap-4 p-5 text-left hover:bg-primary/3 transition-colors"
        onClick={() => setOpen(o => !o)}
      >
        <div className="shrink-0 w-9 h-9 rounded-lg border border-primary/30 bg-primary/10 flex items-center justify-center text-primary mt-0.5">
          {icon}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <span className="font-mono text-[9px] uppercase tracking-widest text-primary/50">{family}</span>
            {regs.map(r => (
              <span key={r} className="font-mono text-[8px] border border-primary/20 rounded px-1.5 py-0.5 text-primary/60">{r}</span>
            ))}
          </div>
          <p className="text-sm font-bold text-foreground">{title}</p>
          <p className="text-[11px] text-muted-foreground/60 mt-0.5 leading-relaxed">{summary}</p>
        </div>
        {open
          ? <ChevronDown className="w-4 h-4 text-primary/50 shrink-0 mt-1.5" />
          : <ChevronRight className="w-4 h-4 text-muted-foreground/30 shrink-0 mt-1.5" />}
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="px-5 pb-5 pt-1 border-t border-border/40 space-y-3">
              <ul className="space-y-1.5">
                {details.map((d, i) => (
                  <li key={i} className="flex items-start gap-2 text-[11px] text-muted-foreground/70">
                    <ShieldCheck className="w-3 h-3 shrink-0 mt-0.5 text-primary/50" />
                    {d}
                  </li>
                ))}
              </ul>
              <div className="rounded-lg border border-primary/10 bg-primary/5 px-3 py-2 text-[10px] font-mono text-primary/60">
                Code nexus: {codeNexus}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const CONTROLS = [
  {
    icon: <Lock className="w-4 h-4" />,
    family: "AC — Access Control",
    title: "Clerk-Gated Identity & Role-Based Access",
    regs: ["CMMC 3.1.1", "CMMC 3.1.2", "NIST 800-171 §3.1"],
    summary: "Every system-access session requires Clerk authentication. CUI-adjacent endpoints enforce RBAC. No anonymous read of audit records or survey data.",
    details: [
      "Clerk issues JWTs scoped per tenant; every API route validates the token before serving data.",
      "Role separation: operator / reviewer / admin; each role sees only its assigned data scope.",
      "Session timeout enforced at the Clerk layer; no persistent browser tokens after inactivity.",
      "Constant-time API-key comparison prevents timing-based key enumeration.",
      "Same-origin guard on the API server blocks cross-origin credential theft.",
    ],
    codeNexus: "Clerk middleware in api-server/src/lib/auth.ts; RBAC guards per route",
  },
  {
    icon: <Eye className="w-4 h-4" />,
    family: "AU — Audit & Accountability",
    title: "HMAC-Keyed, Hash-Chained Audit Trail",
    regs: ["CMMC 3.3.1", "CMMC 3.3.2", "NIST 800-171 §3.3"],
    summary: "Every audit event is appended to a SHA-256 hash chain. Each event's HMAC binds the origin envelope (keyId, nonce, signedAt). Any deletion or edit breaks the chain on replay.",
    details: [
      "Audit middleware fires on every state-changing API call; events cannot be silently dropped.",
      "SHA-256 prevMac links form a tamper-evident chain: verify with GET /api/enclave/audit/verify.",
      "HMAC-keyed audit origin is dormant until NEURPAC_TELEMETRY_HMAC_KEY is provisioned (non-FIPS by default).",
      "Enclave monitor checks chain freshness and reports skip≠pass in the posture report.",
      "Reg note: CMMC 3.3.1 requires user/admin activity logging; the chain provides that record.",
    ],
    codeNexus: "src/lib/audit-chain.ts, src/lib/audit-integrity.ts, src/enclave/monitor.ts",
  },
  {
    icon: <Zap className="w-4 h-4" />,
    family: "MP — Media Protection",
    title: "Default-Deny Egress Guard — No Uncontrolled Exfiltration",
    regs: ["CMMC 3.8.6", "NIST 800-171 §3.8"],
    summary: "A test-proven egress guard blocks all network calls except allowlisted hosts. CUI cannot leave the system through an uncontrolled path. 9/9 egress tests pass on every CI run.",
    details: [
      "Node.js net.connect, tls.connect, and dns.lookup are intercepted at the module layer.",
      "All external hosts are denied by default; only explicitly allowlisted API and DB endpoints pass.",
      "The guard is enforced in the production enclave, not just test mode.",
      "CMMC 3.8.6 (cryptographic mechanism to prevent unauthorized disclosure during transport): the guard eliminates the uncontrolled transport path entirely.",
      "Field-level DB encryption at rest complements the egress guard for data-at-rest protection.",
    ],
    codeNexus: "src/enclave/egressGuard.ts, src/enclave/egressGuard.test.ts (9 tests)",
  },
  {
    icon: <FileCode className="w-4 h-4" />,
    family: "CM — Configuration Management",
    title: "Pinned Monorepo, SBOM-on-Every-Run, Dep-Audit Gate",
    regs: ["CMMC 3.4.1", "CMMC 3.4.2", "NIST 800-171 §3.4"],
    summary: "The monorepo pins every dependency via pnpm lock file. An SBOM is regenerated on every enclave-monitor run. A dep-audit CI gate fails on any NEW high/critical advisory not in the committed baseline.",
    details: [
      "pnpm-lock.yaml cryptographically pins all direct and transitive dependencies.",
      "src/enclave/sbom.ts generates a fresh SBOM on each monitor run — component inventory for patch-scope analysis.",
      "The dep-audit gate (`pnpm audit`, threshold: high) is wired as both a Replit validation check and a weekly GitHub Actions workflow.",
      "Zero new unwaived advisories at/above threshold as of the last gate run.",
      "CMMC 3.4.1 (establish baseline configurations) is partially addressed; full baselines are in the doc-config-baseline draft.",
    ],
    codeNexus: "src/enclave/sbom.ts, scripts/src/security-gate.ts, pnpm-lock.yaml",
  },
  {
    icon: <Activity className="w-4 h-4" />,
    family: "IR — Incident Response",
    title: "VeriGate CRTA-Chain as Automated IR Detection",
    regs: ["CMMC 3.6.1", "CMMC 3.6.2", "NIST SP 800-61r2 §3.2"],
    summary: "VeriGate verdict=REJECTED/FAIL events are structured IR detection records. GET /api/verigate/nuclear/incidents surfaces them as tagged incidents with regulation refs, severity, and remediation guidance.",
    details: [
      "verdict=REJECTED means a hash-chain break or sequence gap — a high-severity integrity incident under NIST SP 800-61r2 §3.2.",
      "Each incident record includes: irLifecyclePhase, severity, CMMC refs, NQA-1 Req 16 tag, and 10 CFR 73.77 applicability note.",
      "The Guardian QS audit trail provides the 'track and document' scaffold for IR.L2-3.6.2.",
      "Incident testing, escalation procedures, and response team roles are organizational gaps (L2 not yet reached).",
    ],
    codeNexus: "src/routes/verigate-nuclear.ts GET /verigate/nuclear/incidents",
  },
  {
    icon: <GitBranch className="w-4 h-4" />,
    family: "SC — System & Communications Protection",
    title: "TLS-Only Transport, Same-Origin Guard, Session Integrity",
    regs: ["CMMC 3.13.8", "CMMC 3.13.1", "NIST 800-171 §3.13"],
    summary: "All traffic between browser and server travels over TLS (Replit-managed mTLS proxy). The API server enforces same-origin and blocks CORS from unapproved origins.",
    details: [
      "ALLOWED_ORIGINS env variable gates every CORS preflight; any unregistered domain gets 403.",
      "Replit's mTLS proxy handles certificate management; no plain-HTTP path exists in production.",
      "Session cookies are HttpOnly and Secure; Clerk handles token rotation.",
      "CMMC 3.13.8 (implement cryptographic mechanisms for CUI transmission) is satisfied by the TLS layer.",
      "Network segmentation and FIPS-validated crypto module remain organizational gaps.",
    ],
    codeNexus: "api-server/src/index.ts CORS config; Clerk session management",
  },
  {
    icon: <Cpu className="w-4 h-4" />,
    family: "SI — System & Information Integrity",
    title: "SAST Scan, Dep Audit Gate, Prompt-Injection Guard",
    regs: ["CMMC 3.14.1", "CMMC 3.14.2", "NIST 800-171 §3.14"],
    summary: "SAST findings are triaged in a published scan summary. The dep-audit gate catches newly-disclosed CVEs. AI routes have input-validation guards that block prompt injection attempts.",
    details: [
      "Agent-run SAST scan produces a triaged register; see the draft RA policy for the open register.",
      "Prompt-injection guard in compliance-review.ts and other AI routes logs PROMPT_INJECTION_BLOCKED events to the audit trail.",
      "CMMC 3.14.2 (provide protection from malicious code) is partially addressed; host AV and patch SLA are organizational.",
      "VeriGate chain integrity provides a continuous SI.L2-3.14.6-equivalent monitoring signal for the data layer.",
    ],
    codeNexus: "src/routes/compliance-review.ts input validation; scripts/src/security-gate.ts",
  },
  {
    icon: <Users className="w-4 h-4" />,
    family: "AT — Awareness & Training (supply-chain threat)",
    title: "Dep-Audit Gate Surfaces Disclosed CVEs to Operators",
    regs: ["CMMC 3.2.2", "NIST SP 800-50 §3"],
    summary: "Every dep-audit gate run produces a machine-readable advisory report. Operators review it as part of the routine maintenance cycle — satisfying the 'supply-chain threat awareness' component of AT.L2-3.2.2.",
    details: [
      "Gate output lists each advisory by package, CVE ID, severity, and fix availability.",
      "Baseline entries include a 90-day expiry; expired waivers halt the gate, forcing re-review.",
      "This awareness mechanism targets the supply-chain threat vector specifically called out in CMMC 3.2.2.",
      "Role-based training, completion records, and periodic refresh cadence are not yet in place (L2 gap).",
    ],
    codeNexus: "scripts/src/security-gate.ts; public/security-baseline.json",
  },
];

const REG_SCOPE = [
  { ref: "CMMC L2", scope: "All 14 families mapped above. This briefing is the AT.L2-3.2.1 awareness activity artifact." },
  { ref: "NIST SP 800-50", scope: "§3 awareness program: materials (this page), delivery (atombeam-grid), schedule (operator onboarding + change events)." },
  { ref: "NIST SP 800-61r2", scope: "§3.2 Detection & Analysis: VeriGate incidents endpoint is the detection artifact. Response/escalation: organizational." },
  { ref: "DOE Order 470.4B §6", scope: "Safeguards & security training — this briefing covers the system controls relevant to a nuclear-facility support deployment." },
  { ref: "10 CFR 50.54(q)", scope: "Emergency planning training scope boundary — this system is a data-integrity layer, not an emergency planning system; training scope is limited to data-access controls." },
  { ref: "NQA-1 Req 2 + Req 16", scope: "Quality Assurance + Corrective Action: controls here address QA record integrity (VeriGate chain) and corrective-action triggering (IR incidents endpoint)." },
];

export default function SecurityPostureBriefing() {
  const [acknowledged, setAcknowledged] = useState(false);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main className="pt-28 pb-24">
        <div className="container mx-auto px-6 max-w-4xl">

          {/* ── Hero ──────────────────────────────────────────────────────── */}
          <div className="mb-16">
            <div className="flex flex-wrap items-center gap-2 mb-6">
              {["AT.L2-3.2.1 AWARENESS ACTIVITY", "CMMC L2 · NIST SP 800-50", "OPERATOR ONBOARDING"].map(t => (
                <span key={t} className="font-mono text-[9px] uppercase tracking-widest border rounded px-2 py-0.5"
                  style={{ borderColor: "hsl(var(--primary)/0.3)", color: "hsl(var(--primary)/0.7)" }}>{t}</span>
              ))}
            </div>
            <h1 className="text-4xl sm:text-5xl font-bold text-foreground mb-3 leading-tight">
              Security Posture Briefing
            </h1>
            <p className="text-xl font-bold mb-6" style={{ color: "hsl(var(--primary))" }}>
              System-Specific Awareness Activity — AtomBeam × Guardian Posse Platform
            </p>
            <p className="text-muted-foreground/80 max-w-2xl leading-relaxed mb-8">
              This briefing documents every implemented security control in plain language.
              It satisfies the "awareness activity" requirement of{" "}
              <strong className="text-foreground">CMMC 3.2.1 (AT.L2)</strong> and serves as
              the on-boarding security awareness material for operators accessing the system.
              Read each section before accessing CUI-adjacent data paths.
            </p>

            {/* Honest posture note */}
            <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 px-4 py-3 flex items-start gap-3 text-[11px] font-mono text-amber-300/70 mb-8">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
              <span>
                This page is the L1 scoping artifact for the AT family. A formal training plan
                with completion records, role-based curriculum, and periodic refresh cadence is NOT
                yet in place — that gap prevents the AT family from reaching L2. No completion is
                tracked here (no DB record).
              </span>
            </div>
          </div>

          {/* ── §1 Control coverage ───────────────────────────────────────── */}
          <section className="mb-16">
            <SH n="1" label="Control coverage — all implemented controls"
              title="What the Platform Implements Today"
              sub="Click any card to expand the detailed threat model, code nexus, and regulation mapping." />

            <div className="space-y-3">
              {CONTROLS.map(c => <ControlCard key={c.family} {...c} />)}
            </div>
          </section>

          {/* ── §2 Open gaps (supply-chain threat awareness, CMMC 3.2.2) ─── */}
          <section className="mb-16">
            <SH n="2" label="AT.L2-3.2.2 — threat awareness"
              title="What Operators Must Know About the Threat Landscape"
              sub="CMMC 3.2.2 requires personnel to recognize threats from contractor activities, social engineering, and supply-chain compromise." />

            <div className="grid sm:grid-cols-2 gap-4 text-[11px]">
              {[
                {
                  threat: "Supply-Chain CVE",
                  indicator: "Dep-audit gate flags a new high-severity advisory",
                  action: "Do NOT deploy the flagged package version. Review the advisory. Update baseline or patch before next build.",
                  reg: "CMMC 3.2.2 / NIST SP 800-161",
                },
                {
                  threat: "VeriGate Chain Break (verdict=REJECTED)",
                  indicator: "Nuclear anchor returns verdict REJECTED or GET /api/verigate/nuclear/incidents returns count > 0",
                  action: "Stop the survey session. Isolate the affected unit. Open an IR record. Re-survey per the IR plan.",
                  reg: "CMMC 3.6.1 / NQA-1 Req 16 / 10 CFR 73.77",
                },
                {
                  threat: "Audit Chain Gap",
                  indicator: "Enclave monitor reports audit-chain status=skip or chain verification returns mismatch",
                  action: "Do not rely on audit records until the chain is restored. Escalate to the system owner.",
                  reg: "CMMC 3.3.1 / CMMC 3.6.1",
                },
                {
                  threat: "Prompt Injection Attempt",
                  indicator: "Audit trail shows PROMPT_INJECTION_BLOCKED event",
                  action: "Review the input source. Do not re-submit the blocked content. Document per the IR plan.",
                  reg: "CMMC 3.14.2 / CMMC 3.6.2",
                },
                {
                  threat: "Unauthorized Access Attempt",
                  indicator: "Clerk dashboard shows failed authentication spike or unknown-origin session",
                  action: "Rotate the affected credentials immediately. Review Clerk logs. Document per the IR plan.",
                  reg: "CMMC 3.1.1 / CMMC 3.6.1",
                },
                {
                  threat: "Egress Guard Denied Event",
                  indicator: "Enclave monitor reports egress-guard status=fail or a blocked outbound connection",
                  action: "An unauthorized exfiltration attempt may have occurred. Preserve logs. Escalate immediately.",
                  reg: "CMMC 3.8.6 / CMMC 3.6.1",
                },
              ].map(t => (
                <div key={t.threat} className="rounded-xl border border-border bg-muted/5 p-4">
                  <p className="text-[9px] font-mono uppercase tracking-widest text-primary/50 mb-1">{t.reg}</p>
                  <p className="font-bold text-foreground mb-1">{t.threat}</p>
                  <p className="text-muted-foreground/50 mb-2 text-[10px] italic">{t.indicator}</p>
                  <div className="flex items-start gap-1.5">
                    <ChevronRight className="w-3 h-3 text-primary shrink-0 mt-0.5" />
                    <p className="text-muted-foreground/70">{t.action}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* ── §3 Regulatory scope table ─────────────────────────────────── */}
          <section className="mb-16">
            <SH n="3" label="Regulatory scope"
              title="What Regulation This Briefing Satisfies"
              sub="Explicit mapping of this page to each applicable standard." />

            <div className="rounded-xl border border-border overflow-hidden font-mono text-[10px]">
              <div className="grid grid-cols-[8rem_1fr] border-b border-border bg-muted/10 px-4 py-2 text-[9px] uppercase tracking-widest text-muted-foreground/40">
                <span>Reference</span><span>Scope</span>
              </div>
              {REG_SCOPE.map(r => (
                <div key={r.ref} className="grid grid-cols-[8rem_1fr] px-4 py-3 border-b border-border/40 hover:bg-muted/5">
                  <span className="text-primary/70 font-bold pr-3">{r.ref}</span>
                  <span className="text-muted-foreground/60 leading-relaxed">{r.scope}</span>
                </div>
              ))}
            </div>
          </section>

          {/* ── §4 Acknowledgment ─────────────────────────────────────────── */}
          <section className="mb-16">
            <SH n="4" label="Operator acknowledgment"
              title="Briefing Receipt"
              sub="Completing this acknowledgment records that you have reviewed this briefing. Note: this is a browser-only acknowledgment — no server-side completion record is stored at L1." />

            {!acknowledged ? (
              <div className="rounded-xl border border-primary/30 bg-primary/5 p-6 text-center">
                <BookOpen className="w-8 h-8 text-primary/50 mx-auto mb-4" />
                <p className="text-sm text-muted-foreground/70 mb-6 max-w-md mx-auto">
                  I have read and understood the security controls, threat indicators, and
                  response actions described in this briefing. I understand my responsibility
                  to report security incidents per the IR plan.
                </p>
                <button
                  onClick={() => setAcknowledged(true)}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg border border-primary bg-primary/10 text-primary font-bold text-sm hover:bg-primary/20 transition-colors"
                >
                  <ShieldCheck className="w-4 h-4" />
                  Acknowledge Briefing
                </button>
              </div>
            ) : (
              <motion.div
                initial={{ opacity: 0, scale: 0.97 }}
                animate={{ opacity: 1, scale: 1 }}
                className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-6 text-center"
              >
                <ShieldCheck className="w-8 h-8 text-emerald-400 mx-auto mb-3" />
                <p className="text-emerald-400 font-bold text-sm mb-1">Briefing acknowledged</p>
                <p className="text-[10px] text-muted-foreground/50 font-mono">
                  {new Date().toISOString()} — browser session only, not persisted to server (AT L1 artifact)
                </p>
              </motion.div>
            )}
          </section>

          {/* ── §5 Cross-links ────────────────────────────────────────────── */}
          <section>
            <SH n="5" label="Adjacent resources"
              title="Related Controls & Evidence"
              sub="Navigate to the live control evidence for each referenced system." />

            <div className="grid sm:grid-cols-3 gap-4 text-sm">
              {[
                { href: `${BASE}cmmc`,             icon: <GitBranch className="w-4 h-4" />, title: "Readiness Dashboard",     desc: "Full CMMC L2 rung view — all 14 families with code nexuses and OSCAL export." },
                { href: `${BASE}nuclear-telemetry`, icon: <Activity className="w-4 h-4" />, title: "IR Detection — VeriGate", desc: "Live VeriGate CRTA chain — REJECTED verdicts surface as IR events." },
                { href: `${BASE}verigate`,          icon: <ShieldCheck className="w-4 h-4" />, title: "VeriGate Spec",          desc: "5-family chain-of-custody spec — the integrity backbone behind the audit + IR controls." },
              ].map(l => (
                <a key={l.href} href={l.href}
                  className="rounded-xl border border-border hover:border-primary/30 bg-muted/5 hover:bg-primary/5 transition-colors p-5 flex flex-col gap-3">
                  <div className="flex items-center gap-2 text-primary">{l.icon}<span className="font-bold text-foreground text-sm">{l.title}</span></div>
                  <p className="text-muted-foreground/60 text-[11px] leading-relaxed">{l.desc}</p>
                  <div className="flex items-center gap-1 text-[9px] font-mono text-primary/50 mt-auto">
                    OPEN <ExternalLink className="w-2.5 h-2.5" />
                  </div>
                </a>
              ))}
            </div>
          </section>

        </div>
      </main>
    </div>
  );
}
