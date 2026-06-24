/**
 * Drawing spec — Patent 01: Keyed Round-Trip Attestation of a Codebook-Decoded Payload.
 * Figures match applications/01-crta.md "Brief Description" + PART B (4 sheets).
 * Coordinates are normalized 0..100 (x across the sheet, y down). See
 * patent-filing/drawings/README.md for the schema.
 */
export default {
  slug: "01-crta",
  title: "KEYED ROUND-TRIP ATTESTATION OF A CODEBOOK-DECODED PAYLOAD",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-01",
  figures: [
    // FIG. 1 — system block diagram
    {
      n: 1,
      nodes: [
        { id: "key", x: 50, y: 11, w: 56, h: 11, shape: "roundrect", bold: true,
          text: "SHARED SECRET KEY — provisioned out of band (e.g., per communication link)" },
        { id: "enc", x: 21, y: 42, w: 32, h: 26,
          text: "ENCODER\ncompacts payload using codebook\n(codebookId, codebookVersion)\ntag = HMAC-SHA256(key,\nCanonical{id, version, bits, sequence})" },
        { id: "link", x: 50, y: 42, w: 20, h: 16, shape: "roundrect",
          text: "COMMUNICATION\nLINK\ncodeword bits + tag" },
        { id: "ver", x: 80, y: 42, w: 32, h: 26,
          text: "VERIFIER\ndecodes bits with held codebook\n(codebookId_v, codebookVersion_v)\nrecomputes tag_v; compares\ntag_v to received tag" },
        { id: "out", x: 80, y: 82, w: 32, h: 13,
          text: "ACCEPT decoded payload if tag_v = received tag;\notherwise REJECT block" },
      ],
      edges: [
        { from: "enc", to: "link" },
        { from: "link", to: "ver" },
        { from: "key", to: "enc", dash: true },
        { from: "key", to: "ver", dash: true },
        { from: "ver", to: "out" },
      ],
    },
    // FIG. 2 — decode-window verification flowchart
    {
      n: 2,
      nodes: [
        { id: "s1", x: 50, y: 9, w: 52, h: 9, shape: "roundrect",
          text: "Receive codeword block + received tag" },
        { id: "s2", x: 50, y: 26, w: 56, h: 10,
          text: "Decode block using held codebook (codebookId_v, codebookVersion_v)" },
        { id: "s3", x: 50, y: 46, w: 64, h: 12,
          text: "Recompute tag_v = HMAC-SHA256(key, Canonical{codebookId_v, codebookVersion_v, bits_consumed, sequence})" },
        { id: "d", x: 50, y: 67, w: 40, h: 16, shape: "diamond", size: 8.5,
          text: "tag_v == received tag ?" },
        { id: "ok", x: 24, y: 90, w: 32, h: 9, text: "ACCEPT decoded payload" },
        { id: "no", x: 76, y: 90, w: 30, h: 9, text: "REJECT block" },
      ],
      edges: [
        { from: "s1", to: "s2" },
        { from: "s2", to: "s3" },
        { from: "s3", to: "d" },
        { from: "d", to: "ok", label: "YES" },
        { from: "d", to: "no", label: "NO" },
      ],
    },
    // FIG. 3 — codebook-substitution fault
    {
      n: 3,
      nodes: [
        { id: "bits", x: 50, y: 12, w: 40, h: 9, shape: "roundrect", bold: true,
          text: "Identical codeword bits B" },
        { id: "v7", x: 26, y: 38, w: 34, h: 18,
          text: "Decode under codebook v7 (sender)\n→ payload P7\ntag = HMAC(key, {id, v7, B, seq})" },
        { id: "v6", x: 74, y: 38, w: 34, h: 18,
          text: "Decode under codebook v6 (verifier, drifted)\n→ payload P6\ntag_v = HMAC(key, {id, v6, B, seq})" },
        { id: "mm", x: 50, y: 68, w: 50, h: 14, bold: true,
          text: "tag(v7) != tag_v(v6)\nstructurally valid but wrong decode → REJECT" },
      ],
      edges: [
        { from: "bits", to: "v7" },
        { from: "bits", to: "v6" },
        { from: "v7", to: "mm" },
        { from: "v6", to: "mm" },
      ],
      draw: [
        { op: "text", x: 18, y: 86, w: 64, size: 8.5, ital: true, align: "center",
          text: "Same bits B, different codebook version => different keyed tag; the keyed binding detects the substitution a non-keyed checksum would miss." },
      ],
    },
    // FIG. 4 — chained-tag embodiment
    {
      n: 4,
      nodes: [
        { id: "b1", x: 17, y: 36, w: 22, h: 20,
          text: "Block N-1\ntag_{N-1} =\nHMAC(key, {id, ver,\nbits_{N-1}, seq_{N-1}})" },
        { id: "b2", x: 50, y: 36, w: 22, h: 22, bold: false,
          text: "Block N\ntag_N =\nHMAC(key, {id, ver,\nbits_N, seq_N,\nprevTag: tag_{N-1}})" },
        { id: "b3", x: 83, y: 36, w: 22, h: 22,
          text: "Block N+1\ntag_{N+1} =\nHMAC(key, {id, ver,\nbits_{N+1}, seq_{N+1},\nprevTag: tag_N})" },
      ],
      edges: [
        { from: "b1", to: "b2", label: "tag_{N-1}" },
        { from: "b2", to: "b3", label: "tag_N" },
      ],
      draw: [
        { op: "text", x: 14, y: 70, w: 72, size: 9, ital: true, align: "center",
          text: "Each tag binds the preceding tag, so deletion, insertion, or replay of blocks is detected by re-deriving the chain — without the verifier retaining per-stream state beyond the previous tag." },
      ],
    },
  ],
};
