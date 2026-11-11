/**
 * /sovereign-recovery-continuity
 * FAM-RCV — Sovereign Recovery & Continuity (GP-#1914–#1923)
 *
 * 10-receipt chain completing the NIST CSF "Recover" function.
 * After FAM-SDR detects and responds to an incident, FAM-RCV seals the
 * recovery — from backup verification through restore execution, continuity
 * operations activation, post-recovery posture, and regulatory notification.
 * No CSF function left uncovered. Patent application: GP-NP-100 (§ 119(e)).
 */
import { useState } from "react";
import { Link } from "wouter";
import { motion } from "framer-motion";
import {
  Database, Clock, CheckCircle, PlayCircle, ShieldCheck,
  ChevronRight, BarChart3, Radio, Bell, Archive,
} from "lucide-react";
import { PageMeta } from "@/components/PageMeta";

const INVENTIONS = [
  {
    abbrev: "RCVB", gp: "GP-#1914", num: "RCV-I",
    icon: <Database className="w-5 h-5" />, color: "primary",
    title: "Backup Verification Receipt",
    why: "An unencrypted backup creates a sealed compliance finding — not a hidden gap",
    desc: "RCVB-CR seals each backup job with the checksum manifest hash, encryption algorithm, and encryption key digest. An unencrypted backup doesn't just fail — it produces RCVB-CR with ENCRYPTION_MISSING, creating an auditable sealed finding that the backup exists but the encryption is absent. A regulator doesn't need to trust the operator's claim that 'all backups are encrypted' — the chain either has RCVB-CR with encryption sealed, or it doesn't.",
    seal: "RCVB-n = HMAC(K, backupId ∥ nodeId ∥ checksumManifestHash ∥ encryptionAlgo ∥ encKeyDigest ∥ backupSizeBytes ∥ backupTs ∥ issuedAt ∥ prevRcvbTag)",
    standard: "NIST SP 800-34 Rev. 1 · CMMC RE.1 · NRC 10 CFR 73.54",
  },
  {
    abbrev: "RCVR", gp: "GP-#1915", num: "RCV-II",
    icon: <Clock className="w-5 h-5" />, color: "amber",
    title: "Recovery Point Receipt",
    why: "A restore from before the sealed RPO cannot happen silently",
    desc: "RCVR-CR seals the designated RPO timestamp and the policy version in effect. Any restore from a backup point earlier than the sealed RPO produces a chain discrepancy — the restore's source timestamp is outside the RPO window. An operator claiming they restored from 'the most recent backup' but actually restoring from three days ago is detectable without any audit trail other than the sealed chain.",
    seal: "RCVR-n = HMAC(K, systemId ∥ rpoTimestamp ∥ rpoWindowHours ∥ policyVersionHash ∥ lastVerifiedBackupId ∥ issuedAt ∥ prevRcvrTag)",
    standard: "NIST SP 800-34 Rev. 1 § 3.5 · CMMC RE.2",
  },
  {
    abbrev: "RCVT", gp: "GP-#1916", num: "RCV-III",
    icon: <CheckCircle className="w-5 h-5" />, color: "emerald",
    title: "Recovery Test Receipt",
    why: "A recovery plan that's never been tested is not a recovery plan — and now that's provable",
    desc: "RCVT-CR seals the periodic recovery drill: the system tested, the RTO target in seconds, the actual recovery time achieved, and a PASS/FAIL verdict. COOP plans require documented, tested recovery procedures — RCVT-CR is that documentation. A regulator asking 'when did you last test recovery and what was the result?' receives a sealed drill record, not a document from a shared drive.",
    seal: "RCVT-n = HMAC(K, drillId ∥ systemId ∥ rtoTargetSeconds ∥ actualRtoSeconds ∥ verdict ∥ dataIntegrityVerified ∥ drillDate ∥ issuedAt ∥ prevRcvtTag)",
    standard: "NIST SP 800-34 § 3.7 · FEMA COOP · CMMC RE.2",
  },
  {
    abbrev: "RCVX", gp: "GP-#1917", num: "RCV-IV",
    icon: <PlayCircle className="w-5 h-5" />, color: "cyan",
    title: "Restore Execution Receipt",
    why: "What was restored, from which backup, by whom, in how long — sealed before the system restarts",
    desc: "RCVX-CR seals each restore operation: the source backup ID (chained to RCVB-CR), the destination state hash after restore, the operator identity hash, and the duration. The sealed record exists before the system restarts — there is no window where the restore happened but wasn't recorded. A post-incident forensics question about 'which backup was used?' has a sealed answer.",
    seal: "RCVX-n = HMAC(K, restoreId ∥ backupId ∥ rcvbTag ∥ destStateHash ∥ operatorHash ∥ durationSeconds ∥ issuedAt ∥ prevRcvxTag)",
    standard: "NIST SP 800-61 Rev. 2 § 3.4 · CMMC IR.6",
  },
  {
    abbrev: "RCVD", gp: "GP-#1918", num: "RCV-V",
    icon: <ShieldCheck className="w-5 h-5" />, color: "violet",
    title: "Data Integrity Receipt",
    why: "The restored data matches the backup — not the operator's assumption that it does",
    desc: "RCVD-CR seals the post-restore data integrity verification: the expected checksum hash from RCVB-CR, the observed checksum hash after restore, a PASS/FAIL verdict, and a discrepancy count. A restore that silently landed corrupted data passes all application-level tests until a specific record is accessed. RCVD-CR provides cryptographic proof the restored data matches the sealed backup checksum.",
    seal: "RCVD-n = HMAC(K, restoreId ∥ rcvxTag ∥ expectedChecksumHash ∥ observedChecksumHash ∥ verdict ∥ discrepancyCount ∥ issuedAt ∥ prevRcvdTag)",
    standard: "NIST SP 800-184 § 3.4 · CMMC RE.2",
  },
  {
    abbrev: "RCVS", gp: "GP-#1919", num: "RCV-VI",
    icon: <CheckCircle className="w-5 h-5" />, color: "teal",
    title: "System Validation Receipt",
    why: "The recovered system re-enters compliance — not just 'online'",
    desc: "RCVS-CR is the post-restore compliance sweep: it seals the FAM-LAG log chain restart (LGCA-CR), the FAM-SDR re-initialisation (SDRA-CR), the ZTA posture reset (ZTAH-CR), and the FAM-RMF compliance re-run (CCPI-CR). A system that's 'online' but whose log chain is broken, whose ZTA posture hasn't been re-assessed, or whose compliance baseline hasn't been re-run is a liability. RCVS-CR proves the sweep happened.",
    seal: "RCVS-n = HMAC(K, validationId ∥ restoreId ∥ lgcaTag ∥ sdraTag ∥ ztahTag ∥ ccpiTag ∥ validationVerdict ∥ issuedAt ∥ prevRcvsTag)",
    standard: "NIST SP 800-184 · NIST SP 800-137 · CMMC RE.2",
  },
  {
    abbrev: "RCVP", gp: "GP-#1920", num: "RCV-VII",
    icon: <BarChart3 className="w-5 h-5" />, color: "emerald",
    title: "Post-Recovery Posture Receipt",
    why: "The system is compliant after recovery — not just running",
    desc: "RCVP-CR seals the system posture after full recovery: the RCVS-CR validation tag, the ZTAH-CR fleet posture tag, the posture score, open incident count, controls verified count, and an overall verdict. CMMC RE.2 requires demonstrated restoration of capabilities — RCVP-CR is that demonstration, sealed and independently verifiable without relying on internal reporting.",
    seal: "RCVP-n = HMAC(K, incidentId ∥ rcvsTag ∥ ztahTag ∥ postureScore ∥ openIncidents ∥ controlsVerified ∥ verdict ∥ issuedAt ∥ prevRcvpTag)",
    standard: "CMMC RE.2 · NIST SP 800-184 · NIST CSF Recover",
  },
  {
    abbrev: "RCVO", gp: "GP-#1921", num: "RCV-VIII",
    icon: <Radio className="w-5 h-5" />, color: "orange",
    title: "Continuity Operations Receipt",
    why: "COOP activation within the required RTO is sealed — not claimed",
    desc: "RCVO-CR seals continuity-of-operations activation events: the trigger event ID, the RTO target in seconds, the actual activation time achieved, the alternate site ID, and the COOP plan version hash. A CISA or NRC inspector asking 'was your continuity plan activated within the required timeframe?' receives a sealed record — not a timeline reconstructed from emails after the fact.",
    seal: "RCVO-n = HMAC(K, coopId ∥ triggerEventId ∥ rtoTargetSeconds ∥ actualActivationSecs ∥ alternateSiteId ∥ coopPlanVersionHash ∥ issuedAt ∥ prevRcvoTag)",
    standard: "FEMA COOP FCD-1 · CMMC RE.2 · NRC 10 CFR 50.54(x)",
  },
  {
    abbrev: "RCVE", gp: "GP-#1922", num: "RCV-IX",
    icon: <Bell className="w-5 h-5" />, color: "red",
    title: "Event Notification Receipt",
    why: "Regulatory notifications are sealed with a timestamp — the 72-hour window is provable",
    desc: "RCVE-CR seals regulatory notifications issued during a recovery event: NRC 10 CFR 50.72 4-hour / 8-hour / 24-hour event notifications, CISA mandatory cyber incident reporting (within 72 hours), and DOE occurrence reporting. The notification timestamp, the regulatory body, and the 'within-window' boolean are all sealed. No ambiguity about whether the notification was timely — the chain either has RCVE-CR withinWindow=true, or it doesn't.",
    seal: "RCVE-n = HMAC(K, notificationId ∥ incidentId ∥ regulatoryBody ∥ notificationTs ∥ windowHours ∥ withinWindow ∥ reportHash ∥ issuedAt ∥ prevRcveTag)",
    standard: "NRC 10 CFR 50.72 · CISA 6-hour reporting · DOE O 232.2A",
  },
  {
    abbrev: "RCVH", gp: "GP-#1923", num: "RCV-X",
    icon: <Archive className="w-5 h-5" />, color: "primary",
    title: "Recovery Head Receipt",
    why: "The complete backup-to-compliance lifecycle is one sealed audit record",
    desc: "RCVH-CR is the terminal receipt of the FAM-RCV family and the final link completing the NIST CSF across all five functions. It anchors the full recovery lifecycle: backup verification, restore execution, data integrity, system validation, post-recovery posture, COOP activation, and regulatory notification — all linked under one sealed head. A CMMC assessor, NRC inspector, or DOE auditor receives a single RCVH-CR that is cryptographically traceable to every step in the recovery.",
    seal: "RCVH-n = HMAC(K, recoveryId ∥ incidentId ∥ rcvbTag ∥ rcvxTag ∥ rcvsTag ∥ rcvpTag ∥ rcveTag ∥ totalDurationSeconds ∥ verdict ∥ issuedAt ∥ prevRcvhTag)",
    standard: "CMMC RE.1/RE.2 · NIST SP 800-184 · NIST CSF Recover (all subcategories)",
  },
];

