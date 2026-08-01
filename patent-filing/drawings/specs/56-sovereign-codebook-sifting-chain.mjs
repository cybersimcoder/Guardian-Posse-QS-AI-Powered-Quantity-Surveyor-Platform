/**
 * Drawing spec — GP-NP-56: Governed Codebook Derivation System (FAM-CBS).
 * 5 sheets. Reference numerals match PART A specification:
 *   FIG. 1 — 100-series (system block diagram)
 *   FIG. 2 — 200-series (domain ingestion + frequency tabulation flowchart)
 *   FIG. 3 — 300-series (candidate selection, entropy enforcement, validation)
 *   FIG. 4 — 400-series (conflict pruning, package, registry versioning)
 *   FIG. 5 — 500-series (genesis fusion + Sovereignty Declaration)
 * 37 CFR 1.84: black-and-white line art, Letter portrait (612×792 pt), >=1/8" text.
 * Coordinates 0..100 (x=across, y=down). See drawings/README.md for schema.
 */
export default {
  slug: "56-sovereign-codebook-sifting-chain",
  shortTitle: "FAM-CBS — Governed Codebook Derivation System  ·  GP-NP-56",
  title:
    "GOVERNED CODEBOOK DERIVATION SYSTEM WITH TEN-RECEIPT CRYPTOGRAPHIC SIFTING CHAIN " +
    "AND AI-ROUTER PROVENANCE BINDING IN A CODEBOOK SOVEREIGNTY DECLARATION",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-56",
  figures: [
    // ─────────────────────────────────────────────────────────────────────────
    // FIG. 1 — System 100: ten-step sifting pipeline; AIRSD-CR input; outputs.
    //           (Sheet 1 of 5)
    // ─────────────────────────────────────────────────────────────────────────
    {
      n: 1,
      caption: "FIG. 1 — Ten-step governed codebook sifting pipeline 100: CBSDI-CR through CBSSD-CR; AIRSD-CR input 180; codebook artifact 190",
      nodes: [
        // Raw corpus input
        { id: "corpus", x: 12, y: 6, w: 20, h: 8, shape: "roundrect", bold: true, size: 9,
          text: "RAW CORPUS 110" },
        // AI-router input
        { id: "air",    x: 88, y: 6, w: 20, h: 8, shape: "roundrect", size: 9,
          text: "AIRSD-CR 180\n(AI-Router\nSovereignty Decl.)" },
        // Ten pipeline steps
        { id: "di",  x: 50, y: 8,  w: 44, h: 7,  size: 9, text: "Step 1: Domain Ingestion\nCBSDI-CR = HMAC(domain_secret, corpusHash \u2225 domainId \u2225 ...)" },
        { id: "ft",  x: 50, y: 18, w: 44, h: 7,  size: 9, text: "Step 2: Frequency Tabulation\nCBSFT-CR = HMAC(K_cbs, histMerkleRoot \u2225 ... \u2225 CBSDI-CR)" },
        { id: "cs",  x: 50, y: 28, w: 44, h: 7,  size: 9, text: "Step 3: Candidate Selection\nCBSCS-CR = HMAC(K_cbs, selectedCount \u2225 entropyInt \u2225 gatePass \u2225 CBSFT-CR)" },
        { id: "ec",  x: 50, y: 38, w: 44, h: 7,  size: 9, text: "Step 4: Entropy Compression Enforcement\nCBSEC-CR = HMAC(K_cbs, kraftSumInt \u2225 assertionPass \u2225 CBSCS-CR)" },
        { id: "va",  x: 50, y: 48, w: 44, h: 7,  size: 9, text: "Step 5: Validation (round-trip gate)\nCBSVA-CR = HMAC(K_cbs, validMerkleRoot \u2225 mismatchCount \u2225 CBSEC-CR)" },
        { id: "cp",  x: 50, y: 58, w: 44, h: 7,  size: 9, text: "Step 6: Conflict Pruning\nCBSCP-CR = HMAC(K_cbs, collisionCount \u2225 prunedCount \u2225 CBSVA-CR)" },
        { id: "pk",  x: 50, y: 68, w: 44, h: 7,  size: 9, text: "Step 7: Package\nCBSPK-CR = HMAC(K_cbs, artifactSha256 \u2225 ... \u2225 CBSCP-CR)" },
        { id: "rv",  x: 50, y: 78, w: 44, h: 7,  size: 9, text: "Step 8: Registry Versioning\nCBSRV-CR = HMAC(K_cbs, versionToken \u2225 tombstoneChainHead \u2225 CBSPK-CR)" },
        { id: "gf",  x: 50, y: 88, w: 44, h: 7,  size: 9, text: "Step 9: Genesis Fusion\nCBSGF-CR = HMAC(K_cbs, CBSDI \u2225 CBSFT \u2225 ... \u2225 CBSRV)" },
        { id: "sd",  x: 50, y: 98, w: 44, h: 7,  bold: true, size: 9,
          text: "Step 10: CBSSD-CR = SHA-256(CBSGF-CR \u2225 AIRSD-CR \u2225 codebookRoot \u2225 domainHash)" },
        // Codebook artifact output
        { id: "cb",  x: 88, y: 98, w: 20, h: 7, shape: "roundrect", bold: true, size: 9,
          text: "Codebook\nArtifact 190" },
      ],
      edges: [
        { from: "corpus", to: "di",  label: "corpusHash + domainId" },
        { from: "di",  to: "ft" },
        { from: "ft",  to: "cs" },
        { from: "cs",  to: "ec" },
        { from: "ec",  to: "va" },
        { from: "va",  to: "cp" },
        { from: "cp",  to: "pk" },
        { from: "pk",  to: "rv" },
        { from: "rv",  to: "gf" },
        { from: "gf",  to: "sd" },
        { from: "air", to: "sd",   dash: true, label: "AIRSD-CR" },
        { from: "sd",  to: "cb",   label: "codebookRoot" },
      ],
    },

    // ─────────────────────────────────────────────────────────────────────────
    // FIG. 2 — Domain ingestion (CBSDI-CR) and frequency tabulation (CBSFT-CR).
    //           (Sheet 2 of 5)
    // ─────────────────────────────────────────────────────────────────────────
    {
      n: 2,
      caption: "FIG. 2 — Domain ingestion 200 and frequency tabulation 210 flowchart; entropy gate 240 fail-closed",
      nodes: [
        // Domain Ingestion path
        { id: "corp",  x: 50, y: 5,  w: 50, h: 8, shape: "roundrect", size: 9,
          text: "200: Present corpus + domain identifier" },
        { id: "sha",   x: 50, y: 17, w: 50, h: 8, size: 9,
          text: "210: corpusHash = SHA-256(corpus bytes)" },
        { id: "meta",  x: 50, y: 29, w: 60, h: 9, size: 9,
          text: "220: domain metadata = {domainId, corpusByteCount, tag, timestamp}\nK_cbs = HMAC(CBSDI-CR.head, domain_secret)" },
        { id: "di",    x: 50, y: 42, w: 60, h: 9, bold: true, size: 9,
          text: "230: CBSDI-CR = HMAC(domain_secret,\n  corpusHash \u2225 domainId \u2225 corpusByteCount \u2225 timestamp)" },
        // Frequency tabulation path
        { id: "scan",  x: 50, y: 55, w: 50, h: 8, size: 9,
          text: "240: Scan corpus \u2192 per-symbol frequency histogram" },
        { id: "merk",  x: 50, y: 67, w: 60, h: 8, size: 9,
          text: "250: histMerkleRoot = Merkle(histogram leaves ordered by symbol id)" },
        { id: "ft",    x: 50, y: 79, w: 66, h: 9, bold: true, size: 9,
          text: "260: CBSFT-CR = HMAC(K_cbs,\n  histMerkleRoot \u2225 totalSymbols \u2225 distinctSymbols \u2225 CBSDI-CR)" },
        // Entropy gate
        { id: "egate", x: 50, y: 92, w: 46, h: 10, shape: "diamond", bold: true, size: 9,
          text: "270: Entropy\n>= H_min ?" },
        { id: "term",  x: 86, y: 92, w: 22, h: 10, shape: "roundrect", bold: true, size: 9,
          text: "TERMINATE\n(gate fail)" },
      ],
      edges: [
        { from: "corp",  to: "sha" },
        { from: "sha",   to: "meta" },
        { from: "meta",  to: "di" },
        { from: "di",    to: "scan" },
        { from: "scan",  to: "merk" },
        { from: "merk",  to: "ft" },
        { from: "ft",    to: "egate" },
        { from: "egate", to: "term",   label: "NO" },
        { from: "egate", to: "corp",   label: "YES \u2192 proceed to FIG. 3", dash: true },
      ],
    },

    // ─────────────────────────────────────────────────────────────────────────
    // FIG. 3 — Candidate selection (CBSCS-CR), entropy enforcement (CBSEC-CR),
    //           validation (CBSVA-CR). (Sheet 3 of 5)
    // ─────────────────────────────────────────────────────────────────────────
    {
      n: 3,
      caption: "FIG. 3 — Candidate selection 300 (entropy gate), entropy compression enforcement 320 (Kraft gate), validation 340 (round-trip gate) \u2014 all fail-closed",
      nodes: [
        // Candidate selection
        { id: "topn",  x: 50, y: 6,  w: 52, h: 8, size: 9,
          text: "300: Select top-N symbols ranked by frequency" },
        { id: "entr",  x: 50, y: 17, w: 60, h: 8, size: 9,
          text: "310: entropyInt = round(Shannon-H(candidates) x 1000)" },
        { id: "cs",    x: 50, y: 29, w: 64, h: 9, bold: true, size: 9,
          text: "315: CBSCS-CR = HMAC(K_cbs,\n  selectedCount \u2225 entropyInt \u2225 gateThreshold \u2225 gatePass \u2225 CBSFT-CR)" },
        // Entropy compression enforcement
        { id: "kraft", x: 50, y: 43, w: 66, h: 8, size: 9,
          text: "320: kraftSumInt = round(\u03a3 2^(-l\u1d62) x 10000)  [\u03a3 must not exceed 1.0]" },
        { id: "kgate", x: 50, y: 55, w: 44, h: 10, shape: "diamond", bold: true, size: 9,
          text: "330: Kraft sum\n<= 1.0 ?" },
        { id: "ec",    x: 18, y: 55, w: 28, h: 10, bold: true, size: 9,
          text: "335: CBSEC-CR =\nHMAC(K_cbs,\n  kraftSumInt \u2225\n  symbolCount \u2225\n  assertionPass \u2225\n  CBSCS-CR)" },
        { id: "kfail", x: 86, y: 55, w: 22, h: 10, shape: "roundrect", bold: true, size: 9,
          text: "TERMINATE\n(Kraft gate)" },
        // Validation
        { id: "samp",  x: 50, y: 72, w: 56, h: 8, size: 9,
          text: "340: Sample codewords; decode-then-encode each: decode(encode(x)) = x ?" },
        { id: "vmerk", x: 50, y: 82, w: 60, h: 8, size: 9,
          text: "350: validMerkleRoot = Merkle(sample results)" },
        { id: "vgate", x: 50, y: 93, w: 46, h: 10, shape: "diamond", bold: true, size: 9,
          text: "360: mismatch\ncount = 0 ?" },
        { id: "va",    x: 18, y: 93, w: 28, h: 10, bold: true, size: 9,
          text: "365: CBSVA-CR =\nHMAC(K_cbs,\n  validMerkleRoot \u2225\n  sampleCount \u2225\n  mismatchCount \u2225\n  CBSEC-CR)" },
        { id: "vfail", x: 86, y: 93, w: 22, h: 10, shape: "roundrect", bold: true, size: 9,
          text: "TERMINATE\n(mismatch)" },
      ],
      edges: [
        { from: "topn",  to: "entr" },
        { from: "entr",  to: "cs" },
        { from: "cs",    to: "kraft" },
        { from: "kraft", to: "kgate" },
        { from: "kgate", to: "ec",    label: "YES" },
        { from: "kgate", to: "kfail", label: "NO" },
        { from: "ec",    to: "samp" },
        { from: "samp",  to: "vmerk" },
        { from: "vmerk", to: "vgate" },
        { from: "vgate", to: "va",    label: "YES" },
        { from: "vgate", to: "vfail", label: "NO" },
      ],
    },

    // ─────────────────────────────────────────────────────────────────────────
    // FIG. 4 — Conflict pruning (CBSCP-CR), package (CBSPK-CR),
    //           registry versioning (CBSRV-CR). (Sheet 4 of 5)
    // ─────────────────────────────────────────────────────────────────────────
    {
      n: 4,
      caption: "FIG. 4 — Conflict pruning 400 (collision detection + Merkle log), package 420 (SHA-256 commitment), registry versioning 440 (tombstone chain)",
      nodes: [
        // Conflict pruning
        { id: "scan",  x: 50, y: 6,  w: 60, h: 8, size: 9,
          text: "400: Scan candidate set for symbol collisions (same bit pattern)" },
        { id: "clog",  x: 50, y: 17, w: 68, h: 8, size: 9,
          text: "410: Log each collision; remove lower-frequency symbol; build collision log" },
        { id: "croot", x: 50, y: 28, w: 60, h: 8, size: 9,
          text: "415: collisionLogRoot = Merkle(collision log entries)" },
        { id: "cp",    x: 50, y: 39, w: 66, h: 9, bold: true, size: 9,
          text: "418: CBSCP-CR = HMAC(K_cbs,\n  collisionCount \u2225 prunedCount \u2225 collisionLogRoot \u2225 CBSVA-CR)" },
        // Package
        { id: "ser",   x: 50, y: 52, w: 60, h: 8, size: 9,
          text: "420: Serialize resolved candidate set \u2192 codebook binary artifact" },
        { id: "asha",  x: 50, y: 63, w: 60, h: 8, size: 9,
          text: "425: artifactSha256 = SHA-256(codebook artifact bytes)  [= codebookRoot]" },
        { id: "pk",    x: 50, y: 74, w: 66, h: 9, bold: true, size: 9,
          text: "428: CBSPK-CR = HMAC(K_cbs,\n  artifactSha256 \u2225 artifactByteCount \u2225 packagingTimestamp \u2225 CBSCP-CR)" },
        // Registry versioning
        { id: "tok",   x: 50, y: 87, w: 66, h: 8, size: 9,
          text: "440: Assign version token; tombstone prior active version (id, timestamp, reason)" },
        { id: "rv",    x: 50, y: 98, w: 66, h: 9, bold: true, size: 9,
          text: "450: CBSRV-CR = HMAC(K_cbs, versionToken \u2225 tombstoneChainHead \u2225 deprecatedCount \u2225 CBSPK-CR)" },
      ],
      edges: [
        { from: "scan",  to: "clog" },
        { from: "clog",  to: "croot" },
        { from: "croot", to: "cp" },
        { from: "cp",    to: "ser" },
        { from: "ser",   to: "asha" },
        { from: "asha",  to: "pk" },
        { from: "pk",    to: "tok" },
        { from: "tok",   to: "rv" },
      ],
    },

    // ─────────────────────────────────────────────────────────────────────────
    // FIG. 5 — Genesis fusion (CBSGF-CR) and Sovereignty Declaration (CBSSD-CR);
    //           GP Codec Sovereignty Stack annotation. (Sheet 5 of 5)
    // ─────────────────────────────────────────────────────────────────────────
    {
      n: 5,
      caption: "FIG. 5 — Genesis fusion 500: eight-head HMAC under K_cbs; CBSSD-CR 530 closes the chain; feeds FAM-CWE key derivation 540",
      nodes: [
        // Eight receipt inputs
        { id: "r1",  x: 10, y: 6,  w: 14, h: 7, size: 9, text: "CBSDI-CR\n(Step 1)" },
        { id: "r2",  x: 25, y: 6,  w: 14, h: 7, size: 9, text: "CBSFT-CR\n(Step 2)" },
        { id: "r3",  x: 40, y: 6,  w: 14, h: 7, size: 9, text: "CBSCS-CR\n(Step 3)" },
        { id: "r4",  x: 55, y: 6,  w: 14, h: 7, size: 9, text: "CBSEC-CR\n(Step 4)" },
        { id: "r5",  x: 10, y: 18, w: 14, h: 7, size: 9, text: "CBSVA-CR\n(Step 5)" },
        { id: "r6",  x: 25, y: 18, w: 14, h: 7, size: 9, text: "CBSCP-CR\n(Step 6)" },
        { id: "r7",  x: 40, y: 18, w: 14, h: 7, size: 9, text: "CBSPK-CR\n(Step 7)" },
        { id: "r8",  x: 55, y: 18, w: 14, h: 7, size: 9, text: "CBSRV-CR\n(Step 8)" },
        // K_cbs derivation
        { id: "kd",  x: 82, y: 10, w: 28, h: 10, shape: "roundrect", size: 9,
          text: "K_cbs 510 =\nHMAC(CBSDI-CR.head,\ndomain_secret)" },
        // Genesis fusion
        { id: "gf",  x: 37, y: 36, w: 60, h: 13, bold: true, size: 9,
          text: "CBSGF-CR 520 = HMAC(K_cbs,\n  CBSDI-CR \u2225 CBSFT-CR \u2225 CBSCS-CR \u2225 CBSEC-CR \u2225\n  CBSVA-CR \u2225 CBSCP-CR \u2225 CBSPK-CR \u2225 CBSRV-CR)" },
        // AIRSD-CR external input
        { id: "air", x: 82, y: 36, w: 28, h: 13, shape: "roundrect", size: 9,
          text: "AIRSD-CR 525\n(AI Intelligence\nRouter Sovereignty\nDeclaration)" },
        // Terminal CBSSD-CR
        { id: "sd",  x: 37, y: 60, w: 60, h: 13, bold: true, size: 9,
          text: "CBSSD-CR 530 = SHA-256(\n  CBSGF-CR \u2225 AIRSD-CR \u2225 codebookRoot \u2225 domainHash)" },
        // Output arrow to FAM-CWE
        { id: "cwe", x: 37, y: 83, w: 60, h: 12, shape: "roundrect", bold: true, size: 9,
          text: "CBSSD-CR 530 \u2192 FAM-CWE Key Derivation 540\n(K_codeword = HMAC(CBSSD-CR, domainId \u2225 nonce))" },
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
        { from: "kd", to: "gf",  dash: true, label: "K_cbs" },
        { from: "gf", to: "sd" },
        { from: "air", to: "sd", label: "AIRSD-CR" },
        { from: "sd", to: "cwe" },
      ],
      draw: [
        { op: "text", x: 5, y: 93, w: 90, size: 9, ital: true, align: "center",
          text: "Closed-loop provenance: Raw Corpus \u2192 CBSSD-CR (FAM-CBS, #56) \u2192 CWESD-CR (FAM-CWE, #57) \u2192 NCASD-CR (FAM-NCA, #58)" },
      ],
    },
  ],
};
