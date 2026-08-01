/**
 * Drawing spec — GP-NP-58: Nucleus Codec Attestation Suite (FAM-NCA).
 * 5 sheets. Reference numerals match PART A specification:
 *   FIG. 1 — 100-series (system block diagram: ten-step chain)
 *   FIG. 2 — 200-series (Encoder Initialization NCAEI-CR + Output Commitment NCAEO-CR)
 *   FIG. 3 — 300-series (Compression Rate NCACR-CR + Decoder Readiness NCADR-CR)
 *   FIG. 4 — 400-series (Verification NCAVR-CR, Telemetry NCAPT-CR, Compatibility NCACC-CR, Key Rotation NCAAK-CR)
 *   FIG. 5 — 500-series (Governance Fusion NCAGF-CR + Sovereignty Declaration NCASD-CR + GP Codec Stack)
 * 37 CFR 1.84: black-and-white line art, Letter portrait (612x792 pt), >=1/8" text.
 * Coordinates 0..100 (x=across, y=down). See drawings/README.md for schema.
 */
export default {
  slug: "58-nucleus-codec-attestation",
  shortTitle: "FAM-NCA \u2014 Nucleus Codec Attestation Suite  \u00b7  GP-NP-58",
  title:
    "NUCLEUS CODEC ATTESTATION SYSTEM WITH TEN-RECEIPT SESSION CHAIN, DUAL SOVEREIGNTY-" +
    "DECLARATION EMBEDDING, AND SEGMENT-VERIFIABLE STREAM COMMITMENT FOR GOVERNED " +
    "COMPRESSION CODEC SESSIONS",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-58",
  figures: [
    // ─────────────────────────────────────────────────────────────────────────
    // FIG. 1 — System 100: ten-step chain NCAEI-CR through NCASD-CR;
    //          CWESD-CR + CBSSD-CR dual inputs; stream-header embedding.
    //          (Sheet 1 of 5)
    // ─────────────────────────────────────────────────────────────────────────
    {
      n: 1,
      caption: "FIG. 1 — Ten-step Nucleus Codec Attestation chain 100: NCAEI-CR through NCASD-CR; dual inputs CWESD-CR 180 and CBSSD-CR 182; stream-header 190",
      nodes: [
        // Dual external inputs
        { id: "cwe",  x: 8,  y: 8, w: 12, h: 15, shape: "roundrect", bold: true, size: 9,
          text: "CWESD-CR\n180\n(FAM-CWE\n#57)" },
        { id: "cbs",  x: 8,  y: 30, w: 12, h: 15, shape: "roundrect", size: 9,
          text: "CBSSD-CR\n182\n(FAM-CBS\n#56)" },
        // Ten steps
        { id: "ei",  x: 55, y: 5,  w: 66, h: 8, size: 9,
          text: "Step 1: Encoder Initialization\nNCAEI-CR = HMAC(K_nca, CBSSD-CR \u2225 CWESD-CR \u2225 sessionId \u2225 encoderVersion)" },
        { id: "eo",  x: 55, y: 16, w: 66, h: 8, size: 9,
          text: "Step 2: Encoder Output Commitment (Merkle root over stream)\nNCAEO-CR = SHA-256(streamMerkleRoot \u2225 NCAEI-CR \u2225 totalSymbols \u2225 rawBytes)" },
        { id: "cr",  x: 55, y: 27, w: 66, h: 8, size: 9,
          text: "Step 3: Compression Rate (ratioInt = round(rawBytes/encodedBytes x 1000))\nNCAcR-CR = HMAC(K_nca, ratioInt \u2225 rawBytes \u2225 encodedBytes \u2225 NCAEI-CR)" },
        { id: "dr",  x: 55, y: 38, w: 66, h: 8, size: 9,
          text: "Step 4: Decoder Readiness (header pre-verify; fail-closed)\nNCADR-CR = HMAC(K_nca, CWESD-CR_hdr \u2225 CBSSD-CR_hdr \u2225 decoderVersion)" },
        { id: "vr",  x: 55, y: 49, w: 66, h: 8, size: 9,
          text: "Step 5: Verification (decode-then-encode sample; independently reproducible)\nNCAVR-CR = HMAC(K_nca, roundTripHash \u2225 sessionId \u2225 sampleCount \u2225 NCADR-CR)" },
        { id: "pt",  x: 55, y: 60, w: 66, h: 8, size: 9,
          text: "Step 6: Performance Telemetry\nNCApt-CR = HMAC(K_nca, encodeLatencyUs \u2225 decodeLatencyUs \u2225 throughputBps \u2225 sessionId)" },
        { id: "ac",  x: 55, y: 71, w: 66, h: 8, size: 9,
          text: "Step 7: Cross-Codec Compatibility\nNCACC-CR = HMAC(K_nca, encoderVersion \u2225 decoderVersion \u2225 compatMatrixHash)" },
        { id: "ak",  x: 55, y: 82, w: 66, h: 8, size: 9,
          text: "Step 8: Attestation Key Rotation\nNCAak-CR = HMAC(K_nca_new, SHA-256(K_nca_old) \u2225 CBSSD-CR_new \u2225 rotationTimestamp)" },
        { id: "gf",  x: 55, y: 93, w: 66, h: 8, size: 9,
          text: "Step 9: Governance Fusion\nNCAGF-CR = HMAC(K_nca, NCAEI \u2225 NCAEO \u2225 NCAcR \u2225 NCADR \u2225 NCAVR \u2225 NCApt \u2225 NCACC \u2225 NCAak)" },
        { id: "sd",  x: 55, y: 104, w: 66, h: 8, bold: true, size: 9,
          text: "Step 10: NCASD-CR = SHA-256(NCAGF-CR \u2225 CWESD-CR \u2225 CBSSD-CR \u2225 streamMerkleRoot \u2225 sessionId)" },
        // Stream header output
        { id: "hdr", x: 90, y: 104, w: 18, h: 8, shape: "roundrect", bold: true, size: 9,
          text: "Stream\nHeader 190\n(NCASD-CR\nembedded)" },
      ],
      edges: [
        { from: "cwe", to: "ei",  label: "K_nca=HMAC(CWESD-CR,nonce\u2225\"K_NCA\")" },
        { from: "cbs", to: "ei",  label: "CBSSD-CR direct" },
        { from: "ei",  to: "eo" },
        { from: "eo",  to: "cr" },
        { from: "cr",  to: "dr" },
        { from: "dr",  to: "vr" },
        { from: "vr",  to: "pt" },
        { from: "pt",  to: "ac" },
        { from: "ac",  to: "ak" },
        { from: "ak",  to: "gf" },
        { from: "gf",  to: "sd" },
        { from: "cwe", to: "sd",  dash: true, label: "CWESD-CR direct" },
        { from: "cbs", to: "sd",  dash: true, label: "CBSSD-CR direct" },
        { from: "sd",  to: "hdr", label: "embed" },
      ],
    },

    // ─────────────────────────────────────────────────────────────────────────
    // FIG. 2 — Encoder Initialization (NCAEI-CR) and Encoder Output
    //          Commitment (NCAEO-CR). (Sheet 2 of 5)
    // ─────────────────────────────────────────────────────────────────────────
    {
      n: 2,
      caption: "FIG. 2 — Encoder Initialization 200: K_nca derivation; NCAEI-CR pre-encoding gate; Encoder Output Commitment 230: Merkle tree + NCAEO-CR",
      nodes: [
        // K_nca derivation
        { id: "cwe",   x: 50, y: 5,  w: 70, h: 9, shape: "roundrect", size: 9,
          text: "200: CWESD-CR and CBSSD-CR presented; nonce_nca = random 128-bit value" },
        { id: "kder",  x: 50, y: 17, w: 70, h: 8, size: 9,
          text: "210: K_nca = HMAC(CWESD-CR, nonce_nca \u2225 \"K_NCA\")\n  [inherits CBSSD-CR lineage via CWESD-CR derivation]" },
        // NCAEI-CR pre-encoding gate
        { id: "ei",    x: 50, y: 29, w: 72, h: 10, bold: true, size: 9,
          text: "215: NCAEI-CR = HMAC(K_nca, CBSSD-CR \u2225 CWESD-CR \u2225 sessionId \u2225 encoderVersion)\n  GATE: no data encoded before NCAEI-CR issued" },
        { id: "gate",  x: 50, y: 42, w: 52, h: 10, shape: "diamond", bold: true, size: 9,
          text: "220: NCAEI-CR\nissued ?" },
        { id: "gfail", x: 88, y: 42, w: 20, h: 10, shape: "roundrect", bold: true, size: 9,
          text: "BLOCK\nencoding\n(not sovereign)" },
        // Merkle tree construction
        { id: "enc",   x: 50, y: 56, w: 70, h: 8, size: 9,
          text: "225: Encode input data \u2192 stream of blocks {block_bytes(0), ..., block_bytes(M-1)}" },
        { id: "leaf",  x: 50, y: 67, w: 70, h: 8, size: 9,
          text: "230: leaf(i) = SHA-256(block_bytes(i))\n  parent(j) = SHA-256(left_child(j) \u2225 right_child(j))" },
        { id: "root",  x: 50, y: 78, w: 70, h: 8, size: 9,
          text: "235: streamMerkleRoot = root of binary Merkle tree over leaves\n  Segment audit: block_bytes(i) + Merkle proof \u2192 verifiable without full stream" },
        // NCAEO-CR
        { id: "eo",    x: 50, y: 91, w: 72, h: 9, bold: true, size: 9,
          text: "240: NCAEO-CR = SHA-256(\n  streamMerkleRoot \u2225 NCAEI-CR \u2225 totalSymbols \u2225 rawBytes)" },
      ],
      edges: [
        { from: "cwe",   to: "kder" },
        { from: "kder",  to: "ei" },
        { from: "ei",    to: "gate" },
        { from: "gate",  to: "gfail", label: "NO" },
        { from: "gate",  to: "enc",   label: "YES" },
        { from: "enc",   to: "leaf" },
        { from: "leaf",  to: "root" },
        { from: "root",  to: "eo" },
      ],
    },

    // ─────────────────────────────────────────────────────────────────────────
    // FIG. 3 — Compression Rate (NCACR-CR) and Decoder Readiness (NCADR-CR).
    //          (Sheet 3 of 5)
    // ─────────────────────────────────────────────────────────────────────────
    {
      n: 3,
      caption: "FIG. 3 — Compression Rate 300: ratioInt sealed as cryptographic claim; Decoder Readiness 320: header pre-verification gate (fail-closed)",
      nodes: [
        // Compression Rate
        { id: "ratio", x: 50, y: 6,  w: 72, h: 9, size: 9,
          text: "300: ratioInt = round(rawBytes / encodedBytes x 1000)\n  [1000 = 1:1; 8500 = 8.5:1 compression]" },
        { id: "cr",    x: 50, y: 18, w: 74, h: 9, bold: true, size: 9,
          text: "310: NCAcR-CR = HMAC(K_nca,\n  ratioInt \u2225 rawBytes \u2225 encodedBytes \u2225 NCAEI-CR)" },
        { id: "crnote",x: 50, y: 30, w: 80, h: 8, size: 9,
          text: "Compression claim not backed by NCAcR-CR = unverifiable assertion; downstream system can verify without trusting encoder self-report" },
        // Decoder Readiness
        { id: "hdr",   x: 50, y: 43, w: 70, h: 9, size: 9,
          text: "320: Decoder reads CWESD-CR and CBSSD-CR from stream header\n  (embedded by upstream FAM-CWE encoder)" },
        // Triple fail-closed gate
        { id: "g1",    x: 30, y: 56, w: 46, h: 10, shape: "diamond", size: 9,
          text: "330: Header\npresent ?" },
        { id: "g2",    x: 30, y: 72, w: 46, h: 10, shape: "diamond", size: 9,
          text: "335: CWESD-CR\nmatches\nprovisioned ?" },
        { id: "g3",    x: 30, y: 88, w: 46, h: 10, shape: "diamond", size: 9,
          text: "340: CBSSD-CR\nmatches\nprovisioned ?" },
        { id: "fail1", x: 82, y: 56, w: 26, h: 10, shape: "roundrect", bold: true, size: 9,
          text: "FAIL CLOSED\n(header absent\nor truncated)" },
        { id: "fail2", x: 82, y: 72, w: 26, h: 10, shape: "roundrect", bold: true, size: 9,
          text: "FAIL CLOSED\n(CWESD-CR\nmismatch)" },
        { id: "fail3", x: 82, y: 88, w: 26, h: 10, shape: "roundrect", bold: true, size: 9,
          text: "FAIL CLOSED\n(CBSSD-CR\nmismatch)" },
        // NCADR-CR
        { id: "dr",    x: 30, y: 102, w: 74, h: 9, bold: true, size: 9,
          text: "345: NCADR-CR = HMAC(K_nca, CWESD-CR_hdr \u2225 CBSSD-CR_hdr \u2225 decoderVersion)" },
      ],
      edges: [
        { from: "ratio",  to: "cr" },
        { from: "cr",     to: "crnote" },
        { from: "crnote", to: "hdr" },
        { from: "hdr",    to: "g1" },
        { from: "g1",     to: "fail1", label: "NO" },
        { from: "g1",     to: "g2",    label: "YES" },
        { from: "g2",     to: "fail2", label: "NO" },
        { from: "g2",     to: "g3",    label: "YES" },
        { from: "g3",     to: "fail3", label: "NO" },
        { from: "g3",     to: "dr",    label: "YES" },
      ],
    },

    // ─────────────────────────────────────────────────────────────────────────
    // FIG. 4 — Verification (NCAVR-CR), Performance Telemetry (NCAPT-CR),
    //          Cross-Codec Compatibility (NCACC-CR), Key Rotation (NCAAK-CR).
    //          (Sheet 4 of 5)
    // ─────────────────────────────────────────────────────────────────────────
    {
      n: 4,
      caption: "FIG. 4 — Verification 400 (NCAVR-CR; independently reproducible), Telemetry 410 (NCApt-CR), Compatibility 420 (NCACC-CR), Key Rotation 430 (NCAak-CR)",
      nodes: [
        // Verification
        { id: "samp",  x: 50, y: 5,  w: 70, h: 8, size: 9,
          text: "400: Sample decoded symbols {x\u2081,...,x\u2099}; for each: verify decode(encode(x\u1d62)) = x\u1d62" },
        { id: "rth",   x: 50, y: 16, w: 70, h: 8, size: 9,
          text: "405: roundTripHash = SHA-256(decode(encode(x\u2081)) \u2225 ... \u2225 decode(encode(x\u2099)))" },
        { id: "vr",    x: 50, y: 27, w: 74, h: 9, bold: true, size: 9,
          text: "408: NCAVR-CR = HMAC(K_nca, roundTripHash \u2225 sessionId \u2225 sampleCount \u2225 NCADR-CR)\n  [independently reproducible by any party with samples, K_nca, codebook]" },
        // Performance Telemetry
        { id: "tel",   x: 50, y: 40, w: 70, h: 8, size: 9,
          text: "410: Seal encodeLatencyUs, decodeLatencyUs, throughputBps bound to sessionId" },
        { id: "pt",    x: 50, y: 51, w: 74, h: 9, bold: true, size: 9,
          text: "415: NCApt-CR = HMAC(K_nca,\n  encodeLatencyUs \u2225 decodeLatencyUs \u2225 throughputBps \u2225 sessionId)" },
        // Cross-Codec Compatibility
        { id: "cmat",  x: 50, y: 64, w: 74, h: 8, size: 9,
          text: "420: compatMatrixHash = SHA-256(JSON-canonical(compatibility matrix))\n  matrix classifies each (encoderVersion, decoderVersion) pair: compatible / degraded / incompatible" },
        { id: "acc",   x: 50, y: 75, w: 74, h: 9, bold: true, size: 9,
          text: "425: NCACC-CR = HMAC(K_nca,\n  encoderVersion \u2225 decoderVersion \u2225 compatMatrixHash)\n  [incompatible pair \u2192 status propagates to NCASD-CR]" },
        // Key Rotation
        { id: "rot",   x: 50, y: 88, w: 74, h: 8, size: 9,
          text: "430: Key rotation event: K_nca_new derived from CWESD-CR_new after codebook rotation\n  [fresh session: SHA-256(K_nca \u2225 \"prior\") as self-reference]" },
        { id: "ak",    x: 50, y: 100, w: 74, h: 9, bold: true, size: 9,
          text: "435: NCAak-CR = HMAC(K_nca_new,\n  SHA-256(K_nca_old) \u2225 CBSSD-CR_new \u2225 rotationTimestamp)" },
      ],
      edges: [
        { from: "samp", to: "rth" },
        { from: "rth",  to: "vr" },
        { from: "vr",   to: "tel" },
        { from: "tel",  to: "pt" },
        { from: "pt",   to: "cmat" },
        { from: "cmat", to: "acc" },
        { from: "acc",  to: "rot" },
        { from: "rot",  to: "ak" },
      ],
    },

    // ─────────────────────────────────────────────────────────────────────────
    // FIG. 5 — Governance Fusion (NCAGF-CR) + Sovereignty Declaration (NCASD-CR)
    //          + GP Codec Sovereignty Stack annotation. (Sheet 5 of 5)
    // ─────────────────────────────────────────────────────────────────────────
    {
      n: 5,
      caption: "FIG. 5 — Governance Fusion 500: eight-head HMAC; NCASD-CR 520 closes GP Codec Sovereignty Stack 540 (Raw Corpus \u2192 CBSSD-CR \u2192 CWESD-CR \u2192 NCASD-CR)",
      nodes: [
        // Eight receipt inputs
        { id: "r1",  x: 8,  y: 5,  w: 14, h: 7, size: 9, text: "NCAEI-CR\n(Step 1)" },
        { id: "r2",  x: 24, y: 5,  w: 14, h: 7, size: 9, text: "NCAEO-CR\n(Step 2)" },
        { id: "r3",  x: 40, y: 5,  w: 14, h: 7, size: 9, text: "NCAcR-CR\n(Step 3)" },
        { id: "r4",  x: 56, y: 5,  w: 14, h: 7, size: 9, text: "NCADR-CR\n(Step 4)" },
        { id: "r5",  x: 8,  y: 16, w: 14, h: 7, size: 9, text: "NCAVR-CR\n(Step 5)" },
        { id: "r6",  x: 24, y: 16, w: 14, h: 7, size: 9, text: "NCApt-CR\n(Step 6)" },
        { id: "r7",  x: 40, y: 16, w: 14, h: 7, size: 9, text: "NCACC-CR\n(Step 7)" },
        { id: "r8",  x: 56, y: 16, w: 14, h: 7, size: 9, text: "NCAak-CR\n(Step 8)" },
        // K_nca note
        { id: "kd",  x: 82, y: 9,  w: 28, h: 12, shape: "roundrect", size: 9,
          text: "K_nca 505 =\nHMAC(CWESD-CR,\nnonce_nca \u2225 \"K_NCA\")" },
        // Governance fusion
        { id: "gf",  x: 35, y: 31, w: 60, h: 12, bold: true, size: 9,
          text: "NCAGF-CR 510 = HMAC(K_nca,\n  NCAEI-CR \u2225 NCAEO-CR \u2225 NCAcR-CR \u2225 NCADR-CR \u2225\n  NCAVR-CR \u2225 NCApt-CR \u2225 NCACC-CR \u2225 NCAak-CR)" },
        // Dual direct inputs
        { id: "cwe", x: 82, y: 31, w: 28, h: 12, shape: "roundrect", size: 9,
          text: "CWESD-CR 515\n+ CBSSD-CR 516\n(direct hash inputs;\nnot only ancestors)" },
        // Terminal NCASD-CR
        { id: "sd",  x: 35, y: 52, w: 64, h: 12, bold: true, size: 9,
          text: "NCASD-CR 520 = SHA-256(\n  NCAGF-CR \u2225 CWESD-CR \u2225 CBSSD-CR \u2225 streamMerkleRoot \u2225 sessionId)" },
        // GP Codec Sovereignty Stack
        { id: "stk", x: 35, y: 72, w: 64, h: 28, bold: true, size: 9,
          text: "GP CODEC SOVEREIGNTY STACK 540\n\nRaw Corpus\n  \u2192 CBSSD-CR (FAM-CBS #56)  [corpus sifting governance]\n  \u2192 CWESD-CR (FAM-CWE #57)  [codeword encryption governance]\n  \u2192 K_nca (derived from CWESD-CR)\n  \u2192 NCASD-CR (FAM-NCA #58)  [codec session governance]\n  \u2192 Sovereign Compressed Stream" },
      ],
      edges: [
        { from: "r1",  to: "gf" },
        { from: "r2",  to: "gf" },
        { from: "r3",  to: "gf" },
        { from: "r4",  to: "gf" },
        { from: "r5",  to: "gf" },
        { from: "r6",  to: "gf" },
        { from: "r7",  to: "gf" },
        { from: "r8",  to: "gf" },
        { from: "kd",  to: "gf", dash: true, label: "K_nca" },
        { from: "gf",  to: "sd" },
        { from: "cwe", to: "sd", label: "CWESD-CR + CBSSD-CR" },
        { from: "sd",  to: "stk", label: "closes stack" },
      ],
      draw: [
        { op: "text", x: 5, y: 97, w: 90, size: 9, ital: true, align: "center",
          text: "Substitution of Raw Corpus invalidates CBSSD-CR \u21D2 CWESD-CR \u21D2 K_nca \u21D2 all NCA receipts. Stack is tamper-evident at every layer." },
      ],
    },
  ],
};
