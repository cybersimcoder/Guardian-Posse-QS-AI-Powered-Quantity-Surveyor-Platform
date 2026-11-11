export {
  EdgeVerifier,
  verifyPayload,
  computeVts,
  type VerifyResult,
  type EdgeTiming,
} from "./verifier.js";
// Node-only Path C signature verification is exposed via /server, not this browser entry.
export {
  runChecks,
  checkCodebook,
  checkSchema,
  checkRanges,
  checkDrift,
  checkCorruption,
  checkConsistency,
  checkCodewordRoundtrip,
  checkCodecSovereignty,
  checkImageAnchor,
  checkVideoFrameAnchor,
} from "./checks.js";
export {
  DEFAULT_CONFIG,
  DEFAULT_VTS,
  DEMO_CODEWORD_KEY_ID,
  DEMO_CODEWORD_KEY,
  type VerifierConfig,
  type SchemaSpec,
  type CodebookSpec,
  type FieldSpec,
  type VtsPolicy,
  type ConsistencyRule,
  type FieldPredicate,
  type PredicateOp,
} from "./registry.js";
export {
  makeTrack,
  SCENARIOS,
  makeImageAnchor,
  IMAGE_SCENARIOS,
  makeVideoFrame,
  VIDEO_SCENARIOS,
  type ScenarioKind,
  type ImageScenarioKind,
  type VideoScenarioKind,
} from "./synthetic.js";
