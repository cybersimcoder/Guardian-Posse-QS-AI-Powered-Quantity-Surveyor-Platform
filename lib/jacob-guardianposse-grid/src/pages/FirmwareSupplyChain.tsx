/**
 * /firmware-supply-chain
 * FAM-FRS — Firmware & Supply Chain Attestation (GP-#1904–#1913)
 *
 * 10-receipt chain proving every byte running on a SovereignPi node traces
 * to a known, auditable origin — from manufacture through deployment to
 * end-of-life. Satisfies NIST SP 800-193, EO 14028 SBOM requirements, and
 * NRC cyber supply chain guidance without any cloud dependency.
 * Patent application: GP-NP-99 (provisional, § 119(e)).
 */
import { useState } from "react";
import { Link } from "wouter";
import { motion } from "framer-motion";
import {
  HardDrive, FileText, ShieldCheck, RefreshCw, Cpu,
  ChevronRight, Link2, Package, RotateCcw, Trash2,
} from "lucide-react";
import { PageMeta } from "@/components/PageMeta";

const INVENTIONS = [
  {
    abbrev: "FRSH", gp: "GP-#1904", num: "FRS-I",
    icon: <HardDrive className="w-5 h-5" />, color: "primary",
    title: "Firmware Hash Receipt",
    why: "Any future firmware modification is detectable from a single sealed hash",
    desc: "FRSH-CR seals the firmware binary SHA-256 at flash time, alongside the flash tool version hash and the operator identity hash. The complete firmware update history is the FRSH-CR chain from initial provision to today. An auditor asking 'has this Pi's firmware been modified since deployment?' compares the current binary to the FRSH-CR chain — no need to trust the operator's word.",
    seal: "FRSH-n = HMAC(K, nodeId ∥ firmwareVersion ∥ firmwareSha256 ∥ flashTs ∥ flashToolHash ∥ operatorHash ∥ issuedAt ∥ prevFrshTag)",
    standard: "NIST SP 800-193 · EO 14028 § 4(r)",
  },
  {
    abbrev: "FRSB", gp: "GP-#1905", num: "FRS-II",
    icon: <Package className="w-5 h-5" />, color: "cyan",
    title: "SBOM Receipt",
    why: "The software bill of materials cannot be separated from the firmware it describes",
    desc: "FRSB-CR seals the SBOM document hash (SPDX or CycloneDX) to the FRSH-CR tag, binding the SBOM permanently to the specific firmware build it describes. An SBOM that doesn't chain to FRSH-CR is unverifiable. A SBOM that does chain to FRSH-CR is court-admissible proof of the software inventory at the time of flash — component count, format version, and document hash all sealed.",
    seal: "FRSB-n = HMAC(K, nodeId ∥ firmwareVersion ∥ frshTag ∥ sbomFormatVersion ∥ componentCount ∥ sbomDocumentHash ∥ issuedAt ∥ prevFrsbTag)",
    standard: "EO 14028 § 4(e) SBOM · NTIA Minimum Elements",
  },
  {
    abbrev: "FRSV", gp: "GP-#1906", num: "FRS-III",
    icon: <ShieldCheck className="w-5 h-5" />, color: "red",
    title: "Vulnerability Scan Receipt",
    why: "CVEs are mapped to specific SBOM components — not just flagged against the firmware blob",
    desc: "FRSV-CR seals the FAM-SDR signature scan result against the FRSB-CR SBOM component list. Each CVE from the SDRS signature store is mapped to the specific component in the SBOM that carries it — proving which components are vulnerable and when they were first identified. The scan result is chained to the SBOM version and the signature DB version so staleness is provable.",
    seal: "FRSV-n = HMAC(K, scanId ∥ frsbTag ∥ sdrsVersion ∥ componentsScanned ∥ vulnerableComponents ∥ cveIds ∥ highCount ∥ issuedAt ∥ prevFrsvTag)",
    standard: "NIST SP 800-193 · CISA KEV · CMMC SI.2",
  },
  {
    abbrev: "FRSU", gp: "GP-#1907", num: "FRS-IV",
    icon: <RefreshCw className="w-5 h-5" />, color: "emerald",
    title: "Update Chain Receipt",
    why: "Every firmware update traces back to the original flash — a complete, verifiable update history",
    desc: "FRSU-CR seals each firmware or OS update with the previous firmware hash, the new firmware hash, the delta hash (for delta-compressed OTA updates), and the rollback hash (the exact binary needed to revert). The LGSP-CR hub push that triggered the update is referenced in the seal. The entire update chain from day-one flash is verifiable from the FRSH-CR root.",
    seal: "FRSU-n = HMAC(K, updateId ∥ nodeId ∥ prevFirmwareHash ∥ newFirmwareHash ∥ deltaHash ∥ rollbackHash ∥ authorizedByHash ∥ issuedAt ∥ prevFrsuTag)",
    standard: "NIST SP 800-193 § 3.4 · CMMC CM.2",
  },
  {
    abbrev: "FRSW", gp: "GP-#1908", num: "FRS-V",
    icon: <Cpu className="w-5 h-5" />, color: "amber",
    title: "WCET Witness Receipt",
    why: "A patch that breaks real-time bounds is worse than no patch at all — now it's detectable",
    desc: "FRSW-CR seals the post-update WCET re-validation: the task name, the certified WCET bound in microseconds, the observed WCET in microseconds after patching, and a PASS/FAIL verdict. For IEC 61508 SIL-certified systems, patch approval requires documented WCET proof. FRSW-CR is that proof — chained to the FRSU-CR that triggered the test.",
    seal: "FRSW-n = HMAC(K, nodeId ∥ frsuTag ∥ taskName ∥ wcetBoundUs ∥ observedWcetUs ∥ verdict ∥ testHarnessHash ∥ issuedAt ∥ prevFrswTag)",
    standard: "IEC 61508 SIL-2 / SIL-3 · ISO 26262 ASIL-D",
  },
  {
    abbrev: "FRSC", gp: "GP-#1909", num: "FRS-VI",
    icon: <Link2 className="w-5 h-5" />, color: "violet",
    title: "Chain of Custody Receipt",
    why: "Hardware provenance from manufacture to field — no gap in the custody chain",
    desc: "FRSC-CR seals the hardware chain of custody: device serial number bound to the SovereignPi node type (FPEH, CCPI, etc.), the manufacturer identity hash, the shipping manifest hash, and the first-boot registration receipt from first-boot-register.sh. A supply-chain audit asking 'where did this Pi come from and who handled it?' receives a single FRSC-CR chain.",
    seal: "FRSC-n = HMAC(K, serialNumber ∥ nodeType ∥ manufacturerHash ∥ shippingManifestHash ∥ receivedAt ∥ firstBootReceipt ∥ issuedAt ∥ prevFrscTag)",
    standard: "NIST SP 800-161 C-SCRM · DOD DFARS 252.239",
  },
  {
    abbrev: "FRSA", gp: "GP-#1910", num: "FRS-VII",
    icon: <Package className="w-5 h-5" />, color: "teal",
    title: "Attestation Bundle Receipt",
    why: "A supply-chain due diligence query gets one receipt — not three separate queries",
    desc: "FRSA-CR bundles FRSH + FRSB + FRSV into a single signed attestation. A customer, regulator, or prime contractor asking 'prove your firmware is clean' receives one FRSA-CR package: the firmware hash, the SBOM, and the vulnerability scan result — all chained together so none of the three can be substituted independently without breaking the seal.",
    seal: "FRSA-n = HMAC(K, bundleId ∥ nodeId ∥ frshTag ∥ frsbTag ∥ frsvTag ∥ overallVerdict ∥ issuedAt ∥ prevFrsaTag)",
    standard: "NIST SP 800-161 · EO 14028 · CMMC CM.3",
  },
  {
    abbrev: "FRSP", gp: "GP-#1911", num: "FRS-VIII",
    icon: <ShieldCheck className="w-5 h-5" />, color: "emerald",
    title: "Provenance Proof Receipt",
    why: "No unknown binaries — every software component's origin is sealed and provable",
    desc: "FRSP-CR proves that every software component on the node traces to a known, auditable origin. It seals the component-to-origin provenance map hash alongside the unknown-binary count. A FRSP-CR with unknownBinaryCount = 0 and CLEAN verdict is the cryptographic proof that the node runs no shadow dependencies. Any introduction of an unknown binary is detectable from the next FRSP-CR.",
    seal: "FRSP-n = HMAC(K, nodeId ∥ frsbTag ∥ componentCount ∥ provenanceMapHash ∥ unknownBinaryCount ∥ verdict ∥ issuedAt ∥ prevFrspTag)",
    standard: "EO 14028 § 4(r) · NIST SP 800-193 § 3.3",
  },
  {
    abbrev: "FRSR", gp: "GP-#1912", num: "FRS-IX",
    icon: <RotateCcw className="w-5 h-5" />, color: "orange",
    title: "Rollback Receipt",
    why: "Firmware rollbacks are authorised and verified — not manual workarounds",
    desc: "FRSR-CR seals firmware rollback events: the FRSU-CR of the update being rolled back, the target firmware hash, the restored firmware hash (which must match the pre-update FRSH-CR), and the authorising identity. If a rollback lands on a firmware version that doesn't match a prior FRSH-CR, the discrepancy is immediately detectable. Rollbacks are versioned and sealed, not ad-hoc.",
    seal: "FRSR-n = HMAC(K, rollbackId ∥ nodeId ∥ frsuTag ∥ targetFirmwareHash ∥ restoredFirmwareHash ∥ authorizedByHash ∥ rollbackTs ∥ issuedAt ∥ prevFrsrTag)",
    standard: "NIST SP 800-193 § 3.5 · IEC 62443 SR 7.6",
  },
  {
    abbrev: "FRSD", gp: "GP-#1913", num: "FRS-X",
    icon: <Trash2 className="w-5 h-5" />, color: "red",
    title: "Disposition Receipt",
    why: "End-of-life decommissioning leaves a sealed regulatory record — not a work order",
    desc: "FRSD-CR seals the end-of-life firmware disposition event: secure erase (NIST 800-88), physical destruction, or long-term encrypted archive. Disposition method, operator identity, and a witness hash are sealed alongside the node serial number. For NRC and DOE decommissioning compliance, FRSD-CR is the disposal certificate — the physical device was handled correctly and a sealed record proves it.",
    seal: "FRSD-n = HMAC(K, nodeId ∥ serialNumber ∥ dispositionMethod ∥ operatorHash ∥ disposedAt ∥ witnessHash ∥ regulatoryStandard ∥ issuedAt ∥ prevFrsdTag)",
    standard: "NIST SP 800-88 Rev. 1 · NRC 10 CFR 50 Appendix B · DOE O 471.6",
  },
];

