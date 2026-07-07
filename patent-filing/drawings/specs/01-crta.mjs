/**
 * Drawing spec — GP-NP-01: Keyed Round-Trip Attestation of a Codebook-Decoded Payload.
 * 4 sheets. Reference numerals match PART A specification:
 *   FIG. 1 — 100-series (system overview)
 *   FIG. 2 — 200-series (decode-window flowchart)
 *   FIG. 3 — 300-series (codebook-substitution fault)
 *   FIG. 4 — 400-series (chained-tag embodiment)
 * 37 CFR 1.84: black-and-white line art, Letter portrait (612×792 pt), ≥1/8" text.
 * Coordinates 0..100 (x=across, y=down). See drawings/README.md for schema.
 */
export default {
  slug: "01-crta",
  title:
    "KEYED ROUND-TRIP ATTESTATION OF A CODEBOOK-DECODED PAYLOAD BINDING DECODER " +
    "CODEBOOK IDENTITY TO CONSUMED CODEWORD BITS",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-01",
  figures: [
    // ─────────────────────────────────────────────────────────────────────────
    // FIG. 1 — System 100: encoder 110, communication link 120, verifier 130,
    //           shared secret key 140. (Sheet 1 of 4)
    // ─────────────────────────────────────────────────────────────────────────
    {
      n: 1,
      nodes: [
        // Shared key banner (140)
        {
          id: "key",
          x: 50, y: 9, w: 76, h: 10,
          shape: "roundrect", bold: true, size: 8,
          text: "SHARED SECRET KEY 140\n(provisioned out of band — not transmitted over communication link 120)",
        },
        // Encoder (110)
        {
          id: "enc",
          x: 20, y: 48, w: 34, h: 34, size: 7.5,
          text:
            "ENCODER 110\n" +
            "Codebook 112\n" +
            "(codebookId, codebookVersion)\n" +
            "Input payload 114 \u2192 codeword\n" +
            "block 116\n" +
            "tag 118 = MAC(key,\n" +
            "  Canonical{id, ver, bits, seq})",
        },
        // Communication link (120)
        {
          id: "link",
          x: 50, y: 48, w: 20, h: 16,
          shape: "roundrect", size: 7.5,
          text: "COMMUNICATION\nLINK 120\ncodeword block 116\n+ tag 118",
        },
        // Verifier (130)
        {
          id: "ver",
          x: 80, y: 48, w: 34, h: 34, size: 7.5,
          text:
            "VERIFIER 130\n" +
            "Codebook 132\n" +
            "(codebookId_v, codebookVersion_v)\n" +
            "Decode block 116 \u2192 candidate\n" +
            "payload\n" +
            "tag_v 136 = MAC(key,\n" +
            "  Canonical{id_v,ver_v,bits,seq})",
        },
        // Accept / Reject output
        {
          id: "out",
          x: 80, y: 88, w: 34, h: 10,
          shape: "roundrect", bold: true, size: 7.5,
          text:
            "ACCEPT decoded payload 138 if tag_v 136 = tag 118\n" +
            "REJECT codeword block if tag_v 136 \u2260 tag 118",
        },
      ],
      edges: [
        { from: "enc",  to: "link",              label: "116 + 118" },
        { from: "link", to: "ver",               label: "116 + 118" },
        { from: "key",  to: "enc",  dash: true,  label: "key 140" },
        { from: "key",  to: "ver",  dash: true,  label: "key 140" },
        { from: "ver",  to: "out" },
      ],
    },

    // ─────────────────────────────────────────────────────────────────────────
    // FIG. 2 — Decode-window verification flowchart (Steps 210–250).
    //           (Sheet 2 of 4)
    // ─────────────────────────────────────────────────────────────────────────
    {
      n: 2,
      nodes: [
        {
          id: "s210",
          x: 50, y: 8, w: 62, h: 10, shape: "roundrect", size: 8,
          text: "Step 210 — Receive codeword block 116 and received tag 118",
        },
        {
          id: "s220",
          x: 50, y: 24, w: 70, h: 10, size: 8,
          text:
            "Step 220 — Decode block 116 using codebook 132\n" +
            "(verifier codebook identifier codebookId_v, version codebookVersion_v)",
        },
        {
          id: "s230",
          x: 50, y: 41, w: 80, h: 12, size: 7.5,
          text:
            "Step 230 — Recompute verification tag 136:\n" +
            "tag_v = MAC(key, Canonical{codebookId_v, codebookVersion_v,\n" +
            "                           bits_consumed, sequence})",
        },
        {
          id: "s240",
          x: 50, y: 60, w: 70, h: 10, size: 8,
          text: "Step 240 — Constant-time comparison: tag_v 136 vs. received tag 118",
        },
        {
          id: "diamond",
          x: 50, y: 76, w: 44, h: 14, shape: "diamond", size: 8.5,
          text: "tag_v == tag ?",
        },
        {
          id: "accept",
          x: 20, y: 94, w: 32, h: 9, shape: "roundrect", bold: true, size: 8,
          text: "Step 250 — ACCEPT\ndecoded payload 138",
        },
        {
          id: "reject",
          x: 80, y: 94, w: 32, h: 9, shape: "roundrect", bold: true, size: 8,
          text: "Step 250 — REJECT\ncodeword block 116",
        },
      ],
      edges: [
        { from: "s210",   to: "s220" },
        { from: "s220",   to: "s230" },
        { from: "s230",   to: "s240" },
        { from: "s240",   to: "diamond" },
        { from: "diamond", to: "accept", label: "YES" },
        { from: "diamond", to: "reject", label: "NO" },
      ],
    },

    // ─────────────────────────────────────────────────────────────────────────
    // FIG. 3 — Codebook-substitution fault: encoder 310 (v7) vs. verifier 320
    //           (v6, drifted); same codeword bits B; two payloads; tag mismatch.
    //           (Sheet 3 of 4)
    // ─────────────────────────────────────────────────────────────────────────
    {
      n: 3,
      nodes: [
        {
          id: "bits",
          x: 50, y: 10, w: 46, h: 10, shape: "roundrect", bold: true, size: 8,
          text: "Identical codeword bits B",
        },
        {
          id: "enc310",
          x: 24, y: 34, w: 40, h: 22, size: 7.5,
          text:
            "Encoder 310\n" +
            "Codebook ami, version v7\n" +
            "\u2192 payload P7\n" +
            "tag = MAC(key,\n" +
            "  Canonical{ami, v7, B, seq})",
        },
        {
          id: "ver320",
          x: 76, y: 34, w: 40, h: 22, size: 7.5,
          text:
            "Verifier 320 (drifted)\n" +
            "Codebook ami, version v6\n" +
            "\u2192 payload P6 (structurally valid,\n" +
            "   but incorrect)\n" +
            "tag_v = MAC(key,\n" +
            "  Canonical{ami, v6, B, seq})",
        },
        {
          id: "result",
          x: 50, y: 68, w: 64, h: 14, bold: true, size: 8,
          text:
            "tag(v7) \u2260 tag_v(v6)   \u2192   REJECT block 116\n" +
            "P6 is structurally valid but incorrect; rejection\n" +
            "prevents reliance on the incorrect value",
        },
      ],
      edges: [
        { from: "bits",   to: "enc310" },
        { from: "bits",   to: "ver320" },
        { from: "enc310", to: "result" },
        { from: "ver320", to: "result" },
      ],
      draw: [
        {
          op: "text", x: 8, y: 86, w: 84, size: 7.5, ital: true, align: "center",
          text:
            "Without round-trip attestation: a non-keyed checksum or schema check accepts P6 and propagates the\n" +
            "incorrect value. The keyed binding at the decode window detects the version mismatch before reliance.",
        },
      ],
    },

    // ─────────────────────────────────────────────────────────────────────────
    // FIG. 4 — Chained-tag embodiment (Claim 6, Claim 13, Claim 17).
    //           Blocks 410 (N-1), 420 (N), 430 (N+1) bound in a chain.
    //           (Sheet 4 of 4)
    // ─────────────────────────────────────────────────────────────────────────
    {
      n: 4,
      nodes: [
        {
          id: "b0",
          x: 50, y: 10, w: 60, h: 10, shape: "roundrect", size: 7.5,
          text: "Initialization vector tag\u2080 (agreed-upon constant — anchor)",
        },
        {
          id: "b410",
          x: 17, y: 38, w: 28, h: 28, size: 7.5,
          text:
            "Block 410 (N-1)\n" +
            "tag_{N-1} = MAC(key,\n" +
            "  Canonical{\n" +
            "    codebookId,\n" +
            "    codebookVersion,\n" +
            "    bits_{N-1}, seq_{N-1},\n" +
            "    prevTag: tag\u2080\n" +
            "  })",
        },
        {
          id: "b420",
          x: 50, y: 38, w: 28, h: 28, bold: true, size: 7.5,
          text:
            "Block 420 (N)\n" +
            "tag_N = MAC(key,\n" +
            "  Canonical{\n" +
            "    codebookId,\n" +
            "    codebookVersion,\n" +
            "    bits_N, seq_N,\n" +
            "    prevTag: tag_{N-1}\n" +
            "  })",
        },
        {
          id: "b430",
          x: 83, y: 38, w: 28, h: 28, size: 7.5,
          text:
            "Block 430 (N+1)\n" +
            "tag_{N+1} = MAC(key,\n" +
            "  Canonical{\n" +
            "    codebookId,\n" +
            "    codebookVersion,\n" +
            "    bits_{N+1}, seq_{N+1},\n" +
            "    prevTag: tag_N\n" +
            "  })",
        },
      ],
      edges: [
        { from: "b0",   to: "b410", label: "tag\u2080 (init)" },
        { from: "b410", to: "b420", label: "tag_{N-1}" },
        { from: "b420", to: "b430", label: "tag_N" },
      ],
      draw: [
        {
          op: "text", x: 5, y: 73, w: 90, size: 8, bold: true, align: "center",
          text: "Chain properties (Claim 6):",
        },
        {
          op: "text", x: 5, y: 80, w: 90, size: 7.5, align: "center",
          text:
            "Insertion between N-1 and N: inserted block\u2019s tag \u2260 tag_{N-1} that block N expects \u2192 chain break at N.",
        },
        {
          op: "text", x: 5, y: 87, w: 90, size: 7.5, align: "center",
          text:
            "Deletion of block N-1: block N references a prevTag the verifier never accepted \u2192 chain break.",
        },
        {
          op: "text", x: 5, y: 94, w: 90, size: 7.5, align: "center",
          text:
            "Replay of any prior block: sequence-number mismatch AND prevTag mismatch \u2192 dual rejection.",
        },
      ],
    },
  ],
};
