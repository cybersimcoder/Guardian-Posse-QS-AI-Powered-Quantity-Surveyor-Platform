/**
 * rtosPCM Brand Page
 * Hardware-Rooted Compliance at RTOS Speed
 *
 * Guardian Posse's PCM-hardware-native codec and compliance layer.
 * Distinct from AtomBeam NeurPac (software codec, RAM codebook):
 * rtosPCM roots trust in PCM cell-state physics.
 */
import { motion } from "framer-motion";
import { Shield, Cpu, Zap, GitMerge } from "lucide-react";

const fade = { hidden: { opacity: 0, y: 18 }, show: { opacity: 1, y: 0 } };

const FAMILIES = [
  {
    letter: "S",
    name: "Codec Core",
    color: "text-lime-400",
    border: "border-lime-500/40",
    bg: "bg-lime-500/8",
    icon: <Cpu className="w-5 h-5" />,
    pcms: ["PCM-LXIX CSE", "PCM-LXX WES", "PCM-LXXI RWA", "PCM-LXXII FCP"],
    patents: ["GP-#89", "GP-#90", "GP-#91", "GP-#92"],
    summary: "MLC cell-state injective alphabet, wear-leveled entropy source, RTOS write attestation, formal correctness predicate. Browser-safe lib — pure codec primitives.",
    props: [
      "CSE.1: encode injective (4 distinct 2-bit codes)",
      "CSE.2: decode(encode(s)) = s for all s ∈ {0,1,2,3}",
      "WES.1: entropy bound ≥ 0 always (clamped)",
      "WES.2: entropy non-increasing as wear increases",
      "RWA.1: authorized ⟺ taskId ∈ authorizedWriters",
      "FCP.1 ∧ FCP.2: round-trip identity ∧ injectivity",
    ],
  },
  {
    letter: "T",
    name: "CRTA Chains",
    color: "text-cyan-400",
    border: "border-cyan-500/40",
    bg: "bg-cyan-500/8",
    icon: <Zap className="w-5 h-5" />,
    pcms: ["PCM-LXXIII STC", "PCM-LXXIV WEC", "PCM-LXXV MCR", "PCM-LXXVI RDA"],
    patents: ["GP-#93", "GP-#94", "GP-#95", "GP-#96"],
    summary: "CRTA chains over PCM physical state: state-transition receipt, wear-epoch chain, ECC-aware multi-level cell receipt, read-disturb attestation.",
    props: [
      "STC.1: STC(s₁→s₂) ≠ STC(s₁→s₃) for s₂ ≠ s₃",
      "STC.2: prevStcTag binds prior link — chain unspliceable",
      "WEC.1: lower wearEpoch → tag divergence (rollback)",
      "MCR.1: hd(observed, expected) ≤ ε ⇒ PASS",
      "MCR.2: verdict bound in HMAC — forged PASS diverges",
      "RDA.1: readCount ≥ threshold ⇒ disturbDetected",
    ],
  },
  {
    letter: "U",
    name: "VeriGate",
    color: "text-rose-400",
    border: "border-rose-500/40",
    bg: "bg-rose-500/8",
    icon: <Shield className="w-5 h-5" />,
    pcms: ["PCM-LXXVII RHA", "PCM-LXXVIII RFG", "PCM-LXXIX RIS", "PCM-LXXX RCP"],
    patents: ["GP-#97", "GP-#98", "GP-#99", "GP-#100"],
    summary: "VeriGate on PCM hardware state: hardware anchor, wear-counter freshness gate, cross-layer integrity seal, cross-protocol composition bridge.",
    props: [
      "RHA.1: sha256(cellAddr∥state∥epoch) roots the anchor",
      "RHA.3: verigateAnchorTag = sha256(cellStateHash∥ts)",
      "RFG.1: fresh = (wearEpoch − refEpoch) ≤ freshnessBound",
      "RIS.3: combinedSeal = sha256(payloadHash∥cellStateCommitment)",
      "RCP.1+2: bridgeHash binds FAM-T + FAM-U chain heads",
      "RCP.3: protocolManifest bound in HMAC — scope unforgeable",
    ],
  },
  {
    letter: "V",
    name: "Production Bridge",
    color: "text-orange-400",
    border: "border-orange-500/40",
    bg: "bg-orange-500/8",
    icon: <Cpu className="w-5 h-5" />,
    pcms: ["PCM-LXXXI HAR", "PCM-LXXXII ACR", "PCM-LXXXIII SCR", "PCM-LXXXIV CBR"],
    patents: ["GP-#101", "GP-#102", "GP-#103", "GP-#104"],
    summary: "Production-Bridge layer: HAL firmware attestation at boot, N-of-M cell-array consensus receipt, IEC 61508 scrub-cycle ECC receipt, cold-boot chain continuity.",
    props: [
      "HAR.1: firmware binding — different firmwareHash → different tag",
      "HAR.2: epoch binding — bootEpoch ties receipt to a wear moment",
      "ACR.1: arrayRoot = sha256(cellStateHashes joined)",
      "ACR.2: quorumPassed = (quorum ≥ quorumThreshold)",
      "SCR.1: scrubHash = sha256(scrubId∥errorsFound∥errorsCorrected)",
      "CBR.1: checkpointHash = sha256(lastChainHead∥resumeEpoch)",
    ],
  },
  {
    letter: "W",
    name: "Lifecycle & Compliance",
    color: "text-violet-400",
    border: "border-violet-500/40",
    bg: "bg-violet-500/8",
    icon: <Shield className="w-5 h-5" />,
    pcms: ["PCM-LXXXV CRR", "PCM-LXXXVI DTA", "PCM-LXXXVII FUM", "PCM-LXXXVIII CAB"],
    patents: ["GP-#105", "GP-#106", "GP-#107", "GP-#108"],
    summary: "Lifecycle & Compliance layer: cell retirement receipt, dual-time hardware/wall-clock anchor, firmware-update migration bridge, compliance audit bundle over all 13 chain heads.",
    props: [
      "CRR.1: finalStateHash = sha256(cellAddr∥finalCellState∥finalWearEpoch)",
      "CRR.3: retirementReason bound in HMAC — scope sealed",
      "DTA.1: epochToWallBinding = sha256(wearEpoch∥wallClockTs)",
      "DTA.3: changing BOTH fields requires forging a valid HMAC",
      "FUM.1-3: oldFirmwareHash + newFirmwareHash + lastChainHead → migrationHash",
      "CAB: cabRoot = sha256(13 chain heads) — audit bundle root",
    ],
  },
  {
    letter: "X",
    name: "Power-Adaptive Encoding",
    color: "text-amber-400",
    border: "border-amber-500/40",
    bg: "bg-amber-500/8",
    icon: <Zap className="w-5 h-5" />,
    pcms: ["PCM-LXXXIX PBR", "PCM-XC WCR", "PCM-XCI THR", "PCM-XCII ECR"],
    patents: ["GP-#109", "GP-#110", "GP-#111", "GP-#112"],
    summary: "Power-adaptive layer: real-time power budget receipt (encoding tier), wear-cost-weighted codeword allocation, thermal headroom throttle, compound efficiency cascade.",
    props: [
      "PBR.2: tier ≥75→HIGH, ≥40→MED, ≥15→LOW, else→EMERGENCY",
      "PBR.3: different powerHeadroom → different pbrTag",
      "WCR.2: preferredPatternCount = floor(codebookSize × (1−wearCostWeight))",
      "THR.2: ≥30→NOMINAL, ≥15→WARM, ≥5→THROTTLE, else→CRITICAL",
      "ECR.2: cascadeScore = compRatio × powerRatio × wearRatio",
      "ECR.3: changing any ratio changes ecrTag",
    ],
  },
  {
    letter: "Y",
    name: "Production SDK Integrity",
    color: "text-sky-400",
    border: "border-sky-500/40",
    bg: "bg-sky-500/8",
    icon: <Shield className="w-5 h-5" />,
    pcms: ["PCM-XCIII SPA", "PCM-XCIV VMR", "PCM-XCV UCB", "PCM-XCVI SVR"],
    patents: ["GP-#113", "GP-#114", "GP-#115", "GP-#116"],
    summary: "Production SDK Integrity layer: SDK binary anchor at build time, version × capability matrix receipt, update channel binding, on-load self-verification chain close.",
    props: [
      "SPA.2: different sdkBinaryHash → different spaTag (tamper-evident)",
      "VMR.2: vmrRoot = sha256(version ∥ capabilities joined)",
      "VMR.3: adding/removing capability changes vmrTag",
      "UCB.2: different channelId → different ucbTag (channel-swap detected)",
      "SVR.1: selfVerifyHash = sha256(binaryHash ∥ spaTag ∥ vmrTag)",
      "SVR.2-4: any upstream change diverges selfVerifyHash",
    ],
  },
  {
    letter: "Z",
    name: "Boot Posture Attestation",
    color: "text-emerald-400",
    border: "border-emerald-500/40",
    bg: "bg-emerald-500/8",
    icon: <Shield className="w-5 h-5" />,
    pcms: ["PCM-XCVII BPAR"],
    patents: ["GP-#117"],
    summary: "Cross-family CMMC bridge: one RTOS boot-time receipt seals device identity (IA.L2-3.5.3), firmware hash (SI.L2-3.14.3), CNSA 2.0 algorithm boundary (SC.L2-3.13.10), task capability scope (AC.L2-3.1.1), and boot audit anchor (AU.L2-3.3.1) simultaneously.",
    props: [
      "BPAR.1: bparTag and bparRoot are valid 64-char hex digests",
      "BPAR.2: different deviceId → different bparRoot + bparTag (IA.L2-3.5.3)",
      "BPAR.3: different firmwareHash → different bparRoot (SI.L2-3.14.3)",
      "BPAR.4: non-CNSA 2.0 algorithm sealed in algorithmBoundaryViolations (SC.L2-3.13.10)",
      "BPAR.5: different authorizedCapabilities → different bparRoot (AC.L2-3.1.1 + AU.L2-3.3.1)",
    ],
  },
  // ── Sprint 13: QS PCM FAM-AA — Regulatory Calculation Receipt ───────────────
  {
    letter: "AA",
    name: "QS Regulatory Calculation Receipt",
    color: "text-violet-400",
    border: "border-violet-500/40",
    bg: "bg-violet-500/8",
    icon: <Shield className="w-5 h-5" />,
    pcms: ["PCM-XCVIII RCR"],
    patents: ["GP-#118"],
    summary: "Seals every Guardian QS calculator run — calcId, calcVersion, inputHash, outputHash, regulationCitation, userId — into a HMAC-chained tamper-evident receipt. rcrRoot = sha256(6 dimensions). Any post-hoc alteration of inputs, outputs, or regulation mapping is detected by rcrRoot divergence. Embeds in QS pages as RcrChainTab component.",
    props: [
      "RCR.1: rcrRoot and rcrTag are valid 64-char hex digests",
      "RCR.2: different calcId → different rcrRoot (calculator identity binding)",
      "RCR.3: different inputHash → different rcrRoot (input integrity, AU.2-3.3.1)",
      "RCR.4: different regulationCitation → different rcrRoot (citation re-mapping detected)",
      "RCR.5: different prevRcrTag → different rcrTag (HMAC chain continuity)",
    ],
  },
  // ── Sprint 14: QS PCM FAM-AB — Site Photo + Video Evidence Receipts ──────
  {
    letter: "AB",
    name: "QS Site Photo + Video Evidence Receipts",
    color: "text-rose-400",
    border: "border-rose-500/40",
    bg: "bg-rose-500/8",
    icon: <Shield className="w-5 h-5" />,
    pcms: ["PCM-XCIX SPER", "PCM-C SSVR"],
    patents: ["GP-#119", "GP-#120"],
    summary: "Three-way composition: BPAR device identity ∘ VeriGate dual image anchor (pHash + SHA-256) ∘ survey plan reference → one CRTA chain link per photo capture. SSVR extends GBC/PCM-XXI frame-Merkle to full video survey sessions: framesMerkleRoot = sha256(frame0…frameN). Any pixel change, tampered frame, session boundary drift, or device re-attribution detected by root divergence.",
    props: [
      "SPER.1: sperRoot and sperTag are valid 64-char hex digests (AU.2-3.3.1)",
      "SPER.2: different deviceId → different sperRoot (BPAR bridge: IA.3-3.5.3)",
      "SPER.3: different imagePhash → different sperRoot (perceptual hash integrity)",
      "SPER.4: different imageSha256 → different sperRoot (pixel-perfect: SI.1-3.14.1)",
      "SPER.5: different surveyPlanRef → different sperRoot (photo-survey binding)",
      "SSVR.1: ssvrRoot and ssvrTag are valid 64-char hex digests (AU.2-3.3.1)",
      "SSVR.2: different deviceId → different ssvrRoot (BPAR bridge: IA.3-3.5.3)",
      "SSVR.3: tampered frame → different framesMerkleRoot → different ssvrRoot (SI.1-3.14.1)",
      "SSVR.4: different sessionStart → different ssvrRoot (session boundary binding)",
      "SSVR.5: different surveyZoneId → different ssvrRoot (zone binding)",
    ],
  },
  // ── Sprint 16: Legal Engine PCM FAM-AD — Legal Engine Compliance Chain Receipts ──
  {
    letter: "AD",
    name: "Legal Engine Compliance Chain Receipts",
    color: "text-amber-400",
    border: "border-amber-500/40",
    bg: "bg-amber-500/8",
    icon: <Shield className="w-5 h-5" />,
    pcms: ["PCM-CIII LECR", "PCM-CIV RCFR", "PCM-CV AQIR"],
    patents: ["GP-#123", "GP-#124", "GP-#125"],
    summary: "Three CRTA chain receipts sealing the Verified Legal AI engine's trust chain. LECR: seals engine config at deployment (modelId, promptHash, calibrationParamHash) — any model swap or prompt injection detected. RCFR: seals each regulation version — proves which ABA/NIST/EU AI Act version governed each run. AQIR: seals per-run quorum gate (agentCount, Fleiss' κ, outlierCutoff) alongside result — closes Invention #13 trust gap.",
    props: [
      "LECR.1: lecrRoot and lecrTag are valid 64-char hex digests (NIST AI RMF GOVERN)",
      "LECR.2: different modelId → different lecrRoot (post-deployment model swap detected)",
      "LECR.3: different promptHash → different lecrRoot (prompt injection detected, FO-512)",
      "LECR.4: different calibrationParamHash → different lecrRoot (calibration drift, Invention #08)",
      "LECR.5: different prevLecrTag → different lecrTag (deployment chain continuity)",
      "RCFR.1: rcfrRoot and rcfrTag are valid 64-char hex digests (ABA 1.1 competence chain)",
      "RCFR.2: different corpusId → different rcfrRoot (corpus identity — ABA vs NIST vs EU)",
      "RCFR.3: different rulesHash → different rcfrRoot (silent rule drift detected, ABA 1.1)",
      "RCFR.4: different effectiveDate → different rcfrRoot (effective-date binding)",
      "RCFR.5: different jurisdiction → different rcfrRoot (EU AI Act Art. 13 transparency)",
      "AQIR.1: aqirRoot and aqirTag are valid 64-char hex digests (NIST AI RMF MEASURE)",
      "AQIR.2: different runId → different aqirRoot (run-quorum binding, Invention #13)",
      "AQIR.3: different agentCount → different aqirRoot (agent-count tampering detected)",
      "AQIR.4: different kappaThreshold → different aqirRoot (κ manipulation detected)",
      "AQIR.5: different quorumResult → different aqirRoot (verdict forgery, EU AI Act Art. 14)",
    ],
  },
  // ── Sprint 15: Talent Scout PCM FAM-AC — Recruiting Chain Receipts ──────
  {
    letter: "AC",
    name: "Talent Scout Recruiting Chain Receipts",
    color: "text-indigo-400",
    border: "border-indigo-500/40",
    bg: "bg-indigo-500/8",
    icon: <Shield className="w-5 h-5" />,
    pcms: ["PCM-CI RCCR", "PCM-CII SIR"],
    patents: ["GP-#121", "GP-#122"],
    summary: "RCCR seals each candidate pipeline event (outreach/interview/offer/hire) — rccrRoot = sha256(candidateId ∥ sequenceId ∥ scoutId ∥ eventType ∥ eventHash ∥ eventTimestamp). Any pipeline-stage forgery or message-body alteration detected. SIR seals the sequence config at launch — configHash = sha256(JSON.stringify(config)); any post-launch template, targeting, or threshold change detected. EEOC/FTC audit trail; GDPR Art. 22 / NY LL 144.",
    props: [
      "RCCR.1: rccrRoot and rccrTag are valid 64-char hex digests (AU.2-3.3.1)",
      "RCCR.2: different candidateId → different rccrRoot (candidate binding: IA.3-3.5.3)",
      "RCCR.3: different eventHash → different rccrRoot (event content integrity)",
      "RCCR.4: different eventType → different rccrRoot (pipeline stage integrity)",
      "RCCR.5: different prevRccrTag → different rccrTag (chain continuity)",
      "SIR.1: sirRoot and sirTag are valid 64-char hex digests (AU.2-3.3.1)",
      "SIR.2: different sequenceId → different sirRoot (sequence identity binding)",
      "SIR.3: different configHash → different sirRoot (config integrity, EEOC/FTC)",
      "SIR.4: different targetVertical → different sirRoot (vertical targeting binding)",
      "SIR.5: different scoutId → different sirRoot (scout identity binding: IA.3-3.5.3)",
    ],
  },
];