const COLOR_MAP: Record<string, { badge: string; border: string; bg: string; icon: string }> = {
  primary: { badge: "text-indigo-400", border: "border-indigo-500/30", bg: "bg-indigo-500/5", icon: "bg-indigo-500/15 border-indigo-500/30 text-indigo-400" },
  cyan:    { badge: "text-cyan-400",   border: "border-cyan-500/30",   bg: "bg-cyan-500/5",   icon: "bg-cyan-500/15 border-cyan-500/30 text-cyan-400"   },
  red:     { badge: "text-red-400",    border: "border-red-500/30",    bg: "bg-red-500/5",    icon: "bg-red-500/15 border-red-500/30 text-red-400"     },
  emerald: { badge: "text-emerald-400",border: "border-emerald-500/30",bg: "bg-emerald-500/5",icon: "bg-emerald-500/15 border-emerald-500/30 text-emerald-400"},
  amber:   { badge: "text-amber-400",  border: "border-amber-500/30",  bg: "bg-amber-500/5",  icon: "bg-amber-500/15 border-amber-500/30 text-amber-400" },
  violet:  { badge: "text-violet-400", border: "border-violet-500/30", bg: "bg-violet-500/5", icon: "bg-violet-500/15 border-violet-500/30 text-violet-400" },
  teal:    { badge: "text-teal-400",   border: "border-teal-500/30",   bg: "bg-teal-500/5",   icon: "bg-teal-500/15 border-teal-500/30 text-teal-400"   },
  orange:  { badge: "text-orange-400", border: "border-orange-500/30", bg: "bg-orange-500/5", icon: "bg-orange-500/15 border-orange-500/30 text-orange-400" },
};

