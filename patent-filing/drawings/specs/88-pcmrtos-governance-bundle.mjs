/**
 * Drawing spec — GP-NP-88: PCM^RTOS Governance Sovereignty Bundle
 * 3 sheets | 37 CFR 1.84 compliant line art
 *
 * Coordinates are normalized 0..100 (x across the sight area, y down).
 * Original design was 900×680 (FIG.1) and 900×660 (FIG.2, FIG.3);
 * each coord is divided by the respective viewport dimension to normalise.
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
    // Original viewport: 900 × 680  → div_x = 9, div_y = 6.8
    {
      n: 1,
      caption: "PCM^RTOS Governance Sovereignty Stack — 5 Layers: Hardware → RTOS → Receipts → Anchor → Bridge",
      draw: [
        // ── Titles ──────────────────────────────────────────────────────────
        { op: "text", x: 50, y: 3.2,  text: "FIG. 1 — PCM^RTOS GOVERNANCE SOVEREIGNTY STACK", size: 12, bold: true, align: "center" },
        { op: "text", x: 50, y: 5.6,  text: "RTOS Task Execution  →  PCM Cell State  →  Hardware Anchor  →  VeriGate Bridge", size: 9, align: "center" },

        // ── Layer labels (left spine) ────────────────────────────────────────
        { op: "text", x: 2, y: 13.2, text: "LAYER 1", size: 9, bold: true },
        { op: "text", x: 2, y: 14.7, text: "HARDWARE", size: 9, bold: true },
        { op: "text", x: 2, y: 31.6, text: "LAYER 2", size: 9, bold: true },
        { op: "text", x: 2, y: 33.1, text: "RTOS",     size: 9, bold: true },
        { op: "text", x: 2, y: 50.0, text: "LAYER 3",  size: 9, bold: true },
        { op: "text", x: 2, y: 51.5, text: "RECEIPTS", size: 9, bold: true },
        { op: "text", x: 2, y: 68.4, text: "LAYER 4",  size: 9, bold: true },
        { op: "text", x: 2, y: 69.9, text: "ANCHOR",   size: 9, bold: true },
        { op: "text", x: 2, y: 86.0, text: "LAYER 5",  size: 9, bold: true },
        { op: "text", x: 2, y: 87.5, text: "BRIDGE",   size: 9, bold: true },

        // ── LAYER 1: HARDWARE ───────────────────────────────────────────────
        { op: "rect", x: 11.1, y: 9.1, w: 23.3, h: 16.2,
          text: "PCM CELL BANK\n(Phase-Control\nMulti-Level Cells)\ncellAddr · cellState\nprevState · nextState" },
        { op: "rect", x: 36.7, y: 9.1, w: 23.3, h: 16.2,
          text: "WEAR COUNTER\n(Monotonically\nIncreasing)\nwearEpoch >= 0\ncannot decrement\nwithout cell replacement" },
        { op: "rect", x: 62.2, y: 9.1, w: 34.4, h: 16.2,
          text: "SIF CONTEXT STORE\n(Safety Information\nContext per Task)\nsifContextHash = SHA-256(context)\nScheduler-immutable at task start" },

        // ── LAYER 2: RTOS ────────────────────────────────────────────────────
        { op: "rect", x: 11.1, y: 28.7, w: 23.3, h: 14.7,
          text: "TASK SCHEDULER\ntaskId · priorityLevel\nstackBytesUsed\nschedulerPolicy\n(PREEMPTIVE / COOP)" },
        { op: "rect", x: 36.7, y: 28.7, w: 23.3, h: 14.7,
          text: "AUTHORIZED WRITERS\nPER CELL\nper-cell list:\n  authorizedWriters[cellAddr]\n  = {taskId1, taskId2, ...}" },
        { op: "rect", x: 62.2, y: 28.7, w: 34.4, h: 14.7,
          text: "PRIORITY QUEUE\n(preemption policy)\nHigher priority -> executes first\nPriority sealed at task dispatch;\ncannot be retroactively changed\nwithout RTCR divergence" },

        // ── LAYER 3: RECEIPTS ────────────────────────────────────────────────
        { op: "rect", x: 11.1, y: 46.8, w: 25.0, h: 16.9,
          text: "RTCR CHAIN\nRTCR-n = HMAC(K,\n  taskId || priorityLevel\n  || stackBytesUsed\n  || schedulerPolicy\n  || sifContextHash\n  || issuedAt || prevTag)" },
        { op: "rect", x: 38.3, y: 46.8, w: 20.6, h: 16.9,
          text: "RWA GATE\nwrite allowed iff\n  taskId in\n  authorizedWriters\nunauthorized write\n-> STC divergence\nat next entry" },
        { op: "rect", x: 61.1, y: 46.8, w: 35.6, h: 16.9,
          text: "STC CHAIN\nSTC-n = HMAC(K,\n  cellAddr || prevState || nextState\n  || stateDelta || issuedAt || prevTag)\nSTC.1: STC(s1->s2) != STC(s1->s3)\nSTC.2: deletion -> divergence\nSTC.3: address binding" },

        // ── LAYER 4: ANCHOR ──────────────────────────────────────────────────
        { op: "rect", x: 11.1, y: 67.4, w: 23.3, h: 16.9,
          text: "RHA — HW ANCHOR\ncellStateHash =\n  SHA-256(cellAddr\n  || cellState || wearEpoch)\nanchorTag =\n  SHA-256(cellStateHash\n  || issuedAt)" },
        { op: "rect", x: 36.7, y: 67.4, w: 23.3, h: 16.9,
          text: "RFG — FRESHNESS\nfreshness iff:\n  (wearEpoch -\n  referenceEpoch)\n  <= freshnessBound\nhardware clock;\nnon-resettable" },
        { op: "rect", x: 62.2, y: 67.4, w: 34.4, h: 16.9,
          text: "RIS — INTEGRITY SEAL\ncombinedSeal =\n  SHA-256(\n    payloadHash\n    || SHA-256(cellAddr\n              || cellState))\nRIS.1: payload binding\nRIS.2: hw binding\nRIS.3: cross-layer binding" },

        // ── LAYER 5: BRIDGE ──────────────────────────────────────────────────
        { op: "rect", x: 11.1, y: 87.5, w: 51.1, h: 10.3,
          text: "RCP — CROSS-PROTOCOL BRIDGE\nbridgeHash = SHA-256(stcChainHead || wecChainHead || rhaChainHead)\nRCP.1: FAM-T binding  |  RCP.2: FAM-U binding  |  RCP.3: manifest binding" },
        { op: "rect", x: 64.4, y: 87.5, w: 32.2, h: 10.3,
          text: "VERIGATE ANCHOR EXPORT\nverigateAnchorTag exported\nfor off-device verification\n(tamper-evident, non-keyed)" },

        // ── Vertical arrows between layers ───────────────────────────────────
        // L1 -> L2
        { op: "arrow", x1: 22.8, y1: 25.3, x2: 22.8, y2: 28.7 },
        { op: "arrow", x1: 48.3, y1: 25.3, x2: 48.3, y2: 28.7 },
        { op: "arrow", x1: 79.4, y1: 25.3, x2: 79.4, y2: 28.7 },
        // L2 -> L3
        { op: "arrow", x1: 22.8, y1: 43.4, x2: 22.8, y2: 46.8 },
        { op: "arrow", x1: 48.3, y1: 43.4, x2: 48.3, y2: 46.8 },
        { op: "arrow", x1: 79.4, y1: 43.4, x2: 79.4, y2: 46.8 },
        // L3 -> L4
        { op: "arrow", x1: 22.8, y1: 63.7, x2: 22.8, y2: 67.4 },
        { op: "arrow", x1: 48.3, y1: 63.7, x2: 48.3, y2: 67.4 },
        { op: "arrow", x1: 79.4, y1: 63.7, x2: 79.4, y2: 67.4 },
        // L4 -> L5
        { op: "arrow", x1: 36.7, y1: 84.3, x2: 36.7, y2: 87.5 },
        { op: "arrow", x1: 79.4, y1: 84.3, x2: 79.4, y2: 87.5 },
        // RCP -> VeriGate (horizontal)
        { op: "arrow", x1: 62.2, y1: 92.6, x2: 64.4, y2: 92.6 },
      ],
    },

    // ── FIG. 2: Task-Execution Receipt Construction ───────────────────────────
    // Original viewport: 900 × 660  → div_x = 9, div_y = 6.6
    {
      n: 2,
      caption: "Task-Execution Receipt Construction — RTCR formula, RWA Write Authorization Gate, STC Chain with Divergence Paths",
      draw: [
        // ── Title ────────────────────────────────────────────────────────────
        { op: "text", x: 50, y: 3.3, text: "FIG. 2 — TASK-EXECUTION RECEIPT CONSTRUCTION (RTCR · RWA · STC)", size: 11, bold: true, align: "center" },

        // ── Left column: RTCR ────────────────────────────────────────────────
        { op: "text", x: 19.4, y: 7.3, text: "RTCR — RTOS TASK-BOUND CRTA RECEIPT", size: 10, bold: true, align: "center" },

        { op: "rect", x: 2.2, y: 9.1, w: 34.4, h: 8.3,
          text: "RTOS TASK DISPATCH\ntaskId  priorityLevel  stackBytesUsed  schedulerPolicy\nsifContextHash = SHA-256(safety-info-context)" },
        { op: "arrow", x1: 19.4, y1: 17.4, x2: 19.4, y2: 20.5 },
        { op: "rect", x: 2.2, y: 20.5, w: 34.4, h: 11.4,
          text: "RTCR-n = HMAC(K,\n  taskId || priorityLevel || stackBytesUsed\n  || schedulerPolicy || sifContextHash\n  || issuedAt || prevRtcrTag)" },
        { op: "arrow", x1: 19.4, y1: 31.8, x2: 19.4, y2: 34.8 },
        { op: "rect", x: 2.2, y: 34.8, w: 34.4, h: 7.6,
          text: "Append RTCR-n to chain\nprevRtcrTag <- RTCR-n" },

        // ── Divergence annotations (left) ────────────────────────────────────
        { op: "text", x: 2.2, y: 45.8, text: "RTCR.1 — taskId substitution:", size: 9, bold: true },
        { op: "text", x: 2.2, y: 47.7, text: "  task A impersonates B -> taskId changes -> RTCR-n diverges", size: 9 },
        { op: "text", x: 2.2, y: 50.0, text: "RTCR.2 — priority spoofing:", size: 9, bold: true },
        { op: "text", x: 2.2, y: 52.0, text: "  low-priority claims HIGH -> priorityLevel changes -> diverges", size: 9 },
        { op: "text", x: 2.2, y: 54.2, text: "RTCR.3 — stack overflow bypass:", size: 9, bold: true },
        { op: "text", x: 2.2, y: 56.2, text: "  smash beyond allocation -> stackBytesUsed changes -> diverges", size: 9 },

        // ── Vertical divider ─────────────────────────────────────────────────
        { op: "line", x1: 39.4, y1: 6.4, x2: 39.4, y2: 97.0 },

        // ── Right column: RWA + STC ──────────────────────────────────────────
        { op: "text", x: 70, y: 7.3, text: "RWA GATE + STC CHAIN", size: 10, bold: true, align: "center" },

        { op: "rect", x: 41.1, y: 9.1, w: 22.2, h: 7.6,
          text: "PCM WRITE REQUEST\ntaskId · cellAddr · newState" },
        { op: "arrow", x1: 52.2, y1: 16.7, x2: 52.2, y2: 20.5 },

        // Decision diamond for RWA
        { op: "diamond", x: 52.2, y: 27.0, w: 20.0, h: 8.3,
          text: "taskId in\nauthorizedWriters?" },
        // NO branch (right)
        { op: "arrow", x1: 62.2, y1: 27.6, x2: 73.3, y2: 27.6 },
        { op: "text", x: 63.0, y: 25.8, text: "NO", size: 9 },
        { op: "rect", x: 73.9, y: 23.9, w: 23.3, h: 7.6,
          text: "UNAUTHORIZED WRITE\n-> logged; STC-next\n   tag diverges (RWA.2)" },
        // YES branch (down)
        { op: "arrow", x1: 52.2, y1: 31.8, x2: 52.2, y2: 34.8 },
        { op: "text", x: 53.3, y: 32.0, text: "YES", size: 9 },

        { op: "rect", x: 41.1, y: 34.8, w: 22.2, h: 8.3,
          text: "AUTHORIZED WRITE\ncellState <- newState\nprevState saved" },
        { op: "arrow", x1: 52.2, y1: 43.2, x2: 52.2, y2: 47.0 },

        { op: "rect", x: 41.1, y: 47.0, w: 56.7, h: 12.1,
          text: "STC-n = HMAC(K,\n  cellAddr || prevState || nextState || stateDelta\n  || issuedAt || prevStcTag)\nSTC.1: STC(s1->s2) != STC(s1->s3) for s2 != s3\nSTC.2: deletion -> divergence at STC-(n+1)\nSTC.3: cellAddr binds receipt to exact cell" },
        { op: "arrow", x1: 69.4, y1: 59.1, x2: 69.4, y2: 62.9 },

        { op: "rect", x: 41.1, y: 62.9, w: 56.7, h: 7.6,
          text: "Append STC-n to chain  |  prevStcTag <- STC-n\nChain head exported to RCP bridge at interval" },

        // ── STC deletion example ─────────────────────────────────────────────
        { op: "text", x: 41.7, y: 73.5, text: "Deletion detection example:", size: 9, bold: true },
        { op: "rect", x: 41.7, y: 75.5, w: 8.9, h: 5.3, text: "STC-1\n(valid)" },
        { op: "rect", x: 52.8, y: 75.5, w: 8.9, h: 5.3, text: "STC-2\n(DELETED)" },
        { op: "rect", x: 63.9, y: 75.5, w: 8.9, h: 5.3, text: "STC-3\n(stored)" },
        { op: "arrow", x1: 50.6, y1: 78.0, x2: 52.8, y2: 78.0 },
        // X through deleted box
        { op: "line", x1: 52.8, y1: 75.5, x2: 61.7, y2: 80.8 },
        { op: "line", x1: 61.7, y1: 75.5, x2: 52.8, y2: 80.8 },
        { op: "arrow", x1: 61.7, y1: 78.0, x2: 63.9, y2: 78.0 },
        { op: "text", x: 41.7, y: 83.3, text: "Recompute STC-3 with prevTag=STC-1 tag -> differs from stored STC-3 -> deletion detected", size: 9 },
      ],
    },

    // ── FIG. 3: Hardware Anchor + Bridge ─────────────────────────────────────
    // Original viewport: 900 × 660  → div_x = 9, div_y = 6.6
    {
      n: 3,
      caption: "Hardware Anchor and Cross-Protocol Bridge — RHA cell-state hash, RFG freshness gate, RIS cross-layer seal, RCP bridge receipt",
      draw: [
        // ── Title ────────────────────────────────────────────────────────────
        { op: "text", x: 50, y: 3.3, text: "FIG. 3 — HARDWARE ANCHOR AND CROSS-PROTOCOL BRIDGE (RHA · RFG · RIS · RCP)", size: 11, bold: true, align: "center" },

        // ── RHA (top-left) ───────────────────────────────────────────────────
        { op: "text", x: 19.4, y: 7.3, text: "RHA — HARDWARE ANCHOR", size: 10, bold: true, align: "center" },
        { op: "rect", x: 2.2, y: 9.1, w: 34.4, h: 8.3,
          text: "PCM ANCHOR CELL QUERY\nanchorCellAddr · cellState · wearEpoch\n(read from hardware register at anchor time)" },
        { op: "arrow", x1: 19.4, y1: 17.4, x2: 19.4, y2: 21.2 },
        { op: "rect", x: 2.2, y: 21.2, w: 34.4, h: 7.6,
          text: "cellStateHash = SHA-256(\n  anchorCellAddr || cellState || wearEpoch)" },
        { op: "arrow", x1: 19.4, y1: 28.8, x2: 19.4, y2: 32.6 },
        { op: "rect", x: 2.2, y: 32.6, w: 34.4, h: 7.6,
          text: "verigateAnchorTag = SHA-256(\n  cellStateHash || issuedAt)" },
        { op: "text", x: 2.4, y: 42.4, text: "RHA.1: cell binding — different cell -> different tag", size: 9 },
        { op: "text", x: 2.4, y: 44.4, text: "RHA.2: epoch binding — past state cannot replay", size: 9 },
        { op: "text", x: 2.4, y: 46.4, text: "RHA.3: VeriGate compatible anchor format", size: 9 },

        // ── RFG (top-right) ──────────────────────────────────────────────────
        { op: "text", x: 72.2, y: 7.3, text: "RFG — FRESHNESS GATE", size: 10, bold: true, align: "center" },
        { op: "rect", x: 43.3, y: 9.1, w: 54.4, h: 8.3,
          text: "READ WEAR COUNTER (HARDWARE REGISTER)\nwearEpoch = current write-cycle count (monotonically increasing)\nphysically incremented per cell write; cannot be decremented" },
        { op: "arrow", x1: 70.6, y1: 17.4, x2: 70.6, y2: 21.2 },
        { op: "diamond", x: 70.6, y: 29.5, w: 24.4, h: 8.3,
          text: "(wearEpoch - referenceEpoch)\n<= freshnessBound ?" },
        // NO branch
        { op: "arrow", x1: 82.8, y1: 28.3, x2: 88.9, y2: 28.3 },
        { op: "text", x: 83.5, y: 26.5, text: "NO", size: 9 },
        { op: "rect", x: 89.0, y: 25.8, w: 8.9, h: 5.3, text: "STALE\n(reject)" },
        // YES branch
        { op: "arrow", x1: 70.6, y1: 32.6, x2: 70.6, y2: 36.1 },
        { op: "text", x: 71.7, y: 33.0, text: "YES", size: 9 },
        { op: "rect", x: 54.4, y: 36.1, w: 32.2, h: 6.8,
          text: "FRESH — seal (wearEpoch, referenceEpoch, freshnessBound)\ninto RFG receipt chained to RHA" },
        { op: "text", x: 43.6, y: 45.5, text: "RFG.1: freshness predicate verifiable from sealed fields", size: 9 },
        { op: "text", x: 43.6, y: 47.5, text: "RFG.2: freshnessBound binding prevents stale anchor reuse", size: 9 },
        { op: "text", x: 43.6, y: 49.5, text: "RFG.3: wearEpoch monotonicity — hardware guaranteed", size: 9 },

        // ── Horizontal divider ───────────────────────────────────────────────
        { op: "line", x1: 3.3, y1: 52.3, x2: 96.7, y2: 52.3 },

        // ── RIS (bottom-left) ────────────────────────────────────────────────
        { op: "text", x: 19.4, y: 54.5, text: "RIS — CROSS-LAYER INTEGRITY SEAL", size: 10, bold: true, align: "center" },
        { op: "rect", x: 2.2, y: 57.3, w: 16.1, h: 8.3,
          text: "SOFTWARE\nPAYLOAD\npayloadHash =\nSHA-256(payload)" },
        { op: "rect", x: 20.6, y: 57.3, w: 16.1, h: 8.3,
          text: "HARDWARE\nCELL STATE\ncellAddr\ncellState" },
        // Arrows converging down
        { op: "arrow", x1: 10.2,  y1: 65.6, x2: 16.7, y2: 68.9 },
        { op: "arrow", x1: 28.6,  y1: 65.6, x2: 22.2, y2: 68.9 },
        { op: "rect", x: 2.2, y: 68.9, w: 34.4, h: 9.1,
          text: "combinedSeal = SHA-256(\n  payloadHash\n  || SHA-256(cellAddr || cellState))\nRIS.1: sw change -> payloadHash changes\nRIS.2: hw change -> inner hash changes\nRIS.3: cross-layer: both must match" },

        // ── RCP (bottom-right) ───────────────────────────────────────────────
        { op: "text", x: 70.6, y: 54.5, text: "RCP — CROSS-PROTOCOL BRIDGE", size: 10, bold: true, align: "center" },
        { op: "rect", x: 43.3, y: 57.3, w: 15.6, h: 6.8,
          text: "STC CHAIN HEAD\nstcChainHead\n(last STC-n tag)" },
        { op: "rect", x: 61.1, y: 57.3, w: 15.6, h: 6.8,
          text: "WEC CHAIN HEAD\nwecChainHead\n(wear-epoch chain)" },
        { op: "rect", x: 78.9, y: 57.3, w: 18.9, h: 6.8,
          text: "RHA CHAIN HEAD\nrhaChainHead\n(hw anchor chain)" },
        // Arrows converging to bridge hash
        { op: "arrow", x1: 51.1, y1: 64.1, x2: 63.3, y2: 68.9 },
        { op: "arrow", x1: 68.9, y1: 64.1, x2: 65.5, y2: 68.9 },
        { op: "arrow", x1: 88.3, y1: 64.1, x2: 71.1, y2: 68.9 },
        { op: "rect", x: 43.3, y: 68.9, w: 54.4, h: 8.3,
          text: "bridgeHash = SHA-256(stcChainHead || wecChainHead || rhaChainHead)\nRCP.1: FAM-T binding  |  RCP.2: FAM-U binding  |  RCP.3: manifest binding" },
        { op: "arrow", x1: 70.6, y1: 77.3, x2: 70.6, y2: 81.1 },
        { op: "rect", x: 43.3, y: 81.1, w: 54.4, h: 8.3,
          text: "VERIGATE ANCHOR EXPORT\nbridgeHash  +  verigateAnchorTag  ->  off-device verifier\nComposition: PCM^RTOS Codec -> CRTA Chains -> VeriGate -> Bridge\n(tamper-evident, non-keyed; proves chain binding, not hardware certification)" },
      ],
    },
  ],
};
