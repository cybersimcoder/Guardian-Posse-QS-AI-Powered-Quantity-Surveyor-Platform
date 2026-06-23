#!/usr/bin/env node
// ─── Offline Verifiable Compliance Bundle verifier (CLI) ──────────────────────
//
// Re-verifies a downloaded compliance bundle entirely offline: recomputes every
// leaf, node and chain hash and confirms inclusion against the published Merkle
// root. ZERO dependencies (Node's built-in crypto only), NO network calls.
//
//   node scripts/verify-bundle.mjs <bundle.json>
//
// Exit code 0 = verified, 1 = verification failed, 2 = usage/parse error.
// The commitment scheme (leaf/node/chain prefixes + genesis sentinel) is read
// from the bundle file itself, so this verifier can never drift from how the
// bundle was built.
//
// It accepts EITHER a single compliance bundle OR a multi-run "audit pack"
// (format "verified-legal-ai/compliance-audit-pack"): an ordered list of every
// run's bundle. For a pack it verifies each run's bundle AND chain-walks the
// sequence — confirming run[i].prevRoot === run[i-1].root so no run was inserted,
// deleted, or reordered within the exported window.

import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";

const sha256hex = (s) => createHash("sha256").update(s, "utf8").digest("hex");
const leafHashOf = (p, label, value) => sha256hex(`${p}${label}\u0000${value}`);
const nodeHashOf = (p, l, r) => sha256hex(`${p}${l}${r}`);
const chainHeadOf = (p, genesis, prevRoot, root) => sha256hex(`${p}${prevRoot ?? genesis}\u0000${root}`);

function merkleRootOf(nodePrefix, leafHashes) {
  if (leafHashes.length === 0) return sha256hex(`${nodePrefix}EMPTY`);
  let cur = leafHashes;
  while (cur.length > 1) {
    const next = [];
    for (let i = 0; i < cur.length; i += 2) {
      if (i + 1 < cur.length) next.push(nodeHashOf(nodePrefix, cur[i], cur[i + 1]));
      else next.push(cur[i]);
    }
    cur = next;
  }
  return cur[0];
}

function verifyDisclosure(bundle, d) {
  const recomputed = leafHashOf(bundle.leafPrefix, d.label, d.value);
  if (recomputed !== d.leafHash) return false;
  let acc = recomputed;
  for (const step of d.proof) {
    acc = step.position === "left"
      ? nodeHashOf(bundle.nodePrefix, step.hash, acc)
      : nodeHashOf(bundle.nodePrefix, acc, step.hash);
  }
  return acc === bundle.root;
}

function verify(payload) {
  const bundle = payload.bundle ?? payload;
  const scheme = payload.scheme ?? {};
  if (!bundle || !bundle.root || !Array.isArray(bundle.leaves) || bundle.leaves.length === 0) {
    throw new Error("Not a recognizable compliance bundle (missing root, or no leaves).");
  }
  const chainPrefix = scheme.chainPrefix ?? "VCB-CHAIN-v1\u0000";
  const genesis = scheme.genesis ?? "GENESIS";
  const checks = [];

  const recomputed = bundle.leaves.map((l) => leafHashOf(bundle.leafPrefix, l.label, l.value));
  const leafBad = bundle.leaves.filter((l, i) => recomputed[i] !== l.leafHash);
  checks.push({
    label: "Leaf hashes recompute",
    ok: leafBad.length === 0,
    detail: leafBad.length === 0
      ? `all ${bundle.leaves.length} leaf hashes match (label, value)`
      : `mismatch on: ${leafBad.map((l) => l.label).join(", ")}`,
  });

  const rebuilt = merkleRootOf(bundle.nodePrefix, bundle.leaves.map((l) => l.leafHash));
  checks.push({
    label: "Merkle root rebuilds",
    ok: rebuilt === bundle.root,
    detail: rebuilt === bundle.root ? "rebuilt root equals published root" : `rebuilt ${rebuilt.slice(0, 16)}… ≠ published ${bundle.root.slice(0, 16)}…`,
  });

  const proofs = bundle.disclosure ?? [];
  const proofBad = proofs.filter((d) => !verifyDisclosure(bundle, d));
  checks.push({
    label: "Disclosure proofs fold to root",
    ok: proofBad.length === 0,
    detail: proofs.length === 0
      ? "no selective-disclosure proofs"
      : proofBad.length === 0
        ? `all ${proofs.length} disclosed leaves fold to the root`
        : `failed: ${proofBad.map((d) => d.label).join(", ")}`,
  });

  const rederived = chainHeadOf(chainPrefix, genesis, bundle.prevRoot ?? null, bundle.root);
  checks.push({
    label: "Chained head re-derives",
    ok: rederived === bundle.chainedHead,
    detail: rederived === bundle.chainedHead
      ? (bundle.prevRoot ? "binds this root to the previous run's root" : "binds this genesis root")
      : "does not re-derive from prevRoot + root",
  });

  return { ok: checks.every((c) => c.ok), checks, bundle };
}

