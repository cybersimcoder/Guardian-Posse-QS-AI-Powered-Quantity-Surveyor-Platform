/**
 * /compliance-mesh-orchestration
 * FAM-CMO — Compliance Mesh Orchestration (GP-#1924–#1933)
 *
 * 10-receipt orchestration layer that accepts tagged receipt heads from any
 * FAM family and composes them into a unified, framework-specific audit
 * package. One CMOH-CR submitted to a CMMC C3PAO or NRC inspector instead
 * of 40 individual receipts from 10 different families.
 * Patent application: GP-NP-101 (provisional, § 119(e)).
 */
import { useState } from "react";
import { Link } from "wouter";
import { motion } from "framer-motion";
import {
  Layers, Map, Activity, CheckSquare, Wrench,
  BarChart3, Anchor, Send, Clock, ShieldCheck, ChevronRight,
} from "lucide-react";
import { PageMeta } from "@/components/PageMeta";

const INVENTIONS = [
  {
    abbrev: "CMOA", gp: "GP-#1924", num: "CMO-I",
    icon: <Layers className="w-5 h-5" />, color: "violet",
    title: "Audit Package Assembler",
    why: "40 individual receipts from 10 families become one sealed package for the assessor",
    desc: "CMOA-CR accepts receipt chain-head tags from any number of FAM families and assembles them into a framework-specific audit package: CMMC L1/L2, NIST RMF, NRC 10 CFR 73.54, or DOE O 205.1C. The target framework identifier and version are sealed alongside the contributing family heads — the same receipt tags cannot be resubmitted to a different framework without a new CMOA-CR. The assembly event itself is sealed.",
    seal: "CMOA-n = HMAC(K, packageId ∥ framework ∥ frameworkVersion ∥ familyTagsHash ∥ assembledAt ∥ issuedAt ∥ prevCmoaTag)",
    standard: "CMMC L1/L2 · NIST RMF · NRC 10 CFR 73.54 · DOE O 205.1C",
  },
  {
    abbrev: "CMOF", gp: "GP-#1925", num: "CMO-II",
    icon: <Map className="w-5 h-5" />, color: "cyan",
    title: "Framework Mapper",
    why: "Each receipt is mapped to the specific control it satisfies — no manual cross-referencing",
    desc: "CMOF-CR maps every contributing receipt code to the exact control requirement it satisfies: FRSB-CR → EO 14028 § 4(e); ZTAH-CR → CMMC SC.3; RCVH-CR → CMMC RE.2; SDRD-CR → CMMC IR.6; LGCA-CR → NIST AU-2. The control mapping version hash is sealed — when NIST issues SP 800-171 Rev. 3 updates, a new CMOF-CR is issued against the same underlying receipts without any family needing to change.",
    seal: "CMOF-n = HMAC(K, packageId ∥ cmoaTag ∥ mappingVersion ∥ controlCount ∥ controlMappingHash ∥ issuedAt ∥ prevCmofTag)",
    standard: "CMMC Assessment Process v2.0 · NIST SP 800-171 Rev. 3 · NRC RG 5.71",
  },
  {
    abbrev: "CMOD", gp: "GP-#1926", num: "CMO-III",
    icon: <Activity className="w-5 h-5" />, color: "amber",
    title: "Drift Detector",
    why: "The assessor sees exactly which families changed since the last sealed package",
    desc: "CMOD-CR compares current family receipt chain heads to the last sealed CMOA-CR. Any family whose head has changed since package assembly produces CMOD-CR with DRIFT_DETECTED — the exact families that drifted, the prior heads, and the current heads are all in the receipt. A CISO can present CMOD-CR with zero drift to prove the compliance posture has been stable since the last assessment.",
    seal: "CMOD-n = HMAC(K, packageId ∥ cmoaTag ∥ driftedFamilies ∥ driftHash ∥ checkedAt ∥ issuedAt ∥ prevCmodTag)",
    standard: "CMMC Assessment Process v2.0 § 3.4 · NIST SP 800-137 (ISCM)",
  },
  {
    abbrev: "CMOC", gp: "GP-#1927", num: "CMO-IV",
    icon: <CheckSquare className="w-5 h-5" />, color: "emerald",
    title: "Control Coverage",
    why: "Every gap is sealed before the assessor arrives — no surprises during audit",
    desc: "CMOC-CR seals the control coverage matrix: for each requirement in the target framework, which receipt satisfies it and which are missing. Uncovered controls produce CMOC-CR with GAP and a gap code. A CMOC-CR with FULL_COVERAGE and zero gaps is the pre-assessment readiness certification. A POAM that claims a control is covered must reference a CMOC-CR with that control in the covered set.",
    seal: "CMOC-n = HMAC(K, packageId ∥ cmofTag ∥ controlsTotal ∥ controlsCovered ∥ gapsHash ∥ verdict ∥ issuedAt ∥ prevCmocTag)",
    standard: "CMMC L2 · NIST SP 800-171 Rev. 3 · NIST SP 800-53 CA-7",
  },
  {
    abbrev: "CMOR", gp: "GP-#1928", num: "CMO-V",
    icon: <Wrench className="w-5 h-5" />, color: "red",
    title: "Remediation Record",
    why: "A closed POAM item must reference a sealed receipt — a text note is not sufficient",
    desc: "CMOR-CR seals each remediation action against a CMOC-CR gap: the control that was uncovered, the remediation action taken, the evidence receipt generated (a new family receipt tag), and the re-verification verdict. A POAM item claiming to be closed references CMOR-CR — without it, the closure is an assertion, not evidence. The remediation chain is sealed separately from the underlying family receipt so each can be audited independently.",
    seal: "CMOR-n = HMAC(K, remediationId ∥ packageId ∥ cmocTag ∥ gapControl ∥ actionHash ∥ evidenceTag ∥ verificationVerdict ∥ issuedAt ∥ prevCmorTag)",
    standard: "CMMC POAM Process · NIST SP 800-171A · OMB M-21-31",
  },
  {
    abbrev: "CMOS", gp: "GP-#1929", num: "CMO-VI",
    icon: <BarChart3 className="w-5 h-5" />, color: "teal",
    title: "Score Composite",
    why: "One sealed composite score across all families — not a dashboard screenshot",
    desc: "CMOS-CR seals the composite posture score derived from all contributing family head receipts: ZTA fleet posture (ZTAH-CR) + firmware provenance score (FRSP-CR) + SDR MTTD/MTTR (SDRD-CR) + recovery RTO achievement (RCVH-CR) + log coverage drift (LGDV-CR) → single weighted composite. The scoring model version hash is sealed — a scoring model update requires a new CMOS-CR so score changes are attributable to either posture or model.",
    seal: "CMOS-n = HMAC(K, packageId ∥ scoreComponentsHash ∥ compositeScore ∥ scoringModelVersion ∥ issuedAt ∥ prevCmosTag)",
    standard: "CMMC Scoring Methodology · NIST SP 800-137 Tier 4",
  },
  {
    abbrev: "CMOV", gp: "GP-#1930", num: "CMO-VII",
    icon: <Anchor className="w-5 h-5" />, color: "violet",
    title: "Version Anchor",
    why: "The compliance posture at time of assessment is reproducible, not reconstructed",
    desc: "CMOV-CR seals the specific chain-head version of every contributing family at the exact moment an audit package is assembled — a point-in-time snapshot of the entire sovereign stack. A C3PAO assessor asking 'what state were your controls in on August 6?' receives a CMOV-CR: the FAM-ZTA chain head on that date, the FAM-FRS chain head, the FAM-LAG chain head — all sealed. Not reconstructed from logs. Reproducible.",
    seal: "CMOV-n = HMAC(K, packageId ∥ cmoaTag ∥ familyVersionsHash ∥ assembledAt ∥ issuedAt ∥ prevCmovTag)",
    standard: "CMMC Assessment Process v2.0 § 2.1 · NIST SP 800-137 Tier 3",
  },
  {
    abbrev: "CMOP", gp: "GP-#1931", num: "CMO-VIII",
    icon: <Send className="w-5 h-5" />, color: "primary",
    title: "Package Publisher",
    why: "An audit package cannot be silently re-routed to a different assessor",
    desc: "CMOP-CR seals the publication event of a CMOA-CR package to a specific assessor or regulatory body: recipient identity hash, transmission timestamp, delivery method, and the acknowledgement receipt hash. Publishing the same package to a different recipient requires a new CMOP-CR — preventing silent re-routing of a package approved for one framework to a different framework body without the package owner's knowledge.",
    seal: "CMOP-n = HMAC(K, packageId ∥ cmoaTag ∥ recipientHash ∥ deliveryMethod ∥ transmittedAt ∥ ackReceiptHash ∥ issuedAt ∥ prevCmopTag)",
    standard: "CMMC Submission Process · NIST SP 800-53 CA-2",
  },
  {
    abbrev: "CMOE", gp: "GP-#1932", num: "CMO-IX",
    icon: <Clock className="w-5 h-5" />, color: "orange",
    title: "Evidence Expiry",
    why: "Evidence TTL is sealed — an expired receipt without renewal is a detectable gap",
    desc: "CMOE-CR seals the evidence time-to-live for each contributing receipt per framework: ZTAH-CR may expire in 24 hours for a real-time posture assessment; FRSA-CR may be valid for 90 days for a supply-chain audit; RCVT-CR drill results may be valid for 12 months. Automated re-assessment is scheduled and sealed when CMOE-CR is issued. An expired receipt without renewal produces a CMOD-CR DRIFT_DETECTED on the next check.",
    seal: "CMOE-n = HMAC(K, packageId ∥ evidenceExpiryMapHash ∥ nextReassessmentTs ∥ expiringControlsCount ∥ issuedAt ∥ prevCmoeTag)",
    standard: "CMMC Assessment Process v2.0 § 4.2 · NIST SP 800-137 § 4.1",
  },
  {
    abbrev: "CMOH", gp: "GP-#1933", num: "CMO-X",
    icon: <ShieldCheck className="w-5 h-5" />, color: "emerald",
    title: "Orchestration Head",
    why: "Ten families, one receipt — the complete sovereign compliance stack in one submission",
    desc: "CMOH-CR is the terminal composite receipt of the entire FAM-CMO family. It anchors the full orchestration cycle — assembly, mapping, drift detection, coverage, remediation, scoring, versioning, publication, and expiry management — under one HMAC. A CMMC C3PAO, NRC inspector, or DOE auditor receives a single CMOH-CR traceable all the way down to the FRSH-CR firmware hash on a specific SovereignPi node. The chain is complete.",
    seal: "CMOH-n = HMAC(K, packageId ∥ cmoaTag ∥ cmofTag ∥ cmodTag ∥ cmocTag ∥ cmorTag ∥ cmosTag ∥ cmovTag ∥ cmopTag ∥ cmoeTag ∥ issuedAt ∥ prevCmohTag)",
    standard: "CMMC L1/L2 · NIST RMF · NRC 10 CFR 73.54 · DOE O 205.1C · IEC 62443 FL-3",
  },
];

