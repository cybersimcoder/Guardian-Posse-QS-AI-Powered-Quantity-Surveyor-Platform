import {
  isDigest,
  sha256,
  verifyEvidenceBundle,
  type ProcessEvidenceLog,
  type EvidenceEvent,
} from "./gpMeza2629Shared.js";
import {
  candidateBindingDigest30,
  createMeza30EvidenceLog,
  MEZA30_GENESIS,
  MEZA30_HONESTY,
  type Meza30Graph,
  type VerifiedMeza29Upstream,
} from "./gpMeza30Shared.js";

export const MEZA30_DECISIONS = [
  "ACCEPTED",
  "UNRESOLVED",
] as const;

export type Meza30Decision = (typeof MEZA30_DECISIONS)[number];
export type Meza30PathState =
  | "PATH_COMPLETE"
  | "PATH_BROKEN"
  | "INTERMEDIATE_MISSING";

export type Meza30PathSpec = {
  pathId: string;
  scope: string;
  nodeIds: readonly string[];
  edgeIds: readonly string[];
};

export type Meza30ConfidenceContext = {
  level: number;
  basis: string;
  windowStartMs?: number;
  windowEndMs?: number;
};

export type Meza30PathLedgerEntry = {
  pathId: string;
  scope: string;
  nodeIds: string[];
  edgeIds: string[];
  nodeEvidenceDigests: string[];
  edgeEvidenceDigests: Array<string | null>;
  state: Meza30PathState;
  reasons: string[];
  missingNodeIds: string[];
  missingEdgeIds: string[];
  confidenceContext: Meza30ConfidenceContext;
  pathDigest: string;
};

export type Meza30Detail = {
  upstreamRunId: string;
  upstreamResultDigest: string;
  sourceScope: string;
  confidenceContext: Meza30ConfidenceContext;
  graphDigest: string;
  paths: Meza30PathLedgerEntry[];
  unresolvedPaths: string[];
};

export type Meza30ProofResult = {
  decision: Meza30Decision;
  receipt: EvidenceEvent | null;
  bundle: ReturnType<ReturnType<typeof createMeza30EvidenceLog>["bundle"]>;
  detail: Meza30Detail;
};

export type Meza30ProofOptions = {
  upstream: VerifiedMeza29Upstream;
  paths?: readonly Meza30PathSpec[];
  confidenceContext: Meza30ConfidenceContext;
  clock?: () => number;
  evidenceLog?: ProcessEvidenceLog;
};

const MAX_NODES = 128;
const MAX_EDGES = 256;
const MAX_PATHS = 64;
const MAX_PATH_NODES = 32;
const MAX_PATH_EDGES = 32;

const sortStrings = (items: readonly string[]): string[] =>
  [...items].sort((a, b) => a.localeCompare(b));

function assertBoundedInput(
  graph: Meza30Graph,
  paths: readonly Meza30PathSpec[],
  context: Meza30ConfidenceContext,
): void {
  if (graph.nodes.length > MAX_NODES || graph.edges.length > MAX_EDGES) {
    throw new Error("MEZA-30 graph exceeds bounded node or edge limits");
  }
  if (paths.length > MAX_PATHS) {
    throw new Error("MEZA-30 path count exceeds bounded limit");
  }
  if (
    !Number.isFinite(context.level) ||
    context.level < 0 ||
    context.level > 1 ||
    !context.basis.trim()
  ) {
    throw new Error("MEZA-30 confidence context is invalid");
  }
  for (const path of paths) {
    if (
      !path.pathId.trim() ||
      !path.scope.trim() ||
      path.nodeIds.length > MAX_PATH_NODES ||
      path.edgeIds.length > MAX_PATH_EDGES
    ) {
      throw new Error("MEZA-30 path is invalid or exceeds bounded limits");
    }
  }
}

function defaultPath(graph: Meza30Graph, sourceScope: string): Meza30PathSpec[] {
  const nodes = [...graph.nodes];
  const first = nodes.find((node) => node.type === "concept" || node.type === "observation");
  const outcome = nodes.find((node) => node.type === "outcome");
  const constraints = nodes.filter((node) => node.type === "constraint");
  const mechanisms = nodes.filter((node) => node.type === "mechanism");
  const nodeIds = [
    first?.id,
    ...constraints.map((node) => node.id),
    ...mechanisms.map((node) => node.id),
    outcome?.id,
  ].filter((id): id is string => Boolean(id));
  return [{
    pathId: "default-evidence-to-outcome",
    scope: sourceScope,
    nodeIds,
    edgeIds: nodeIds.slice(0, -1).map((_, index) => {
      const from = nodeIds[index];
      const to = nodeIds[index + 1];
      const edge = graph.edges.find((candidate) => candidate.from === from && candidate.to === to);
      return edge ? edgeIdFor(edge) : "";
    }),
  }];
}

