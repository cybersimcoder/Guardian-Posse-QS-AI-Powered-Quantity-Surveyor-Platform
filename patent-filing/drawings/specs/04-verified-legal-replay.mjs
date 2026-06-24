/**
 * Drawing spec — Patent 04: Replay-Identity Verification of AI Analysis Runs.
 * Figures match applications/04-verified-legal-replay.md "Brief Description" + PART B (4 sheets).
 * Coordinates are normalized 0..100 (x across the sheet, y down). See
 * patent-filing/drawings/README.md for the schema.
 */
export default {
  slug: "04-verified-legal-replay",
  title: "REPLAY-IDENTITY VERIFICATION OF AI ANALYSIS RUNS VIA CONFIGURATION-PINNED CONTENT-ADDRESSABLE RECEIPTS AND A GROUNDING-GATED VERDICT DERIVED FROM CALIBRATED, CAPPED CONFIDENCE",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-04",
  figures: [
    // FIG. 1 — system block diagram
    {
      n: 1,
      nodes: [
        { id: "gen", x: 28, y: 12, w: 44, h: 15, bold: true,
          text: "GENERATION STAGE\nquestion + jurisdiction\n+ configuration\n→ answer + citations" },
        { id: "rec", x: 76, y: 12, w: 40, h: 15, shape: "cylinder",
          text: "STORED RUN RECORD\neffective configuration\n(engineVersion, modelId,\nprompt versions, temperatures)" },
        { id: "hash", x: 28, y: 38, w: 44, h: 13,
          text: "REPLAY-IDENTITY HASHER\ninputHash = SHA-256(Canonical{...})" },
        { id: "cap", x: 76, y: 38, w: 40, h: 13,
          text: "CONFIDENCE CAPS\n(stage fail → 84; bad law → 80)" },
        { id: "cal", x: 76, y: 60, w: 40, h: 13,
          text: "CALIBRATION\ngated logistic (Platt) transform\nelse uncalibrated pass-through" },
        { id: "ver", x: 28, y: 60, w: 44, h: 13,
          text: "GROUNDING / VERDICT\nverified | caveated | abstained" },
        { id: "rcpt", x: 50, y: 85, w: 56, h: 12, shape: "roundrect", bold: true,
          text: "CONTENT-ADDRESSABLE RECEIPT\ninputHash + output hash (+ grounding hash)" },
      ],
      edges: [
        { from: "gen", to: "rec" },
        { from: "rec", to: "hash", dash: true, label: "effective config" },
        { from: "rec", to: "cap", dash: true },
        { from: "cap", to: "cal" },
        { from: "cal", to: "ver" },
        { from: "hash", to: "ver" },
        { from: "ver", to: "rcpt" },
      ],
      draw: [
        { op: "text", x: 10, y: 96, w: 80, size: 8.5, ital: true, align: "center",
          text: "Pipeline elements read the effective configuration from the stored run record, not from the module's current global defaults." },
      ],
    },
    // FIG. 2 — end-to-end method flowchart
    {
      n: 2,
      nodes: [
        { id: "s1", x: 50, y: 7, w: 52, h: 8, shape: "roundrect",
          text: "Draft answer + candidate citations (configuration)" },
        { id: "s2", x: 50, y: 19, w: 60, h: 8,
          text: "Run verification stages (citation, good-law, adversarial, provenance)" },
        { id: "s3", x: 50, y: 32, w: 62, h: 9,
          text: "Grounding determination + disfavored-treatment (BAD_LAW) detection" },
        { id: "s4", x: 50, y: 46, w: 58, h: 9,
          text: "Confidence caps: stage fail → ≤84; bad law → ≤80" },
        { id: "s5", x: 50, y: 60, w: 62, h: 10,
          text: "Calibration: gated logistic (Platt) fit if trustworthy;\nelse pass through uncalibrated" },
        { id: "s6", x: 50, y: 75, w: 50, h: 8,
          text: "Verdict derivation (see FIG. 4)" },
        { id: "s7", x: 50, y: 89, w: 60, h: 9, bold: true,
          text: "Identity hash (inputHash) + content-addressable receipt emission" },
      ],
      edges: [
        { from: "s1", to: "s2" },
        { from: "s2", to: "s3" },
        { from: "s3", to: "s4" },
        { from: "s4", to: "s5" },
        { from: "s5", to: "s6" },
        { from: "s6", to: "s7" },
      ],
    },
    // FIG. 3 — input-hash field-set vs. excluded module defaults
    {
      n: 3,
      nodes: [
        { id: "rec", x: 27, y: 14, w: 42, h: 11, shape: "cylinder", bold: true,
          text: "STORED EFFECTIVE\nCONFIGURATION (run record)" },
        { id: "fields", x: 27, y: 52, w: 46, h: 46,
          text: "inputHash = SHA-256(Canonical{\n  question,\n  jurisdiction,\n  engineVersion,\n  modelId,\n  draftPromptVersion,\n  verifyPromptVersion,\n  draftTemperature,\n  verifyTemperature\n})" },
        { id: "defaults", x: 76, y: 30, w: 40, h: 24,
          text: "MODULE-DEFAULT VALUES\ncurrent global defaults\n(prompt versions, temperatures)\n— EXCLUDED from hash —" },
        { id: "same", x: 76, y: 74, w: 40, h: 16, shape: "roundrect", bold: true,
          text: "Later default change →\ninputHash UNCHANGED\n(identity invariant)" },
      ],
      edges: [
        { from: "rec", to: "fields", label: "effective values" },
        { from: "defaults", to: "fields", arrow: "end", dash: true, label: "excluded" },
        { from: "defaults", to: "same", dash: true, label: "default drift" },
      ],
    },
    // FIG. 4 — verdict-derivation decision tree
    {
      n: 4,
      nodes: [
        { id: "in", x: 50, y: 8, w: 56, h: 9, shape: "roundrect",
          text: "Calibrated, capped confidence + stage status + treatment" },
        { id: "d1", x: 50, y: 26, w: 40, h: 15, shape: "diamond", size: 8.5,
          text: "confidence < 50 ?" },
        { id: "abst", x: 84, y: 26, w: 26, h: 9, text: "ABSTAINED" },
        { id: "d2", x: 50, y: 50, w: 40, h: 15, shape: "diamond", size: 8.5,
          text: "confidence < 85 ?" },
        { id: "cav1", x: 84, y: 50, w: 26, h: 9, text: "CAVEATED" },
        { id: "d3", x: 50, y: 74, w: 50, h: 16, shape: "diamond", size: 8,
          text: "unresolved stage\nOR bad-law citation ?" },
        { id: "cav2", x: 84, y: 74, w: 26, h: 9, text: "CAVEATED" },
        { id: "ver", x: 50, y: 93, w: 30, h: 9, bold: true, text: "VERIFIED" },
      ],
      edges: [
        { from: "in", to: "d1" },
        { from: "d1", to: "abst", label: "YES" },
        { from: "d1", to: "d2", label: "NO" },
        { from: "d2", to: "cav1", label: "YES" },
        { from: "d2", to: "d3", label: "NO" },
        { from: "d3", to: "cav2", label: "YES" },
        { from: "d3", to: "ver", label: "NO" },
      ],
    },
  ],
};
