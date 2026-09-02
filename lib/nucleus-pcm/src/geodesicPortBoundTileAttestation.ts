/**
 * Geodesic Port-Bound Tile Attestation (GPBTA) — Invention #52, PCM-XXIX
 *
 * Composes two EXISTING, independently implemented PCM primitives that
 * currently never talk to each other:
 *   - PCM-III DualPortIsolation (innovations.ts) partitions the FLAT
 *     codebook array into two contiguous ranges by index — Port A
 *     (decode/read, indices `[0, split)`) and Port B (encode/write, indices
 *     `[split, codebookSize)`) — and flags a per-access mismatch against a
 *     caller's declared mode.
 *   - PCM-VIII GeodesicTileNetwork (innovations.ts) partitions the SAME
 *     codebook into `JointTile`s, each owning an arbitrary
 *     `codebookSubsetIndices: number[]` assigned by geodesic (quaternion)
 *     proximity on the humanoid kinematic chain, with no reference
 *     whatsoever to the Port A / Port B index split.
 *
 * ──────────────────────────────────────────────────────────────────────────
 * THE GAP: TILE MEMBERSHIP IS BLIND TO THE PORT SPLIT
 *
 * `GeodesicTileNetwork.route()` returns a `primaryTile` chosen purely by
 * quaternion geodesic distance; it never consults `DualPortIsolation.
 * PORT_SPLIT` or calls `checkAccess`. Because a tile's
 * `codebookSubsetIndices` is built from geometric (joint) proximity, nothing
 * prevents that index set from straddling the port-split boundary — a tile
 * can legitimately own indices from BOTH Port A and Port B. When such a
 * "mixed" tile is returned as the route for an access, a caller has no way
 * to know from the route result alone whether the access it is about to
 * perform on that tile stays within one port: `DualPortIsolation.
 * checkAccess` was designed to gate a single flat `patternIndex`, not a
 * tile whose membership spans both port ranges, so routing through a mixed
 * tile silently bypasses the port-isolation guarantee the flat-codebook
 * check otherwise provides.
 *
 * ──────────────────────────────────────────────────────────────────────────
 * GPBTA FIX (non-invasive composition, pure post-filter over routing):
 *
 * 1. Classify every tile once, from its own `codebookSubsetIndices` against
 *    the SAME `split` threshold `DualPortIsolation` already computes
 *    (`floor(codebookSize * DualPortIsolation.PORT_SPLIT)`):
 *      - `"pure-A"`  — every index in the tile's subset is `< split`.
 *      - `"pure-B"`  — every index in the tile's subset is `>= split`.
 *      - `"mixed"`   — the subset contains indices from both ranges.
 *    (An empty subset classifies as `"pure-A"` by convention — it makes no
 *    port claim, so it can never itself violate one.)
 * 2. Gate a routed access: given the `primaryTile` a route resolved to and
 *    the caller's declared `mode` (`"encode"` or `"decode"`, mapped to
 *    Port B / Port A exactly as `DualPortIsolation.checkAccess` maps it),
 *    the access is VETOED if the tile is `"mixed"`, or if the tile's pure
 *    classification does not match the port expected for `mode`; otherwise
 *    it is ALLOWED.
 * 3. This module does not modify `DualPortIsolation`'s counting logic or
 *    `GeodesicTileNetwork`'s routing — it is a pure read-only composition
 *    layer over both, the same non-invasive-composition pattern used by
 *    WRCG (#44) and PKPI (#48).
 *
 * ──────────────────────────────────────────────────────────────────────────
 * THREE FORMAL PROPERTIES
 * (formal/LeapB/GeodesicPortBoundTileAttestation_Properties.thy):
 *
 *   GPBTA.1 (Classification exhaustiveness): every tile classifies as
 *     exactly one of `"pure-A"`, `"pure-B"`, `"mixed"` — the three cases are
 *     mutually exclusive and jointly exhaustive over any non-empty index set
 *     and any split threshold.
 *
 *   GPBTA.2 (Mixed-tile veto soundness): a route to a `"mixed"` tile is
 *     NEVER allowed, for any declared mode — an ambiguous tile can never
 *     satisfy the single-port guarantee the gate exists to provide.
 *
 *   GPBTA.3 (Non-interference on matching pure tiles): a route to a
 *     `"pure-A"` tile under `mode = "decode"`, or a `"pure-B"` tile under
 *     `mode = "encode"`, is ALWAYS allowed — the gate never second-guesses a
 *     tile whose entire index subset already agrees with the declared mode.
 *
 * SCOPE (honest): this composes two existing PCM primitives; it does not
 * claim new hardware access, on-target execution, or RTOS certification.
 * The port split and tile geometry are exactly `DualPortIsolation` and
 * `GeodesicTileNetwork`'s own, unmodified. This module is browser-safe (no
 * node:crypto — it performs no cryptographic operation itself).
 */