function verifyUpstream(upstream: VerifiedMeza29Upstream): boolean {
  const stage = upstream.result.stages["GP-MEZA-29"];
  return (
    upstream.result.schema === "gp-meza-26-29-proof/v1" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(upstream.runId) &&
    isDigest(upstream.resultDigest) &&
    sha256(upstream.result) === upstream.resultDigest &&
    upstream.bundle.schema === "gp-meza-26-29-evidence/v1" &&
    upstream.bundle.docket === "GP-MEZA-29" &&
    verifyEvidenceBundle(upstream.bundle, upstream.anchor).valid &&
    stage.decision === "ACCEPTED" &&
    stage.receipt?.eventHash === upstream.bundle.headHash &&
    stage.detail.nodes.length > 0 &&
    stage.detail.edges.length > 0 &&
    stage.detail.edges.every((edge) =>
      (edge.status === "SUPPORTED" && edge.evidenceDigest !== null) ||
      edge.status === "UNRESOLVED",
    )
  );
}

function edgeIdFor(edge: Meza30Graph["edges"][number]): string {
  return `${edge.from}→${edge.to}`;
}

function compilePath(
  graph: Meza30Graph,
  path: Meza30PathSpec,
  confidenceContext: Meza30ConfidenceContext,
  authoritativeScope: string,
): Meza30PathLedgerEntry {
  const nodeById = new Map(graph.nodes.map((node) => [node.id, node]));
  const edgeById = new Map(graph.edges.map((edge) => [edgeIdFor(edge), edge]));
  const nodeIds = [...path.nodeIds];
  const edgeIds = [...path.edgeIds];
  const missingNodeIds = sortStrings(nodeIds.filter((id) => !nodeById.has(id)));
  const missingEdgeIds = sortStrings(edgeIds.filter((id) => !edgeById.has(id)));
  const missingIntermediateNodeIds = nodeIds
    .slice(1, -1)
    .filter((id) => !nodeById.has(id));
  const boundaryNodeMissing =
    !nodeById.has(nodeIds[0] ?? "") ||
    !nodeById.has(nodeIds.at(-1) ?? "");
  const reasons: string[] = [];

  if (!nodeById.has(nodeIds[0] ?? "")) {
    reasons.push(`EVIDENCE_ORIGIN_NODE_MISSING:${nodeIds[0] ?? ""}`);
  }
  reasons.push(...missingIntermediateNodeIds.map((id) => `INTERMEDIATE_NODE_MISSING:${id}`));
  if (!nodeById.has(nodeIds.at(-1) ?? "")) {
    reasons.push(`OUTCOME_TERMINAL_NODE_MISSING:${nodeIds.at(-1) ?? ""}`);
  }
  if (missingEdgeIds.length) {
    reasons.push(...missingEdgeIds.map((id) => `MECHANISM_EDGE_MISSING:${id}`));
  }
  if (nodeIds.length < 3) reasons.push("PATH_REQUIRES_EVIDENCE_MECHANISM_OUTCOME");
  if (nodeById.get(nodeIds[0])?.type !== "concept" && nodeById.get(nodeIds[0])?.type !== "observation") {
    reasons.push("EVIDENCE_NODE_MISSING_AT_PATH_ORIGIN");
  }
  if (!nodeIds.some((id) => nodeById.get(id)?.type === "mechanism")) {
    reasons.push("INTERMEDIATE_MECHANISM_NODE_MISSING");
  }
  if (nodeById.get(nodeIds.at(-1) ?? "")?.type !== "outcome") {
    reasons.push("OUTCOME_NODE_MISSING_AT_PATH_TERMINUS");
  }
  if (new Set(nodeIds).size !== nodeIds.length) reasons.push("DUPLICATE_PATH_NODE");
  if (new Set(edgeIds).size !== edgeIds.length) reasons.push("DUPLICATE_PATH_EDGE");
  if (path.scope !== authoritativeScope) {
    reasons.push("SOURCE_SCOPE_MISMATCH");
  }

  const resolvedEdges = edgeIds.map((id) => edgeById.get(id));
  for (const [index, edge] of resolvedEdges.entries()) {
    if (!edge) continue;
    const expectedFrom = nodeIds[index];
    const expectedTo = nodeIds[index + 1];
    if (edge.from !== expectedFrom || edge.to !== expectedTo) {
      reasons.push(`EDGE_PATH_DISCONTINUITY:${edgeIdFor(edge)}`);
    }
    if (edge.status !== "SUPPORTED") {
      reasons.push(`EDGE_UNRESOLVED:${edgeIdFor(edge)}`);
    }
  }
  if (resolvedEdges.filter(Boolean).length !== Math.max(0, nodeIds.length - 1)) {
    reasons.push("PATH_EDGE_COUNT_MISMATCH");
  }

  const state: Meza30PathState =
    boundaryNodeMissing
      ? "PATH_BROKEN"
      : missingIntermediateNodeIds.length > 0 ||
    reasons.some((reason) => reason === "INTERMEDIATE_MECHANISM_NODE_MISSING")
      ? "INTERMEDIATE_MISSING"
      : reasons.length > 0
        ? "PATH_BROKEN"
        : "PATH_COMPLETE";
  const nodeEvidenceDigests = nodeIds.map((id) => nodeById.get(id)?.evidenceDigest ?? MEZA30_GENESIS);
  const edgeEvidenceDigests = edgeIds.map((id) => edgeById.get(id)?.evidenceDigest ?? null);
  const pathDigest = sha256({
    pathId: path.pathId,
    scope: path.scope,
    nodeIds,
    edgeIds,
    nodeEvidenceDigests,
    edgeEvidenceDigests,
    state,
    reasons: sortStrings(reasons),
    confidenceContext,
    authoritativeScope,
  });
  return {
    pathId: path.pathId,
    scope: path.scope,
    nodeIds,
    edgeIds,
    nodeEvidenceDigests,
    edgeEvidenceDigests,
    state,
    reasons: sortStrings(reasons),
    missingNodeIds,
    missingEdgeIds,
    confidenceContext,
    pathDigest,
  };
}