// A payload is a multi-run audit pack when it carries an array of runs (each with
// its own bundle), as opposed to a single bundle.
function isAuditPack(payload) {
  return !!payload && Array.isArray(payload.runs);
}

// A payload is a BARE bundle (`{ root, leaves, leafPrefix, nodePrefix, … }`)
// dropped in WITHOUT the `{ scheme, bundle }` export wrapper — exactly the shape
// verify() accepts through its `payload.bundle ?? payload` fallback. It is an
// object that is neither a multi-run pack (no `runs`) nor a wrapped single-bundle
// envelope (no `bundle`), yet carries its own root and a non-empty `leaves`
// array. Recognizing it lets this CLI accept the SAME bare files the in-app panel
// does, instead of routing them into singleEnvelopeContractError (which requires
// a top-level `bundle`) and refusing a file that verify() would happily accept.
// Mirrors the in-app isBareBundle (src/lib/bundleVerify.ts) and the browser's
// (public/verify-bundle.html).
function isBareBundle(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return false;
  if (Array.isArray(payload.runs)) return false;
  if (payload.bundle && typeof payload.bundle === "object" && !Array.isArray(payload.bundle)) return false;
  return !!payload.root && Array.isArray(payload.leaves) && payload.leaves.length > 0;
}

/**
 * Verify a multi-run audit pack: every run's bundle re-verifies on its own, AND
 * the run sequence chain-walks contiguously (run[i].prevRoot === run[i-1].root,
 * and the genesis run has a null prevRoot). Contiguity failures are surfaced
 * per-step rather than hidden, so a fork or gap is visible.
 */
function verifyAuditPack(payload) {
  const scheme = payload.scheme ?? {};
  const runs = payload.runs ?? [];
  const runReports = runs.map((r) => {
    const bundle = r.bundle ?? r;
    let report;
    try {
      report = verify({ bundle, scheme });
    } catch (e) {
      report = { ok: false, checks: [{ label: "Bundle parses", ok: false, detail: e instanceof Error ? e.message : String(e) }], bundle: bundle ?? {} };
    }
    return { runId: r.runId ?? null, source: r.source ?? null, ...report };
  });

  // Chain-walk: each run links to the immediately preceding run's root.
  const linkChecks = [];
  for (let i = 0; i < runs.length; i++) {
    const cur = runReports[i].bundle ?? {};
    if (i === 0) {
      const ok = (cur.prevRoot ?? null) === null;
      linkChecks.push({
        index: i,
        ok,
        detail: ok ? "genesis run has no previous root" : "first run is not a genesis run (prevRoot is set)",
      });
    } else {
      const prev = runReports[i - 1].bundle ?? {};
      const ok = (cur.prevRoot ?? null) === prev.root;
      linkChecks.push({
        index: i,
        ok,
        detail: ok ? "prevRoot matches the previous run's root" : "prevRoot does not match the previous run's root — sequence is not contiguous",
      });
    }
  }

  const allBundlesOk = runReports.every((r) => r.ok);
  const contiguous = linkChecks.every((c) => c.ok);
  return { ok: allBundlesOk && contiguous, runReports, linkChecks, contiguous, allBundlesOk };
}

function printSingle(report) {
  const { ok, checks, bundle } = report;
  console.log(`\nVerified Legal AI — offline compliance bundle check`);
  console.log(`root         ${bundle.root}`);
  console.log(`prevRoot     ${bundle.prevRoot ?? "— (genesis run)"}`);
  console.log(`chainedHead  ${bundle.chainedHead}`);
  console.log(`leaves       ${bundle.leaves.length}\n`);
  for (const c of checks) {
    console.log(`  ${c.ok ? "✓" : "✗"} ${c.label} — ${c.detail}`);
  }
  console.log("");
  console.log(ok ? "✓ Bundle verified offline (no server calls)." : "✗ Verification FAILED.");
  return ok;
}

