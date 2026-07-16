/**
 * Drawing spec — GP-NP-01: Keyed Round-Trip Attestation of a Codebook-Decoded Payload.
 * 8 sheets. Reference numerals match PART A specification:
 *   FIG. 1 — 100-series (system overview)
 *   FIG. 2 — 200-series (decode-window flowchart)
 *   FIG. 3 — 300-series (codebook-substitution fault)
 *   FIG. 4 — 400-series (chained-tag embodiment)
 *   FIG. 5 — 500-series (session-epoch binding)
 *   FIG. 6 — 600-series (decode receipt tag — bilateral attestation)
 *   FIG. 7 — 700-series (hash-agile CRTA / HACR tag format)
 *   FIG. 8 — 800-series (rotor CRTA — geometric state binding)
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
    //           shared secret key 140. (Sheet 1 of 8)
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
    //           (Sheet 2 of 8)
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
    //           (Sheet 3 of 8)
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
    //           (Sheet 4 of 8)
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

    // ─────────────────────────────────────────────────────────────────────────
    // FIG. 5 — Session-Epoch Binding (Claims 21–23).
    //           Session init 510, session key derivation 520, normCrtaTag
    //           computation 530, cross-session replay detection 540.
    //           (Sheet 5 of 8)
    // ─────────────────────────────────────────────────────────────────────────
    {
      n: 5,
      nodes: [
        // Session initialization block
        {
          id: "s510",
          x: 50, y: 8, w: 72, h: 12, shape: "roundrect", bold: true, size: 8,
          text:
            "Step 510 — SESSION INIT\n" +
            "sessionId = SHA256(timestamp || entropy)[0..15]\n" +
            "sessionEpochMs = Date.now()",
        },
        // Session key derivation
        {
          id: "s520",
          x: 50, y: 27, w: 72, h: 11, size: 8,
          text:
            "Step 520 — Session key derivation\n" +
            "sessionKey = HMAC(hex(sessionId), hex(deviceId))\n" +
            "Resets: prevNormCrtaTag \u2190 \u201cgenesis\u201d",
        },
        // normCrtaTag computation showing sessionId as explicit field
        {
          id: "s530",
          x: 50, y: 47, w: 80, h: 18, size: 7.5,
          text:
            "Step 530 — Session-bound normCrtaTag computation (each block)\n" +
            "material = Canonical{\n" +
            "  codebookId, bits, seq, normH,\n" +
            "  prev: prevNormCrtaTag,     \u2190 payload-chain binding\n" +
            "  sessionId                  \u2190 SESSION EPOCH FIELD (T001)\n" +
            "}\n" +
            "normCrtaTag = HMAC(PUFKey, hex(material))",
        },
        // Cross-session replay detection
        {
          id: "s540_ok",
          x: 24, y: 78, w: 38, h: 14, shape: "roundrect", size: 7.5,
          text:
            "Verifier S1 (same session)\n" +
            "Recompute with sessionId_S1\n" +
            "normCrtaTag match \u2192 ACCEPT",
        },
        {
          id: "s540_bad",
          x: 76, y: 78, w: 38, h: 14, shape: "roundrect", bold: true, size: 7.5,
          text:
            "Replay attacker (session S0)\n" +
            "Recompute with sessionId_S0\n" +
            "\u2260 normCrtaTag \u2192 REJECT",
        },
      ],
      edges: [
        { from: "s510",    to: "s520" },
        { from: "s520",    to: "s530" },
        { from: "s530",    to: "s540_ok",  label: "valid session" },
        { from: "s530",    to: "s540_bad", label: "captured chain" },
      ],
      draw: [
        {
          op: "text", x: 8, y: 95, w: 84, size: 7.5, ital: true, align: "center",
          text:
            "A chain captured in session S0 cannot be replayed in session S1: the sessionId field" +
            " in the HMAC material differs, producing a different tag sequence at every block.",
        },
      ],
    },

    // ─────────────────────────────────────────────────────────────────────────
    // FIG. 6 — Decode Receipt Tag: bilateral encode-to-decode attestation.
    //           Encoder 610, communication link 620, decoder 630, bilateral
    //           attestation pair 640. (Claim 24). (Sheet 6 of 8)
    // ─────────────────────────────────────────────────────────────────────────
    {
      n: 6,
      nodes: [
        // Encoder side
        {
          id: "e610",
          x: 22, y: 18, w: 36, h: 28, size: 7.5,
          text:
            "Encoder 610\n" +
            "Computes crtaTag 612:\n" +
            "crtaTag = MAC(key,\n" +
            "  Canonical{\n" +
            "    codebookId, bits,\n" +
            "    seq, sessionId\n" +
            "  })\n" +
            "Emits: block 616 + crtaTag 612",
        },
        // Communication link
        {
          id: "link620",
          x: 50, y: 24, w: 18, h: 14, shape: "roundrect", size: 7.5,
          text: "Link 620\nblock 616\n+ crtaTag 612",
        },
        // Decoder side
        {
          id: "d630",
          x: 78, y: 18, w: 36, h: 28, size: 7.5,
          text:
            "Decoder 630\n" +
            "Decodes block 616 \u2192 bytes\n" +
            "Computes decodeReceiptTag 632:\n" +
            "receipt = MAC(PUFKey,\n" +
            "  Canonical{\n" +
            "    sessionId, codebookId, bits,\n" +
            "    seq, bytesHex,\n" +
            "    receivedAtMs\n" +
            "  })",
        },
        // Bilateral attestation pair
        {
          id: "pair640",
          x: 50, y: 60, w: 78, h: 22, bold: true, size: 7.5,
          text:
            "Bilateral Attestation Pair 640\n" +
            "crtaTag 612    \u2192 proves codebook-identity binding AT ENCODE TIME\n" +
            "               (which codebook + which bits were associated by the encoder)\n" +
            "decodeReceipt 632 \u2192 proves decoded bytes produced BY THIS DECODER\n" +
            "               IN THIS SESSION at receivedAtMs\n" +
            "Together: tamper-evident record of the complete encode\u2192decode pipeline",
        },
      ],
      edges: [
        { from: "e610",     to: "link620",  label: "616 + 612" },
        { from: "link620",  to: "d630",     label: "616 + 612" },
        { from: "e610",     to: "pair640",  label: "crtaTag 612" },
        { from: "d630",     to: "pair640",  label: "receipt 632" },
      ],
      draw: [
        {
          op: "text", x: 8, y: 86, w: 84, size: 7.5, ital: true, align: "center",
          text:
            "Prior art terminates attestation at the transmission boundary (codeword + tag)." +
            " The decode receipt closes the loop by binding the decoded bytes and timestamp at the decoder.",
        },
      ],
    },

    // ─────────────────────────────────────────────────────────────────────────
    // FIG. 7 — Hash-Agile CRTA (HACR) tag format (Claim 25).
    //           Algorithm selector 710; HMAC-SHA256 720, HMAC-SHA384 730,
    //           HMAC-SHA512 740; wire format 750; verifier auto-detect 760.
    //           (Sheet 7 of 8)
    // ─────────────────────────────────────────────────────────────────────────
    {
      n: 7,
      nodes: [
        // Algorithm selector
        {
          id: "sel710",
          x: 50, y: 10, w: 56, h: 10, shape: "roundrect", bold: true, size: 8,
          text: "Algorithm Selector 710\nAUDIT_HMAC_ALG \u2208 {HMAC-SHA256, HMAC-SHA384, HMAC-SHA512}",
        },
        // Three algorithm options
        {
          id: "alg720",
          x: 18, y: 31, w: 28, h: 14, size: 7.5,
          text: "720\nHMAC-SHA256\n256-bit output\n(default)",
        },
        {
          id: "alg730",
          x: 50, y: 31, w: 28, h: 14, size: 7.5,
          text: "730\nHMAC-SHA384\n384-bit output\n(CNSA 2.0)",
        },
        {
          id: "alg740",
          x: 82, y: 31, w: 28, h: 14, size: 7.5,
          text: "740\nHMAC-SHA512\n512-bit output\n(max strength)",
        },
        // Wire tag format
        {
          id: "wire750",
          x: 50, y: 55, w: 76, h: 16, size: 7.5,
          text:
            "Wire Tag Format 750\n" +
            "wireTag = algId || \":\" || hex(HMAC_ALG(key,\n" +
            "            Canonical{codebookId, codebookVersion, bits, seq}))\n" +
            "Example: \"HMAC-SHA384:a3b9c2d1...\u201d",
        },
        // Verifier auto-detect
        {
          id: "vfy760",
          x: 50, y: 80, w: 76, h: 14, size: 7.5,
          text:
            "Verifier Auto-Detection 760\n" +
            "[algId, hexTag] = wireTag.split(\":\")\n" +
            "recomputed = HMAC_ALG(key, Canonical{...})  \u2190 algId selects function\n" +
            "Accept iff hex(recomputed) === hexTag",
        },
      ],
      edges: [
        { from: "sel710", to: "alg720", label: "SHA256" },
        { from: "sel710", to: "alg730", label: "SHA384" },
        { from: "sel710", to: "alg740", label: "SHA512" },
        { from: "alg720", to: "wire750" },
        { from: "alg730", to: "wire750" },
        { from: "alg740", to: "wire750" },
        { from: "wire750", to: "vfy760" },
      ],
      draw: [
        {
          op: "text", x: 8, y: 97, w: 84, size: 7.5, ital: true, align: "center",
          text:
            "The algorithm identifier is a structural prefix of the tag — not a separate header field." +
            " Mixed-algorithm streams are supported during migration without protocol restructuring.",
        },
      ],
    },

    // ─────────────────────────────────────────────────────────────────────────
    // FIG. 8 — Rotor CRTA: geometric state binding (Claim 26).
    //           Source block 810, float32 extraction 820, S3 normalization 830,
    //           null-rotor guard 840, rotor keyed tag 850, chain advance 860.
    //           (Sheet 8 of 8)
    // ─────────────────────────────────────────────────────────────────────────
    {
      n: 8,
      nodes: [
        // Source block
        {
          id: "src810",
          x: 50, y: 8, w: 52, h: 10, shape: "roundrect", size: 8,
          text: "Source Block 810\n16 bytes (4 \u00d7 IEEE 754 float32 LE components)",
        },
        // Float32 extraction
        {
          id: "ext820",
          x: 50, y: 24, w: 60, h: 10, size: 8,
          text:
            "Step 820 — Extract components\n" +
            "[f0, f1, f2, f3] = readFloatLE(0, 4, 8, 12)",
        },
        // S3 normalization
        {
          id: "norm830",
          x: 50, y: 40, w: 68, h: 12, size: 7.5,
          text:
            "Step 830 — Unit-normalize to S\u00b3\n" +
            "norm = \u221a(f0\u00b2+f1\u00b2+f2\u00b2+f3\u00b2) or 1 if zero\n" +
            "rotorComponents = [f0, f1, f2, f3] / norm\n" +
            "rotorHex = hex(pack(rotorComponents, float32_LE))",
        },
        // Null-rotor guard (diamond)
        {
          id: "guard840",
          x: 50, y: 62, w: 60, h: 14, shape: "diamond", size: 7.5,
          text:
            "Null-Rotor Guard 840\n" +
            "rotorComponents[0] > 0.9999\n" +
            "AND |[1..3]| < 1e-4 ?",
        },
        // Null rotor sentinel path
        {
          id: "sentinel",
          x: 82, y: 82, w: 30, h: 12, size: 7.5,
          text:
            "YES (null rotor)\n" +
            "rotorCrtaTag \u2190\n" +
            "\"null-rotor-chain-\nnot-started\"\n" +
            "Chain NOT advanced",
        },
        // Rotor keyed tag computation
        {
          id: "rotor850",
          x: 26, y: 82, w: 36, h: 14, size: 7.5,
          text:
            "Step 850 — Rotor keyed tag\n" +
            "rotorTag = HMAC(sessionKey,\n" +
            "  Canonical{\n" +
            "    prevTag: prevRotorTag,\n" +
            "    rotorHex, sequence,\n" +
            "    sourceHash: SHA256(src)\n" +
            "  })",
        },
        // Chain advance
        {
          id: "adv860",
          x: 26, y: 98, w: 36, h: 8, shape: "roundrect", bold: true, size: 7.5,
          text: "Step 860 — prevRotorCrtaTag \u2190 rotorTag",
        },
      ],
      edges: [
        { from: "src810",   to: "ext820" },
        { from: "ext820",   to: "norm830" },
        { from: "norm830",  to: "guard840" },
        { from: "guard840", to: "sentinel", label: "YES" },
        { from: "guard840", to: "rotor850", label: "NO" },
        { from: "rotor850", to: "adv860" },
      ],
      draw: [
        {
          op: "text", x: 5, y: 92, w: 84, size: 7.5, ital: true, align: "center",
          text:
            "The null-rotor guard (sentinel [1,0,0,0]) prevents a degenerate source block" +
            " from breaking the geometric chain. The rotor chain runs in parallel with the normCrtaTag chain.",
        },
      ],
    },
  ],
};