const COLOR_MAP: Record<string, { badge: string; border: string; bg: string; icon: string }> = {
  violet:  { badge: "text-violet-400", border: "border-violet-500/30", bg: "bg-violet-500/5", icon: "bg-violet-500/15 border-violet-500/30 text-violet-400" },
  cyan:    { badge: "text-cyan-400",   border: "border-cyan-500/30",   bg: "bg-cyan-500/5",   icon: "bg-cyan-500/15 border-cyan-500/30 text-cyan-400"   },
  amber:   { badge: "text-amber-400",  border: "border-amber-500/30",  bg: "bg-amber-500/5",  icon: "bg-amber-500/15 border-amber-500/30 text-amber-400" },
  emerald: { badge: "text-emerald-400",border: "border-emerald-500/30",bg: "bg-emerald-500/5",icon: "bg-emerald-500/15 border-emerald-500/30 text-emerald-400"},
  red:     { badge: "text-red-400",    border: "border-red-500/30",    bg: "bg-red-500/5",    icon: "bg-red-500/15 border-red-500/30 text-red-400"     },
  teal:    { badge: "text-teal-400",   border: "border-teal-500/30",   bg: "bg-teal-500/5",   icon: "bg-teal-500/15 border-teal-500/30 text-teal-400"   },
  orange:  { badge: "text-orange-400", border: "border-orange-500/30", bg: "bg-orange-500/5", icon: "bg-orange-500/15 border-orange-500/30 text-orange-400" },
  primary: { badge: "text-indigo-400", border: "border-indigo-500/30", bg: "bg-indigo-500/5", icon: "bg-indigo-500/15 border-indigo-500/30 text-indigo-400" },
};

