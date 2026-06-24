/**
 * Drawing spec — Patent 03: Discipline-Calibrated Six-Cell Rubric Matching.
 * Figures match applications/03-talent-scout-bem.md "Brief Description" + PART B (5 sheets).
 * Coordinates are normalized 0..100 (x across the sheet, y down). See
 * patent-filing/drawings/README.md for the schema.
 */
export default {
  slug: "03-talent-scout-bem",
  title:
    "DISCIPLINE-CALIBRATED SIX-CELL RUBRIC MATCHING OF STRUCTURED CANDIDATE RECORDS WITH DUAL-GRANULARITY FEEDBACK LEARNING, A NON-INFERABLE EXCLUDED CELL, AND AN INTEGRATED ADVERSE-IMPACT GATE",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-03",
  figures: [
    // FIG. 1 — pipeline block diagram
    {
      n: 1,
      nodes: [
        { id: "cand", x: 25, y: 9, w: 40, h: 11, shape: "roundrect", bold: true,
          text: "CANDIDATE TEXT\ntitle, headline, summary,\ncompany, skills, extra" },
        { id: "role", x: 75, y: 9, w: 40, h: 11, shape: "roundrect", bold: true,
          text: "ROLE TEXT\nbrief + optional\nrequirements" },
        { id: "tok", x: 50, y: 28, w: 70, h: 12,
          text: "DETERMINISTIC TOKENIZER\nlowercase, split on [^a-z0-9+#-], strip stopwords,\ndedup; cap TAG_MAX = 64; synonym canonicalization" },
        { id: "cls", x: 50, y: 47, w: 70, h: 12,
          text: "RULE-BASED TAG\u2192CELL CLASSIFIER\nfirst match in precedence [C, M, T, E, K];\nI never emitted (no pattern set)" },
        { id: "score", x: 50, y: 66, w: 70, h: 13,
          text: "PER-CELL WEIGHTED SCORER\nperCellRaw(c)=\u03a3 W(t) over overlap S\u2229D in c;\nperCellWeighted(c)=perCellRaw(c)\u00b7W_cell(c)" },
        { id: "out", x: 50, y: 87, w: 70, h: 11,
          text: "PER-CELL BREAKDOWN OUTPUT\nScore_BEM, per-cell raw/weighted, tag counts, confidence" },
        { id: "wmap", x: 88, y: 66, w: 20, h: 13, shape: "cylinder", size: 8.5,
          text: "W\nper-tag\nweights\nW_cell\nper-cell" },
      ],
      edges: [
        { from: "cand", to: "tok" },
        { from: "role", to: "tok" },
        { from: "tok", to: "cls" },
        { from: "cls", to: "score" },
        { from: "score", to: "out" },
        { from: "wmap", to: "score", dash: true },
      ],
    },
    // FIG. 2 — per-tag scoring + cell aggregation flowchart
    {
      n: 2,
      nodes: [
        { id: "in", x: 50, y: 8, w: 58, h: 9, shape: "roundrect",
          text: "Inputs: role set S, candidate set D, weights W, W_cell" },
        { id: "reach", x: 46, y: 23, w: 44, h: 12, shape: "diamond", size: 8,
          text: "reachability supplied AND not reachable ?" },
        { id: "dq", x: 86, y: 23, w: 26, h: 11, bold: true, size: 8.5,
          text: "total = 0\ndisqualifiedReason =\nno_reachable_email" },
        { id: "loop", x: 50, y: 41, w: 60, h: 10,
          text: "For each tag t in overlap S \u2229 D:\nperCellRaw(cell(t)) += W(t)" },
        { id: "mult", x: 50, y: 57, w: 60, h: 9,
          text: "perCellWeighted(c) = perCellRaw(c) \u00b7 W_cell(c)" },
        { id: "sum", x: 50, y: 72, w: 60, h: 10,
          text: "Score_BEM = \u03a3 perCellWeighted(c)\nover c \u2208 {K, C, M, I, T, E}" },
        { id: "emit", x: 50, y: 89, w: 60, h: 9, shape: "roundrect",
          text: "Emit per-cell breakdown (raw, weighted, counts, confidence)" },
      ],
      edges: [
        { from: "in", to: "reach" },
        { from: "reach", to: "dq", label: "YES" },
        { from: "reach", to: "loop", label: "NO" },
        { from: "loop", to: "mult" },
        { from: "mult", to: "sum" },
        { from: "sum", to: "emit" },
      ],
    },
    // FIG. 3 — dual-granularity feedback loop
    {
      n: 3,
      nodes: [
        { id: "fb", x: 50, y: 9, w: 64, h: 11, shape: "roundrect", bold: true,
          text: "FEEDBACK SIGNAL\naccept +0.15, reject \u22120.10, skip \u22120.02, reply +0.25" },
        { id: "tag", x: 27, y: 30, w: 40, h: 14,
          text: "FINE-GRAINED (per-tag)\nfor each candidate tag t:\nW(t) \u2190 clamp(W(t)+\u03b4, \u22121, 2)\nrecord tagDelta(t)" },
        { id: "map", x: 73, y: 30, w: 40, h: 12, shape: "cylinder", size: 8.5,
          text: "CACHED\ntag\u2192cell MAP\nreused for coarse update" },
        { id: "csum", x: 73, y: 50, w: 40, h: 10,
          text: "per-cell driver\n\u03a3\u03b4_c = \u03a3 tagDelta(t), cell(t)=c" },
        { id: "cap", x: 73, y: 66, w: 40, h: 9,
          text: "cappedDriver(c) = clamp(\u03a3\u03b4_c, \u22121.0, +1.0)" },
        { id: "ema", x: 73, y: 82, w: 40, h: 12, bold: true,
          text: "COARSE (per-cell)\nW_cell(c) \u2190 clamp(W_cell(c)\n+ 0.05 \u00b7 cappedDriver(c), 0, 2)" },
      ],
      edges: [
        { from: "fb", to: "tag" },
        { from: "fb", to: "map" },
        { from: "tag", to: "csum", label: "tagDelta", dash: true },
        { from: "map", to: "csum" },
        { from: "csum", to: "cap" },
        { from: "cap", to: "ema" },
      ],
      draw: [
        { op: "text", x: 6, y: 56, w: 40, size: 8.5, ital: true, align: "center",
          text: "Cap applied before the EMA factor bounds the net change to any one cell weight per event to 0.05 \u00b7 1.0 = 0.05; two granularities learn at once without one washing out the other." },
      ],
    },
    // FIG. 4 — six-cell rubric taxonomy grid
    {
      n: 4,
      draw: [
        { op: "text", x: 10, y: 5, w: 80, size: 10, bold: true, align: "center",
          text: "SIX-CELL RUBRIC TAXONOMY (axis \u00d7 dimension)" },
        // column headers
        { op: "text", x: 36, y: 17, w: 18, size: 9, bold: true, align: "center", text: "Information" },
        { op: "text", x: 55, y: 17, w: 18, size: 9, bold: true, align: "center", text: "Instrumentation" },
        { op: "text", x: 74, y: 17, w: 18, size: 9, bold: true, align: "center", text: "Motivation" },
        // row labels (rotated-style text blocks)
        { op: "text", x: 3, y: 31, w: 22, size: 9, bold: true, align: "center", text: "Individual\nrepertory" },
        { op: "text", x: 3, y: 54, w: 22, size: 9, bold: true, align: "center", text: "Environmental\nsupport" },
        // grid cells row 1 (individual)
        { op: "rect", x: 27, y: 24, w: 19, h: 18, text: "K \u2014 Knowledge\ncredentials,\neducation,\ntraining\n(catch-all)\nW_cell=1.0", size: 8 },
        { op: "rect", x: 46, y: 24, w: 19, h: 18, bold: true, text: "C \u2014 Capacity\ndemonstrated\naccomplishments\n& output\nW_cell=1.5 \u2191", size: 8 },
        { op: "rect", x: 65, y: 24, w: 19, h: 18, text: "M \u2014 Motives\nopen-source,\nportfolio,\nwriting\nW_cell=1.0", size: 8 },
        // grid cells row 2 (environment)
        { op: "rect", x: 27, y: 47, w: 19, h: 18, bold: true, text: "I \u2014 Information\nNON-INFERABLE\nno pattern set;\nnever emitted;\ninterview only\nW_cell=0.0", size: 8 },
        { op: "rect", x: 46, y: 47, w: 19, h: 18, text: "T \u2014 Instrument.\ntools, platforms,\nmethods, domain\ntooling\nW_cell=1.0", size: 8 },
        { op: "rect", x: 65, y: 47, w: 19, h: 18, text: "E \u2014 Environment\npast employers/\nprograms (support\nsignal)\nW_cell=1.0", size: 8 },
        { op: "text", x: 10, y: 72, w: 80, size: 8.5, ital: true, align: "center",
          text: "Classifier precedence [C, M, T, E, K]; a tag matching no pattern falls through to K (confidence 0.5 vs 1.0 on a direct hit). Cell I has no pattern set, so non-inferability is a structural invariant of the classifier." },
        { op: "text", x: 10, y: 84, w: 80, size: 8.5, ital: true, align: "center",
          text: "Default per-cell weights W_cell = {K:1.0, C:1.5, M:1.0, I:0.0, T:1.0, E:1.0}." },
      ],
    },
    // FIG. 5 — calibration + adverse-impact fairness gate
    {
      n: 5,
      nodes: [
        { id: "raw", x: 27, y: 9, w: 36, h: 9, shape: "roundrect", bold: true,
          text: "RAW SCORE\n(ranking signal)" },
        { id: "cgate", x: 27, y: 28, w: 40, h: 12, shape: "diamond", size: 8,
          text: "n \u2265 20 AND positives \u2265 3 ?" },
        { id: "logit", x: 27, y: 54, w: 32, h: 13,
          text: "LOGISTIC TRANSFORM\nP(reply) = \u03c3(A\u00b7Score + B)\nfit by Newton's method,\nsmoothed targets" },
        { id: "notcal", x: 27, y: 81, w: 32, h: 11,
          text: "NOT CALIBRATED\nreturn empirical rate;\ntrustworthy = false" },
        { id: "rate", x: 75, y: 22, w: 42, h: 11,
          text: "ADVERSE-IMPACT AUDIT\nrate(g)=selected(g)/n(g);\nref = max-rate group" },
        { id: "ratio", x: 75, y: 41, w: 42, h: 10,
          text: "ratio(g)=rate(g)/rate(ref)\nflag if ratio < 0.8 AND n \u2265 30" },
        { id: "fisher", x: 75, y: 60, w: 42, h: 11,
          text: "SMALL SAMPLES (n < 30)\nFisher's exact two-sided\non 2\u00d72 vs reference" },
        { id: "report", x: 75, y: 79, w: 42, h: 11,
          text: "REPORT\nflags, p-values, avg score,\nsensitivity gap" },
      ],
      edges: [
        { from: "raw", to: "cgate" },
        { from: "cgate", to: "logit", label: "YES" },
        { from: "cgate", to: "notcal", label: "NO", points: [[6, 34], [6, 81]] },
        { from: "rate", to: "ratio" },
        { from: "ratio", to: "fisher" },
        { from: "fisher", to: "report" },
      ],
      draw: [
        { op: "line", x1: 50, y1: 6, x2: 50, y2: 92, dash: true },
        { op: "text", x: 6, y: 2, w: 40, size: 8.5, bold: true, align: "center", text: "CALIBRATION (optional)" },
        { op: "text", x: 54, y: 2, w: 40, size: 8.5, bold: true, align: "center", text: "FAIRNESS GATE" },
      ],
    },
  ],
};
