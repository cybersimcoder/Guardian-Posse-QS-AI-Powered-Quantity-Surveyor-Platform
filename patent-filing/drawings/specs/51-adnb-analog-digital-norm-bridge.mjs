/**
 * Drawing spec — Patent 51: Analog-Digital Norm Bridge (ADNB, PCM-XXVIII).
 * Figures match applications/51-adnb-analog-digital-norm-bridge.md (2 sheets).
 */
export default {
  slug: "51-adnb-analog-digital-norm-bridge",
  title:
    "COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR OPTIONALLY EXTENDING A DIGITAL NORM-BINDING CRTA CHAIN WITH A DETERMINISTIC BOUNDED ANALOG INTERPOLATION RUNG WITHOUT ALTERING EXISTING OUTPUT WHEN NO ANALOG COMPANION IS SUPPLIED",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-51",
  figures: [
    // FIG. 1 — ADNB architecture with and without analog companion
    {
      n: 1,
      nodes: [
        { id: "norm",  x: 50, y: 7,  w: 50, h: 11, shape: "rect", size: 7.5,
          text: "NORM BINDER (PCM-VI)\ndigital CRTA material builder" },
        { id: "anc",   x: 50, y: 28, w: 50, h: 11, shape: "diamond", size: 7.5,
          text: "Analog companion\nprovided?" },
        { id: "ac",    x: 22, y: 50, w: 40, h: 11, shape: "rect", size: 7.5,
          text: "ANALOG CODEC (PCM-VII)\nquantized interpolation coord" },
        { id: "ext",   x: 22, y: 70, w: 40, h: 11, shape: "rect", bold: true, size: 7.5,
          text: "EXTENDED CRTA MATERIAL\ndigital + analogRung field\n(bounded \u2208 [0, RUNG_MAX])" },
        { id: "std",   x: 78, y: 50, w: 40, h: 11, shape: "rect", bold: true, size: 7.5,
          text: "STANDARD CRTA MATERIAL\nbyte-identical to unmodified\nNormBinder output" },
      ],
      edges: [
        { from: "norm", to: "anc" },
        { from: "anc",  to: "ac",  label: "yes" },
        { from: "anc",  to: "std", label: "no" },
        { from: "ac",   to: "ext" },
      ],
    },
    // FIG. 2 — byte-identity proof and rung bound
    {
      n: 2,
      draw: [
        { op: "text", x: 5, y: 3, w: 90, align: "center", size: 9, bold: true,
          text: "ADNB byte-identity guarantee and analogRung bound" },
        { op: "rect", x: 6, y: 14, w: 40, h: 24, size: 7.5, bold: true,
          text: "ADNB.1 (byte identity)\nwhen no analog companion:\nADNB.build(digital, null)\n  = NormBinder.build(digital)\nbyte-for-byte identical.\nNo API change for callers\nnot supplying analog data." },
        { op: "rect", x: 54, y: 14, w: 40, h: 24, size: 7.5, bold: true,
          text: "ADNB.2 (rung bound)\nanalogRung = AnalogCodec\n  .quantize(interpCoord)\n  \u2208 [0, RUNG_MAX].\nDeterministic: same input\nalways produces same rung.\nBound enforced at encode." },
        { op: "text", x: 5, y: 48, w: 90, align: "center", size: 8, bold: true,
          text: "Non-invasive design pattern: ADNB wraps NormBinder without forking it." },
        { op: "text", x: 5, y: 57, w: 90, align: "center", size: 8, bold: true,
          text: "Callers unaware of ADNB receive standard output; callers that supply" },
        { op: "text", x: 5, y: 66, w: 90, align: "center", size: 8, bold: true,
          text: "an AnalogCodec companion receive the extended material with analogRung." },
        { op: "text", x: 5, y: 78, w: 90, align: "center", size: 8, bold: true,
          text: "analogRung is an ADDITIONAL dimension \u2014 it does not replace any" },
        { op: "text", x: 5, y: 87, w: 90, align: "center", size: 8, bold: true,
          text: "existing NormBinder CRTA material field." },
        { op: "text", x: 5, y: 96, w: 90, align: "center", size: 7, ital: true,
          text: "ADNB.1/2: formal/LeapB/AnalogDigitalNormBridge_Properties.thy (Isabelle/HOL, no sorrys)." },
      ],
    },
  ],
};