const COLOR_MAP: Record<string, { badge: string; border: string; bg: string; icon: string }> = {
  primary: { badge: "text-indigo-400", border: "border-indigo-500/30", bg: "bg-indigo-500/5", icon: "bg-indigo-500/15 border-indigo-500/30 text-indigo-400" },
  amber:   { badge: "text-amber-400",  border: "border-amber-500/30",  bg: "bg-amber-500/5",  icon: "bg-amber-500/15 border-amber-500/30 text-amber-400" },
  emerald: { badge: "text-emerald-400",border: "border-emerald-500/30",bg: "bg-emerald-500/5",icon: "bg-emerald-500/15 border-emerald-500/30 text-emerald-400"},
  cyan:    { badge: "text-cyan-400",   border: "border-cyan-500/30",   bg: "bg-cyan-500/5",   icon: "bg-cyan-500/15 border-cyan-500/30 text-cyan-400"   },
  violet:  { badge: "text-violet-400", border: "border-violet-500/30", bg: "bg-violet-500/5", icon: "bg-violet-500/15 border-violet-500/30 text-violet-400" },
  teal:    { badge: "text-teal-400",   border: "border-teal-500/30",   bg: "bg-teal-500/5",   icon: "bg-teal-500/15 border-teal-500/30 text-teal-400"   },
  orange:  { badge: "text-orange-400", border: "border-orange-500/30", bg: "bg-orange-500/5", icon: "bg-orange-500/15 border-orange-500/30 text-orange-400" },
  red:     { badge: "text-red-400",    border: "border-red-500/30",    bg: "bg-red-500/5",    icon: "bg-red-500/15 border-red-500/30 text-red-400"     },
};

