export {
  EdgeVerifier,
  verifyPayload,
  computeVts,
  type VerifyResult,
  type EdgeTiming,
} from "./verifier.js";
export {
  runChecks,
  checkCodebook,
  checkSchema,
  checkRanges,
  checkDrift,
  checkCorruption,
  checkConsistency,
  checkCodewordRoundtrip,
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
  type ScenarioKind,
} from "./synthetic.js";
