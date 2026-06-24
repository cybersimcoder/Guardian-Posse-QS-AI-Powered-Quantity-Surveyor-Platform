/**
 * Drawing spec — Patent 07: Corpus-Bound Keyed Citation Round-Trip Attestation Chain.
 * Figures match applications/07-lcra.md "Brief Description" + PART B (5 sheets).
 * Coordinates are normalized 0..100 (x across the sheet, y down). See
 * patent-filing/drawings/README.md for the schema.
 */
export default {
  slug: "07-lcra",
  title:
    "CORPUS-BOUND KEYED CITATION ROUND-TRIP ATTESTATION CHAIN BINDING EACH GROUNDED CITATION TO A RETRIEVAL-TIME CORPUS PASSAGE HASH AND TO A RUN QUERY HASH WITHIN AN ORDERED KEYED TAG CHAIN",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-07",
  figures: [
    // FIG. 1 — system block diagram
    {
      n: 1,
      nodes: [
        { id: "key", x: 50, y: 9, w: 60, h: 10, shape: "roundrect", bold: true,
          text: "SHARED SECRET key — provisioned out of band (per-deployment)" },
        { id: "enc", x: 24, y: 38, w: 38, h: 28,
          text: "ENCODING SYSTEM\ngrounded citation + corpus passage\ncontentHash = SHA-256(passageBody)\nlcraTag = HMAC-SHA256(key,\ncanonical{queryHash, docId,\ncontentHash, citationText, position})" },
        { id: "rec", x: 50, y: 38, w: 18, h: 18, shape: "cylinder",
          text: "STORED\nATTESTATION\nRECORD\n(LcraAttestation)" },
        { id: "ver", x: 78, y: 38, w: 38, h: 28,
          text: "AUDIT VERIFIER\nretrieve doc by docId\nrecompute contentHash'\nrecompute lcraTag'\ncompare to stored tag" },
        { id: "out", x: 78, y: 80, w: 38, h: 14,
          text: "REPORT discrepancy if lcraTag' \u2260 storedTag\n(drift / reorder / forgery); else VERIFIED" },
      ],
      edges: [
        { from: "enc", to: "rec", label: "store" },
        { from: "rec", to: "ver", label: "fields" },
        { from: "key", to: "enc", dash: true },
        { from: "key", to: "ver", dash: true },
        { from: "ver", to: "out" },
      ],
    },
    // FIG. 2 — per-citation tag computation flowchart
    {
      n: 2,
      nodes: [
        { id: "s1", x: 50, y: 8, w: 56, h: 9, shape: "roundrect",
          text: "For each grounded citation in the generated answer" },
        { id: "s2", x: 50, y: 22, w: 64, h: 10,
          text: "queryHash = SHA-256(question || jurisdiction || effectiveConfig)" },
        { id: "s3", x: 50, y: 37, w: 64, h: 10,
          text: "contentHash = SHA-256(passageBody at retrieval time); read docId" },
        { id: "d", x: 50, y: 55, w: 44, h: 14, shape: "diamond", size: 8.5,
          text: "chain variant and position > 0 ?" },
        { id: "p", x: 22, y: 73, w: 30, h: 11, shape: "roundrect", size: 8.5,
          text: "add prevTag = tag of preceding citation" },
        { id: "tag", x: 50, y: 90, w: 70, h: 12, size: 8.5,
          text: "lcraTag = HMAC-SHA256(key, canonical{queryHash, docId, contentHash, citationText, position [, prevTag]})" },
      ],
      edges: [
        { from: "s1", to: "s2" },
        { from: "s2", to: "s3" },
        { from: "s3", to: "d" },
        { from: "d", to: "p", label: "YES" },
        { from: "d", to: "tag", label: "NO" },
        { from: "p", to: "tag" },
      ],
    },
    // FIG. 3 — audit-time verification flowchart
    {
      n: 3,
      nodes: [
        { id: "s1", x: 50, y: 8, w: 58, h: 9, shape: "roundrect",
          text: "For each stored attestation record (verifier holds key)" },
        { id: "s2", x: 50, y: 22, w: 54, h: 9,
          text: "Retrieve corpus document by stored docId" },
        { id: "s3", x: 50, y: 36, w: 58, h: 10,
          text: "Recompute contentHash' = SHA-256(currentPassageBody)" },
        { id: "s4", x: 50, y: 51, w: 66, h: 11, size: 8.5,
          text: "Recompute lcraTag' = HMAC-SHA256(key, canonical{queryHash, docId, contentHash', citationText, position [, prevTag]})" },
        { id: "d", x: 50, y: 70, w: 38, h: 14, shape: "diamond", size: 8.5,
          text: "lcraTag' == storedTag ?" },
        { id: "ok", x: 22, y: 91, w: 30, h: 9, text: "Record VERIFIED" },
        { id: "no", x: 74, y: 91, w: 40, h: 9, size: 8.5,
          text: "REPORT discrepancy:\ndrift / reorder / forgery" },
      ],
      edges: [
        { from: "s1", to: "s2" },
        { from: "s2", to: "s3" },
        { from: "s3", to: "s4" },
        { from: "s4", to: "d" },
        { from: "d", to: "ok", label: "YES" },
        { from: "d", to: "no", label: "NO" },
      ],
    },
    // FIG. 4 — corpus-drift fault mode
    {
      n: 4,
      nodes: [
        { id: "run", x: 26, y: 14, w: 38, h: 16,
          text: "AT RUN (retrieval time)\npassageBody_0\ncontentHash_0 = SHA-256(passageBody_0)\ntag_0 = HMAC(key, {..., contentHash_0})" },
        { id: "amend", x: 74, y: 14, w: 38, h: 12, shape: "roundrect",
          text: "Corpus passage for docId amended\nafter the run" },
        { id: "audit", x: 26, y: 48, w: 38, h: 16,
          text: "AT AUDIT\ncurrentPassageBody\ncontentHash_0' = SHA-256(currentPassageBody)\ntag_0' = HMAC(key, {..., contentHash_0'})" },
        { id: "mm", x: 50, y: 76, w: 56, h: 14, bold: true,
          text: "contentHash_0' \u2260 contentHash_0  \u21D2  tag_0' \u2260 tag_0\nREPORT corpus drift for the citation" },
      ],
      edges: [
        { from: "run", to: "audit" },
        { from: "amend", to: "audit", dash: true, label: "changes body" },
        { from: "audit", to: "mm" },
      ],
      draw: [
        { op: "text", x: 16, y: 93, w: 68, size: 8.5, ital: true, align: "center",
          text: "A structural (not semantic) binding: a changed or paraphrased passage body yields a different content hash and is reported as drift." },
      ],
    },
    // FIG. 5 — chained-tag embodiment
    {
      n: 5,
      nodes: [
        { id: "t0", x: 17, y: 36, w: 24, h: 22,
          text: "Citation 0\ntag_0 =\nHMAC(key, {queryHash,\ndocId_0, contentHash_0,\ncitationText_0,\nposition=0})" },
        { id: "t1", x: 50, y: 36, w: 24, h: 24,
          text: "Citation 1\ntag_1 =\nHMAC(key, {queryHash,\ndocId_1, contentHash_1,\ncitationText_1,\nposition=1,\nprevTag: tag_0})" },
        { id: "tn", x: 83, y: 36, w: 24, h: 24,
          text: "Citation N\ntag_N =\nHMAC(key, {queryHash,\ndocId_N, contentHash_N,\ncitationText_N,\nposition=N,\nprevTag: tag_{N-1}})" },
      ],
      edges: [
        { from: "t0", to: "t1", label: "tag_0" },
        { from: "t1", to: "tn", label: "tag_1" },
      ],
      draw: [
        { op: "text", x: 14, y: 70, w: 72, size: 9, ital: true, align: "center",
          text: "Each tag binds the preceding tag and the position, so a reordering of the grounded citations breaks the chain and requires recomputing every tag from the reordering point forward \u2014 which requires the key." },
      ],
    },
  ],
};
