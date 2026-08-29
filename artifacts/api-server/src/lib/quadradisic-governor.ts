import { createHash } from "node:crypto";

export const QUADRADISIC_SCHEMA = "quadradisic-governor/v1" as const;
export const QUADRADISIC_POLICY_VERSION = "QGX-POLICY-2026-08" as const;
export const QUADRADISIC_FRESHNESS_MS = 5 * 60 * 1000;

export const QUADRADISIC_TIERS = ["pi-arm", "cuda", "rocm", "gaudi"] as const;
export type QuadradisicTier = (typeof QUADRADISIC_TIERS)[number];

export const QUADRADISIC_BUDGETS = [
  "ultra-edge",
  "edge-server",
  "workstation-gpu",
  "hpc-node",
  "hpc-cluster",
] as const;
export type QuadradisicBudget = (typeof QUADRADISIC_BUDGETS)[number];

export const QUADRADISIC_ACTIONS = [
  "inference",
  "compliance-analysis",
  "decommissioning-analysis",
  "evidence-synthesis",
] as const;
export type QuadradisicAction = (typeof QUADRADISIC_ACTIONS)[number];

export const QUADRADISIC_ROLES = ["safety", "compliance", "security", "operations"] as const;
export type QuadradisicRole = (typeof QUADRADISIC_ROLES)[number];

export interface QuadradisicRequest {
  requestId: string;
  actionType: QuadradisicAction;
  modelScope: string;
  target: string;
  inputDigest: string;
  selectedTier: QuadradisicTier;
  resourceBudget: QuadradisicBudget;
  policyVersion: typeof QUADRADISIC_POLICY_VERSION;
}

export interface QuadradisicVote {
  role: QuadradisicRole;
  agentId: string;
  source: "server-policy";
  allowed: boolean;
  reason: string;
}

export interface QuadradisicDecision {
  schema: typeof QUADRADISIC_SCHEMA;
  kind: "execution-declaration";
  request: QuadradisicRequest;
  actor: string;
  logicalRequestDigest: string;
  tierAttestationDigest: string;
  votes: QuadradisicVote[];
  quorum: number;
  requiredQuorum: 4;
  integrityReady: boolean;
  authorized: boolean;
  decision: "allowed" | "denied";
  decisionDigest: string;
  receiptDigest: string;
  issuedAt: string;
  freshUntil: string;
}

export interface QuadradisicVerification {
  valid: boolean;
  fresh: boolean;
  quorumSatisfied: boolean;
  digestsValid: boolean;
  reason: string;
}

const HEX_256 = /^[a-f0-9]{64}$/i;
const REQUEST_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{7,159}$/;
const BOUNDED_LABEL = /^[A-Za-z0-9][A-Za-z0-9 ._:/-]{1,119}$/;

const TIER_BUDGETS: Record<QuadradisicTier, readonly QuadradisicBudget[]> = {
  "pi-arm": ["ultra-edge", "edge-server", "hpc-cluster"],
  cuda: ["workstation-gpu", "hpc-node", "hpc-cluster"],
  rocm: ["workstation-gpu", "hpc-node", "hpc-cluster"],
  gaudi: ["workstation-gpu", "hpc-node", "hpc-cluster"],
};

const AGENTS: Record<QuadradisicRole, string> = {
  safety: "alara-monitor",
  compliance: "nrc-filing-agent",
  security: "cyber-sentinel",
  operations: "pcm-chain-verifier",
};

