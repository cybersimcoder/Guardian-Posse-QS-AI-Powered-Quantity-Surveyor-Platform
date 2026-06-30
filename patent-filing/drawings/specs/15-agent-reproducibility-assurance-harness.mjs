/**
 * Drawing spec — Patent 15: Record-Replay-Evaluate Agent Reproducibility Harness.
 * Figures match applications/15-agent-reproducibility-assurance-harness.md "Brief Description" (4 sheets).
 * Coordinates normalized 0..100. See drawings/README.md.
 */
export default {
  slug: "15-agent-reproducibility-assurance-harness",
  title:
    "COMPUTER-IMPLEMENTED RECORD-REPLAY-EVALUATE ASSURANCE HARNESS THAT CONVERTS A NONDETERMINISTIC AGENT RUN INTO AN AUDITABLE ARTIFACT BY MEASURING A REPLAY-BASED DETERMINISM SCORE AND APPLYING A NAMED-CRITERIA GATE WITH A TRI-STATE REPLAY-EVIDENCE CRITERION AND A FORCED-ZERO RULE FOR CLAIMED-BUT-UNREPLAYED DETERMINISM",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-15",
  figures: [
    // FIG. 1 — record -> replay -> evaluate pipeline
    {
      n: 1,
      nodes: [
        { id: "run", x: 50, y: 9, w: 72, h: 11, shape: "rect", bold: true, size: 8.5,
          text: "AGENT RUN (nondeterministic)\ninputs → output" },
        { id: "record", x: 50, y: 27, w: 84, h: 12, shape: "rect", size: 8,
          text: "RECORD — immutable run manifest\ninput_hash, model, provider, temperature, seed, commit id, content_hash" },
        { id: "registry", x: 84, y: 45, w: 30, h: 11, shape: "cylinder", size: 8,
          text: "EXECUTOR REGISTRY\nregister_executor(name, fn)" },
        { id: "replay", x: 38, y: 45, w: 54, h: 11, shape: "rect", size: 8.5,
          text: "REPLAY — re-run via registered\nexecutor on recorded inputs" },
        { id: "score", x: 50, y: 63, w: 66, h: 11, shape: "rect", size: 8.5,
          text: "DETERMINISM SCORE\nsimilarity(original, replayed) ∈ [0,1]" },
        { id: "eval", x: 50, y: 80, w: 72, h: 11, shape: "rect", size: 8.5,
          text: "EVALUATE — named criteria (pass/fail/N-A)\nhard required-criterion gate" },
        { id: "artifact", x: 50, y: 95, w: 50, h: 8, shape: "roundrect", bold: true, size: 8.5,
          text: "AUDITABLE ARTIFACT (gate verdict)" },
      ],
      edges: [
        { from: "run", to: "record" },
        { from: "record", to: "replay" },
        { from: "registry", to: "replay", dash: true },
        { from: "replay", to: "score" },
        { from: "score", to: "eval" },
        { from: "eval", to: "artifact" },
      ],
    },
    // FIG. 2 — manifest fields + canonicalization/SHA-256
    {
      n: 2,
      nodes: [
        { id: "man", x: 50, y: 14, w: 86, h: 16, shape: "rect", size: 8,
          text: "RUN MANIFEST\nagent · inputs · task type · provider · model · temperature · seed · params · self-reported confidence · latency budget · deterministic-claim flag" },
        { id: "canon", x: 50, y: 40, w: 76, h: 12, shape: "rect", size: 8.5,
          text: "CANONICALIZE\nsorted-key JSON, fixed separators (string-coerced fallback)" },
        { id: "sha", x: 50, y: 59, w: 40, h: 9, shape: "rect", bold: true, size: 9, text: "SHA-256" },
        { id: "ih", x: 28, y: 78, w: 40, h: 10, shape: "roundrect", size: 8.5,
          text: "input_hash\n(order-independent)" },
        { id: "ch", x: 72, y: 78, w: 40, h: 10, shape: "roundrect", size: 8.5,
          text: "content_hash\n(of output)" },
      ],
      edges: [
        { from: "man", to: "canon" },
        { from: "canon", to: "sha" },
        { from: "sha", to: "ih" },
        { from: "sha", to: "ch" },
      ],
    },
    // FIG. 3 — criteria suite + hard required gate
    {
      n: 3,
      nodes: [
        { id: "suite", x: 50, y: 16, w: 84, h: 16, shape: "rect", size: 8.5,
          text: "NAMED CRITERIA SUITE\neach criterion returns pass / fail / not-applicable\n(e.g. input-hash present, replay-evidence, determinism, latency-budget)" },
        { id: "gate", x: 50, y: 47, w: 56, h: 13, shape: "diamond", size: 8.5,
          text: "any REQUIRED\ncriterion = fail?" },
        { id: "fail", x: 26, y: 77, w: 36, h: 10, shape: "roundrect", bold: true, size: 8.5, text: "GATE FAIL" },
        { id: "pass", x: 74, y: 77, w: 36, h: 10, shape: "roundrect", bold: true, size: 8.5, text: "GATE PASS" },
      ],
      edges: [
        { from: "suite", to: "gate" },
        { from: "gate", to: "fail", label: "yes" },
        { from: "gate", to: "pass", dash: true, label: "no" },
      ],
    },
    // FIG. 4 — asymmetric semantics
    {
      n: 4,
      nodes: [
        { id: "re", x: 28, y: 10, w: 48, h: 10, shape: "rect", bold: true, size: 8.5,
          text: "REPLAY-EVIDENCE\ncriterion" },
        { id: "rd", x: 28, y: 28, w: 44, h: 10, shape: "diamond", size: 8, text: "executor\nregistered?" },
        { id: "na", x: 28, y: 48, w: 40, h: 10, shape: "roundrect", size: 8, text: "NOT-APPLICABLE\n(replay impossible)" },
        { id: "rd2", x: 28, y: 66, w: 44, h: 10, shape: "diamond", size: 8, text: "replay\nperformed?" },
        { id: "ref", x: 10, y: 86, w: 30, h: 9, shape: "roundrect", bold: true, size: 8, text: "FAIL\n(exists, not run)" },
        { id: "passr", x: 46, y: 86, w: 28, h: 9, shape: "roundrect", size: 8, text: "score / pass" },
        { id: "det", x: 76, y: 10, w: 40, h: 10, shape: "rect", bold: true, size: 8.5,
          text: "DETERMINISM\ncriterion" },
        { id: "dd", x: 76, y: 32, w: 44, h: 12, shape: "diamond", size: 8,
          text: "claims determinism\nbut never replayed?" },
        { id: "z", x: 76, y: 58, w: 42, h: 11, shape: "roundrect", bold: true, size: 8,
          text: "score forced → 0\n⇒ FAIL" },
        { id: "norm", x: 76, y: 80, w: 42, h: 10, shape: "roundrect", size: 8,
          text: "score = similarity\n(normal path)" },
      ],
      edges: [
        { from: "re", to: "rd" },
        { from: "rd", to: "na", dash: true, label: "no" },
        { from: "rd", to: "rd2", label: "yes" },
        { from: "rd2", to: "ref", dash: true, label: "no" },
        { from: "rd2", to: "passr", label: "yes" },
        { from: "det", to: "dd" },
        { from: "dd", to: "z", label: "yes" },
        { from: "dd", to: "norm", dash: true, label: "no" },
      ],
    },
  ],
};
