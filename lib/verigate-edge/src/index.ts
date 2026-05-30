export {
  EdgeVerifier,
  verifyPayload,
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
} from "./checks.js";
export {
  DEFAULT_CONFIG,
  DEFAULT_CONFIDENCE,
  type VerifierConfig,
  type SchemaSpec,
  type CodebookSpec,
  type FieldSpec,
  type ConfidencePolicy,
  type ConsistencyRule,
  type FieldPredicate,
  type PredicateOp,
} from "./registry.js";
export {
  makeTrack,
  SCENARIOS,
  type ScenarioKind,
} from "./synthetic.js";
