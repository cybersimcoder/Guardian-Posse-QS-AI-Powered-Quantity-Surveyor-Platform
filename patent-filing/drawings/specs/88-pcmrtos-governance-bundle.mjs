/**
 * Drawing spec — GP-NP-88: PCM^RTOS Governance Sovereignty Bundle
 * 3 sheets | 37 CFR 1.84 compliant line art
 *
 * Coordinates are normalized 0..100 (x across the sight area, y down).
 * NX(x) = AREA.x + (x/100)*AREA.w  — text with align:"center" must use x:0, w:100
 * so the box spans the full sight width; default w of 320pt starting at NX(x)
 * overflows the page for x > ~50.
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
    // Layout: left-spine labels (x 0..10), three columns of boxes (11..37, 37..60, 60..100)
    // Rows: titles (y 0..8), L1 hardware (y 8..27), L2 rtos (y 32..47),
    //       L3 receipts (y 51..69), L4 anchor (y 73..89), L5 bridge (y 90..100)
    {
      n: 1,
      caption: "PCM^RTOS Governance Sovereignty Stack — 5 Layers: Hardware -> RTOS -> Receipts -> Anchor -> Bridge",
      draw: [
        // ── Titles (full-width centred) ──────────────────────────────────────
        { op: "text", x: 0, w: 100, y: 1.5, text: "FIG. 1 — PCM^RTOS GOVERNANCE SOVEREIGNTY STACK", size: 11, bold: true, align: "center" },
        { op: "text", x: 0, w: 100, y: 5.5, text: "RTOS Task Execution  ->  PCM Cell State  ->  Hardware Anchor  ->  VeriGate Bridge", size: 9, align: "center" },

        // ── Layer labels (left spine, constrained width ~10 units) ───────────
        { op: "text", x: 0.5, w: 10, y: 13.0, text: "LAYER 1",   size: 9, bold: true },
        { op: "text", x: 0.5, w: 10, y: 15.5, text: "HARDWARE",  size: 9, bold: true },
        { op: "text", x: 0.5, w: 10, y: 34.5, text: "LAYER 2",   size: 9, bold: true },
        { op: "text", x: 0.5, w: 10, y: 37.0, text: "RTOS",      size: 9, bold: true },
        { op: "text", x: 0.5, w: 10, y: 54.5, text: "LAYER 3",   size: 9, bold: true },
        { op: "text", x: 0.5, w: 10, y: 57.0, text: "RECEIPTS",  size: 9, bold: true },
        { op: "text", x: 0.5, w: 10, y: 74.5, text: "LAYER 4",   size: 9, bold: true },
        { op: "text", x: 0.5, w: 10, y: 77.0, text: "ANCHOR",    size: 9, bold: true },
        { op: "text", x: 0.5, w: 10, y: 91.5, text: "LAYER 5",   size: 9, bold: true },
        { op: "text", x: 0.5, w: 10, y: 94.0, text: "BRIDGE",    size: 9, bold: true },

        // ── LAYER 1: HARDWARE (y 8..28) ──────────────────────────────────────
        { op: "rect", x: 11, y: 8, w: 25, h: 19,
          text: "PCM CELL BANK\n(Phase-Control\nMulti-Level Cells)\ncellAddr · cellState\nprevState · nextState" },
        { op: "rect", x: 38, y: 8, w: 23, h: 19,
          text: "WEAR COUNTER\n(Monotonically\nIncreasing)\nwearEpoch >= 0\ncannot decrement\nwithout cell replacement" },
        { op: "rect", x: 63, y: 8, w: 34, h: 19,
          text: "SIF CONTEXT STORE\n(Safety Information\nContext per Task)\nsifContextHash = SHA-256(context)\nScheduler-immutable at task start" },

        // ── LAYER 2: RTOS (y 32..47) ─────────────────────────────────────────
        { op: "rect", x: 11, y: 32, w: 25, h: 15,
          text: "TASK SCHEDULER\ntaskId · priorityLevel\nstackBytesUsed\nschedulerPolicy\n(PREEMPTIVE / COOP)" },
        { op: "rect", x: 38, y: 32, w: 23, h: 15,
          text: "AUTHORIZED WRITERS\nPER CELL\nper-cell list:\n  authorizedWriters[cellAddr]\n  = {taskId1, taskId2, ...}" },
        { op: "rect", x: 63, y: 32, w: 34, h: 15,
          text: "PRIORITY QUEUE\n(preemption policy)\nHigher priority -> executes first\nPriority sealed at task dispatch;\ncannot be retroactively changed\nwithout RTCR divergence" },

        // ── LAYER 3: RECEIPTS (y 51..69) ─────────────────────────────────────
        { op: "rect", x: 11, y: 51, w: 25, h: 18,
          text: "RTCR CHAIN\nRTCR-n = HMAC(K,\n  taskId || priorityLevel\n  || stackBytesUsed\n  || schedulerPolicy\n  || sifContextHash\n  || issuedAt || prevTag)" },
        { op: "rect", x: 38, y: 51, w: 23, h: 18,
          text: "RWA GATE\nwrite allowed iff\n  taskId in\n  authorizedWriters\nunauthorized write\n-> STC divergence\nat next entry" },
        { op: "rect", x: 63, y: 51, w: 34, h: 18,
          text: "STC CHAIN\nSTC-n = HMAC(K,\n  cellAddr || prevState || nextState\n  || stateDelta || issuedAt || prevTag)\nSTC.1: STC(s1->s2) != STC(s1->s3)\nSTC.2: deletion -> divergence\nSTC.3: address binding" },

        // ── LAYER 4: ANCHOR (y 73..89) ───────────────────────────────────────
        { op: "rect", x: 11, y: 73, w: 25, h: 16,
          text: "RHA — HW ANCHOR\ncellStateHash =\n  SHA-256(cellAddr\n  || cellState || wearEpoch)\nanchorTag =\n  SHA-256(cellStateHash\n  || issuedAt)" },
        { op: "rect", x: 38, y: 73, w: 23, h: 16,
          text: "RFG — FRESHNESS\nfreshness iff:\n  (wearEpoch -\n  referenceEpoch)\n  <= freshnessBound\nhardware clock;\nnon-resettable" },
        { op: "rect", x: 63, y: 73, w: 34, h: 16,
          text: "RIS — INTEGRITY SEAL\ncombinedSeal =\n  SHA-256(\n    payloadHash\n    || SHA-256(cellAddr || cellState))\nRIS.1: payload binding\nRIS.2: hw binding\nRIS.3: cross-layer binding" },

        // ── LAYER 5: BRIDGE (y 91..100) ──────────────────────────────────────
        { op: "rect", x: 11, y: 91, w: 50, h: 8,
          text: "RCP — CROSS-PROTOCOL BRIDGE\nbridgeHash = SHA-256(stcChainHead || wecChainHead || rhaChainHead)\nRCP.1: FAM-T binding  |  RCP.2: FAM-U binding  |  RCP.3: manifest binding" },
        { op: "rect", x: 63, y: 91, w: 34, h: 8,
          text: "VERIGATE ANCHOR EXPORT\nverigateAnchorTag exported\nfor off-device verification\n(tamper-evident, non-keyed)" },

        // ── Vertical inter-layer arrows ───────────────────────────────────────
        // L1 -> L2 (col 1: centre~23.5, col 2: ~49.5, col 3: ~80)
        { op: "arrow", x1: 23.5, y1: 27, x2: 23.5, y2: 32 },
        { op: "arrow", x1: 49.5, y1: 27, x2: 49.5, y2: 32 },
        { op: "arrow", x1: 80.0, y1: 27, x2: 80.0, y2: 32 },
        // L2 -> L3
        { op: "arrow", x1: 23.5, y1: 47, x2: 23.5, y2: 51 },
        { op: "arrow", x1: 49.5, y1: 47, x2: 49.5, y2: 51 },
        { op: "arrow", x1: 80.0, y1: 47, x2: 80.0, y2: 51 },
        // L3 -> L4
        { op: "arrow", x1: 23.5, y1: 69, x2: 23.5, y2: 73 },
        { op: "arrow", x1: 49.5, y1: 69, x2: 49.5, y2: 73 },
        { op: "arrow", x1: 80.0, y1: 69, x2: 80.0, y2: 73 },
        // L4 -> L5
        { op: "arrow", x1: 36.0, y1: 89, x2: 36.0, y2: 91 },
        { op: "arrow", x1: 80.0, y1: 89, x2: 80.0, y2: 91 },
        // RCP -> VeriGate (horizontal)
        { op: "arrow", x1: 61.0, y1: 95, x2: 63.0, y2: 95 },
      ],
    },

    // ── FIG. 2: Task-Execution Receipt Construction ───────────────────────────
    // Two columns divided at x=42.  Left: RTCR (x 0..41), Right: RWA+STC (x 43..100).
    // Vertical divider at x=42.
    {
      n: 2,
      caption: "Task-Execution Receipt Construction — RTCR formula, RWA Write Authorization Gate, STC Chain with Divergence Paths",
      draw: [
        // ── Title (full-width centred) ───────────────────────────────────────
        { op: "text", x: 0, w: 100, y: 1.5, text: "FIG. 2 — TASK-EXECUTION RECEIPT CONSTRUCTION (RTCR · RWA · STC)", size: 11, bold: true, align: "center" },

        // ── Left column header ───────────────────────────────────────────────
        { op: "text", x: 0, w: 41, y: 6.0, text: "RTCR — RTOS TASK-BOUND CRTA RECEIPT", size: 9, bold: true, align: "center" },

        // ── RTCR flow (left column, boxes x 1..40) ──────────────────────────
        { op: "rect", x: 1, y: 9, w: 39, h: 9,
          text: "RTOS TASK DISPATCH\ntaskId  priorityLevel  stackBytesUsed  schedulerPolicy\nsifContextHash = SHA-256(safety-info-context)" },
        { op: "arrow", x1: 20.5, y1: 18, x2: 20.5, y2: 21 },
        { op: "rect", x: 1, y: 21, w: 39, h: 13,
          text: "RTCR-n = HMAC(K,\n  taskId || priorityLevel || stackBytesUsed\n  || schedulerPolicy || sifContextHash\n  || issuedAt || prevRtcrTag)" },
        { op: "arrow", x1: 20.5, y1: 34, x2: 20.5, y2: 37 },
        { op: "rect", x: 1, y: 37, w: 39, h: 8,
          text: "Append RTCR-n to chain\nprevRtcrTag <- RTCR-n" },

        // ── Divergence annotations (left column, y 47..64, constrained w=40) ─
        { op: "text", x: 1, w: 40, y: 47, text: "RTCR.1 — taskId substitution:", size: 9, bold: true },
        { op: "text", x: 1, w: 40, y: 50, text: "  task A impersonates B -> taskId changes -> RTCR-n diverges", size: 9 },
        { op: "text", x: 1, w: 40, y: 54, text: "RTCR.2 — priority spoofing:", size: 9, bold: true },
        { op: "text", x: 1, w: 40, y: 57, text: "  low-priority claims HIGH -> priorityLevel changes -> diverges", size: 9 },
        { op: "text", x: 1, w: 40, y: 61, text: "RTCR.3 — stack overflow bypass:", size: 9, bold: true },
        { op: "text", x: 1, w: 40, y: 64, text: "  smash beyond allocation -> stackBytesUsed changes -> diverges", size: 9 },

        // ── Vertical divider at x=42 ─────────────────────────────────────────
        { op: "line", x1: 42, y1: 5, x2: 42, y2: 98 },

        // ── Right column header (x 43..100, centred) ─────────────────────────
        { op: "text", x: 43, w: 56, y: 6.0, text: "RWA GATE + STC CHAIN", size: 9, bold: true, align: "center" },

        // ── RWA + STC flow (right column, boxes x 44..99) ───────────────────
        { op: "rect", x: 55, y: 9, w: 22, h: 8,
          text: "PCM WRITE REQUEST\ntaskId · cellAddr · newState" },
        { op: "arrow", x1: 66, y1: 17, x2: 66, y2: 21 },

        // Decision diamond for RWA (x: centre=66, w=20, h=10)
        { op: "diamond", x: 66, y: 26, w: 20, h: 9,
          text: "taskId in\nauthorizedWriters?" },
        // NO branch -> right box
        { op: "arrow", x1: 76, y1: 26, x2: 82, y2: 26 },
        { op: "text", x: 77, w: 5, y: 23.5, text: "NO", size: 9 },
        { op: "rect", x: 82, y: 22, w: 17, h: 8,
          text: "UNAUTHORIZED\nWRITE -> logged;\nSTC-next tag\ndiverges (RWA.2)" },
        // YES branch -> down
        { op: "arrow", x1: 66, y1: 30.5, x2: 66, y2: 34 },
        { op: "text", x: 67, w: 6, y: 31, text: "YES", size: 9 },

        { op: "rect", x: 55, y: 34, w: 22, h: 8,
          text: "AUTHORIZED WRITE\ncellState <- newState\nprevState saved" },
        { op: "arrow", x1: 66, y1: 42, x2: 66, y2: 46 },

        { op: "rect", x: 44, y: 46, w: 55, h: 14,
          text: "STC-n = HMAC(K,\n  cellAddr || prevState || nextState || stateDelta\n  || issuedAt || prevStcTag)\nSTC.1: STC(s1->s2) != STC(s1->s3) for s2 != s3\nSTC.2: deletion -> divergence at STC-(n+1)\nSTC.3: cellAddr binds receipt to exact cell" },
        { op: "arrow", x1: 71.5, y1: 60, x2: 71.5, y2: 64 },

        { op: "rect", x: 44, y: 64, w: 55, h: 8,
          text: "Append STC-n to chain  |  prevStcTag <- STC-n\nChain head exported to RCP bridge at interval" },

        // ── STC deletion example (right col, y 74..87) ───────────────────────
        { op: "text", x: 44, w: 55, y: 74, text: "Deletion detection example:", size: 9, bold: true },
        { op: "rect", x: 44, y: 77, w: 11, h: 6, text: "STC-1\n(valid)" },
        { op: "rect", x: 58, y: 77, w: 11, h: 6, text: "STC-2\n(DELETED)" },
        { op: "rect", x: 72, y: 77, w: 11, h: 6, text: "STC-3\n(stored)" },
        { op: "arrow", x1: 55, y1: 80, x2: 58, y2: 80 },
        // X through deleted box
        { op: "line", x1: 58, y1: 77, x2: 69, y2: 83 },
        { op: "line", x1: 69, y1: 77, x2: 58, y2: 83 },
        { op: "arrow", x1: 69, y1: 80, x2: 72, y2: 80 },
        { op: "text", x: 44, w: 55, y: 85, text: "Recompute STC-3 with prevTag=STC-1 -> differs from stored STC-3 -> deletion detected", size: 9 },
      ],
    },

    // ── FIG. 3: Hardware Anchor + Bridge ─────────────────────────────────────
    // Top half: RHA (left, x 0..50) + RFG (right, x 50..100)
    // Horizontal divider at y=52.
    // Bottom half: RIS (left, x 0..50) + RCP (right, x 50..100)
    {
      n: 3,
      caption: "Hardware Anchor and Cross-Protocol Bridge — RHA cell-state hash, RFG freshness gate, RIS cross-layer seal, RCP bridge receipt",
      draw: [
        // ── Title (full-width centred) ───────────────────────────────────────
        { op: "text", x: 0, w: 100, y: 1.5, text: "FIG. 3 — HARDWARE ANCHOR AND CROSS-PROTOCOL BRIDGE (RHA · RFG · RIS · RCP)", size: 10, bold: true, align: "center" },

        // ── RHA (top-left, x 1..49) ──────────────────────────────────────────
        { op: "text", x: 1, w: 48, y: 5.5, text: "RHA — HARDWARE ANCHOR", size: 9, bold: true, align: "center" },
        { op: "rect", x: 1, y: 9, w: 47, h: 8,
          text: "PCM ANCHOR CELL QUERY\nanchorCellAddr · cellState · wearEpoch\n(read from hardware register at anchor time)" },
        { op: "arrow", x1: 24.5, y1: 17, x2: 24.5, y2: 21 },
        { op: "rect", x: 1, y: 21, w: 47, h: 7,
          text: "cellStateHash = SHA-256(\n  anchorCellAddr || cellState || wearEpoch)" },
        { op: "arrow", x1: 24.5, y1: 28, x2: 24.5, y2: 32 },
        { op: "rect", x: 1, y: 32, w: 47, h: 7,
          text: "verigateAnchorTag = SHA-256(\n  cellStateHash || issuedAt)" },
        { op: "text", x: 1, w: 47, y: 41, text: "RHA.1: cell binding — different cell -> different tag", size: 9 },
        { op: "text", x: 1, w: 47, y: 44, text: "RHA.2: epoch binding — past state cannot replay", size: 9 },
        { op: "text", x: 1, w: 47, y: 47, text: "RHA.3: VeriGate compatible anchor format", size: 9 },

        // ── RFG (top-right, x 51..99) ────────────────────────────────────────
        { op: "text", x: 51, w: 48, y: 5.5, text: "RFG — FRESHNESS GATE", size: 9, bold: true, align: "center" },
        { op: "rect", x: 51, y: 9, w: 48, h: 8,
          text: "READ WEAR COUNTER (HARDWARE REGISTER)\nwearEpoch = current write-cycle count (monotonically increasing)\nphysically incremented per cell write; cannot be decremented" },
        { op: "arrow", x1: 75, y1: 17, x2: 75, y2: 21 },
        { op: "diamond", x: 75, y: 26, w: 26, h: 8,
          text: "(wearEpoch - referenceEpoch)\n<= freshnessBound ?" },
        // NO branch
        { op: "arrow", x1: 88, y1: 26, x2: 94, y2: 26 },
        { op: "text", x: 88.5, w: 5, y: 23.8, text: "NO", size: 9 },
        { op: "rect", x: 94, y: 23, w: 5, h: 6, text: "STALE\n(reject)" },
        // YES branch
        { op: "arrow", x1: 75, y1: 30, x2: 75, y2: 34 },
        { op: "text", x: 76, w: 6, y: 30.5, text: "YES", size: 9 },
        { op: "rect", x: 54, y: 34, w: 42, h: 7,
          text: "FRESH — seal (wearEpoch, referenceEpoch, freshnessBound)\ninto RFG receipt chained to RHA" },
        { op: "text", x: 51, w: 48, y: 43, text: "RFG.1: freshness predicate verifiable from sealed fields", size: 9 },
        { op: "text", x: 51, w: 48, y: 46, text: "RFG.2: freshnessBound binding prevents stale anchor reuse", size: 9 },
        { op: "text", x: 51, w: 48, y: 49, text: "RFG.3: wearEpoch monotonicity — hardware guaranteed", size: 9 },

        // ── Horizontal divider at y=52 ───────────────────────────────────────
        { op: "line", x1: 1, y1: 52, x2: 99, y2: 52 },

        // ── RIS (bottom-left, x 1..49) ───────────────────────────────────────
        { op: "text", x: 1, w: 48, y: 54, text: "RIS — CROSS-LAYER INTEGRITY SEAL", size: 9, bold: true, align: "center" },
        { op: "rect", x: 1, y: 58, w: 22, h: 8,
          text: "SOFTWARE\nPAYLOAD\npayloadHash =\nSHA-256(payload)" },
        { op: "rect", x: 26, y: 58, w: 22, h: 8,
          text: "HARDWARE\nCELL STATE\ncellAddr\ncellState" },
        // Arrows converging down
        { op: "arrow", x1: 12,  y1: 66, x2: 19, y2: 71 },
        { op: "arrow", x1: 37,  y1: 66, x2: 30, y2: 71 },
        { op: "rect", x: 1, y: 71, w: 47, h: 11,
          text: "combinedSeal = SHA-256(\n  payloadHash\n  || SHA-256(cellAddr || cellState))\nRIS.1: sw change -> payloadHash changes\nRIS.2: hw change -> inner hash changes\nRIS.3: cross-layer: both must match" },

        // ── RCP (bottom-right, x 51..99) ─────────────────────────────────────
        { op: "text", x: 51, w: 48, y: 54, text: "RCP — CROSS-PROTOCOL BRIDGE", size: 9, bold: true, align: "center" },
        { op: "rect", x: 51, y: 58, w: 14, h: 7,
          text: "STC CHAIN HEAD\nstcChainHead\n(last STC-n tag)" },
        { op: "rect", x: 67, y: 58, w: 14, h: 7,
          text: "WEC CHAIN HEAD\nwecChainHead\n(wear-epoch chain)" },
        { op: "rect", x: 83, y: 58, w: 16, h: 7,
          text: "RHA CHAIN HEAD\nrhaChainHead\n(hw anchor chain)" },
        // Arrows converging to bridge hash
        { op: "arrow", x1: 58, y1: 65, x2: 67, y2: 72 },
        { op: "arrow", x1: 74, y1: 65, x2: 72, y2: 72 },
        { op: "arrow", x1: 91, y1: 65, x2: 78, y2: 72 },
        { op: "rect", x: 51, y: 72, w: 48, h: 9,
          text: "bridgeHash = SHA-256(stcChainHead || wecChainHead || rhaChainHead)\nRCP.1: FAM-T binding  |  RCP.2: FAM-U binding  |  RCP.3: manifest binding" },
        { op: "arrow", x1: 75, y1: 81, x2: 75, y2: 85 },
        { op: "rect", x: 51, y: 85, w: 48, h: 12,
          text: "VERIGATE ANCHOR EXPORT\nbridgeHash  +  verigateAnchorTag  ->  off-device verifier\nComposition: PCM^RTOS Codec -> CRTA Chains -> VeriGate -> Bridge\n(tamper-evident, non-keyed; proves chain binding,\nnot hardware certification)" },
      ],
    },
  ],
};