export function canonicalQuadradisicJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalQuadradisicJson).join(",")}]`;
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .filter((key) => record[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalQuadradisicJson(record[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value ?? null);
}

export function hashQuadradisic(value: unknown): string {
  return createHash("sha256").update(canonicalQuadradisicJson(value)).digest("hex");
}

function requiredString(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  if (typeof value !== "string" || !value.trim()) throw new Error(`${key} is required`);
  return value.trim();
}

export function parseQuadradisicRequest(value: unknown): QuadradisicRequest {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("request body must be an object");
  }
  const record = value as Record<string, unknown>;
  const requestId = requiredString(record, "requestId");
  const actionType = requiredString(record, "actionType");
  const modelScope = requiredString(record, "modelScope");
  const target = requiredString(record, "target");
  const inputDigest = requiredString(record, "inputDigest").toLowerCase();
  const selectedTier = requiredString(record, "selectedTier");
  const resourceBudget = requiredString(record, "resourceBudget");
  const policyVersion = requiredString(record, "policyVersion");

  if (!REQUEST_ID.test(requestId)) throw new Error("requestId must be 8-160 safe characters");
  if (!(QUADRADISIC_ACTIONS as readonly string[]).includes(actionType)) throw new Error("unsupported actionType");
  if (!BOUNDED_LABEL.test(modelScope)) throw new Error("modelScope must be a bounded label, not raw model input");
  if (!BOUNDED_LABEL.test(target)) throw new Error("target must be a bounded label");
  if (!HEX_256.test(inputDigest)) throw new Error("inputDigest must be a SHA-256 hex digest");
  if (!(QUADRADISIC_TIERS as readonly string[]).includes(selectedTier)) throw new Error("unsupported selectedTier");
  if (!(QUADRADISIC_BUDGETS as readonly string[]).includes(resourceBudget)) throw new Error("unsupported resourceBudget");
  if (policyVersion !== QUADRADISIC_POLICY_VERSION) throw new Error("unsupported policyVersion");

  return {
    requestId,
    actionType: actionType as QuadradisicAction,
    modelScope,
    target,
    inputDigest,
    selectedTier: selectedTier as QuadradisicTier,
    resourceBudget: resourceBudget as QuadradisicBudget,
    policyVersion: QUADRADISIC_POLICY_VERSION,
  };
}

function logicalRequest(request: QuadradisicRequest) {
  return {
    actionType: request.actionType,
    modelScope: request.modelScope,
    target: request.target,
    inputDigest: request.inputDigest,
    policyVersion: request.policyVersion,
  };
}

function buildVotes(request: QuadradisicRequest): QuadradisicVote[] {
  const compatible = TIER_BUDGETS[request.selectedTier].includes(request.resourceBudget);
  return [
    {
      role: "safety",
      agentId: AGENTS.safety,
      source: "server-policy",
      allowed: true,
      reason: "bounded execution declaration contains no executable payload",
    },
    {
      role: "compliance",
      agentId: AGENTS.compliance,
      source: "server-policy",
      allowed: request.policyVersion === QUADRADISIC_POLICY_VERSION,
      reason: "current QGX policy version is bound to the declaration",
    },
    {
      role: "security",
      agentId: AGENTS.security,
      source: "server-policy",
      allowed: HEX_256.test(request.inputDigest),
      reason: "only a SHA-256 input digest crosses the governance boundary",
    },
    {
      role: "operations",
      agentId: AGENTS.operations,
      source: "server-policy",
      allowed: compatible,
      reason: compatible
        ? "selected tier and resource budget are compatible"
        : "selected tier cannot operate inside the declared resource budget",
    },
  ];
}

function decisionDigestPayload(decision: Pick<
  QuadradisicDecision,
  "logicalRequestDigest" | "votes" | "requiredQuorum" | "integrityReady" | "authorized" | "request"
>) {
  return {
    logicalRequestDigest: decision.logicalRequestDigest,
    policyVersion: decision.request.policyVersion,
    votes: decision.votes.map(({ role, agentId, source, allowed, reason }) => ({
      role,
      agentId,
      source,
      allowed,
      reason,
    })),
    requiredQuorum: decision.requiredQuorum,
    integrityReady: decision.integrityReady,
    authorized: decision.authorized,
  };
}

export function buildQuadradisicDecision(
  request: QuadradisicRequest,
  actor: string,
  integrityReady: boolean,
  now = new Date(),
): QuadradisicDecision {
  const logicalRequestDigest = hashQuadradisic(logicalRequest(request));
  const tierAttestationDigest = hashQuadradisic({
    logicalRequestDigest,
    selectedTier: request.selectedTier,
    resourceBudget: request.resourceBudget,
  });
  const votes = buildVotes(request);
  const quorum = votes.filter((vote) => vote.allowed).length;
  const authorized = integrityReady && quorum === 4;
  const issuedAt = now.toISOString();
  const freshUntil = new Date(now.getTime() + QUADRADISIC_FRESHNESS_MS).toISOString();
  const base = {
    schema: QUADRADISIC_SCHEMA,
    kind: "execution-declaration" as const,
    request,
    actor,
    logicalRequestDigest,
    tierAttestationDigest,
    votes,
    quorum,
    requiredQuorum: 4 as const,
    integrityReady,
    authorized,
    decision: authorized ? "allowed" as const : "denied" as const,
    issuedAt,
    freshUntil,
  };
  const decisionDigest = hashQuadradisic(decisionDigestPayload(base));
  const receiptDigest = hashQuadradisic({
    decisionDigest,
    tierAttestationDigest,
    issuedAt,
    freshUntil,
  });
  return { ...base, decisionDigest, receiptDigest };
}

export function verifyQuadradisicDecision(
  decision: QuadradisicDecision,
  now = new Date(),
): QuadradisicVerification {
  const roles = decision.votes.map((vote) => vote.role);
  const completeRoles =
    roles.length === QUADRADISIC_ROLES.length
    && new Set(roles).size === QUADRADISIC_ROLES.length
    && QUADRADISIC_ROLES.every((role) => roles.includes(role));
  const trustworthySources = decision.votes.every((vote) => vote.source === "server-policy");
  const logicalValid = decision.logicalRequestDigest === hashQuadradisic(logicalRequest(decision.request));
  const tierValid = decision.tierAttestationDigest === hashQuadradisic({
    logicalRequestDigest: decision.logicalRequestDigest,
    selectedTier: decision.request.selectedTier,
    resourceBudget: decision.request.resourceBudget,
  });
  const quorum = decision.votes.filter((vote) => vote.allowed).length;
  const quorumSatisfied = completeRoles && trustworthySources && quorum === decision.requiredQuorum;
  const authorizationValid = decision.authorized === (decision.integrityReady && quorumSatisfied);
  const decisionDigestValid =
    decision.decisionDigest === hashQuadradisic(decisionDigestPayload(decision));
  const receiptDigestValid = decision.receiptDigest === hashQuadradisic({
    decisionDigest: decision.decisionDigest,
    tierAttestationDigest: decision.tierAttestationDigest,
    issuedAt: decision.issuedAt,
    freshUntil: decision.freshUntil,
  });
  const issued = Date.parse(decision.issuedAt);
  const expires = Date.parse(decision.freshUntil);
  const fresh = Number.isFinite(issued) && Number.isFinite(expires)
    && issued <= now.getTime()
    && expires > now.getTime()
    && expires - issued === QUADRADISIC_FRESHNESS_MS;
  const digestsValid = logicalValid && tierValid && decisionDigestValid && receiptDigestValid;
  const valid = decision.schema === QUADRADISIC_SCHEMA
    && decision.kind === "execution-declaration"
    && authorizationValid
    && digestsValid
    && fresh;
  return {
    valid,
    fresh,
    quorumSatisfied,
    digestsValid,
    reason: valid
      ? "receipt structure, quorum, freshness, and canonical digests verify"
      : !fresh
        ? "receipt is stale or carries an invalid freshness window"
        : !digestsValid
          ? "one or more canonical receipt digests do not match"
          : !quorumSatisfied
            ? "the four-party policy quorum is incomplete"
            : "authorization does not match the integrity and quorum gates",
  };
}