import type { JointTile, TileRouteResult } from "./types.js";

export const GPBTA_PORT_SPLIT = 0.5;

export type TilePortClass = "pure-A" | "pure-B" | "mixed";
export type GpbtaMode = "encode" | "decode";
export type GpbtaDecision = "allow" | "veto";

export interface GpbtaGateResult {
  decision: GpbtaDecision;
  tileId: string;
  tileClass: TilePortClass;
  expectedPort: "A" | "B";
  reason: string;
}

/** The same split index DualPortIsolation.checkAccess computes internally. */
export function portSplitIndex(codebookSize: number): number {
  return Math.floor(codebookSize * GPBTA_PORT_SPLIT);
}

/**
 * GPBTA.1 — classify a tile's index subset against the port-split boundary.
 * An empty subset classifies as "pure-A" by convention (makes no port claim).
 */
export function classifyTilePort(tile: JointTile, codebookSize: number): TilePortClass {
  const split = portSplitIndex(codebookSize);
  if (tile.codebookSubsetIndices.length === 0) return "pure-A";

  let sawA = false;
  let sawB = false;
  for (const idx of tile.codebookSubsetIndices) {
    if (idx < split) sawA = true;
    else sawB = true;
    if (sawA && sawB) return "mixed";
  }
  return sawA ? "pure-A" : "pure-B";
}

function expectedPortForMode(mode: GpbtaMode): "A" | "B" {
  return mode === "decode" ? "A" : "B";
}

/**
 * GPBTA.2 / GPBTA.3 — gate one routed access against its declared mode.
 *
 * `route` should be the result of `GeodesicTileNetwork.route()`; only its
 * `primaryTile` is gated (secondary tiles are informational, not the tile
 * the access is actually performed against).
 */
export function gateTileRoute(
  route: Pick<TileRouteResult, "primaryTile">,
  mode: GpbtaMode,
  codebookSize: number,
): GpbtaGateResult {
  const tile = route.primaryTile;
  const tileClass = classifyTilePort(tile, codebookSize);
  const expectedPort = expectedPortForMode(mode);

  if (tileClass === "mixed") {
    return {
      decision: "veto",
      tileId: tile.tileId,
      tileClass,
      expectedPort,
      reason:
        `tile "${tile.tileId}" spans both Port A and Port B index ranges ` +
        `(codebookSubsetIndices straddles split=${portSplitIndex(codebookSize)}); ` +
        `a mixed tile cannot guarantee single-port isolation for a ${mode} access`,
    };
  }

  const tilePort: "A" | "B" = tileClass === "pure-A" ? "A" : "B";
  if (tilePort !== expectedPort) {
    return {
      decision: "veto",
      tileId: tile.tileId,
      tileClass,
      expectedPort,
      reason:
        `tile "${tile.tileId}" is pure-${tilePort} but mode "${mode}" expects Port ${expectedPort}`,
    };
  }

  return {
    decision: "allow",
    tileId: tile.tileId,
    tileClass,
    expectedPort,
    reason: `tile "${tile.tileId}" is pure-${tilePort}, matching mode "${mode}"`,
  };
}
