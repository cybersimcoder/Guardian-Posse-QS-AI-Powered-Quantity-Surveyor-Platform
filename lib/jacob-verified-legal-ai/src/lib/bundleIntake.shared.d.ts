// Type declarations for the canonical, dependency-free file-intake detector
// (bundleIntake.shared.js). The runtime source is plain JavaScript so it can be
// inlined verbatim into the standalone offline verifiers; these declarations give
// the in-app TypeScript callers (src/lib/bundleVerify.ts) full types.

/** True when the payload is a multi-run audit pack (an object with a `runs` array). */
export function isAuditPack(payload: unknown): boolean;

/** True when the payload is a bare bundle dropped in without the `{ scheme, bundle }` wrapper. */
export function isBareBundle(payload: unknown): boolean;

/** Reason a single-bundle download is unfit to verify, or null when well-formed. */
export function singleEnvelopeContractError(payload: unknown): string | null;

/** Reason an audit-pack download is unfit to verify, or null when well-formed. */
export function packEnvelopeContractError(payload: unknown): string | null;
