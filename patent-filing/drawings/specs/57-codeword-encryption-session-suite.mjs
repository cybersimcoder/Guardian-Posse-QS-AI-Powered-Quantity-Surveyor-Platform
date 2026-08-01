/**
 * Drawing spec — GP-NP-57: Position-Bound Codeword Encryption System (FAM-CWE).
 * 5 sheets. Reference numerals match PART A specification:
 *   FIG. 1 — 100-series (system block diagram)
 *   FIG. 2 — 200-series (Genesis Key derivation + Symbol Cipher flowchart)
 *   FIG. 3 — 300-series (Substitution Prevention + Coverage Verification)
 *   FIG. 4 — 400-series (Round-Trip, Chain Continuity, Volume Lock, Key Agility)
 *   FIG. 5 — 500-series (Governance Fusion + Sovereignty Declaration + stream header)
 * 37 CFR 1.84: black-and-white line art, Letter portrait (612x792 pt), >=1/8" text.
 * Coordinates 0..100 (x=across, y=down). See drawings/README.md for schema.
 */
export default {
  slug: "57-codeword-encryption-session-suite",
  shortTitle: "FAM-CWE — Position-Bound Codeword Encryption System  \u00b7  GP-NP-57",
  title:
    "POSITION-BOUND CODEWORD ENCRYPTION SYSTEM WITH SESSION-SCOPED CODEBOOK-SOVEREIGN " +
    "KEY DERIVATION, CHAIN-CONTINUITY ATTESTATION, AND STREAM-HEADER SOVEREIGNTY " +
    "DECLARATION FOR VARIABLE-LENGTH COMPRESSION CODEWORDS",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-57",
  figures: [
    // ─────────────────────────────────────────────────────────────────────────
    // FIG. 1 — System 100: ten-step chain from CWEGK-CR through CWESD-CR;
    //          CBSSD-CR input; stream-header output. (Sheet 1 of 5)
    // ─────────────────────────────────────────────────────────────────────────
    {
      n: 1,
      caption: "FIG. 1 — Ten-step codeword encryption chain 100: CWEGK-CR through CWESD-CR; CBSSD-CR input 180; stream-header embedding 190",
      nodes: [
        // CBSSD-CR external input
        { id: "cbs",  x: 12, y: 8,  w: 20, h: 9, shape: "roundrect", bold: true, size: 9,
          text: "CBSSD-CR 180\n(Codebook\nSovereignty\nDeclaration\nfrom FAM-CBS #56)" },
        // Ten steps
        { id: "gk",  x: 50, y: 4,  w: 48, h: 7, size: 9,
          text: "Step 1: Genesis Key Derivation\nCWEGK-CR = HMAC(K_codeword, \"CWEGK\" \u2225 domainId \u2225 SHA-256(nonce) \u2225 sessionId)" },
        { id: "sc",  x: 50, y: 14, w: 48, h: 7, size: 9,
          text: "Step 2: Symbol Cipher (AES-256-GCM, AAD = s \u2225 l \u2225 t \u2225 p)\nCWESC-CR = HMAC(K_codeword, sampleEncryptedRoot \u2225 bitLengthDistrib \u2225 CWEGK-CR)" },
        { id: "sp",  x: 50, y: 24, w: 48, h: 7, size: 9,
          text: "Step 3: Substitution Prevention (posTag(p) = HMAC(K_pos, p \u2225 C(p) \u2225 sessionId))\nCWESP-CR = HMAC(K_codeword, posTagMerkleRoot \u2225 totalPositions \u2225 sessionId \u2225 CWESC-CR)" },
        { id: "cv",  x: 50, y: 34, w: 48, h: 7, size: 9,
          text: "Step 4: Coverage Verification (100% symbol-space gate)\nCWECV-CR = HMAC(K_codeword, coverageProofRoot \u2225 symbolSpaceSize \u2225 covered \u2225 CWESP-CR)" },
        { id: "rt",  x: 50, y: 44, w: 48, h: 7, size: 9,
          text: "Step 5: Round-Trip Receipt\nCWERT-CR = HMAC(K_codeword, roundTripHash \u2225 sampleCount \u2225 mismatchCount \u2225 CWECV-CR)" },
        { id: "cc",  x: 50, y: 54, w: 48, h: 7, size: 9,
          text: "Step 6: Chain Continuity\nCWECC-CR = HMAC(K_codeword, chainHead(N) \u2225 N \u2225 sessionId \u2225 CWERT-CR)" },
        { id: "vl",  x: 50, y: 64, w: 48, h: 7, size: 9,
          text: "Step 7: Volume Lock (total codeword count sealed)\nCWEVL-CR = HMAC(K_codeword, N \u2225 sessionId \u2225 CWECC-CR)" },
        { id: "ak",  x: 50, y: 74, w: 48, h: 7, size: 9,
          text: "Step 8: Key Agility (ML-KEM-768 encapsulation)\nCWEAK-CR = HMAC(K_codeword, kemPubKeyHash \u2225 encapKeyHash \u2225 cnsa2Profile \u2225 CWEVL-CR)" },
        { id: "gf",  x: 50, y: 84, w: 48, h: 7, size: 9,
          text: "Step 9: Governance Fusion\nCWEGF-CR = HMAC(K_cwe, CWEGK \u2225 CWESC \u2225 CWESP \u2225 CWECV \u2225 CWERT \u2225 CWECC \u2225 CWEVL \u2225 CWEAK)" },
        { id: "sd",  x: 50, y: 94, w: 48, h: 7, bold: true, size: 9,
          text: "Step 10: CWESD-CR = SHA-256(CWEGF-CR \u2225 CBSSD-CR \u2225 sessionId \u2225 totalCodewords)" },
        // Stream header output
        { id: "hdr", x: 88, y: 94, w: 20, h: 7, shape: "roundrect", bold: true, size: 9,
          text: "Stream\nHeader 190\n(CWESD-CR\nembedded)" },
      ],
      edges: [
        { from: "cbs", to: "gk",  label: "K_codeword = HMAC(CBSSD-CR, domainId\u2225nonce)" },
        { from: "gk",  to: "sc" },
        { from: "sc",  to: "sp" },
        { from: "sp",  to: "cv" },
        { from: "cv",  to: "rt" },
        { from: "rt",  to: "cc" },
        { from: "cc",  to: "vl" },
        { from: "vl",  to: "ak" },
        { from: "ak",  to: "gf" },
        { from: "gf",  to: "sd" },
        { from: "cbs", to: "sd",  dash: true, label: "CBSSD-CR direct" },
        { from: "sd",  to: "hdr", label: "embed" },
      ],
    },

    // ─────────────────────────────────────────────────────────────────────────
    // FIG. 2 — Genesis Key derivation (CWEGK-CR) and Symbol Cipher (CWESC-CR).
    //          (Sheet 2 of 5)
    // ─────────────────────────────────────────────────────────────────────────
    {
      n: 2,
      caption: "FIG. 2 — Genesis Key derivation 200: K_codeword from CBSSD-CR; Symbol Cipher 220: AES-256-GCM with bit-length l in AAD; 4-10 bit gate 230",
      nodes: [
        // Key derivation
        { id: "cbsin", x: 50, y: 5,  w: 60, h: 8, shape: "roundrect", size: 9,
          text: "200: CBSSD-CR presented; nonce = random 128-bit value" },
        { id: "kder",  x: 50, y: 16, w: 66, h: 9, size: 9,
          text: "210: K_codeword = HMAC(CBSSD-CR, domainId \u2225 nonce)\nK_pos = HMAC(K_codeword, \"POSITION\")" },
        { id: "gk",    x: 50, y: 28, w: 68, h: 9, bold: true, size: 9,
          text: "215: CWEGK-CR = HMAC(K_codeword,\n  \"CWEGK\" \u2225 domainId \u2225 SHA-256(nonce) \u2225 sessionId)" },
        // Per-symbol encryption
        { id: "sym",   x: 50, y: 42, w: 68, h: 8, size: 9,
          text: "220: For each symbol: {symbolId s, bitLength l, stratum t, position p}" },
        { id: "bgate", x: 50, y: 53, w: 52, h: 10, shape: "diamond", bold: true, size: 9,
          text: "230: l \u2208 {4,5,6,7,8,9,10} ?" },
        { id: "bfail", x: 88, y: 53, w: 20, h: 10, shape: "roundrect", bold: true, size: 9,
          text: "TERMINATE\n(bit-length\nout of range)" },
        { id: "enc",   x: 50, y: 68, w: 68, h: 9, size: 9,
          text: "240: C(p) = AES-256-GCM(K_codeword, plaintext=s,\n  AAD = s \u2225 l \u2225 t \u2225 p)    [l sealed in GCM tag]" },
        // Symbol Cipher receipt
        { id: "smr",   x: 50, y: 81, w: 66, h: 8, size: 9,
          text: "250: sampleEncryptedRoot = Merkle((position, ciphertext, auth-tag) tuples)" },
        { id: "sc",    x: 50, y: 92, w: 68, h: 9, bold: true, size: 9,
          text: "255: CWESC-CR = HMAC(K_codeword,\n  sampleEncryptedRoot \u2225 totalEncrypted \u2225 bitLengthDistrib \u2225 CWEGK-CR)" },
      ],
      edges: [
        { from: "cbsin", to: "kder" },
        { from: "kder",  to: "gk" },
        { from: "gk",    to: "sym" },
        { from: "sym",   to: "bgate" },
        { from: "bgate", to: "bfail", label: "NO" },
        { from: "bgate", to: "enc",   label: "YES" },
        { from: "enc",   to: "smr" },
        { from: "smr",   to: "sc" },
      ],
    },

    // ─────────────────────────────────────────────────────────────────────────
    // FIG. 3 — Substitution Prevention (CWESP-CR) and Coverage Verification
    //          (CWECV-CR). (Sheet 3 of 5)
    // ─────────────────────────────────────────────────────────────────────────
    {
      n: 3,
      caption: "FIG. 3 — Substitution Prevention 300: per-position HMAC binding; Coverage Verification 330: 100% symbol-space Merkle gate (fail-closed)",
      nodes: [
        // Substitution Prevention
        { id: "ptag",  x: 50, y: 6,  w: 70, h: 9, size: 9,
          text: "300: For each encrypted symbol C(p) at position p:\n  posTag(p) = HMAC(K_pos, p \u2225 C(p) \u2225 sessionId)" },
        { id: "pmerk", x: 50, y: 18, w: 66, h: 8, size: 9,
          text: "310: posTagMerkleRoot = Merkle(posTag(0), posTag(1), ..., posTag(N-1))" },
        { id: "sp",    x: 50, y: 30, w: 70, h: 9, bold: true, size: 9,
          text: "315: CWESP-CR = HMAC(K_codeword,\n  posTagMerkleRoot \u2225 totalPositions \u2225 sessionId \u2225 CWESC-CR)" },
        // Reorder property note
        { id: "note",  x: 50, y: 42, w: 82, h: 9, size: 9,
          text: "Reorder property: swapping C(p1) and C(p2) causes posTag(p1) to fail (C(p2) at p1) and posTag(p2) to fail independently" },
        // Coverage Verification
        { id: "blm",   x: 50, y: 55, w: 70, h: 9, size: 9,
          text: "330: For each symbol in CBSCP-CR symbol space: confirm encrypted in current session\n  (Bloom filter seeded by K_codeword, exact confirmation on positive)" },
        { id: "cgate", x: 50, y: 68, w: 50, h: 10, shape: "diamond", bold: true, size: 9,
          text: "340: ALL symbols\ncovered ?" },
        { id: "cfail", x: 88, y: 68, w: 20, h: 10, shape: "roundrect", bold: true, size: 9,
          text: "TERMINATE\n(coverage\ngate fail)" },
        { id: "croot", x: 50, y: 83, w: 66, h: 8, size: 9,
          text: "345: coverageProofRoot = Merkle(symbol coverage confirmations)" },
        { id: "cv",    x: 50, y: 94, w: 70, h: 9, bold: true, size: 9,
          text: "350: CWECV-CR = HMAC(K_codeword,\n  coverageProofRoot \u2225 symbolSpaceSize \u2225 covered \u2225 CWESP-CR)" },
      ],
      edges: [
        { from: "ptag",  to: "pmerk" },
        { from: "pmerk", to: "sp" },
        { from: "sp",    to: "note" },
        { from: "note",  to: "blm" },
        { from: "blm",   to: "cgate" },
        { from: "cgate", to: "cfail", label: "NO" },
        { from: "cgate", to: "croot", label: "YES" },
        { from: "croot", to: "cv" },
      ],
    },

    // ─────────────────────────────────────────────────────────────────────────
    // FIG. 4 — Round-Trip (CWERT-CR), Chain Continuity (CWECC-CR),
    //          Volume Lock (CWEVL-CR), Key Agility (CWEAK-CR). (Sheet 4 of 5)
    // ─────────────────────────────────────────────────────────────────────────
    {
      n: 4,
      caption: "FIG. 4 — Round-Trip receipt 400 (independently reproducible), Chain Continuity 410 (HMAC chain), Volume Lock 420, Key Agility 430 (ML-KEM-768)",
      nodes: [
        // Round-Trip
        { id: "samp",  x: 50, y: 5,  w: 68, h: 8, size: 9,
          text: "400: Sample encrypted symbols; for each: decrypt \u2192 re-encode; verify decode(encode(x\u1d62)) = x\u1d62" },
        { id: "rth",   x: 50, y: 16, w: 66, h: 8, size: 9,
          text: "405: roundTripHash = SHA-256(decode(encode(x\u2081)) \u2225 ... \u2225 decode(encode(x\u2099))" },
        { id: "rt",    x: 50, y: 27, w: 70, h: 9, bold: true, size: 9,
          text: "408: CWERT-CR = HMAC(K_codeword,\n  roundTripHash \u2225 sampleCount \u2225 mismatchCount \u2225 CWECV-CR)" },
        // Chain Continuity
        { id: "chain", x: 50, y: 40, w: 74, h: 10, size: 9,
          text: "410: chainHead(0) = HMAC(K_chain, sessionId)\n  chainHead(p) = HMAC(K_chain, chainHead(p-1) \u2225 C(p) \u2225 p)" },
        { id: "cc",    x: 50, y: 54, w: 70, h: 9, bold: true, size: 9,
          text: "415: CWECC-CR = HMAC(K_codeword,\n  chainHead(N) \u2225 N \u2225 sessionId \u2225 CWERT-CR)" },
        // Volume Lock
        { id: "vol",   x: 50, y: 68, w: 70, h: 8, size: 9,
          text: "420: Seal total codeword count N; injection or truncation changes N \u2192 CWEVL-CR invalid" },
        { id: "vl",    x: 50, y: 79, w: 66, h: 9, bold: true, size: 9,
          text: "425: CWEVL-CR = HMAC(K_codeword, N \u2225 sessionId \u2225 CWECC-CR)" },
        // Key Agility
        { id: "kem",   x: 50, y: 92, w: 74, h: 9, size: 9,
          text: "430: ML-KEM-768 (NIST FIPS 203) encapsulation of K_codeword; on rotation: chain prior key hash" },
        { id: "ak",    x: 50, y: 103, w: 74, h: 9, bold: true, size: 9,
          text: "435: CWEAK-CR = HMAC(K_codeword,\n  kemPubKeyHash \u2225 encapKeyHash \u2225 cnsa2Profile \u2225 CWEVL-CR)" },
      ],
      edges: [
        { from: "samp",  to: "rth" },
        { from: "rth",   to: "rt" },
        { from: "rt",    to: "chain" },
        { from: "chain", to: "cc" },
        { from: "cc",    to: "vol" },
        { from: "vol",   to: "vl" },
        { from: "vl",    to: "kem" },
        { from: "kem",   to: "ak" },
      ],
    },

    // ─────────────────────────────────────────────────────────────────────────
    // FIG. 5 — Governance Fusion (CWEGF-CR) and Sovereignty Declaration
    //          (CWESD-CR); stream-header embedding. (Sheet 5 of 5)
    // ─────────────────────────────────────────────────────────────────────────
    {
      n: 5,
      caption: "FIG. 5 — Governance Fusion 500: eight-head HMAC under K_cwe; CWESD-CR 520 embedded in stream header 530; feeds FAM-NCA decoder pre-verification",
      nodes: [
        // Eight receipt inputs
        { id: "r1",  x: 8,  y: 6,  w: 14, h: 7, size: 9, text: "CWEGK-CR\n(Step 1)" },
        { id: "r2",  x: 24, y: 6,  w: 14, h: 7, size: 9, text: "CWESC-CR\n(Step 2)" },
        { id: "r3",  x: 40, y: 6,  w: 14, h: 7, size: 9, text: "CWESP-CR\n(Step 3)" },
        { id: "r4",  x: 56, y: 6,  w: 14, h: 7, size: 9, text: "CWECV-CR\n(Step 4)" },
        { id: "r5",  x: 8,  y: 18, w: 14, h: 7, size: 9, text: "CWERT-CR\n(Step 5)" },
        { id: "r6",  x: 24, y: 18, w: 14, h: 7, size: 9, text: "CWECC-CR\n(Step 6)" },
        { id: "r7",  x: 40, y: 18, w: 14, h: 7, size: 9, text: "CWEVL-CR\n(Step 7)" },
        { id: "r8",  x: 56, y: 18, w: 14, h: 7, size: 9, text: "CWEAK-CR\n(Step 8)" },
        // K_cwe derivation
        { id: "kd",  x: 82, y: 10, w: 28, h: 12, shape: "roundrect", size: 9,
          text: "K_cwe 505 =\nHMAC(CBSSD-CR,\nnonce_gf)" },
        // Governance fusion
        { id: "gf",  x: 35, y: 34, w: 60, h: 13, bold: true, size: 9,
          text: "CWEGF-CR 510 = HMAC(K_cwe,\n  CWEGK-CR \u2225 CWESC-CR \u2225 CWESP-CR \u2225 CWECV-CR \u2225\n  CWERT-CR \u2225 CWECC-CR \u2225 CWEVL-CR \u2225 CWEAK-CR)" },
        // CBSSD-CR direct input
        { id: "cbs", x: 82, y: 34, w: 28, h: 13, shape: "roundrect", size: 9,
          text: "CBSSD-CR 515\n(from FAM-CBS\n#56 \u2014 direct\nhash input)" },
        // Terminal CWESD-CR
        { id: "sd",  x: 35, y: 57, w: 60, h: 13, bold: true, size: 9,
          text: "CWESD-CR 520 = SHA-256(\n  CWEGF-CR \u2225 CBSSD-CR \u2225 sessionId \u2225 totalCodewords)" },
        // Stream header
        { id: "hdr", x: 35, y: 78, w: 60, h: 11, shape: "roundrect", size: 9,
          text: "Stream Header 530:\n[CWESD-CR \u2225 sessionId \u2225 totalCodewords]\nDecoder reads CWESD-CR BEFORE first symbol" },
        // Decoder pre-verification
        { id: "dec", x: 35, y: 96, w: 60, h: 9, bold: true, size: 9,
          text: "FAM-NCA 540: CWESD-CR required input for K_nca derivation\n(NCADR-CR fails closed if header absent or mismatched)" },
      ],
      edges: [
        { from: "r1", to: "gf" },
        { from: "r2", to: "gf" },
        { from: "r3", to: "gf" },
        { from: "r4", to: "gf" },
        { from: "r5", to: "gf" },
        { from: "r6", to: "gf" },
        { from: "r7", to: "gf" },
        { from: "r8", to: "gf" },
        { from: "kd",  to: "gf",  dash: true, label: "K_cwe" },
        { from: "gf",  to: "sd" },
        { from: "cbs", to: "sd",  label: "CBSSD-CR" },
        { from: "sd",  to: "hdr", label: "embed in header" },
        { from: "hdr", to: "dec", label: "decoder pre-verify" },
      ],
    },
  ],
};
