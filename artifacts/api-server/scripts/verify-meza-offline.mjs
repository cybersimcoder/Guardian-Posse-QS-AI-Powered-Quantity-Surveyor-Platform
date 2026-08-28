#!/usr/bin/env node

/**
 * GP-MEZA-26 through GP-MEZA-30 offline verifier.
 *
 * This file intentionally has no imports from the API server or proof runners.
 * It is a small dependency-free verifier for a versioned JSON fixture/export.
 * The evidence authTag is process-local in the current proving service and
 * cannot be authenticated after export; the verifier reports that boundary
 * explicitly instead of treating a format check as cryptographic verification.
 */

import { createHash } from "node:crypto";
import { readFileSync, realpathSync, statSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const HEX_DIGEST = /^[a-f0-9]{64}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const GENESIS = "0".repeat(64);
const MAX_FILING_BYTES = 16 * 1024 * 1024;

function canonicalJson(value) {
  const normalise = (item) => {
    if (Array.isArray(item)) return item.map(normalise);
    if (item && typeof item === "object") {
      return Object.fromEntries(
        Object.entries(item)
          .sort(([left], [right]) => left.localeCompare(right))
          .map(([key, child]) => [key, normalise(child)]),
      );
    }
    return item;
  };
  return JSON.stringify(normalise(value));
}

function sha256(value) {
  return createHash("sha256")
    .update(typeof value === "string" ? value : canonicalJson(value))
    .digest("hex");
}

function isDigest(value) {
  return typeof value === "string" && HEX_DIGEST.test(value);
}

function clone(value) {
  return structuredClone(value);
}

function addCheck(checks, id, valid, detail) {
  checks.push({ id, valid: Boolean(valid), detail });
  return Boolean(valid);
}

function filingMetadata(filing) {
  if (!filing || typeof filing !== "object") return null;
  const { candidateBindingDigest: _ignored, ...metadata } = filing;
  return metadata;
}

function safeFilingPath(root, candidate) {
  if (typeof candidate !== "string" || candidate.length === 0 || isAbsolute(candidate)) {
    throw new Error("filing path must be a non-empty relative path");
  }
  const rootReal = realpathSync(root);
  const targetReal = realpathSync(resolve(rootReal, candidate));
  const rel = relative(rootReal, targetReal);
  if (rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
    throw new Error("filing path escapes the selected workspace root");
  }
  const stat = statSync(targetReal);
  if (!stat.isFile()) throw new Error("filing path is not a regular file");
  if (stat.size > MAX_FILING_BYTES) {
    throw new Error(`filing file exceeds the ${MAX_FILING_BYTES}-byte verification limit`);
  }
  return targetReal;
}

function verifyFiling(fixture, root, checks) {
  const filings = fixture?.filingInputs;
  const expectedDockets = ["GP-MEZA-26", "GP-MEZA-27", "GP-MEZA-28", "GP-MEZA-29", "GP-MEZA-30"];
  if (!filings || typeof filings !== "object") {
    addCheck(checks, "filings.present", false, "filingInputs is missing");
    return;
  }

  for (const docket of expectedDockets) {
    const filing = filings[docket];
    const metadata = filingMetadata(filing);
    const digestValue = docket === "GP-MEZA-30"
      ? sha256(metadata)
      : sha256({ docket, ...metadata });
    addCheck(
      checks,
      `filing.${docket}.candidate-binding`,
      Boolean(metadata) && digestValue === filing?.candidateBindingDigest,
      Boolean(metadata) && digestValue === filing?.candidateBindingDigest
        ? digestValue
        : "candidate binding digest mismatch",
    );

    const applicationPath = filing?.applicationSourcePath;
    const drawingPath = filing?.drawingSourcePath;
    let applicationActual = null;
    let drawingActual = null;
    try {
      if (typeof applicationPath === "string") {
        applicationActual = createHash("sha256")
          .update(readFileSync(safeFilingPath(root, applicationPath)))
          .digest("hex");
      }
      if (typeof drawingPath === "string") {
        drawingActual = createHash("sha256")
          .update(readFileSync(safeFilingPath(root, drawingPath)))
          .digest("hex");
      }
    } catch (error) {
      addCheck(
        checks,
        `filing.${docket}.bytes-readable`,
        false,
        `unable to read immutable filing bytes: ${error instanceof Error ? error.message : String(error)}`,
      );
      continue;
    }
    addCheck(
      checks,
      `filing.${docket}.application-bytes`,
      applicationActual === filing?.applicationSha256,
      applicationActual === filing?.applicationSha256
        ? "immutable application bytes match"
        : "immutable application bytes do not match",
    );
    addCheck(
      checks,
      `filing.${docket}.drawing-bytes`,
      drawingActual === filing?.drawingSha256,
      drawingActual === filing?.drawingSha256
        ? "immutable drawing bytes match"
        : "immutable drawing bytes do not match",
    );
  }
}

function verifyEvent(event, docket, expectedPredecessor, expectedSequence, checks, label) {
  if (!event || typeof event !== "object") {
    addCheck(checks, `${label}.shape`, false, "event is missing");
    return { valid: false, eventHash: null };
  }
  const { eventHash, authTag, ...base } = event;
  const recomputed = sha256(base);
  const artifactDigestsValid =
    event.artifactDigests &&
    typeof event.artifactDigests === "object" &&
    Object.values(event.artifactDigests).every(isDigest);
  const valid =
    event.docket === docket &&
    event.sequence === expectedSequence &&
    event.predecessorHash === expectedPredecessor &&
    Number.isSafeInteger(event.timestampMs) &&
    isDigest(event.inputDigest) &&
    artifactDigestsValid &&
    Array.isArray(event.references) &&
    isDigest(eventHash) &&
    recomputed === eventHash &&
    isDigest(authTag);
  addCheck(
    checks,
    `${label}.commitment`,
    valid,
    valid
      ? "event hash, docket, sequence, predecessor, and auth-tag shape are valid"
      : "event hash, docket, sequence, predecessor, or auth-tag shape mismatch",
  );
  if (isDigest(authTag)) {
    addCheck(
      checks,
      `${label}.auth-tag-portability`,
      true,
      "not authenticated offline: authTag is bound to the proving process key",
    );
  }
  return { valid, eventHash: isDigest(eventHash) ? eventHash : null };
}

function verifyBundle(bundle, anchor, checks, label) {
  if (!bundle || typeof bundle !== "object") {
    addCheck(checks, `${label}.shape`, false, "bundle is missing");
    return { valid: false, headHash: null };
  }
  const events = Array.isArray(bundle.events) ? bundle.events : [];
  const metadataValid =
    (bundle.schema === "gp-meza-26-29-evidence/v1" || bundle.schema === "gp-meza-30-evidence/v1") &&
    typeof bundle.docket === "string" &&
    bundle.bounded === true &&
    Number.isSafeInteger(bundle.retainedFromSequence) &&
    Number.isSafeInteger(bundle.totalEmitted) &&
    Number.isSafeInteger(bundle.expectedCount) &&
    bundle.expectedCount === events.length &&
    bundle.totalEmitted >= events.length &&
    isDigest(bundle.firstPredecessorHash) &&
    isDigest(bundle.headHash);
  addCheck(checks, `${label}.metadata`, metadataValid, metadataValid ? "bounded bundle metadata is valid" : "malformed bundle metadata");

  let predecessor = bundle.firstPredecessorHash;
  let previousSequence = bundle.retainedFromSequence - 1;
  let eventsValid = metadataValid;
  for (const [index, event] of events.entries()) {
    const result = verifyEvent(
      event,
      bundle.docket,
      predecessor,
      previousSequence + 1,
      checks,
      `${label}.event-${index + 1}`,
    );
    eventsValid = eventsValid && result.valid;
    if (result.eventHash) predecessor = result.eventHash;
    previousSequence += 1;
  }
  const headValid = predecessor === bundle.headHash;
  addCheck(checks, `${label}.head`, headValid, headValid ? bundle.headHash : "head hash mismatch");
  const retentionValid =
    bundle.retainedFromSequence === (events[0]?.sequence ?? bundle.totalEmitted + 1) &&
    bundle.totalEmitted === (events.at(-1)?.sequence ?? 0);
  addCheck(checks, `${label}.retention`, retentionValid, retentionValid ? "retention boundary is coherent" : "retention boundary mismatch");
  if (anchor) {
    const anchorValid = anchor.headHash === bundle.headHash && anchor.count === bundle.expectedCount;
    addCheck(checks, `${label}.anchor`, anchorValid, anchorValid ? "bundle anchor matches" : "bundle anchor mismatch");
  } else {
    addCheck(checks, `${label}.anchor`, false, "bundle anchor is missing");
  }
  return { valid: metadataValid && eventsValid && headValid && retentionValid, headHash: bundle.headHash };
}

function verifyStageReceipt(stage, docket, bundle, checks, label) {
  const receiptHash = stage?.receipt?.eventHash;
  const valid =
    stage?.receipt !== null &&
    isDigest(receiptHash) &&
    receiptHash === bundle?.headHash &&
    stage?.decision === "ACCEPTED";
  addCheck(
    checks,
    `${label}.receipt`,
    valid,
    valid ? "accepted stage receipt is the bundle head" : "stage receipt does not bind to an accepted bundle head",
  );
  if (stage?.receipt) {
    addCheck(
      checks,
      `${label}.receipt-docket`,
      stage.receipt.docket === docket,
      stage.receipt.docket === docket ? docket : `expected ${docket}`,
    );
  }
}

function verifyMeza2629(fixture, checks) {
  const section = fixture?.meza2629;
  const result = section?.result;
  const resultDigestValid = isDigest(section?.resultDigest) && sha256(result) === section.resultDigest;
  addCheck(checks, "meza2629.result-digest", resultDigestValid, resultDigestValid ? section.resultDigest : "result digest mismatch");
  const recordBody = result && typeof result === "object" ? clone(result) : null;
  const recordHash = recordBody && typeof recordBody === "object" ? recordBody.recordHash : null;
  if (recordBody && typeof recordBody === "object") delete recordBody.recordHash;
  const recordHashValid = isDigest(recordHash) && sha256(recordBody) === recordHash;
  addCheck(checks, "meza2629.record-hash", recordHashValid, recordHashValid ? recordHash : "record hash mismatch");

  const shapeValid =
    result?.schema === "gp-meza-26-29-proof/v1" &&
    result?.mode === "lossless" &&
    result?.exactFrameRecovery === true &&
    result?.invariants?.losslessRoundTrip === true &&
    result?.invariants?.lossyBoundary === false &&
    result?.pipeline?.rawFramesReturned === false &&
    result?.pipeline?.keysReturned === false;
  addCheck(checks, "meza2629.result-shape", shapeValid, shapeValid ? "lossless synthetic proof shape is valid" : "unexpected MEZA-26–29 result shape");

  const stages = result?.stages;
  const expectedStages = ["GP-MEZA-26", "GP-MEZA-27", "GP-MEZA-28", "GP-MEZA-29"];
  const stageShapeValid = expectedStages.every((docket) => stages?.[docket]?.decision === "ACCEPTED");
  addCheck(checks, "meza2629.stage-decisions", stageShapeValid, stageShapeValid ? "all four stages are accepted" : "one or more stages are not accepted");

  const expectedDetails = [
    ["GP-MEZA-26", (detail) =>
      detail?.exactFrameRecovery === true &&
      Array.isArray(detail.rejectedWindows) &&
      detail.rejectedWindows.length === 0 &&
      Array.isArray(detail.acceptedWindows) &&
      detail.acceptedWindows.length > 0],
    ["GP-MEZA-27", (detail) =>
      detail?.continuityRestored === true &&
      detail.reason === null &&
      Array.isArray(detail.gapIndexes) &&
      detail.gapIndexes.length > 0 &&
      detail.sourceFramesAvailable === detail.gapIndexes.length],
    ["GP-MEZA-28", (detail) =>
      detail?.complete === true &&
      Array.isArray(detail.deferredIndexes) &&
      detail.deferredIndexes.length === 0 &&
      Array.isArray(detail.degradedIndexes) &&
      detail.degradedIndexes.length === 0 &&
      detail.quality === "BYTE_EXACT"],
    ["GP-MEZA-29", (detail) =>
      Array.isArray(detail?.unresolvedPaths) &&
      detail.unresolvedPaths.length === 1 &&
      detail.unresolvedPaths[0] === "cybersecurity-posture-not-established-by-video-proof" &&
      detail.securityLink === null &&
      Array.isArray(detail.edges) &&
      detail.edges.length > 0 &&
      detail.edges.every((edge) => edge.status === "SUPPORTED")],
  ];
  for (const [docket, predicate] of expectedDetails) {
    addCheck(checks, `meza2629.${docket}.technical-state`, predicate(stages?.[docket]?.detail), predicate(stages?.[docket]?.detail) ? "technical detail is internally complete" : "technical detail is incomplete or malformed");
  }

  const bundles = Array.isArray(section?.bundles) ? section.bundles : [];
  const anchors = Array.isArray(section?.anchors) ? section.anchors : [];
  for (const docket of expectedStages) {
    const index = bundles.findIndex((bundle) => bundle?.docket === docket);
    const bundle = bundles[index];
    const anchor = anchors.find((item) => item?.docket === docket);
    verifyBundle(bundle, anchor, checks, `meza2629.${docket}.bundle`);
    verifyStageReceipt(stages?.[docket], docket, bundle, checks, `meza2629.${docket}`);
  }
  const upstreamDocketValid = section?.sourceScope === "synthetic-linac" && UUID.test(section?.runId ?? "");
  addCheck(checks, "meza2629.upstream-identity", upstreamDocketValid, upstreamDocketValid ? section.runId : "invalid synthetic upstream identity");
  return { result, resultDigest: section?.resultDigest, runId: section?.runId, stages };
}

function edgeId(edge) {
  return `${edge.from}→${edge.to}`;
}

function verifyMeza30(fixture, upstream, checks) {
  const section = fixture?.meza30;
  const result = section?.result;
  const resultDigestValid = isDigest(section?.resultDigest) && sha256(result) === section.resultDigest;
  addCheck(checks, "meza30.result-digest", resultDigestValid, resultDigestValid ? section.resultDigest : "result digest mismatch");
  const identityValid = UUID.test(section?.runId ?? "") && section?.sourceScope === "synthetic-linac";
  addCheck(checks, "meza30.identity", identityValid, identityValid ? section.runId : "invalid synthetic MEZA-30 identity");

  const upstreamValid =
    result?.detail?.upstreamRunId === upstream.runId &&
    result?.detail?.upstreamResultDigest === upstream.resultDigest &&
    result?.detail?.sourceScope === "synthetic-linac";
  addCheck(checks, "meza30.upstream-binding", upstreamValid, upstreamValid ? "MEZA-30 binds the retained MEZA-29 result" : "MEZA-30 upstream binding mismatch");

  const upstreamNodes = upstream.stages?.["GP-MEZA-29"]?.detail?.nodes;
  const upstreamEdges = upstream.stages?.["GP-MEZA-29"]?.detail?.edges;
  const graphShapeValid = Array.isArray(upstreamNodes) && Array.isArray(upstreamEdges);
  addCheck(checks, "meza30.graph-shape", graphShapeValid, graphShapeValid ? "upstream graph arrays are present" : "upstream graph nodes or edges are malformed");
  const nodes = graphShapeValid
    ? [...upstreamNodes].sort((a, b) => String(a?.id).localeCompare(String(b?.id)))
    : [];
  const edges = graphShapeValid
    ? [...upstreamEdges].sort((a, b) => edgeId(a).localeCompare(edgeId(b)))
    : [];
  const nodeTypes = new Set(["concept", "constraint", "mechanism", "outcome", "observation"]);
  const edgeTypes = new Set(["CONSTRAINS", "ENABLES", "PRODUCES", "OBSERVED_WITH"]);
  const graphEvidenceValid =
    graphShapeValid &&
    nodes.length > 0 &&
    new Set(nodes.map((node) => node?.id)).size === nodes.length &&
    nodes.every((node) =>
      typeof node?.id === "string" &&
      node.id.length > 0 &&
      nodeTypes.has(node.type) &&
      typeof node.label === "string" &&
      node.label.length > 0 &&
      isDigest(node.evidenceDigest)
    ) &&
    new Set(edges.map((edge) => edgeId(edge))).size === edges.length &&
    edges.length > 0 &&
    edges.every((edge) =>
      typeof edge?.from === "string" &&
      typeof edge?.to === "string" &&
      edgeTypes.has(edge.type) &&
      edge.status === "SUPPORTED" &&
      isDigest(edge.evidenceDigest) &&
      nodes.some((node) => node.id === edge.from) &&
      nodes.some((node) => node.id === edge.to)
    );
  addCheck(
    checks,
    "meza30.graph-evidence",
    graphEvidenceValid,
    graphEvidenceValid
      ? "graph nodes and supported edges carry valid SHA-256 evidence commitments"
      : "graph node, edge, or evidence commitment is invalid",
  );
  const graph = { nodes, edges };
  const graphDigestValid = result?.detail?.graphDigest === sha256(graph);
  addCheck(checks, "meza30.graph-digest", graphDigestValid, graphDigestValid ? result.detail.graphDigest : "graph digest mismatch");

  const paths = Array.isArray(result?.detail?.paths) ? result.detail.paths : [];
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const edgeById = new Map(edges.map((edge) => [edgeId(edge), edge]));
  const pathsValid = paths.length > 0 && paths.every((path) => {
    if (
      !Array.isArray(path.nodeIds) ||
      !Array.isArray(path.edgeIds) ||
      !Array.isArray(path.nodeEvidenceDigests) ||
      !Array.isArray(path.edgeEvidenceDigests) ||
      !Array.isArray(path.reasons) ||
      !Array.isArray(path.missingNodeIds) ||
      !Array.isArray(path.missingEdgeIds)
    ) {
      return false;
    }
    const reasons = [...path.reasons].sort((a, b) => String(a).localeCompare(String(b)));
    const resolvedNodes = path.nodeIds.map((id) => nodeById.get(id));
    const resolvedEdges = path.edgeIds.map((id) => edgeById.get(id));
    const graphSemanticsValid =
      path.nodeIds.length >= 3 &&
      path.edgeIds.length === path.nodeIds.length - 1 &&
      resolvedNodes.every(Boolean) &&
      resolvedEdges.every(Boolean) &&
      (resolvedNodes[0]?.type === "concept" || resolvedNodes[0]?.type === "observation") &&
      resolvedNodes.at(-1)?.type === "outcome" &&
      resolvedNodes.some((node) => node?.type === "mechanism") &&
      resolvedEdges.every((edge, index) =>
        edge?.from === path.nodeIds[index] &&
        edge?.to === path.nodeIds[index + 1] &&
        edge?.status === "SUPPORTED"
      ) &&
      path.nodeEvidenceDigests.length === path.nodeIds.length &&
      path.nodeEvidenceDigests.every((digest, index) =>
        isDigest(digest) && digest === resolvedNodes[index]?.evidenceDigest
      ) &&
      path.edgeEvidenceDigests.length === path.edgeIds.length &&
      path.edgeEvidenceDigests.every((digest, index) =>
        isDigest(digest) && digest === resolvedEdges[index]?.evidenceDigest
      );
    const expectedPathDigest = sha256({
      pathId: path.pathId,
      scope: path.scope,
      nodeIds: path.nodeIds,
      edgeIds: path.edgeIds,
      nodeEvidenceDigests: path.nodeEvidenceDigests,
      edgeEvidenceDigests: path.edgeEvidenceDigests,
      state: path.state,
      reasons,
      confidenceContext: path.confidenceContext,
      authoritativeScope: result.detail.sourceScope,
    });
    return (
      path.state === "PATH_COMPLETE" &&
      graphEvidenceValid &&
      graphSemanticsValid &&
      path.scope === result.detail.sourceScope &&
      reasons.length === 0 &&
      path.missingNodeIds.length === 0 &&
      path.missingEdgeIds.length === 0 &&
      path.pathDigest === expectedPathDigest
    );
  });
  addCheck(checks, "meza30.path-digests", pathsValid, pathsValid ? "all causal path digests recompute" : "one or more causal path digests or states do not recompute");
  const unresolvedValid = Array.isArray(result?.detail?.unresolvedPaths) && result.detail.unresolvedPaths.length === 0 && result.decision === "ACCEPTED";
  addCheck(checks, "meza30.outcome-state", unresolvedValid, unresolvedValid ? "accepted complete path has no unresolved paths" : "outcome ledger remains unresolved");

  const bundleResult = verifyBundle(section?.bundle, section?.anchor, checks, "meza30.bundle");
  verifyStageReceipt(result, "GP-MEZA-30", section?.bundle, checks, "meza30");
  const artifactValid =
    result?.receipt?.artifactDigests?.graph === result?.detail?.graphDigest &&
    result?.receipt?.artifactDigests?.paths === sha256(paths) &&
    result?.receipt?.artifactDigests?.upstream === upstream.result?.stages?.["GP-MEZA-29"]?.bundle?.headHash;
  addCheck(checks, "meza30.receipt-artifacts", artifactValid, artifactValid ? "receipt artifacts bind graph, paths, and upstream head" : "receipt artifact binding mismatch");
  return { result, resultDigest: section?.resultDigest, bundleValid: bundleResult.valid };
}

function verifyFixture(fixture, root) {
  const checks = [];
  const warnings = [];
  addCheck(checks, "fixture.schema", fixture?.schema === "gp-meza-offline-fixture/v1", fixture?.schema ?? "missing fixture schema");
  addCheck(checks, "fixture.source-scope", fixture?.sourceScope === "synthetic-linac", fixture?.sourceScope ?? "missing source scope");
  addCheck(checks, "fixture.honesty-boundary", typeof fixture?.honesty === "string" && fixture.honesty.includes("not physical camera evidence"), fixture?.honesty ?? "missing honesty boundary");

  verifyFiling(fixture, root, checks);
  const upstream = verifyMeza2629(fixture, checks);
  verifyMeza30(fixture, upstream, checks);

  const authTagChecks = checks.filter((check) => check.id.endsWith(".auth-tag-portability"));
  if (authTagChecks.length > 0) {
    warnings.push("Evidence authTags are process-local and were not cryptographically authenticated offline.");
  }
  const failed = checks.filter((check) => !check.valid);
  return {
    schema: "gp-meza-offline-verification/v1",
    valid: failed.length === 0,
    fixtureId: fixture?.fixtureId ?? null,
    checks,
    warnings,
    summary: {
      passed: checks.filter((check) => check.valid).length,
      failed: failed.length,
      warnings: warnings.length,
    },
    boundaries: {
      sourceScope: "synthetic-linac",
      executionSurface: "offline-node-process",
      hardwareRooted: false,
      provenanceAuthenticated: false,
      authTagsCryptographicallyVerified: false,
      legalConclusion: false,
      complianceCertification: false,
    },
  };
}

function usage() {
  console.error("Usage: node verify-meza-offline.mjs [--json] [--root <workspace-root>] <fixture.json>");
}

function main(argv) {
  let json = false;
  let root = resolve(fileURLToPath(new URL("../../..", import.meta.url)));
  let fixturePath = null;
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--json") json = true;
    else if (arg === "--root") root = resolve(argv[++index] ?? "");
    else if (!fixturePath) fixturePath = resolve(arg);
    else {
      usage();
      return 2;
    }
  }
  if (!fixturePath) {
    usage();
    return 2;
  }
  let fixture;
  try {
    fixture = JSON.parse(readFileSync(fixturePath, "utf8"));
  } catch (error) {
    console.error(`Unable to read fixture: ${error instanceof Error ? error.message : String(error)}`);
    return 2;
  }
  let report;
  try {
    report = verifyFixture(fixture, root);
  } catch (error) {
    report = {
      schema: "gp-meza-offline-verification/v1",
      valid: false,
      fixtureId: fixture?.fixtureId ?? null,
      checks: [{
        id: "fixture.malformed",
        valid: false,
        detail: error instanceof Error ? error.message : String(error),
      }],
      warnings: ["Fixture verification stopped at a malformed nested value."],
      summary: { passed: 0, failed: 1, warnings: 1 },
      boundaries: {
        sourceScope: "synthetic-linac",
        executionSurface: "offline-node-process",
        hardwareRooted: false,
        provenanceAuthenticated: false,
        authTagsCryptographicallyVerified: false,
        legalConclusion: false,
        complianceCertification: false,
      },
    };
  }
  if (json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(`MEZA offline structural verification ${report.valid ? "PASS" : "FAIL"}`);
    console.log(`Fixture: ${report.fixtureId ?? "unknown"}`);
    console.log(`Checks: ${report.summary.passed} passed, ${report.summary.failed} failed`);
    for (const check of report.checks.filter((item) => !item.valid)) {
      console.log(`FAIL ${check.id}: ${check.detail}`);
    }
    for (const warning of report.warnings) console.log(`WARN ${warning}`);
    console.log("BOUNDARY Origin and signer authenticity are not established by this unsigned fixture.");
  }
  return report.valid ? 0 : 1;
}

process.exitCode = main(process.argv.slice(2));