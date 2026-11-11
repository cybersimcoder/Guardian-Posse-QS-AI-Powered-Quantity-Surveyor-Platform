/**
 * v2 source manifest. Coverage references are not execution results.
 * Prior chat drafts/results are not rewritten or relabeled.
 */
export const localAcceptanceManifest = {
  schema: "gp.pcm.local-account-acceptance.fixture-manifest",
  schemaVersion: "2.0.0",
  manifestId: "lac-fixtures-2.0.0",
  authorityContract: "gp.pcm.local-account-authority.v1",
  publicSchema: "urn:guardianposse:pcm:local-account-rejection:1.0.0",
  diagnosticSchema: "urn:guardianposse:pcm:local-account-diagnostic:2.0.0",
  classification: "SYNTHETIC_IN_MEMORY_NOT_PRODUCTION_EVIDENCE",
  activation: "DEFAULT_OFF",
  initialResult: "NOT_RUN",
  parsing: { maxBytes: 16384, maxDepth: 24, duplicateKeys: "REJECT_DECODED_NAMES" },
  deniedCapabilities: ["network", "listener", "database", "process", "proof", "device", "service", "deployment"],
  variants: [
    { id: "SC-P-01", subject: "public", assertion: "valid-baseline" },
    { id: "SC-P-02", subject: "public", expand: "error-code-enum-order", assertion: "valid-enum" },
    { id: "SC-P-03", subject: "diagnostic", assertion: "tuple-placement-regression" },
    { id: "SC-P-04", subject: "diagnostic", expand: "decision-branch-order", assertion: "valid-branch" },
    { id: "SC-P-05", subject: "diagnostic", expand: "branch-reason-enum-order", assertion: "valid-reason" },
    { id: "SC-N", subject: "both", expand: "named-test-mutations", assertion: "intended-rejection" },
    { id: "SC-J", subject: "parser", expand: "named-raw-byte-fixtures", assertion: "strict-parse" },
    { id: "SC-X", subject: "cross-record", expand: "named-consistency-fixtures", assertion: "consistency-not-authenticity" },
  ],
  coverage: {
    implementedSubset: ["localAccountAuthority.test.ts", "localAcceptanceSchemas.test.ts",
      "../routes/local-account-acceptance.test.ts", "../browserAcceptance.test.ts"],
    exhaustiveLacVariantCoverage: false,
    unrun: ["real-browser-sign-in", "real-canonical-database", "prepared-listen-shutdown",
      "native-direct-entry-denial", "isabelle-evaluation", "generated-codebook-crta"],
    qualificationBlocked: ["atomic-cross-store-revocation", "durable-session-revocation",
      "uncertain-approval-or-admission-commit-recovery"],
  },
} as const;
