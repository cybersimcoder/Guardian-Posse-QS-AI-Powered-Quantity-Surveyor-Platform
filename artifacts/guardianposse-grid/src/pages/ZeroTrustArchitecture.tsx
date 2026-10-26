/**
 * /zero-trust-architecture
 * FAM-ZTA — Zero Trust Architecture Suite (GP-#1894–#1903)
 *
 * 10-receipt "never trust, always verify" enforcement layer. Built on
 * FAM-SDR behavioral verdicts and the SovereignPi PQPI ML-DSA-65 identity
 * node. Every device is attested before access is granted; every session is
 * continuously re-attested during its lifetime; every access scope violation
 * is sealed before the next packet arrives.
 * Patent application: GP-NP-98 (provisional, § 119(e)).
 */
import { useState } from "react";
import { Link } from "wouter";
import { motion } from "framer-motion";
import {
  Lock, ShieldCheck, Activity, Network, Key,
  ChevronRight, Eye, AlertTriangle, BarChart3, Cpu,
} from "lucide-react";
import { PageMeta } from "@/components/PageMeta";

const INVENTIONS = [
  {
    abbrev: "ZTDR", gp: "GP-#1894", num: "ZTA-I",
    icon: <Cpu className="w-5 h-5" />, color: "violet",
    title: "Device Readiness Receipt",
    why: "A device can't lie about its posture — the score is sealed before access is granted",
    desc: "ZTDR-CR seals the multi-factor device trust posture score before any access grant: OS patch level hash (from FRSH-CR), SDRB behavioral verdict, CCPI compliance verdict, PQPI key validity, and firmware currency. A device that fails any posture factor receives ZTDR-CR with POSTURE_FAIL — the exact failing factor is in the sealed record. No vague 'access denied' — a specific sealed reason.",
    seal: "ZTDR-n = HMAC(K, deviceId ∥ patchLevelHash ∥ sdrbVerdict ∥ ccpiVerdict ∥ firmwareCurrentHash ∥ postureScore ∥ issuedAt ∥ prevZtdrTag)",
    standard: "NIST SP 800-207 ZTA · CMMC SC.3",
  },
  {
    abbrev: "ZTIA", gp: "GP-#1895", num: "ZTA-II",
    icon: <Key className="w-5 h-5" />, color: "primary",
    title: "Identity Assertion Receipt",
    why: "Post-quantum identity claims cannot be replayed across session epochs",
    desc: "ZTIA-CR seals the ML-DSA-65 identity claim issued by the PQPI node: public key digest, session epoch, role assertion hash, and certificate chain digest. A replayed identity assertion from a prior session is immediately detectable — the sessionEpoch in the ZTIA-CR won't match the current session. No session hijacking without breaking the chain.",
    seal: "ZTIA-n = HMAC(K, deviceId ∥ sessionId ∥ mlDsaPublicKeyDigest ∥ roleHash ∥ certChainDigest ∥ sessionEpoch ∥ issuedAt ∥ prevZtiaTag)",
    standard: "NIST FIPS 204 (ML-DSA) · CNSA 2.0 · NIST SP 800-207",
  },
  {
    abbrev: "ZTPA", gp: "GP-#1896", num: "ZTA-III",
    icon: <ShieldCheck className="w-5 h-5" />, color: "emerald",
    title: "Policy Assertion Receipt",
    why: "Policy changes don't apply retroactively — but they can't be hidden retrospectively either",
    desc: "ZTPA-CR seals the access policy version in effect at the moment of grant: which roles are allowed, which are denied, and the policy scope. If policy changes after a grant is issued, the old ZTPA-CR references a policy version that no longer matches the current policy — the mismatch is detectable. Any access claimed under the old policy version must be re-authenticated.",
    seal: "ZTPA-n = HMAC(K, policyId ∥ policyVersionHash ∥ policyScope ∥ grantedRoles ∥ deniedRoles ∥ effectiveAt ∥ issuedAt ∥ prevZtpaTag)",
    standard: "NIST SP 800-207 § 2.1 · CMMC AC.2",
  },
  {
    abbrev: "ZTMG", gp: "GP-#1897", num: "ZTA-IV",
    icon: <Network className="w-5 h-5" />, color: "cyan",
    title: "Microsegment Grant Receipt",
    why: "The exact network boundary of every session is sealed — no implicit lateral movement",
    desc: "ZTMG-CR seals the per-session microsegmentation rule set: allowed subnets, port ranges, and protocols for that specific session. The SDRQ-CR quarantine tag is embedded — a quarantine event automatically voids the grant without a separate revocation step. Any traffic outside the sealed boundary generates a ZTEV-CR SCOPE_VIOLATION immediately.",
    seal: "ZTMG-n = HMAC(K, sessionId ∥ deviceId ∥ allowedSubnetsHash ∥ allowedPortsHash ∥ allowedProtocols ∥ sdrqTag ∥ issuedAt ∥ prevZtmgTag)",
    standard: "NIST SP 800-207 § 3.1 · IEC 62443 SR 5.2",
  },
  {
    abbrev: "ZTCV", gp: "GP-#1898", num: "ZTA-V",
    icon: <Activity className="w-5 h-5" />, color: "amber",
    title: "Continuous Validation Receipt",
    why: "Trust is not granted once — it is re-earned on every heartbeat",
    desc: "ZTCV-CR is issued on every re-attestation heartbeat during an active session. The heartbeat interval is sealed into the receipt — if ZTCV-CR is not refreshed within that window, the session is automatically revoked and ZTRL-CR is issued. A session that went dark for 10 minutes on an ICS network can be proven to have been continuously monitored — or explicitly flagged as a heartbeat miss.",
    seal: "ZTCV-n = HMAC(K, sessionId ∥ deviceId ∥ heartbeatIntervalSec ∥ postureScore ∥ ztdrTag ∥ ztiaTag ∥ issuedAt ∥ prevZtcvTag)",
    standard: "NIST SP 800-207 § 2.2 · CMMC SC.4",
  },
  {
    abbrev: "ZTAG", gp: "GP-#1899", num: "ZTA-VI",
    icon: <ShieldCheck className="w-5 h-5" />, color: "teal",
    title: "Access Grant Receipt",
    why: "One receipt links device posture, identity, policy, and segment — independently verifiable",
    desc: "ZTAG-CR is the terminal access permission receipt, linking ZTDR + ZTIA + ZTPA + ZTMG under one sealed grant. This is what a device presents to prove it was authorised to access a specific resource at a specific time. A regulator asking 'was this node authorised to access the control network at 02:17?' receives a single ZTAG-CR with a cryptographic answer — no logs required.",
    seal: "ZTAG-n = HMAC(K, grantId ∥ sessionId ∥ resourceId ∥ ztdrTag ∥ ztiaTag ∥ ztpaTag ∥ ztmgTag ∥ expiresAt ∥ issuedAt ∥ prevZtagTag)",
    standard: "NIST SP 800-207 · CMMC AC.1 / AC.2",
  },
  {
    abbrev: "ZTEV", gp: "GP-#1900", num: "ZTA-VII",
    icon: <Eye className="w-5 h-5" />, color: "red",
    title: "Event Validator Receipt",
    why: "Every access event is sealed against its grant — scope violations are self-evident",
    desc: "ZTEV-CR seals every network event against the active ZTAG-CR. Traffic that falls outside the sealed microsegment boundary generates ZTEV-CR with SCOPE_VIOLATION — the violated boundary and the accessing device are both in the receipt. An attacker claiming 'it was accidental lateral movement' is answered by the chain: the ZTAG-CR sealed the boundary and the ZTEV-CR sealed the violation.",
    seal: "ZTEV-n = HMAC(K, eventId ∥ sessionId ∥ ztagTag ∥ resourceAccessed ∥ verdict ∥ violatedScopeDesc ∥ issuedAt ∥ prevZtevTag)",
    standard: "NIST SP 800-207 § 2.3 · IEC 62443 SR 3.8",
  },
  {
    abbrev: "ZTRL", gp: "GP-#1901", num: "ZTA-VIII",
    icon: <AlertTriangle className="w-5 h-5" />, color: "orange",
    title: "Revocation Log Receipt",
    why: "Revocations cannot be hidden — and their absence is equally detectable",
    desc: "ZTRL-CR seals every access revocation: the grant revoked, who revoked it, and why. It is impossible to deny a revocation happened without a broken ZTRL-CR chain. Equally, a missed revocation is detectable via the LGNR-CR absence receipt from FAM-LAG — silence in the revocation log when an incident occurred is itself a sealed finding. No gap in the coverage.",
    seal: "ZTRL-n = HMAC(K, revocationId ∥ grantId ∥ ztagTag ∥ revokedBy ∥ reason ∥ revokedAt ∥ issuedAt ∥ prevZtrlTag)",
    standard: "CMMC AC.1 · NIST SP 800-207 § 3.4",
  },
  {
    abbrev: "ZTAT", gp: "GP-#1902", num: "ZTA-IX",
    icon: <Network className="w-5 h-5" />, color: "violet",
    title: "Attestation Transfer Receipt",
    why: "Session migration between nodes cannot launder trust upward",
    desc: "When a session migrates from one SovereignPi node to another — load-balancing, failover, or maintenance — ZTAT-CR seals the trust transfer: source node chain head, destination node identity (ZTDR-CR), and the migrated ZTAG-CR. A low-trust node cannot inherit a high-trust session without re-attesting. Trust laundering between nodes is cryptographically impossible.",
    seal: "ZTAT-n = HMAC(K, transferId ∥ srcNodeId ∥ dstNodeId ∥ srcZtagTag ∥ dstZtdrTag ∥ migrationReason ∥ issuedAt ∥ prevZtatTag)",
    standard: "NIST SP 800-207 § 3.3 · CMMC SC.3",
  },
  {
    abbrev: "ZTAH", gp: "GP-#1903", num: "ZTA-X",
    icon: <BarChart3 className="w-5 h-5" />, color: "primary",
    title: "Architecture Head Receipt",
    why: "Fleet-wide zero-trust posture is a single sealed audit record — not a dashboard screenshot",
    desc: "ZTAH-CR is the terminal fleet posture snapshot: total active grants, current policy version, fleet-average posture score, revocations in window, and scope violations in window. A CISO presenting a zero-trust compliance report to a CMMC assessor presents the ZTAH-CR — the chain proves the numbers were not hand-assembled from a spreadsheet.",
    seal: "ZTAH-n = HMAC(K, snapshotId ∥ fleetSize ∥ activeGrants ∥ policyVersionHash ∥ avgPostureScore ∥ revocationsInWindow ∥ scopeViolationsInWindow ∥ issuedAt ∥ prevZtahTag)",
    standard: "NIST SP 800-207 · CMMC AC.1/SC.3/SC.4",
  },
];