const DISTINCTIONS = [
  {
    label: "rtosPCM (Guardian Posse)",
    items: [
      "Encoding alphabet = PCM MLC resistance states (physical)",
      "Entropy bound = endurance cycle count (physics-enforced)",
      "Chain epoch = wear counter (hardware monotonic clock)",
      "VeriGate anchor = sha256(cellAddr ∥ cellState ∥ wearEpoch)",
      "Freshness gate rooted in physical wear, not wall-clock",
      "Cross-layer seal binds software payload + hardware state",
    ],
    color: "text-rose-400",
    border: "border-rose-500/30",
    bg: "bg-rose-500/6",
  },
  {
    label: "AtomBeam NeurPac (AtomBeam)",
    items: [
      "Encoding alphabet = software geometric centroids in RAM",
      "Entropy source = codebook diversity (software-computed)",
      "Chain epoch = wall-clock timestamp (software assertion)",
      "VeriGate anchor = sha256(software payload)",
      "Freshness gate = time-window (software assertion)",
      "Integrity = software HMAC only (no hardware state binding)",
    ],
    color: "text-blue-400",
    border: "border-blue-500/30",
    bg: "bg-blue-500/6",
  },
];

const COMPLIANCE_MAP = [
  { standard: "IEC 61508 §7.4 SIL-2", coverage: "FAM-S (PCM state integrity) + FAM-T (ECC, fault detection)" },
  { standard: "DO-178C §6.3.4", coverage: "FAM-T MCR (partition memory correctness) + RDA (fault diagnostics)" },
  { standard: "ARINC 653", coverage: "FAM-T RDA (partition memory diagnostics)" },
  { standard: "NERC CIP-007 R1", coverage: "FAM-T WEC (hardware lifecycle) + FAM-U RHA/RFG (anchor freshness)" },
  { standard: "IEC 62443 §3.3.4", coverage: "FAM-U RHA (hardware root-of-trust) + RIS (hardware-software co-binding)" },
  { standard: "EU AI Act Art. 9/15", coverage: "FAM-U RIS (robustness/tamper-evidence) + RCP (risk integration)" },
  { standard: "NIST AI RMF GOVERN-1.4", coverage: "FAM-U RCP (cross-system traceability via bridgeHash)" },
  { standard: "ISO 42001 §6.1.2", coverage: "FAM-U RCP (integrated risk assessment — protocol manifest)" },
];

