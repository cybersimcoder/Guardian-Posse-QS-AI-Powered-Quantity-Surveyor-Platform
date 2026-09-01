/**
 * External append-only checkpoint for the PQCB chain head.
 *
 * The primary chain detects internal deletion/reorder/tampering. This checkpoint
 * detects removal or rewriting of history relative to the last off-database
 * observation. Production must point PQCB_ANCHOR_DIR at operator-controlled
 * append-only/WORM storage; the local default is development evidence only.
 */
import { appendFileSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  loadVerifiedPqcbSnapshot,
  type PqcbChainState,
} from "./pqcComplianceBundle.js";

export interface PqcbAnchor {
  count: number;
  headTag: string;
  anchoredAt: string;
}

export type PqcbAnchorStatus = "no-anchor" | "intact" | "tail-truncated" | "rewritten" | "indeterminate";

export interface PqcbAnchorVerification {
  status: PqcbAnchorStatus;
  reason: string;
  anchor: PqcbAnchor | null;
  current: { count: number; headTag: string | null; truncated: boolean };
}

export function pqcbAnchorDir(): string {
  return (
    (process.env.PQCB_ANCHOR_DIR ?? process.env.ENCLAVE_AUDIT_ANCHOR_DIR ?? "").trim()
    || path.resolve(process.cwd(), "../../deploy/airgap/out")
  );
}

function anchorFile(dir: string): string {
  return path.join(dir, "pqcb-anchors.jsonl");
}

export function comparePqcbAnchor(
  anchor: PqcbAnchor | null,
  state: PqcbChainState,
): PqcbAnchorVerification {
  const current = { count: state.count, headTag: state.headTag, truncated: state.truncated };
  if (state.truncated) {
    return {
      status: "indeterminate",
      reason: "PQCB history exceeded the read cap; the external anchor cannot be evaluated from a partial history",
      anchor,
      current,
    };
  }
  if (!anchor) {
    return { status: "no-anchor", reason: "no external PQCB head anchor exists", anchor: null, current };
  }
  if (state.count < anchor.count) {
    return {
      status: "tail-truncated",
      reason: `PQCB chain is shorter than its anchor (now ${state.count} < anchored ${anchor.count})`,
      anchor,
      current,
    };
  }
  if (!state.tags.includes(anchor.headTag)) {
    return {
      status: "rewritten",
      reason: "the externally anchored PQCB head is no longer present in current history",
      anchor,
      current,
    };
  }
  return {
    status: "intact",
    reason: `PQCB chain contains the anchored head and is not shorter (${state.count} >= ${anchor.count})`,
    anchor,
    current,
  };
}

export function readLatestPqcbAnchor(dir = pqcbAnchorDir()): PqcbAnchor | null {
  let raw: string;
  try {
    raw = readFileSync(anchorFile(dir), "utf8");
  } catch {
    return null;
  }
  let latest: PqcbAnchor | null = null;
  for (const line of raw.split("\n")) {
    if (!line.trim()) continue;
    try {
      const parsed = JSON.parse(line) as Partial<PqcbAnchor>;
      if (
        Number.isInteger(parsed.count)
        && typeof parsed.headTag === "string"
        && /^(?:2:)?[0-9a-f]{64}$/i.test(parsed.headTag)
        && typeof parsed.anchoredAt === "string"
      ) {
        latest = parsed as PqcbAnchor;
      }
    } catch {
      // A malformed line is not allowed to erase the last valid checkpoint.
    }
  }
  return latest;
}

export async function writePqcbAnchor(dir = pqcbAnchorDir()): Promise<PqcbAnchor> {
  const { verification, state } = await loadVerifiedPqcbSnapshot();
  if (!verification.valid) {
    throw new Error(`cannot anchor an invalid PQCB chain: ${verification.reason}`);
  }
  if (state.truncated) throw new Error("cannot anchor a partially loaded PQCB chain");
  if (state.count === 0 || !state.headTag) throw new Error("cannot anchor an empty or unkeyed PQCB chain");
  const anchor: PqcbAnchor = {
    count: state.count,
    headTag: state.headTag,
    anchoredAt: new Date().toISOString(),
  };
  mkdirSync(dir, { recursive: true });
  appendFileSync(anchorFile(dir), `${JSON.stringify(anchor)}\n`, "utf8");
  return anchor;
}

export async function verifyPqcbAnchor(dir = pqcbAnchorDir()): Promise<PqcbAnchorVerification> {
  const { verification, state } = await loadVerifiedPqcbSnapshot();
  if (!verification.valid) {
    return {
      status: "indeterminate",
      reason: `PQCB chain is not valid, so its external anchor cannot be trusted: ${verification.reason}`,
      anchor: readLatestPqcbAnchor(dir),
      current: { count: state.count, headTag: state.headTag, truncated: state.truncated },
    };
  }
  return comparePqcbAnchor(readLatestPqcbAnchor(dir), state);
}