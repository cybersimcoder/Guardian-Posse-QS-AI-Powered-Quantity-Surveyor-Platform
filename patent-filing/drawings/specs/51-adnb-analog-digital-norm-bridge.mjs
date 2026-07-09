/**
 * Drawing spec — GP-NP-51: Analog-Digital Norm Bridge (ADNB, PCM-XXVIII).
 * 2 sheets. Reference numerals:
 *   FIG. 1 — 100-series (system overview with optional analog path)
 *   FIG. 2 — 200-series (byte-identity guarantee and rung bound)
 * 37 CFR 1.84: black-and-white line art, Letter portrait (612×792 pt), ≥1/8" text.
 */
export default {
  slug: "51-adnb-analog-digital-norm-bridge",
  shortTitle: "ADNB — Analog-Digital Norm Bridge (PCM-XXVIII)  ·  GP-NP-51",
  title:
    "COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR OPTIONALLY EXTENDING A DIGITAL NORM-BINDING CRTA CHAIN WITH A DETERMINISTIC BOUNDED ANALOG INTERPOLATION RUNG WITHOUT ALTERING EXISTING OUTPUT WHEN NO ANALOG COMPANION IS SUPPLIED",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-51",
  figures: [
    // ─────────────────────────────────────────────────────────────────────
    // FIG. 1 — System 100: NormBinder 110 (PCM-VI), analog companion
    //           gate 120 (inventive), AnalogCodec 130 (PCM-VII),
    //           extended output 140, standard output 150. (Sheet 1 of 2)
    // ─────────────────────────────────────────────────────────────────────
    {
      n: 1,
      caption: "FIG. 1 — System overview: gate 120 routes to extended path 140 when analog companion present; standard path 150 otherwise",
      nodes: [
        { id: "norm", x: 50, y: 7,  w: 52, h: 11, shape: "rect", size: 7.5,
          text: "NORM BINDER 110 (PCM-VI)\ndigital CRTA material builder" },
        { id: "anc",  x: 50, y: 28, w: 52, h: 11, shape: "diamond", bold: true, primary: true, size: 7.5,
          text: "COMPANION GATE 120\nanalog companion\nprovided?" },
        { id: "ac",   x: 20, y: 50, w: 42, h: 11, shape: "rect", size: 7.5,
          text: "ANALOG CODEC 130 (PCM-VII)\nquantized interpolation coord\n\u2192 analogRung \u2208 [0, RUNG_MAX]" },
        { id: "ext",  x: 20, y: 71, w: 42, h: 11, shape: "rect", bold: true, size: 7.5,
          text: "EXTENDED OUTPUT 140\ndigital fields + analogRung\n(additional dimension)" },
        { id: "std",  x: 80, y: 50, w: 38, h: 11, shape: "rect", bold: true, size: 7.5,
          text: "STANDARD OUTPUT 150\nbyte-identical to\nunmodified NormBinder 110" },
      ],
      edges: [
        { from: "norm", to: "anc",  label: "digital" },
        { from: "anc",  to: "ac",   label: "yes — companion present" },
        { from: "anc",  to: "std",  label: "no — companion absent" },
        { from: "ac",   to: "ext",  label: "analogRung" },
      ],
    },
    // ─────────────────────────────────────────────────────────────────────
    // FIG. 2 — Formal properties 200: ADNB.1 byte identity, ADNB.2 rung bound.
    //           (Sheet 2 of 2)
    // ─────────────────────────────────────────────────────────────────────
    {
      n: 2,
      caption: "FIG. 2 — ADNB.1 byte-identity guarantee and ADNB.2 deterministic bounded rung; non-invasive extension pattern",
      draw: [
        { op: "text", x: 5, y: 3, w: 90, align: "center", size: 9, bold: true,
          text: "FORMAL PROPERTIES 200 — byte identity and rung bound" },
        { op: "rect", x: 6, y: 14, w: 40, h: 28, size: 7.5, bold: true,
          text: "210: ADNB.1\n(byte identity)\nADNB.build(digital, null)\n  = NormBinder.build(digital)\nbyte-for-byte identical.\nCallers unaware of ADNB\nreceive the same output as\nbefore — no API change." },
        { op: "rect", x: 54, y: 14, w: 40, h: 28, size: 7.5, bold: true,
          text: "220: ADNB.2\n(rung bound)\nanalogRung = AnalogCodec\n  .quantize(interpCoord)\n  \u2208 [0, RUNG_MAX].\nDeterministic: same input\nalways produces same rung.\nBound enforced at encode." },
        { op: "text", x: 5, y: 51, w: 90, align: "center", size: 8, bold: true,
          text: "Non-invasive design pattern: ADNB wraps NormBinder 110 without forking it." },
        { op: "text", x: 5, y: 61, w: 90, align: "center", size: 8, bold: true,
          text: "analogRung 140 is an ADDITIONAL field — it does not replace any existing" },
        { op: "text", x: 5, y: 70, w: 90, align: "center", size: 8, bold: true,
          text: "NormBinder CRTA material field, preserving full backward compatibility." },
        { op: "text", x: 5, y: 81, w: 90, align: "center", size: 8, bold: true,
          text: "Callers supplying no companion receive standard output 150 (ADNB.1);" },
        { op: "text", x: 5, y: 90, w: 90, align: "center", size: 8, bold: true,
          text: "callers supplying AnalogCodec 130 receive extended output 140 (ADNB.2)." },
        { op: "text", x: 5, y: 99, w: 90, align: "center", size: 7, ital: true,
          text: "ADNB.1/2: formal/LeapB/AnalogDigitalNormBridge_Properties.thy (Isabelle/HOL, no sorrys)." },
      ],
    },
  ],
};
