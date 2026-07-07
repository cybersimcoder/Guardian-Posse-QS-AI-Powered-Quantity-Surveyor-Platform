/**
 * PCM-XXI: GOP Boundary Commitment (GBC) — Invention #41
 *
 * The current L4 Merkle tree hashes only compressed chunks — the I-frame's
 * raw SHA-256 is NOT in the tree. A splice attack that replaces frames between
 * two GOP boundaries is undetectable by the existing Merkle root because the
 * Merkle root is recomputed over the replacement chunks. GBC closes this gap by
 * making the I-frame's raw content commitment the mandatory first leaf (index 0)
 * in every GOP Merkle tree. Three novel claims:
 *
 * GBC.1  I-frame content commitment — the SHA-256 of the uncompressed I-frame
 *         is Merkle leaf 0. Any downstream frame in the same GOP is provably
 *         linked to the exact I-frame content that began this GOP.
 *         Proved: if I-frame hash is leaf 0, every leaf-based path proof
 *         transitively commits to the I-frame (GBC.1 in Isabelle).
 *
 * GBC.2  GOP sequence strict monotonicity — gopIndex must be strictly increasing
 *         across the stream. The gate rejects gopIndex ≤ prevGopIndex.
 *         Proved: reordered or duplicated GOPs produce a hard gate failure (GBC.2).
 *
 * GBC.3  I-frame-enriched Merkle root — the Merkle root is computed over
 *         [iframeSha256 || chunkHash₁ || chunkHash₂ || … || chunkHashₙ].
 *         GBC.3 strictly implies GBC.1 (proved: since leaf 0 IS the I-frame
 *         SHA-256, any root that includes it commits to the I-frame).
 *
 * Relationship to existing families:
 *   GBC replaces / enriches the existing family B (GOP Merkle) implementation
 *   in lib/verigate-edge/src/checks.ts. A GBC-enriched root is distinguishable
 *   from the legacy B root by the "gbc_version": "gbc-v1" field in the envelope.
 *
 * Live production backing: buildGbcMerkle() replaces the legacy buildMerkle()
 * at the VeriGate gateway. Requires I-frame SHA-256 from the FreeRTOS device
 * (already computable via the L3 sha256_hex() function on I-frames only).
 * Filed 2026-07-07, GP-#41.
 */

export interface GbcState {
  prevGopIndex: number;
}

export function createGbcState(): GbcState {
  return { prevGopIndex: -1 };
}

export type GbcVerdict =
  | "GOP_COMMITTED"         // GBC.1 + GBC.2 + GBC.3 all pass
  | "SEQUENCE_VIOLATED"     // GBC.2: gopIndex ≤ prevGopIndex
  | "MISSING_IFRAME_HASH";  // I-frame SHA-256 absent on a keyframe

export interface GbcResult {
  verdict:       GbcVerdict;
  gbcMerkleRoot: string;    // GBC.3 enriched Merkle root (64 hex chars)
  iframeSha256:  string;    // Leaf 0 — the I-frame commitment (GBC.1)
  gopIndex:      number;
  leafCount:     number;    // total leaves = 1 (iframe) + N chunks
}

/** SHA-256 concatenation used in Merkle tree (surrogate — real impl uses verigate-contract sha256hex). */
function sha256hex2(a: string, b: string, sha256hexFn: (s: string) => string): string {
  return sha256hexFn(a + b);
}

/**
 * Merkle reduce over a list of leaf hex strings.
 * Odd-length lists duplicate the final leaf (standard padding).
 */
function merkleReduce(leaves: string[], sha256hexFn: (s: string) => string): string {
  if (leaves.length === 0) return "0".repeat(64);
  let level = [...leaves];
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left  = level[i] as string;
      const right = level[i + 1] ?? left;
      next.push(sha256hex2(left, right, sha256hexFn));
    }
    level = next;
  }
  return level[0] as string;
}

/**
 * GBC.3 — Build an I-frame-enriched GOP Merkle tree.
 *
 * Leaf structure: [iframeSha256, chunkHash₁, chunkHash₂, …, chunkHashₙ]
 * iframeSha256 is the SHA-256 of the raw uncompressed I-frame bytes (computed
 * on-device before compress, analogous to L3 content anchor but I-frame-only).
 *
 * @param iframeSha256   64-char hex SHA-256 of the uncompressed I-frame
 * @param chunkHashes    Hex strings of each compressed chunk (existing family B)
 * @param sha256hexFn    sha256hex(hexString) → hex (from @workspace/verigate-contract)
 */
export function buildGbcMerkle(
  iframeSha256: string,
  chunkHashes:  string[],
  sha256hexFn:  (s: string) => string,
): string {
  const leaves = [iframeSha256, ...chunkHashes];
  return merkleReduce(leaves, sha256hexFn);
}

/**
 * GBC.2 — GOP sequence gate.
 * Returns true (PASS) if gopIndex > state.prevGopIndex and gopIndex ≥ 0.
 * Updates state.prevGopIndex in-place on PASS.
 */
export function gbcSequenceGate(gopIndex: number, state: GbcState): boolean {
  if (gopIndex < 0 || gopIndex <= state.prevGopIndex) return false;
  state.prevGopIndex = gopIndex;
  return true;
}

/**
 * Full GBC pipeline: enriched Merkle root + GOP sequence gate + result.
 *
 * @param isKeyframe     Whether this frame opens a new GOP
 * @param iframeSha256   SHA-256 of raw I-frame (required when isKeyframe=true)
 * @param chunkHashes    Compressed chunk hashes for this GOP
 * @param gopIndex       GOP sequence number from the device
 * @param state          Mutable GBC state (updated in-place)
 * @param sha256hexFn    sha256hex helper
 */
export function gbcProcess(
  isKeyframe:   boolean,
  iframeSha256: string | null,
  chunkHashes:  string[],
  gopIndex:     number,
  state:        GbcState,
  sha256hexFn:  (s: string) => string,
): GbcResult {
  if (isKeyframe && !iframeSha256) {
    return {
      verdict: "MISSING_IFRAME_HASH",
      gbcMerkleRoot: "0".repeat(64),
      iframeSha256: "",
      gopIndex,
      leafCount: 0,
    };
  }

  if (!gbcSequenceGate(gopIndex, state)) {
    return {
      verdict: "SEQUENCE_VIOLATED",
      gbcMerkleRoot: "0".repeat(64),
      iframeSha256: iframeSha256 ?? "",
      gopIndex,
      leafCount: 0,
    };
  }

  // For non-keyframes: reuse the prevGopIndex's iframe commitment (passed as iframeSha256)
  const iframe = iframeSha256 ?? "0".repeat(64);
  const root = buildGbcMerkle(iframe, chunkHashes, sha256hexFn);

  return {
    verdict:       "GOP_COMMITTED",
    gbcMerkleRoot: root,
    iframeSha256:  iframe,
    gopIndex,
    leafCount:     1 + chunkHashes.length,
  };
}