const COLOR_MAP: Record<string, { badge: string; border: string; bg: string; icon: string }> = {
  violet:  { badge: "text-violet-400", border: "border-violet-500/30", bg: "bg-violet-500/5", icon: "bg-violet-500/15 border-violet-500/30 text-violet-400" },
  primary: { badge: "text-indigo-400", border: "border-indigo-500/30", bg: "bg-indigo-500/5", icon: "bg-indigo-500/15 border-indigo-500/30 text-indigo-400" },
  emerald: { badge: "text-emerald-400",border: "border-emerald-500/30",bg: "bg-emerald-500/5",icon: "bg-emerald-500/15 border-emerald-500/30 text-emerald-400"},
  cyan:    { badge: "text-cyan-400",   border: "border-cyan-500/30",   bg: "bg-cyan-500/5",   icon: "bg-cyan-500/15 border-cyan-500/30 text-cyan-400"   },
  amber:   { badge: "text-amber-400",  border: "border-amber-500/30",  bg: "bg-amber-500/5",  icon: "bg-amber-500/15 border-amber-500/30 text-amber-400" },
  teal:    { badge: "text-teal-400",   border: "border-teal-500/30",   bg: "bg-teal-500/5",   icon: "bg-teal-500/15 border-teal-500/30 text-teal-400"   },
  red:     { badge: "text-red-400",    border: "border-red-500/30",    bg: "bg-red-500/5",    icon: "bg-red-500/15 border-red-500/30 text-red-400"     },
  orange:  { badge: "text-orange-400", border: "border-orange-500/30", bg: "bg-orange-500/5", icon: "bg-orange-500/15 border-orange-500/30 text-orange-400" },
};

