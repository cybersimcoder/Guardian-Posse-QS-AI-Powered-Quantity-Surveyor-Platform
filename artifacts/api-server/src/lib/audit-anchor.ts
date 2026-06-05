/**
 * EXTERNAL HEAD ANCHOR — tail-truncation detection for the audit chain
 * ─────────────────────────────────────────────────────────────────────────────
 * A hash chain (audit-chain.ts) detects deletion, reorder, splice, and replay
 * of records IN the middle of a stream — but it cannot, on its own, detect
 * removal of the most RECENT records (tail truncation): lop off the last N rows
 * and the remaining prefix still verifies as an intact chain.
 *
 * Closing that gap requires remembering, OUTSIDE the database, how long the
 * chain was and what its head MAC was at a known point in time. This module
 * writes that checkpoint to an append-only anchor log and later compares the
 * live chain against the last anchor: if the chain is now shorter than the
 * anchor, or no longer contains the anchored head MAC, rows were removed.
 *
 * HONESTY BOUNDARY — exactly how strong this is:
 *   * It is only as trustworthy as the anchor STORE. If the anchor file lives on
 *     the same disk the attacker controls, they can rewrite the anchor too. The
 *     honest deployment writes anchors to an append-only / WORM / off-box medium
 *     (operator log, write-once volume). This RAISES the bar; it is not, by
 *     itself, tamper-proof. The default path is inside the repo for development;
 *     production should set ENCLAVE_AUDIT_ANCHOR_DIR to a protected location.
 *   * It detects truncation RELATIVE TO the last anchor. Rows added and then
 *     removed entirely between two anchor writes are invisible — anchor often.
 *   * `compareAnchor` is pure so the decision logic is unit-tested without a DB
 *     or filesystem.
 */

import { appendFileSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { chainState, type ChainState } from "./audit-chain.js";

/** A single checkpoint of a chain's head, persisted append-only and off-box. */
export interface ChainAnchor {
  stream: string;
  headId: number | null;
  headMac: string | null;
  count: number;
  anchoredAt: string;
}

export type AnchorStatus = "no-anchor" | "intact" | "tail-truncated" | "rewritten";

export interface AnchorVerification {
  status: AnchorStatus;
  reason: string;
  anchor: ChainAnchor | null;
  current: { headMac: string | null; count: number } | null;
}

/** Default anchor directory; override with ENCLAVE_AUDIT_ANCHOR_DIR in prod. */
export function anchorDir(): string {
  return (
    (process.env.ENCLAVE_AUDIT_ANCHOR_DIR ?? "").trim() ||
    path.resolve(process.cwd(), "../../deploy/airgap/out")
  );
}

function anchorFile(dir: string): string {
  return path.join(dir, "audit-anchors.jsonl");
}

/**
 * Pure decision: given the last anchor and the current chain state, classify
 * whether the recent tail of the chain is still intact. No I/O.
 *
 *   no-anchor      → no prior checkpoint; tail truncation cannot be judged
 *   intact         → chain is at least as long AND still contains the anchored head
 *   tail-truncated → chain is now shorter than the anchor (rows removed from the end)
 *   rewritten      → chain is long enough but the anchored head MAC is gone (history rewritten)
 */
export function compareAnchor(
  anchor: ChainAnchor | null,
  current: { headMac: string | null; count: number; macs: (string | null)[] },
): AnchorVerification {
  const cur = { headMac: current.headMac, count: current.count };
  if (!anchor) {
    return {
      status: "no-anchor",
      reason: "no external head anchor exists for this stream",
      anchor: null,
      current: cur,
    };
  }
  if (current.count < anchor.count) {
    return {
      status: "tail-truncated",
      reason: `chain is shorter than the last anchor (now ${current.count} < anchored ${anchor.count}) — recent records were removed`,
      anchor,
      current: cur,
    };
  }
  // An anchor written before any signed row had a null head MAC; nothing to find.
  if (anchor.headMac && !current.macs.includes(anchor.headMac)) {
    return {
      status: "rewritten",
      reason: `the anchored head MAC is no longer present in the chain — history was rewritten or the tail up to the anchor was removed`,
      anchor,
      current: cur,
    };
  }
  return {
    status: "intact",
    reason: `chain still contains the anchored head and is not shorter (count ${current.count} >= anchored ${anchor.count})`,
    anchor,
    current: cur,
  };
}

/** Write a fresh head checkpoint for `stream` to the append-only anchor log. */
export async function writeChainAnchor(
  stream: string,
  dir = anchorDir(),
): Promise<ChainAnchor> {
  const st: ChainState = await chainState(stream);
  const anchor: ChainAnchor = {
    stream,
    headId: st.headId,
    headMac: st.headMac,
    count: st.count,
    anchoredAt: new Date().toISOString(),
  };
  mkdirSync(dir, { recursive: true });
  appendFileSync(anchorFile(dir), JSON.stringify(anchor) + "\n", "utf8");
  return anchor;
}

/** Read the most recent anchor for `stream` from the append-only log, or null. */
export function readLatestAnchor(
  stream: string,
  dir = anchorDir(),
): ChainAnchor | null {
  let raw: string;
  try {
    raw = readFileSync(anchorFile(dir), "utf8");
  } catch {
    return null;
  }
  let latest: ChainAnchor | null = null;
  for (const line of raw.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const a = JSON.parse(trimmed) as ChainAnchor;
      if (a.stream === stream) latest = a;
    } catch {
      /* skip malformed lines rather than fail the whole read */
    }
  }
  return latest;
}

/** Load the current chain head and classify it against the last written anchor. */
export async function verifyAgainstAnchor(
  stream: string,
  dir = anchorDir(),
): Promise<AnchorVerification> {
  const anchor = readLatestAnchor(stream, dir);
  const st = await chainState(stream);
  return compareAnchor(anchor, {
    headMac: st.headMac,
    count: st.count,
    macs: st.macs,
  });
}