export default function SovereignRecoveryContinuity() {
  const [active, setActive] = useState<string | null>(null);
  const activeInv = INVENTIONS.find((i) => i.abbrev === active);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <PageMeta
        title="FAM-RCV — Sovereign Recovery & Continuity — Guardian Posse"
        description="10-receipt chain completing NIST CSF Recover: backup verification, restore execution, data integrity, system validation, COOP activation, and regulatory notification — all sealed."
      />

      <section className="relative overflow-hidden border-b border-border/30 pt-16 pb-14 px-6">
        <div className="absolute inset-0 bg-gradient-to-br from-indigo-950/20 via-background to-background pointer-events-none" />
        <div className="relative max-w-4xl mx-auto text-center space-y-5">
          <div className="flex flex-wrap gap-2 justify-center">
            <span className="text-[12px] font-mono border border-indigo-500/50 text-indigo-400 rounded px-2 py-0.5">10 INVENTIONS</span>
            <span className="text-[12px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-0.5">GP-#1914–#1923</span>
            <span className="text-[12px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-0.5">GP-NP-100 · § 119(e)</span>
            <span className="text-[12px] font-mono border border-emerald-500/30 text-emerald-400 rounded px-2 py-0.5">NIST CSF — ALL 5 FUNCTIONS COMPLETE</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-none">
            FAM-RCV<br />
            <span className="text-indigo-400">Sovereign Recovery<br />& Continuity</span>
          </h1>
          <p className="text-base text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            Ten receipts sealing the complete recovery lifecycle — backup creation through restore execution,
            data integrity verification, post-recovery compliance sweep, continuity operations activation,
            and regulatory notification. With FAM-RCV, the NIST CSF Recover function is fully covered by
            sealed receipts — the last gap in the framework is closed.
          </p>
          <div className="flex flex-wrap gap-4 justify-center">
            {[
              { val: "10", sub: "receipts", label: "RCVB → RCVH full chain" },
              { val: "GP-NP-100", sub: "milestone filing", label: "100th patent application" },
              { val: "5/5", sub: "CSF functions", label: "Identify · Protect · Detect · Respond · Recover" },
            ].map((s) => (
              <div key={s.label} className="rounded-xl border border-indigo-500/20 bg-indigo-500/5 p-4 min-w-[130px] text-center">
                <p className="text-2xl font-black text-indigo-400">{s.val}</p>
                <p className="text-[12px] text-muted-foreground/60 mt-0.5">{s.sub}</p>
                <p className="text-[10px] font-mono text-muted-foreground/40 mt-0.5">{s.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* NIST CSF completion banner */}
      <section className="max-w-5xl mx-auto px-6 pt-8">
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-5 flex flex-wrap items-center gap-4">
          <div className="text-emerald-400 shrink-0">
            <CheckCircle className="w-6 h-6" />
          </div>
          <div className="flex-1">
            <div className="font-bold text-foreground mb-1">NIST CSF — All Five Functions Now Covered</div>
            <div className="flex flex-wrap gap-2 text-[11px]">
              {[
                { fn: "IDENTIFY", fam: "FAM-RMF / STG / AGP", color: "text-violet-400" },
                { fn: "PROTECT",  fam: "FAM-ZTA / FRS / PQE", color: "text-cyan-400" },
                { fn: "DETECT",   fam: "FAM-LAG / SDR",        color: "text-amber-400" },
                { fn: "RESPOND",  fam: "FAM-SDR / PTR / PTH",  color: "text-red-400" },
                { fn: "RECOVER",  fam: "FAM-RCV",               color: "text-emerald-400" },
              ].map((f) => (
                <span key={f.fn} className="rounded bg-card border border-border/30 px-2 py-0.5">
                  <span className={`font-mono font-bold ${f.color}`}>{f.fn}</span>
                  <span className="text-muted-foreground ml-1">{f.fam}</span>
                </span>
              ))}
            </div>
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
        <Link href="/firmware-supply-chain">
          <a className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
            <ChevronRight className="w-3.5 h-3.5 rotate-180" /> FAM-FRS Supply Chain
          </a>
        </Link>
        <Link href="/zero-trust-architecture">
          <a className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
            FAM-ZTA Zero Trust <ChevronRight className="w-3.5 h-3.5" />
          </a>
        </Link>
        <Link href="/patent-wall">
          <a className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
            Full IP Moat · 922 inventions <ChevronRight className="w-3.5 h-3.5" />
          </a>
        </Link>
      </section>
    </div>
  );
}
