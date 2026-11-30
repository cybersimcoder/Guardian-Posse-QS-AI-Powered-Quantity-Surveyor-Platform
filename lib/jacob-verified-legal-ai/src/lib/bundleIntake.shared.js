// bundleIntake.shared.js — CANONICAL file-intake detector (single source of truth).
//
// Decides what KIND of file an auditor dropped into any of the three offline
// verifiers — a multi-run AUDIT PACK, a BARE bundle, or a wrapped SINGLE-bundle
// export envelope — plus the contract gates that refuse a structurally broken
// single bundle or audit pack BEFORE verification runs.
//
// ⚠ This is the ONE place these rules are authored. The standalone browser page
// (public/verify-bundle.html) and the zero-dependency CLI (scripts/verify-bundle.mjs)
// must stay self-contained single files an auditor can run fully offline, so they
// cannot `import` this module at runtime. Instead the codegen step
// (api-server/scripts/gen-verifier-intake.ts, run from gen:verifier-assets) INLINES
// the block between the CANONICAL markers below — verbatim — into both files. The
// in-app shared lib (src/lib/bundleVerify.ts) is bundled, so it imports this module
// directly. legalVerifyOfflineVerifierIntake.drift.test.ts fails loudly if either
// inlined copy drifts from this source.
//
// Edit ONLY here, then re-run:
//   pnpm --filter @workspace/api-server run gen:verifier-assets
//
// The block uses plain JavaScript with NO imports and NO type syntax so it can be
// inlined verbatim into the .html <script> and the .mjs without any transformation.

// ── BEGIN CANONICAL FILE-INTAKE DETECTOR ──
// A payload is a multi-run AUDIT PACK when it is an object carrying an array of
// `runs`. A pack routes to the pack contract gate; anything else is treated as a
// single bundle (bare or wrapped) or simply not a recognizable export.
function isAuditPack(payload) {
  return (
    !!payload &&
    typeof payload === "object" &&
    !Array.isArray(payload) &&
    Array.isArray(payload.runs)
  );
}

// A payload is a BARE bundle (`{ root, leaves, leafPrefix, nodePrefix, … }`)
// dropped in WITHOUT the `{ scheme, bundle }` export wrapper — exactly the shape
// verify() accepts through its `payload.bundle ?? payload` fallback. It is an
// object that is neither a multi-run pack (no `runs`) nor a wrapped single-bundle
// envelope (no `bundle`), yet carries its own root and a non-empty `leaves`
// array. Recognizing it lets every verifier accept the SAME bare files instead of
// misrouting them into a contract gate that requires a top-level `bundle` and
// refusing a file that verify() would happily accept.
function isBareBundle(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return false;
  if (Array.isArray(payload.runs)) return false;
  if (payload.bundle && typeof payload.bundle === "object" && !Array.isArray(payload.bundle)) return false;
  return !!payload.root && Array.isArray(payload.leaves) && payload.leaves.length > 0;
}

// Contract gate for a SINGLE-bundle download (`{ scheme, bundle, … }`), applied
// BEFORE verify() runs so a structurally broken file is refused rather than
// leaning on a hardcoded chainPrefix/genesis fallback and quietly passing for the
// wrong reason. Returns a clear reason string when the envelope is unfit to
// verify, or null when it is well-formed.
function singleEnvelopeContractError(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return "Not a recognizable single-bundle download: expected a JSON object envelope ({ scheme, bundle, … }).";
  }
  if (!payload.bundle || typeof payload.bundle !== "object" || Array.isArray(payload.bundle)) {
    return "Not a recognizable single-bundle download: missing the `bundle` object.";
  }
  const scheme = payload.scheme;
  if (!scheme || typeof scheme !== "object" || Array.isArray(scheme)) {
    return (
      "Refusing to verify: this download is missing its commitment `scheme` block. " +
      "Without it the chain prefix and genesis sentinel can only be guessed from hardcoded " +
      "defaults, which would mask scheme drift. Re-download the bundle."
    );
  }
  if (typeof scheme.chainPrefix !== "string" || typeof scheme.genesis !== "string") {
    return (
      "Refusing to verify: this download's `scheme` block is incomplete (missing chainPrefix " +
      "and/or genesis). Re-download the bundle."
    );
  }
  return null;
}

// Contract gate for a multi-run AUDIT PACK download (`{ scheme, runs: [...] }`),
// applied BEFORE verifyAuditPack() runs. A damaged pack — a non-object payload, a
// missing/non-array `runs` list, an EMPTY `runs` list (which would otherwise
// verify VACUOUSLY: "every run verified" over zero runs proves nothing), a
// missing/incomplete commitment `scheme`, or a non-object `runs[i]` entry — is
// rejected here so a structurally broken pack can never lean on a hardcoded scheme
// fallback, an empty-set pass, or verifyAuditPack's per-run try/catch (which would
// surface a confusing "Not a recognizable compliance bundle") and succeed or fail
// for the wrong reason. Returns a clear reason string when the pack is unfit to
// verify, or null when it is well-formed.
function packEnvelopeContractError(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return "Not a recognizable audit-pack download: expected a JSON object envelope ({ scheme, runs: […] }).";
  }
  if (!Array.isArray(payload.runs)) {
    return "Not a recognizable audit-pack download: missing the `runs` array.";
  }
  if (payload.runs.length === 0) {
    return (
      "Refusing to verify: this audit pack contains no runs. An empty pack would " +
      'vacuously "pass" (every run verified, over zero runs), which proves nothing. ' +
      "Re-download the pack."
    );
  }
  const scheme = payload.scheme;
  if (!scheme || typeof scheme !== "object" || Array.isArray(scheme)) {
    return (
      "Refusing to verify: this audit pack is missing its commitment `scheme` block. " +
      "Without it the chain prefix and genesis sentinel can only be guessed from hardcoded " +
      "defaults, which would mask scheme drift. Re-download the pack."
    );
  }
  if (typeof scheme.chainPrefix !== "string" || typeof scheme.genesis !== "string") {
    return (
      "Refusing to verify: this audit pack's `scheme` block is incomplete (missing chainPrefix " +
      "and/or genesis). Re-download the pack."
    );
  }
  // Each run must be a real object. Otherwise a bare value (e.g. `42`) would slip
  // past this gate and hit verifyAuditPack's `r.bundle ?? r` → verify() throws →
  // caught per-run as a confusing "Not a recognizable compliance bundle". Name the
  // real defect here instead, with a clean exit, matching the single-bundle gate.
  for (let i = 0; i < payload.runs.length; i++) {
    const r = payload.runs[i];
    if (!r || typeof r !== "object" || Array.isArray(r)) {
      return `Not a recognizable audit pack: run entry at index ${i} is not an object.`;
    }
  }
  return null;
}
// ── END CANONICAL FILE-INTAKE DETECTOR ──

export { isAuditPack, isBareBundle, singleEnvelopeContractError, packEnvelopeContractError };
