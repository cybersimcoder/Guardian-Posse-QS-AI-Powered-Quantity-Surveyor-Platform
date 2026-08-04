/**
 * Drawing spec — GP-NP-88: PCM^RTOS Governance Sovereignty Bundle
 * 3 sheets | 37 CFR 1.84 compliant line art
 *
 * FIG. 1 — Full PCM^RTOS governance sovereignty stack (5 layers)
 * FIG. 2 — Task-execution receipt construction (RTCR + RWA gate + STC chain)
 * FIG. 3 — Hardware anchor and cross-protocol bridge (RHA + RFG + RIS + RCP)
 */

export default {
  slug: "88-pcmrtos-governance-bundle",
  id: "88-pcmrtos-governance-bundle",
  title: "PCM^RTOS Governance Sovereignty Bundle (GP-NP-88)",
  docket: "GP-NP-88",
  inventor: "James Michael Collins",
  shortTitle: "PCM^RTOS Governance Sovereignty Bundle — RTCR · RWA · STC · RHA · RFG · RIS · RCP",
  sheets: 3,
  suggestedPublicationFigure: "FIG. 1",

  figures: [
    // ── FIG. 1: Full System Architecture ─────────────────────────────────────
    {
      id: "fig1",
      label: "FIG. 1",
      caption: "PCM^RTOS Governance Sovereignty Stack — 5 Layers: Hardware → RTOS → Receipts → Anchor → Bridge",
      width: 900,
      height: 680,
      elements: [
        { type: "text", x: 450, y: 22, text: "FIG. 1 — PCM^RTOS GOVERNANCE SOVEREIGNTY STACK", fontSize: 12, bold: true, align: "center" },
        { type: "text", x: 450, y: 38, text: "RTOS Task Execution  →  PCM Cell State  →  Hardware Anchor  →  VeriGate Bridge", fontSize: 9, align: "center" },

        // ── Layer labels (left spine)
        { type: "text", x: 18, y: 90,  text: "LAYER 1", fontSize: 9, bold: true },
        { type: "text", x: 18, y: 100, text: "HARDWARE", fontSize: 9, bold: true },
        { type: "text", x: 18, y: 215, text: "LAYER 2", fontSize: 9, bold: true },
        { type: "text", x: 18, y: 225, text: "RTOS", fontSize: 9, bold: true },
        { type: "text", x: 18, y: 340, text: "LAYER 3", fontSize: 9, bold: true },
        { type: "text", x: 18, y: 350, text: "RECEIPTS", fontSize: 9, bold: true },
        { type: "text", x: 18, y: 465, text: "LAYER 4", fontSize: 9, bold: true },
        { type: "text", x: 18, y: 475, text: "ANCHOR", fontSize: 9, bold: true },
        { type: "text", x: 18, y: 585, text: "LAYER 5", fontSize: 9, bold: true },
        { type: "text", x: 18, y: 595, text: "BRIDGE", fontSize: 9, bold: true },

        // ── LAYER 1: HARDWARE
        { type: "rect", x: 100, y: 62, w: 210, h: 110, label: "PCM CELL BANK\n(Phase-Control\nMulti-Level Cells)\ncellAddr · cellState\nprevState · nextState" },
        { type: "rect", x: 330, y: 62, w: 210, h: 110, label: "WEAR COUNTER\n(Monotonically\nIncreasing)\nwearEpoch ≥ 0\ncannot decrement\nwithout cell replacement" },
        { type: "rect", x: 560, y: 62, w: 310, h: 110, label: "SIF CONTEXT STORE\n(Safety Information\nContext per Task)\nsifContextHash = SHA-256(context)\nScheduler-immutable at task start" },

        // ── LAYER 2: RTOS
        { type: "rect", x: 100, y: 195, w: 210, h: 100, label: "TASK SCHEDULER\ntaskId · priorityLevel\nstackBytesUsed\nschedulerPolicy\n(PREEMPTIVE / COOP)" },
        { type: "rect", x: 330, y: 195, w: 210, h: 100, label: "AUTHORIZED WRITERS\nPER CELL\nper-cell list:\n  authorizedWriters[cellAddr]\n  = {taskId₁, taskId₂, …}" },
        { type: "rect", x: 560, y: 195, w: 310, h: 100, label: "PRIORITY QUEUE\n(preemption policy)\nHigher priority → executes first\nPriority sealed at task dispatch;\ncannot be retroactively changed\nwithout RTCR divergence" },

        // ── LAYER 3: RECEIPTS
        { type: "rect", x: 100, y: 318, w: 225, h: 115, label: "RTCR CHAIN\nRTCR-n = HMAC(K,\n  taskId ∥ priorityLevel\n  ∥ stackBytesUsed\n  ∥ schedulerPolicy\n  ∥ sifContextHash\n  ∥ issuedAt ∥ prevTag)" },
        { type: "rect", x: 345, y: 318, w: 185, h: 115, label: "RWA GATE\nwrite allowed iff\n  taskId ∈\n  authorizedWriters\nunauthorized write\n→ STC divergence\nat next entry" },
        { type: "rect", x: 550, y: 318, w: 320, h: 115, label: "STC CHAIN\nSTC-n = HMAC(K,\n  cellAddr ∥ prevState ∥ nextState\n  ∥ stateDelta ∥ issuedAt ∥ prevTag)\nSTC.1: STC(s₁→s₂) ≠ STC(s₁→s₃)\nSTC.2: deletion → divergence\nSTC.3: address binding" },

        // ── LAYER 4: ANCHOR
        { type: "rect", x: 100, y: 458, w: 210, h: 115, label: "RHA — HW ANCHOR\ncellStateHash =\n  SHA-256(cellAddr\n  ∥ cellState ∥ wearEpoch)\nanchorTag =\n  SHA-256(cellStateHash\n  ∥ issuedAt)" },
        { type: "rect", x: 330, y: 458, w: 210, h: 115, label: "RFG — FRESHNESS\nfreshness iff:\n  (wearEpoch −\n  referenceEpoch)\n  ≤ freshnessBound\nhardware clock;\nnon-resettable" },
        { type: "rect", x: 560, y: 458, w: 310, h: 115, label: "RIS — INTEGRITY SEAL\ncombinedSeal =\n  SHA-256(\n    payloadHash\n    ∥ SHA-256(cellAddr\n              ∥ cellState))\nRIS.1: payload binding\nRIS.2: hw binding\nRIS.3: cross-layer binding" },

        // ── LAYER 5: BRIDGE
        { type: "rect", x: 100, y: 595, w: 460, h: 70, label: "RCP — CROSS-PROTOCOL BRIDGE\nbridgeHash = SHA-256(stcChainHead ∥ wecChainHead ∥ rhaChainHead)\nRCP.1: FAM-T binding  |  RCP.2: FAM-U binding  |  RCP.3: manifest binding" },
        { type: "rect", x: 580, y: 595, w: 290, h: 70, label: "VERIGATE ANCHOR EXPORT\nverigateAnchorTag exported\nfor off-device verification\n(tamper-evident, non-keyed)" },

        // ── Vertical arrows
        { type: "arrow", x1: 205, y1: 172, x2: 205, y2: 195 },
        { type: "arrow", x1: 435, y1: 172, x2: 435, y2: 195 },
        { type: "arrow", x1: 715, y1: 172, x2: 715, y2: 195 },
        { type: "arrow", x1: 205, y1: 295, x2: 205, y2: 318 },
        { type: "arrow", x1: 435, y1: 295, x2: 435, y2: 318 },
        { type: "arrow", x1: 715, y1: 295, x2: 715, y2: 318 },
        { type: "arrow", x1: 205, y1: 433, x2: 205, y2: 458 },
        { type: "arrow", x1: 435, y1: 433, x2: 435, y2: 458 },
        { type: "arrow", x1: 715, y1: 433, x2: 715, y2: 458 },
        { type: "arrow", x1: 330, y1: 573, x2: 330, y2: 595 },
        { type: "arrow", x1: 715, y1: 573, x2: 715, y2: 595 },
        { type: "arrow", x1: 560, y1: 630, x2: 580, y2: 630 },
      ],
    },

    // ── FIG. 2: Task-Execution Receipt Construction ───────────────────────────
    {
      id: "fig2",
      label: "FIG. 2",
      caption: "Task-Execution Receipt Construction — RTCR formula, RWA Write Authorization Gate, STC Chain with Divergence Paths",
      width: 900,
      height: 660,
      elements: [
        { type: "text", x: 450, y: 22, text: "FIG. 2 — TASK-EXECUTION RECEIPT CONSTRUCTION (RTCR · RWA · STC)", fontSize: 11, bold: true, align: "center" },

        // ── Left column: RTCR
        { type: "text", x: 175, y: 48, text: "RTCR — RTOS TASK-BOUND CRTA RECEIPT", fontSize: 10, bold: true, align: "center" },

        { type: "rect", x: 20,  y: 60, w: 310, h: 55, label: "RTOS TASK DISPATCH\ntaskId  priorityLevel  stackBytesUsed  schedulerPolicy\nsifContextHash = SHA-256(safety-info-context)" },
        { type: "arrow", x1: 175, y1: 115, x2: 175, y2: 135 },
        { type: "rect", x: 20,  y: 135, w: 310, h: 75, label: "RTCR-n = HMAC(K,\n  taskId ∥ priorityLevel ∥ stackBytesUsed\n  ∥ schedulerPolicy ∥ sifContextHash\n  ∥ issuedAt ∥ prevRtcrTag)" },
        { type: "arrow", x1: 175, y1: 210, x2: 175, y2: 230 },
        { type: "rect", x: 20, y: 230, w: 310, h: 50, label: "Append RTCR-n to chain\nprevRtcrTag ← RTCR-n" },

        // ── Divergence annotations
        { type: "text", x: 20, y: 302, text: "RTCR.1 — taskId substitution:", fontSize: 9, bold: true },
        { type: "text", x: 20, y: 315, text: "  task A impersonates B → taskId changes → RTCR-n diverges", fontSize: 9 },
        { type: "text", x: 20, y: 330, text: "RTCR.2 — priority spoofing:", fontSize: 9, bold: true },
        { type: "text", x: 20, y: 343, text: "  low-priority claims HIGH → priorityLevel changes → diverges", fontSize: 9 },
        { type: "text", x: 20, y: 358, text: "RTCR.3 — stack overflow bypass:", fontSize: 9, bold: true },
        { type: "text", x: 20, y: 371, text: "  smash beyond allocation → stackBytesUsed changes → diverges", fontSize: 9 },

        // ── Divider
        { type: "line", x1: 355, y1: 42, x2: 355, y2: 640 },

        // ── Right column: RWA + STC
        { type: "text", x: 630, y: 48, text: "RWA GATE + STC CHAIN", fontSize: 10, bold: true, align: "center" },

        { type: "rect", x: 370, y: 60, w: 200, h: 50, label: "PCM WRITE REQUEST\ntaskId · cellAddr · newState" },
        { type: "arrow", x1: 470, y1: 110, x2: 470, y2: 135 },

        // Decision diamond for RWA
        { type: "diamond", x: 470, y: 155, w: 180, h: 55, label: "taskId ∈\nauthorizedWriters?" },
        { type: "arrow", x1: 560, y1: 182, x2: 660, y2: 182, label: "NO" },
        { type: "rect", x: 665, y: 158, w: 210, h: 50, label: "UNAUTHORIZED WRITE\n→ logged; STC-next\n   tag diverges (RWA.2)" },
        { type: "arrow", x1: 470, y1: 210, x2: 470, y2: 230, label: "YES" },

        { type: "rect", x: 370, y: 230, w: 200, h: 55, label: "AUTHORIZED WRITE\ncellState ← newState\nprevState saved" },
        { type: "arrow", x1: 470, y1: 285, x2: 470, y2: 310 },

        { type: "rect", x: 370, y: 310, w: 510, h: 80, label: "STC-n = HMAC(K,\n  cellAddr ∥ prevState ∥ nextState ∥ stateDelta\n  ∥ issuedAt ∥ prevStcTag)\nSTC.1: STC(s₁→s₂) ≠ STC(s₁→s₃) for s₂ ≠ s₃\nSTC.2: deletion → divergence at STC-(n+1)\nSTC.3: cellAddr binds receipt to exact cell" },
        { type: "arrow", x1: 625, y1: 390, x2: 625, y2: 415 },

        { type: "rect", x: 370, y: 415, w: 510, h: 50, label: "Append STC-n to chain  |  prevStcTag ← STC-n\nChain head exported to RCP bridge at interval" },

        // ── STC deletion example
        { type: "text", x: 375, y: 485, text: "Deletion detection example:", fontSize: 9, bold: true },
        { type: "rect", x: 375, y: 498, w: 80, h: 35, label: "STC-1\n(valid)" },
        { type: "rect", x: 475, y: 498, w: 80, h: 35, label: "STC-2\n(DELETED)" },
        { type: "rect", x: 575, y: 498, w: 80, h: 35, label: "STC-3\n(stored)" },
        { type: "arrow", x1: 455, y1: 515, x2: 475, y2: 515 },
        { type: "line", x1: 475, y1: 498, x2: 555, y2: 533 },
        { type: "line", x1: 555, y1: 498, x2: 475, y2: 533 },
        { type: "arrow", x1: 555, y1: 515, x2: 575, y2: 515 },
        { type: "text", x: 375, y: 550, text: "Recompute STC-3 with prevTag=STC-1 tag → differs from stored STC-3 → deletion detected", fontSize: 9 },
      ],
    },

    // ── FIG. 3: Hardware Anchor + Bridge ─────────────────────────────────────
    {
      id: "fig3",
      label: "FIG. 3",
      caption: "Hardware Anchor and Cross-Protocol Bridge — RHA cell-state hash, RFG freshness gate, RIS cross-layer seal, RCP bridge receipt",
      width: 900,
      height: 660,
      elements: [
        { type: "text", x: 450, y: 22, text: "FIG. 3 — HARDWARE ANCHOR AND CROSS-PROTOCOL BRIDGE (RHA · RFG · RIS · RCP)", fontSize: 11, bold: true, align: "center" },

        // ── RHA (top-left)
        { type: "text", x: 175, y: 48, text: "RHA — HARDWARE ANCHOR", fontSize: 10, bold: true, align: "center" },
        { type: "rect", x: 20,  y: 60, w: 310, h: 55, label: "PCM ANCHOR CELL QUERY\nanchorCellAddr · cellState · wearEpoch\n(read from hardware register at anchor time)" },
        { type: "arrow", x1: 175, y1: 115, x2: 175, y2: 140 },
        { type: "rect", x: 20,  y: 140, w: 310, h: 50, label: "cellStateHash = SHA-256(\n  anchorCellAddr ∥ cellState ∥ wearEpoch)" },
        { type: "arrow", x1: 175, y1: 190, x2: 175, y2: 215 },
        { type: "rect", x: 20,  y: 215, w: 310, h: 50, label: "verigateAnchorTag = SHA-256(\n  cellStateHash ∥ issuedAt)" },
        { type: "text", x: 22, y: 280, text: "RHA.1: cell binding — different cell → different tag", fontSize: 9 },
        { type: "text", x: 22, y: 293, text: "RHA.2: epoch binding — past state cannot replay", fontSize: 9 },
        { type: "text", x: 22, y: 306, text: "RHA.3: VeriGate compatible anchor format", fontSize: 9 },

        // ── RFG (top-right)
        { type: "text", x: 650, y: 48, text: "RFG — FRESHNESS GATE", fontSize: 10, bold: true, align: "center" },
        { type: "rect", x: 390, y: 60, w: 490, h: 55, label: "READ WEAR COUNTER (HARDWARE REGISTER)\nwearEpoch = current write-cycle count (monotonically increasing)\nphysically incremented per cell write; cannot be decremented" },
        { type: "arrow", x1: 635, y1: 115, x2: 635, y2: 140 },
        { type: "diamond", x: 635, y: 160, w: 220, h: 55, label: "(wearEpoch − referenceEpoch)\n≤ freshnessBound ?" },
        { type: "arrow", x1: 745, y1: 187, x2: 800, y2: 187, label: "NO" },
        { type: "rect", x: 803, y: 170, w: 80, h: 35, label: "STALE\n(reject)" },
        { type: "arrow", x1: 635, y1: 215, x2: 635, y2: 238, label: "YES" },
        { type: "rect", x: 490, y: 238, w: 290, h: 45, label: "FRESH — seal (wearEpoch, referenceEpoch, freshnessBound)\ninto RFG receipt chained to RHA" },
        { type: "text", x: 392, y: 300, text: "RFG.1: freshness predicate verifiable from sealed fields", fontSize: 9 },
        { type: "text", x: 392, y: 313, text: "RFG.2: freshnessBound binding prevents stale anchor reuse", fontSize: 9 },
        { type: "text", x: 392, y: 326, text: "RFG.3: wearEpoch monotonicity — hardware guaranteed", fontSize: 9 },

        // ── Divider
        { type: "line", x1: 30, y1: 345, x2: 870, y2: 345 },

        // ── RIS (bottom-left)
        { type: "text", x: 175, y: 360, text: "RIS — CROSS-LAYER INTEGRITY SEAL", fontSize: 10, bold: true, align: "center" },
        { type: "rect", x: 20,  y: 378, w: 145, h: 55, label: "SOFTWARE\nPAYLOAD\npayloadHash =\nSHA-256(payload)" },
        { type: "rect", x: 185, y: 378, w: 145, h: 55, label: "HARDWARE\nCELL STATE\ncellAddr\ncellState" },
        { type: "arrow", x1: 92,  y1: 433, x2: 150, y2: 455 },
        { type: "arrow", x1: 257, y1: 433, x2: 200, y2: 455 },
        { type: "rect", x: 20,  y: 455, w: 310, h: 60, label: "combinedSeal = SHA-256(\n  payloadHash\n  ∥ SHA-256(cellAddr ∥ cellState))\nRIS.1: sw change → payloadHash changes\nRIS.2: hw change → inner hash changes\nRIS.3: cross-layer: both must match" },

        // ── RCP (bottom-right)
        { type: "text", x: 635, y: 360, text: "RCP — CROSS-PROTOCOL BRIDGE", fontSize: 10, bold: true, align: "center" },
        { type: "rect", x: 390, y: 378, w: 140, h: 45, label: "STC CHAIN HEAD\nstcChainHead\n(last STC-n tag)" },
        { type: "rect", x: 550, y: 378, w: 140, h: 45, label: "WEC CHAIN HEAD\nwecChainHead\n(wear-epoch chain)" },
        { type: "rect", x: 710, y: 378, w: 170, h: 45, label: "RHA CHAIN HEAD\nrhaChainHead\n(hw anchor chain)" },
        { type: "arrow", x1: 460, y1: 423, x2: 570, y2: 455 },
        { type: "arrow", x1: 620, y1: 423, x2: 590, y2: 455 },
        { type: "arrow", x1: 795, y1: 423, x2: 640, y2: 455 },
        { type: "rect", x: 390, y: 455, w: 490, h: 55, label: "bridgeHash = SHA-256(stcChainHead ∥ wecChainHead ∥ rhaChainHead)\nRCP.1: FAM-T binding  |  RCP.2: FAM-U binding  |  RCP.3: manifest binding" },
        { type: "arrow", x1: 635, y1: 510, x2: 635, y2: 535 },
        { type: "rect", x: 390, y: 535, w: 490, h: 55, label: "VERIGATE ANCHOR EXPORT\nbridgeHash  +  verigateAnchorTag  →  off-device verifier\nComposition: PCM^RTOS Codec → CRTA Chains → VeriGate → Bridge\n(tamper-evident, non-keyed; proves chain binding, not hardware certification)" },
      ],
    },
  ],
};