export default function FirmwareSupplyChain() {
  const [active, setActive] = useState<string | null>(null);
  const activeInv = INVENTIONS.find((i) => i.abbrev === active);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <PageMeta
        title="FAM-FRS — Firmware & Supply Chain Attestation — Guardian Posse"
        description="10-receipt chain: every byte on a SovereignPi node traces to a known origin. SBOM binding, vulnerability mapping, WCET witness, custody chain, and end-of-life disposal — all sealed."
      />

      <section className="relative overflow-hidden border-b border-border/30 pt-16 pb-14 px-6">
        <div className="absolute inset-0 bg-gradient-to-br from-cyan-950/20 via-background to-background pointer-events-none" />
        <div className="relative max-w-4xl mx-auto text-center space-y-5">
          <div className="flex flex-wrap gap-2 justify-center">
            <span className="text-[12px] font-mono border border-cyan-500/50 text-cyan-400 rounded px-2 py-0.5">10 INVENTIONS</span>
            <span className="text-[12px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-0.5">GP-#1904–#1913</span>
            <span className="text-[12px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-0.5">GP-NP-99 · § 119(e)</span>
            <span className="text-[12px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-0.5">EO 14028 · NIST SP 800-193</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-none">
            FAM-FRS<br />
            <span className="text-cyan-400">Firmware &<br />Supply Chain Attestation</span>
          </h1>
          <p className="text-base text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            Ten receipts proving every byte running on a SovereignPi node traces to a known, auditable origin —
            from the first flash through every update, vulnerability scan, and WCET re-validation, all the way to
            end-of-life disposal. No cloud dependency. No unknown binaries.
          </p>
          <div className="flex flex-wrap gap-4 justify-center">
            {[
              { val: "10", sub: "receipts", label: "FRSH → FRSD full chain" },
              { val: "0", sub: "unknown binaries", label: "every component has sealed provenance" },
              { val: "EO 14028", sub: "compliant", label: "SBOM chained to firmware hash" },
            ].map((s) => (
              <div key={s.label} className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-4 min-w-[130px] text-center">
                <p className="text-2xl font-black text-cyan-400">{s.val}</p>
                <p className="text-[12px] text-muted-foreground/60 mt-0.5">{s.sub}</p>
                <p className="text-[10px] font-mono text-muted-foreground/40 mt-0.5">{s.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="max-w-5xl mx-auto px-6 py-14">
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
        <Link href="/zero-trust-architecture">
          <a className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
            <ChevronRight className="w-3.5 h-3.5 rotate-180" /> FAM-ZTA Zero Trust
          </a>
        </Link>
        <Link href="/sovereign-recovery-continuity">
          <a className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
            FAM-RCV Recovery & Continuity <ChevronRight className="w-3.5 h-3.5" />
          </a>
        </Link>
        <Link href="/patent-wall">
          <a className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
            Full IP Moat <ChevronRight className="w-3.5 h-3.5" />
          </a>
        </Link>
      </section>
    </div>
  );
}