const CONTRIBUTING_FAMILIES = [
  { code: "ZTAH-CR", family: "FAM-ZTA", control: "CMMC SC.3 / SP 800-207" },
  { code: "FRSA-CR", family: "FAM-FRS", control: "EO 14028 § 4(e)" },
  { code: "SDRD-CR", family: "FAM-SDR", control: "CMMC IR.6" },
  { code: "RCVH-CR", family: "FAM-RCV", control: "CMMC RE.2" },
  { code: "LGCA-CR", family: "FAM-LAG", control: "NIST AU-2" },
  { code: "OTNH-CR", family: "FAM-OTN", control: "IEC 62443 FL-3" },
  { code: "ZTRL-CR", family: "FAM-ZTA", control: "CMMC AC.1" },
  { code: "FRSP-CR", family: "FAM-FRS", control: "NIST SP 800-193 § 3.3" },
];

export default function ComplianceMeshOrchestration() {
  const [active, setActive] = useState<string | null>(null);
  const activeInv = INVENTIONS.find((i) => i.abbrev === active);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <PageMeta
        title="FAM-CMO — Compliance Mesh Orchestration — Guardian Posse"
        description="10-receipt cross-family audit orchestration: assemble, map, detect drift, measure coverage, remediate, score, version-anchor, publish, and expire — one CMOH-CR for the assessor."
      />

      <section className="relative overflow-hidden border-b border-border/30 pt-16 pb-14 px-6">
        <div className="absolute inset-0 bg-gradient-to-br from-violet-950/25 via-background to-background pointer-events-none" />
        <div className="relative max-w-4xl mx-auto text-center space-y-5">
          <div className="flex flex-wrap gap-2 justify-center">
            <span className="text-[12px] font-mono border border-violet-500/50 text-violet-400 rounded px-2 py-0.5">10 INVENTIONS</span>
            <span className="text-[12px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-0.5">GP-#1924–#1933</span>
            <span className="text-[12px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-0.5">GP-NP-101 · § 119(e)</span>
            <span className="text-[12px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-0.5">CMMC · NIST RMF · NRC · DOE</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-none">
            FAM-CMO<br />
            <span className="text-violet-400">Compliance Mesh<br />Orchestration</span>
          </h1>
          <p className="text-base text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            The final assembly layer. Ten receipts that accept tagged chain-heads from every other FAM family
            and compose them into a single framework-specific audit package. A CMMC C3PAO, NRC inspector,
            or DOE auditor receives one CMOH-CR — cryptographically traceable all the way down to the
            firmware hash on a specific SovereignPi node.
          </p>
          <div className="flex flex-wrap gap-4 justify-center">
            {[
              { val: "10", sub: "receipts", label: "CMOA → CMOH full chain" },
              { val: "1", sub: "submission", label: "CMOH-CR replaces 40+ individual receipts" },
              { val: "4", sub: "frameworks", label: "CMMC · NIST RMF · NRC · DOE" },
            ].map((s) => (
              <div key={s.label} className="rounded-xl border border-violet-500/20 bg-violet-500/5 p-4 min-w-[130px] text-center">
                <p className="text-2xl font-black text-violet-400">{s.val}</p>
                <p className="text-[12px] text-muted-foreground/60 mt-0.5">{s.sub}</p>
                <p className="text-[10px] font-mono text-muted-foreground/40 mt-0.5">{s.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Contributing family mapping strip */}
      <section className="max-w-5xl mx-auto px-6 pt-8">
        <div className="rounded-xl border border-border/30 bg-muted/5 p-5">
          <p className="text-[11px] font-mono uppercase tracking-widest text-muted-foreground mb-3">
            Receipt families that feed into CMOH-CR
          </p>
          <div className="flex flex-wrap gap-2">
            {CONTRIBUTING_FAMILIES.map((f) => (
              <div key={f.code} className="rounded-lg border border-border/30 bg-card px-3 py-2 text-[11px]">
                <span className="font-mono font-bold text-foreground/80">{f.code}</span>
                <span className="text-muted-foreground/50 mx-1.5">·</span>
                <span className="text-muted-foreground/60">{f.family}</span>
                <span className="text-muted-foreground/40 ml-1">→ {f.control}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="max-w-5xl mx-auto px-6 py-10">
        <p className="text-[11px] font-mono uppercase tracking-widest text-muted-foreground mb-6">
          Select a receipt to expand →
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {INVENTIONS.map((inv, i) => {
            const c = COLOR_MAP[inv.color];
            const isActive = active === inv.abbrev;
            return (
              <motion.button
                key={inv.abbrev}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.06 }}
                onClick={() => setActive(isActive ? null : inv.abbrev)}
                className={`rounded-xl border p-4 text-left transition-all ${c.border} ${c.bg} ${isActive ? "ring-2 ring-current" : "hover:brightness-110"}`}
              >
                <div className={`w-8 h-8 rounded-lg border flex items-center justify-center mb-2.5 ${c.icon}`}>
                  {inv.icon}
                </div>
                <div className={`font-mono text-[9px] font-bold uppercase tracking-wider mb-0.5 ${c.badge}`}>{inv.num}</div>
                <div className="text-sm font-bold text-foreground leading-tight">{inv.abbrev}-CR</div>
                <div className="text-[11px] text-muted-foreground mt-1 leading-snug">{inv.title}</div>
              </motion.button>
            );
          })}
        </div>

        {activeInv && (() => {
          const c = COLOR_MAP[activeInv.color];
          return (
            <motion.div key={activeInv.abbrev} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
              className={`mt-6 rounded-xl border p-6 ${c.border} ${c.bg}`}>
              <div className={`font-mono text-[10px] font-bold uppercase tracking-widest mb-2 ${c.badge}`}>
                {activeInv.abbrev}-CR · {activeInv.gp} · {activeInv.num}
              </div>
              <h2 className="text-xl font-black text-foreground mb-1">{activeInv.title}</h2>
              <p className={`text-sm font-semibold mb-3 ${c.badge}`}>{activeInv.why}</p>
              <p className="text-sm text-muted-foreground leading-relaxed mb-4">{activeInv.desc}</p>
              <div className="rounded-lg bg-black/30 border border-border/20 px-4 py-3 mb-4">
                <p className="font-mono text-[10px] text-muted-foreground/60 mb-1">RECEIPT CONSTRUCTION</p>
                <code className="font-mono text-[11px] text-emerald-400 break-all">{activeInv.seal}</code>
              </div>
              <p className="font-mono text-[10px] text-muted-foreground/60">
                REGULATORY ANCHOR: <span className="text-foreground/60">{activeInv.standard}</span>
              </p>
            </motion.div>
          );
        })()}
      </section>

      <section className="max-w-5xl mx-auto px-6 pb-16 flex flex-wrap gap-3">
        <Link href="/sovereign-recovery-continuity">
          <a className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
            <ChevronRight className="w-3.5 h-3.5 rotate-180" /> FAM-RCV Recovery
          </a>
        </Link>
        <Link href="/ot-network-sovereignty">
          <a className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
            FAM-OTN OT Network Sovereignty <ChevronRight className="w-3.5 h-3.5" />
          </a>
        </Link>
        <Link href="/patent-wall">
          <a className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
            Full IP Moat · 942 inventions <ChevronRight className="w-3.5 h-3.5" />
          </a>
        </Link>
      </section>
    </div>
  );
}