export function runMeza30Proof(options: Meza30ProofOptions): Meza30ProofResult {
  const stage = options.upstream.result.stages["GP-MEZA-29"];
  const graph: Meza30Graph = {
    nodes: [...stage.detail.nodes].sort((a, b) => a.id.localeCompare(b.id)),
    edges: [...stage.detail.edges].sort((a, b) => edgeIdFor(a).localeCompare(edgeIdFor(b))),
  };
  const paths = options.paths?.length
    ? [...options.paths].sort((a, b) => a.pathId.localeCompare(b.pathId))
    : defaultPath(graph, options.upstream.sourceScope);
  assertBoundedInput(graph, paths, options.confidenceContext);
  if (!verifyUpstream(options.upstream)) {
    throw new Error("MEZA-30 requires a verified accepted GP-MEZA-29 evidence bundle");
  }
  if (options.upstream.result.stages["GP-MEZA-29"].detail.edges.some((edge) =>
    edge.status === "UNRESOLVED",
  )) {
    throw new Error("MEZA-30 requires a GP-MEZA-29 graph without unresolved edges");
  }

  const ledger = paths.map((path) =>
    compilePath(graph, path, options.confidenceContext, options.upstream.sourceScope)
  );
  const unresolvedPaths = ledger
    .filter((path) => path.state !== "PATH_COMPLETE")
    .map((path) => path.pathId);
  const detail: Meza30Detail = {
    upstreamRunId: options.upstream.runId,
    upstreamResultDigest: options.upstream.resultDigest,
    sourceScope: options.upstream.sourceScope,
    confidenceContext: options.confidenceContext,
    graphDigest: sha256(graph),
    paths: ledger,
    unresolvedPaths,
  };
  const decision: Meza30Decision =
    ledger.length > 0 && unresolvedPaths.length === 0 ? "ACCEPTED" : "UNRESOLVED";
  const log = options.evidenceLog ?? createMeza30EvidenceLog(options.clock);
  const receipt = log.append(
    decision,
    {
      detail,
      upstream: {
        runId: options.upstream.runId,
        resultDigest: options.upstream.resultDigest,
        receiptHash: options.upstream.bundle.headHash,
      },
    },
    {
      graph: detail.graphDigest,
      paths: sha256(ledger),
      upstream: options.upstream.bundle.headHash,
    },
    ["MEZA-30-CAUSAL-PATH-LEDGER"],
  );
  return {
    decision,
    receipt,
    bundle: log.bundle(),
    detail,
  };
}

export { candidateBindingDigest30, MEZA30_HONESTY };