export default function RtosPcm() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* ── Hero ── */}
      <section className="relative overflow-hidden border-b border-border/40 py-20 px-6">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-0 left-1/4 w-96 h-96 rounded-full bg-rose-500/6 blur-3xl" />
          <div className="absolute bottom-0 right-1/4 w-96 h-96 rounded-full bg-lime-500/6 blur-3xl" />
        </div>
        <div className="relative max-w-5xl mx-auto text-center space-y-6">
          <motion.div
            variants={fade} initial="hidden" animate="show" transition={{ duration: 0.5 }}
            className="inline-flex items-center gap-2 rounded-full border border-rose-500/30 bg-rose-500/8 px-4 py-1.5 text-xs font-mono text-rose-400"
          >
            <Cpu className="w-3 h-3" /> rtosPCM · Guardian Posse · GP-#89–#108 (preparing)
          </motion.div>
          <motion.h1
            variants={fade} initial="hidden" animate="show" transition={{ duration: 0.5, delay: 0.08 }}
            className="font-serif text-4xl md:text-6xl font-bold tracking-tight"
          >
            rtosPCM
            <br />
            <span className="text-rose-400">Hardware-Rooted</span> Compliance
            <br />
            at <span className="text-lime-400">RTOS Speed</span>
          </motion.h1>
          <motion.p
            variants={fade} initial="hidden" animate="show" transition={{ duration: 0.5, delay: 0.16 }}
            className="max-w-3xl mx-auto text-muted-foreground leading-relaxed"
          >
            Guardian Posse's PCM-hardware-native codec and compliance layer.
            Twenty-eight interlocking innovations (GP-#89–#116, preparing) in seven families —
            FAM-S Codec Core, FAM-T CRTA Chains, FAM-U VeriGate, FAM-V Production Bridge,
            FAM-W Lifecycle & Compliance, FAM-X Power-Adaptive Encoding, FAM-Y Production SDK Integrity — rooted in PCM multi-level cell physics:
            wear counters, MLC resistance states, and read-disturb thresholds are
            physical facts, not software assertions.
          </motion.p>
          <motion.div
            variants={fade} initial="hidden" animate="show" transition={{ duration: 0.5, delay: 0.24 }}
            className="flex flex-wrap justify-center gap-3 text-xs font-mono"
          >
            {[
              { label: "28 innovations", color: "text-lime-400" },
              { label: "7 families (S/T/U/V/W/X/Y)", color: "text-cyan-400" },
              { label: "GP-#89–#116", color: "text-rose-400" },
              { label: "IEC 61508 · DO-178C · IEC 62443", color: "text-muted-foreground" },
            ].map(({ label, color }) => (
              <span key={label} className={`rounded-full border border-border/40 bg-muted/20 px-3 py-1 ${color}`}>
                {label}
              </span>
            ))}
          </motion.div>
        </div>
      </section>

      {/* ── Honesty boundary ── */}
      <section className="max-w-5xl mx-auto px-6 py-8">
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/6 p-4 text-sm text-amber-300 space-y-1">
          <p className="font-semibold">Honesty boundary</p>
          <p>
            All hardware fields (cellAddr, cellState, wearEpoch, readCount) in rtosPCM receipts are
            caller-asserted. The library and server services seal caller-provided values into CRTA
            chains — they do not perform physical PCM hardware access. "Hardware-rooted" means the
            chain semantics are defined over physical PCM quantities; the actual hardware interface
            (firmware, driver, HAL) is out of scope for this library layer.
          </p>
          <p>
            GP-#89–#108 are in "preparing" stage — patent applications are being drafted.
            Filing is the responsibility of counsel. Do not represent these as "Patent Pending"
            until USPTO receipt of the application.
          </p>
        </div>
      </section>

      {/* ── Architecture chain ── */}
      <section className="max-w-5xl mx-auto px-6 py-10">
        <h2 className="text-xl font-semibold mb-6 text-center">Architecture: FAM-S → FAM-T → FAM-U → FAM-V → FAM-W → FAM-X → FAM-Y</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {FAMILIES.map((fam, i) => (
            <motion.div
              key={fam.letter}
              variants={fade} initial="hidden" animate="show" transition={{ duration: 0.4, delay: 0.1 * i }}
              className={`rounded-xl border ${fam.border} ${fam.bg} p-5 space-y-4`}
            >
              <div className="flex items-center gap-3">
                <div className={`p-2 rounded-lg border ${fam.border} ${fam.bg} ${fam.color}`}>
                  {fam.icon}
                </div>
                <div>
                  <div className={`text-xs font-mono font-bold ${fam.color}`}>FAM-{fam.letter}</div>
                  <div className="text-sm font-semibold">{fam.name}</div>
                </div>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">{fam.summary}</p>
              <div className="space-y-1">
                {fam.pcms.map((pcm, j) => (
                  <div key={pcm} className="flex items-center gap-2 text-xs">
                    <span className={`font-mono ${fam.color}`}>{pcm}</span>
                    <span className="text-muted-foreground/60">·</span>
                    <span className="text-muted-foreground font-mono">{fam.patents[j]}</span>
                  </div>
                ))}
              </div>
              <div className="space-y-1">
                {fam.props.map(p => (
                  <div key={p} className="flex items-start gap-1.5 text-xs text-muted-foreground">
                    <span className={`mt-0.5 ${fam.color}`}>✓</span>
                    <span>{p}</span>
                  </div>
                ))}
              </div>
            </motion.div>
          ))}
        </div>
        {/* Bridge arrow */}
        <div className="flex justify-center items-center gap-3 mt-6 text-xs font-mono text-muted-foreground">
          <span className="text-lime-400">FAM-S</span>
          <GitMerge className="w-4 h-4 text-muted-foreground/40" />
          <span className="text-cyan-400">FAM-T</span>
          <GitMerge className="w-4 h-4 text-muted-foreground/40" />
          <span className="text-rose-400">FAM-U</span>
          <span className="text-muted-foreground/60">→ RCP bridgeHash = sha256(stcHead ∥ wecHead ∥ rhaHead)</span>
        </div>
      </section>

      {/* ── Brand distinction: rtosPCM vs NeurPac ── */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
        <h2 className="text-xl font-semibold mb-2">Brand Separation: rtosPCM vs. AtomBeam NeurPac</h2>
        <p className="text-sm text-muted-foreground mb-6">
          Both use PCM phase-change memory. The technical distinction is where trust is rooted:
          rtosPCM roots in physical hardware state; NeurPac roots in software-computed centroids.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {DISTINCTIONS.map(d => (
            <div key={d.label} className={`rounded-xl border ${d.border} ${d.bg} p-5 space-y-3`}>
              <div className={`text-sm font-semibold ${d.color}`}>{d.label}</div>
              <ul className="space-y-1.5">
                {d.items.map(item => (
                  <li key={item} className="flex items-start gap-2 text-xs text-muted-foreground">
                    <span className={`mt-0.5 ${d.color}`}>·</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* ── Compliance mapping ── */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
        <h2 className="text-xl font-semibold mb-6">Compliance Mapping</h2>
        <div className="overflow-hidden rounded-xl border border-border/40">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border/40 bg-muted/20">
                <th className="text-left px-4 py-3 font-mono text-muted-foreground">Standard</th>
                <th className="text-left px-4 py-3 font-mono text-muted-foreground">rtosPCM Coverage</th>
              </tr>
            </thead>
            <tbody>
              {COMPLIANCE_MAP.map((row, i) => (
                <tr key={row.standard} className={`border-b border-border/30 ${i % 2 === 0 ? "" : "bg-muted/8"}`}>
                  <td className="px-4 py-3 font-mono text-rose-400 whitespace-nowrap">{row.standard}</td>
                  <td className="px-4 py-3 text-muted-foreground">{row.coverage}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* ── API endpoints ── */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
        <h2 className="text-xl font-semibold mb-6">API Endpoints (admin-gated)</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[
            { method: "POST", path: "/api/bpar-receipt", pcm: "PCM-XCVII", desc: "Boot Posture Attestation Receipt" },
            { method: "GET",  path: "/api/bpar-receipt/chain", pcm: "PCM-XCVII", desc: "BPAR chain" },
            { method: "POST", path: "/api/rcr-receipt", pcm: "PCM-XCVIII", desc: "Regulatory Calculation Receipt" },
            { method: "GET",  path: "/api/rcr-receipt/chain", pcm: "PCM-XCVIII", desc: "RCR chain" },
            { method: "GET",  path: "/api/rcr-receipt/head", pcm: "PCM-XCVIII", desc: "RCR chain head" },
            { method: "POST", path: "/api/site-evidence/sper", pcm: "PCM-XCIX", desc: "Site Photo Evidence Receipt" },
            { method: "GET",  path: "/api/site-evidence/sper/chain", pcm: "PCM-XCIX", desc: "SPER chain" },
            { method: "POST", path: "/api/site-evidence/ssvr", pcm: "PCM-C", desc: "Site Survey Video Receipt" },
            { method: "GET",  path: "/api/site-evidence/ssvr/chain", pcm: "PCM-C", desc: "SSVR chain" },
            { method: "POST", path: "/api/legal-chain/lecr", pcm: "PCM-CIII", desc: "Legal Engine Configuration Receipt" },
            { method: "GET",  path: "/api/legal-chain/lecr/chain", pcm: "PCM-CIII", desc: "LECR chain" },
            { method: "POST", path: "/api/legal-chain/rcfr", pcm: "PCM-CIV", desc: "Regulatory Corpus Freshness Receipt" },
            { method: "GET",  path: "/api/legal-chain/rcfr/chain", pcm: "PCM-CIV", desc: "RCFR chain" },
            { method: "POST", path: "/api/legal-chain/aqir", pcm: "PCM-CV", desc: "Agent Quorum Integrity Receipt" },
            { method: "GET",  path: "/api/legal-chain/aqir/chain", pcm: "PCM-CV", desc: "AQIR chain" },
            { method: "POST", path: "/api/recruiting-chain/rccr", pcm: "PCM-CI", desc: "Recruiting Candidate Chain Receipt" },
            { method: "GET",  path: "/api/recruiting-chain/rccr/chain", pcm: "PCM-CI", desc: "RCCR chain" },
            { method: "POST", path: "/api/recruiting-chain/sir", pcm: "PCM-CII", desc: "Sequence Integrity Receipt" },
            { method: "GET",  path: "/api/recruiting-chain/sir/chain", pcm: "PCM-CII", desc: "SIR chain" },
            { method: "POST", path: "/api/stc-receipt", pcm: "PCM-LXXIII", desc: "State-Transition CRTA" },
            { method: "GET",  path: "/api/stc-receipt/chain", pcm: "PCM-LXXIII", desc: "STC chain" },
            { method: "POST", path: "/api/wec-receipt", pcm: "PCM-LXXIV", desc: "Wear-Epoch CRTA" },
            { method: "GET",  path: "/api/wec-receipt/chain", pcm: "PCM-LXXIV", desc: "WEC chain" },
            { method: "POST", path: "/api/mcr-receipt", pcm: "PCM-LXXV", desc: "Multi-Level Cell Receipt" },
            { method: "GET",  path: "/api/mcr-receipt/chain", pcm: "PCM-LXXV", desc: "MCR chain" },
            { method: "POST", path: "/api/rda-receipt", pcm: "PCM-LXXVI", desc: "Read-Disturb Attestation" },
            { method: "GET",  path: "/api/rda-receipt/chain", pcm: "PCM-LXXVI", desc: "RDA chain" },
            { method: "POST", path: "/api/rha-receipt", pcm: "PCM-LXXVII", desc: "Hardware Anchor" },
            { method: "GET",  path: "/api/rha-receipt/chain", pcm: "PCM-LXXVII", desc: "RHA chain" },
            { method: "POST", path: "/api/rfg-receipt", pcm: "PCM-LXXVIII", desc: "Freshness Gate" },
            { method: "GET",  path: "/api/rfg-receipt/chain", pcm: "PCM-LXXVIII", desc: "RFG chain" },
            { method: "POST", path: "/api/ris-receipt", pcm: "PCM-LXXIX", desc: "Integrity Seal" },
            { method: "GET",  path: "/api/ris-receipt/chain", pcm: "PCM-LXXIX", desc: "RIS chain" },
            { method: "POST", path: "/api/rcp-receipt", pcm: "PCM-LXXX", desc: "Cross-Protocol Bridge" },
            { method: "GET",  path: "/api/rcp-receipt/chain", pcm: "PCM-LXXX", desc: "RCP chain" },
          ].map(ep => (
            <div key={ep.path} className="flex items-center gap-3 rounded-lg border border-border/30 bg-muted/10 px-3 py-2">
              <span className={`text-xs font-mono font-bold w-10 ${ep.method === "POST" ? "text-rose-400" : "text-blue-400"}`}>
                {ep.method}
              </span>
              <div className="flex-1 min-w-0">
                <div className="text-xs font-mono text-foreground truncate">{ep.path}</div>
                <div className="text-xs text-muted-foreground">{ep.pcm} · {ep.desc}</div>
              </div>
            </div>
          ))}
        </div>
        <p className="mt-4 text-xs text-muted-foreground">
          All endpoints require Clerk admin authentication (requireAdmin middleware).
          Dormant-until-keyed: HMAC tags are null when COMPLIANCE_RECEIPT_KEY is unset.
        </p>
      </section>
    </div>
  );
}