function printPack(report) {
  const { ok, runReports, linkChecks, contiguous } = report;
  console.log(`\nVerified Legal AI — offline AUDIT PACK check`);
  console.log(`runs         ${runReports.length}\n`);
  runReports.forEach((r, i) => {
    const tag = r.runId ? r.runId.slice(0, 8) : `run ${i}`;
    console.log(`  ${r.ok ? "✓" : "✗"} [${tag}] ${r.source ?? ""} root ${String(r.bundle?.root ?? "").slice(0, 16)}…`);
    for (const c of r.checks) {
      if (!c.ok) console.log(`        ✗ ${c.label} — ${c.detail}`);
    }
  });
  console.log("");
  console.log(`  Chain walk (${contiguous ? "contiguous" : "NOT contiguous"}):`);
  for (const c of linkChecks) {
    console.log(`    ${c.ok ? "✓" : "✗"} run ${c.index} — ${c.detail}`);
  }
  console.log("");
  console.log(
    ok
      ? "✓ Audit pack verified offline: every run's bundle verified and the sequence is contiguous (no server calls)."
      : "✗ Audit pack verification FAILED.",
  );
  return ok;
}

// Contract gate for a SINGLE-bundle download (`{ scheme, bundle, … }`). A damaged
// download — a non-object payload, a missing `bundle`, or (critically) a missing
// or incomplete commitment `scheme` — is rejected here BEFORE verify() runs, so a
// structurally broken file can never lean on verify()'s hardcoded chainPrefix/
// genesis fallback and quietly pass for the wrong reason. Returns a clear reason
// string when the envelope is unfit to verify, or null when it is well-formed.
// (verify()'s fallback is intentionally retained: it keeps direct callers and the
// audit-pack path working, and is the same string the static verifiers pin to.)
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

// Contract gate for a multi-run AUDIT PACK download (`{ scheme, runs: [...] }`).
// A damaged pack — a non-object payload, a missing/non-array `runs` list, an
// EMPTY `runs` list (which would otherwise verify VACUOUSLY: "every run verified"
// over zero runs proves nothing), a missing/incomplete commitment `scheme`, or a
// non-object `runs[i]` entry — is rejected here BEFORE verifyAuditPack() runs, so
// a structurally broken pack can never lean on the hardcoded scheme fallback, an
// empty-set pass, or verifyAuditPack's per-run try/catch (which would surface a
// confusing "Not a recognizable compliance bundle") and succeed or fail for the
// wrong reason. Returns a clear reason string when the pack is unfit to verify, or
// null when it is well-formed. Mirrors singleEnvelopeContractError for the
// single-bundle shape, and is the same string the static browser verifier pins to.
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

function main() {
  const path = process.argv[2];
  if (!path) {
    console.error("Usage: node scripts/verify-bundle.mjs <bundle-or-audit-pack.json>");
    process.exit(2);
  }
  let payload;
  try {
    payload = JSON.parse(readFileSync(path, "utf8"));
  } catch (e) {
    console.error(`Could not read/parse ${path}: ${e instanceof Error ? e.message : e}`);
    process.exit(2);
  }

  // A multi-run audit pack carries its own scheme/contiguity handling. For a
  // single-bundle download, enforce the envelope contract first so a damaged
  // file is rejected (exit 2) rather than silently relying on fallbacks. The
  // audit-pack path gets its OWN contract gate so a non-array/empty `runs`, a
  // non-object run entry, or a missing/incomplete `scheme` is refused before
  // verifyAuditPack() can pass vacuously — identically to how the single-bundle
  // gate works.
  if (isAuditPack(payload)) {
    const packError = packEnvelopeContractError(payload);
    if (packError) {
      console.error(packError);
      process.exit(2);
    }
  } else if (isBareBundle(payload)) {
    // A bare bundle (no { scheme, bundle } wrapper) is accepted exactly as the
    // in-app panel accepts it: verify() applies the published chain-scheme
    // defaults (the bundle's own leaf/node prefixes travel inside it). Short-
    // circuit BEFORE the single-envelope contract gate (which requires a top-level
    // `bundle`) rather than refusing a file that verify() would happily accept.
  } else {
    const contractError = singleEnvelopeContractError(payload);
    if (contractError) {
      console.error(contractError);
      process.exit(2);
    }
  }

  let ok;
  try {
    ok = isAuditPack(payload) ? printPack(verifyAuditPack(payload)) : printSingle(verify(payload));
  } catch (e) {
    console.error(e instanceof Error ? e.message : String(e));
    process.exit(2);
  }
  process.exit(ok ? 0 : 1);
}

// Exported for the cross-artifact drift test (keeps this verifier in lock-step
// with the server's bundle builder). Only run the CLI when invoked directly.
export { verify, verifyAuditPack, isAuditPack, isBareBundle, singleEnvelopeContractError, packEnvelopeContractError, sha256hex, leafHashOf, nodeHashOf, chainHeadOf, merkleRootOf };

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main();
}