export default function ZeroTrustArchitecture() {
  const [active, setActive] = useState<string | null>(null);
  const activeInv = INVENTIONS.find((i) => i.abbrev === active);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <PageMeta
        title="FAM-ZTA — Zero Trust Architecture — Guardian Posse"
        description="10-receipt 'never trust, always verify' enforcement: device posture, identity assertion, microsegmentation, continuous validation, and fleet-wide posture snapshot."
      />

      <section className="relative overflow-hidden border-b border-border/30 pt-16 pb-14 px-6">
        <div className="absolute inset-0 bg-gradient-to-br from-violet-950/20 via-background to-background pointer-events-none" />
        <div className="relative max-w-4xl mx-auto text-center space-y-5">
          <div className="flex flex-wrap gap-2 justify-center">
            <span className="text-[12px] font-mono border border-violet-500/50 text-violet-400 rounded px-2 py-0.5">10 INVENTIONS</span>
            <span className="text-[12px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-0.5">GP-#1894–#1903</span>
            <span className="text-[12px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-0.5">GP-NP-98 · § 119(e)</span>
            <span className="text-[12px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-0.5">NEVER TRUST · ALWAYS VERIFY</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-none">
            FAM-ZTA<br />
            <span className="text-violet-400">Zero Trust<br />Architecture Suite</span>
          </h1>
          <p className="text-base text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            Ten receipts that seal every access decision — from device posture scoring through
            continuous session validation to fleet-wide posture reporting. Built on FAM-SDR behavioral
            verdicts and ML-DSA-65 identity signing from the PQPI SovereignPi node. No device is
            trusted because it was trusted before.
          </p>
          <div className="flex flex-wrap gap-4 justify-center">
            {[
              { val: "10", sub: "receipts", label: "ZTDR → ZTAH full chain" },
              { val: "0", sub: "implicit trust", label: "every access sealed before granted" },
              { val: "FIPS 204", sub: "identity signing", label: "ML-DSA-65 on PQPI node" },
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

      <section className="max-w-5xl mx-auto px-6 py-14">
        <p className="text-[11px] font-mono uppercase tracking-widest text-muted-foreground mb-6">
          Select a receipt to expand its specification →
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

      <section className="max-w-5xl mx-auto px-6 pb-14">
        <div className="rounded-xl border border-border/30 bg-muted/5 p-6 space-y-3">
          <h3 className="font-bold text-foreground flex items-center gap-2">
            <Lock className="w-4 h-4 text-violet-400" />
            ZTA Access Flow
          </h3>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
            {["ZTDR-CR", "→", "ZTIA-CR", "→", "ZTPA-CR", "→", "ZTMG-CR", "→", "ZTAG-CR", "→", "ZTCV-CR", "(heartbeat)", "→", "ZTEV-CR", "(per event)"].map((s, i) => (
              <span key={i} className={["→", "(heartbeat)", "(per event)"].includes(s) ? "text-muted-foreground/40" : "rounded bg-card border border-border/30 px-2 py-0.5 text-foreground/70"}>
                {s}
              </span>
            ))}
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Posture check → identity assertion → policy assertion → microsegment grant → access grant.
            Every active session heartbeats with ZTCV-CR. Every network event is validated against ZTAG-CR.
            Revocations produce ZTRL-CR. Session migrations produce ZTAT-CR. The fleet snapshot is ZTAH-CR.
            Not a trust model — a trust chain.
          </p>
        </div>
      </section>

      <section className="max-w-5xl mx-auto px-6 pb-16 flex flex-wrap gap-3">
        <Link href="/sovereign-detection-response">
          <a className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
            <ChevronRight className="w-3.5 h-3.5 rotate-180" /> FAM-SDR Detection & Response
          </a>
        </Link>
        <Link href="/firmware-supply-chain">
          <a className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
            FAM-FRS Firmware & Supply Chain <ChevronRight className="w-3.5 h-3.5" />
          </a>
        </Link>
        <Link href="/sovereign-recovery-continuity">
          <a className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
            FAM-RCV Recovery & Continuity <ChevronRight className="w-3.5 h-3.5" />
          </a>
        </Link>
      </section>
    </div>
  );
}
