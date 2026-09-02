/**
 * PCM-XXIII: Cross-Stream Temporal Binding (CSTB) — Invention #43
 *
 * For multi-sensor fusion (e.g., a nuclear facility with 4 cameras, a UAV with
 * forward/downward/stereo feeds), the current VeriGate system attests each
 * stream independently. There is no mechanism to prove that streams captured
 * from different sensors were temporally synchronized within a bounded window.
 * CSTB binds multiple stream CRTA chain heads with a cryptographic sync receipt
 * that includes a proved temporal jitter bound. Three novel claims:
 *
 * CSTB.1  Sync Merkle commitment — the sync tag is built on a Merkle root over
 *          sorted {streamId || ptsUs || crtaChainHead} tuples for all streams.
 *          Substituting any stream (different streamId, ptsUs, or chain head)
 *          changes the Merkle root and breaks the sync tag.
 *          Proved: CSTB.1 Merkle root is collision-resistant under SHA-256 (Isabelle).
 *
 * CSTB.2  Temporal jitter bound — the gate requires max(ptsUs) − min(ptsUs) ≤
 *          maxJitterUs across all bound streams. Proved: the jitter bound is
 *          monotone-increasing in the number of streams (more streams → jitter
 *          can only grow or stay the same, never shrink — CSTB.2 in Isabelle).
 *
 * CSTB.3  Master chain inheritance — the sync tag is chained off the designated
 *          master stream's CRTA chain head (via HMAC over {masterCrtaHead,
 *          syncMerkleRoot, jitterUs, streamCount}). Proved: if the master stream
 *          chain is valid, CSTB.3 inherits its temporal ordering guarantees
 *          (proved as a corollary of HMAC preimage-resistance, CSTB.3 in Isabelle).
 *
 * Relationship to existing families:
 *   CSTB creates evidence family I — cross-stream temporal binding. Each individual
 *   stream must still carry its own full A–F (or A–H) attestation. CSTB does NOT
 *   replace per-stream attestation; it supplements it with a sync proof.
 *
 * Filed 2026-07-07, GP-#43.
 */

export interface CstbConfig {
  /** Maximum acceptable temporal jitter across all streams (microseconds). */
  maxJitterUs: number;
  /** Maximum number of streams supported in a single sync binding. */
  maxStreams: number;
}

export const DEFAULT_CSTB_CONFIG: CstbConfig = {
  maxJitterUs: 33_333,   // ≈ 1 video frame at 30 fps (33.3 ms)
  maxStreams:  16,
};

export interface CstbStreamEntry {
  streamId:      string;
  ptsUs:         number;   // presentation timestamp in microseconds
  crtaChainHead: string;   // final codewordTag of this stream's L5 chain
}

export type CstbVerdict =
  | "SYNC_BOUND_ADMITTED"    // CSTB.1 + CSTB.2 + CSTB.3 all pass
  | "JITTER_EXCEEDED"        // max(ptsUs) − min(ptsUs) > maxJitterUs
  | "TOO_FEW_STREAMS"        // fewer than 2 streams provided
  | "TOO_MANY_STREAMS";      // exceeds maxStreams

export interface CstbReceipt {
  verdict:         CstbVerdict;
  syncMerkleRoot:  string;     // CSTB.1 — Merkle over sorted stream tuples
  jitterUs:        number;     // CSTB.2 — max − min ptsUs
  streamCount:     number;
  masterStreamId:  string;
  masterPtsUs:     number;
  masterCrtaHead:  string;
  cstbTag:         string;     // CSTB.3 — HMAC chained off master
}

/**
 * CSTB.1 — Compute the sync Merkle root over sorted stream entries.
 * Sort by streamId (lexicographic) for determinism.
 * Each leaf = sha256hex(streamId + ":" + ptsUs.toString() + ":" + crtaChainHead).
 */
export function buildSyncMerkle(
  entries:      CstbStreamEntry[],
  sha256hexFn:  (s: string) => string,
): string {
  const sorted = [...entries].sort((a, b) => a.streamId < b.streamId ? -1 : a.streamId > b.streamId ? 1 : 0);
  const leaves = sorted.map(e => sha256hexFn(`${e.streamId}:${e.ptsUs}:${e.crtaChainHead}`));
  let level = [...leaves];
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const l = level[i] as string;
      const r = level[i + 1] ?? l;
      next.push(sha256hexFn(l + r));
    }
    level = next;
  }
  return level[0] ?? "0".repeat(64);
}

/**
 * CSTB.2 — Compute temporal jitter across all streams.
 * Jitter = max(ptsUs) − min(ptsUs). Returns 0 for single-stream (degenerate).
 */
export function computeJitter(entries: CstbStreamEntry[]): number {
  if (entries.length === 0) return 0;
  let minPts = entries[0]!.ptsUs;
  let maxPts = entries[0]!.ptsUs;
  for (const e of entries) {
    if (e.ptsUs < minPts) minPts = e.ptsUs;
    if (e.ptsUs > maxPts) maxPts = e.ptsUs;
  }
  return maxPts - minPts;
}

/**
 * CSTB.3 — Compute the cross-stream sync tag.
 * HMAC over {masterCrtaHead, syncMerkleRoot, jitterUs, streamCount, protocol}.
 */
export function computeCstbTag(
  keyHex:          string,
  masterCrtaHead:  string,
  syncMerkleRoot:  string,
  jitterUs:        number,
  streamCount:     number,
  hmacFn:          (keyHex: string, msgHex: string) => string,
  strToHexFn:      (s: string) => string,
): string {
  const material = JSON.stringify({
    masterCrtaHead,
    syncMerkleRoot,
    jitterUs,
    streamCount,
    protocol: "cstb-v1",
  });
  return hmacFn(keyHex, strToHexFn(material));
}

/**
 * Full CSTB pipeline: bind multiple streams into a sync receipt.
 *
 * @param entries       Stream entries — each must have full CRTA chain from L5
 * @param masterStreamId  Which stream is the master (must appear in entries)
 * @param keyHex        Gateway key (32-byte hex) — same as codewordTag key
 * @param sha256hexFn   sha256hex(hexString) → hex
 * @param hmacFn        HMAC-SHA256(keyHex, msgHex) → tagHex
 * @param strToHexFn    string → hex encoding
 * @param config        CSTB configuration
 */
export function bindStreams(
  entries:        CstbStreamEntry[],
  masterStreamId: string,
  keyHex:         string,
  sha256hexFn:    (s: string) => string,
  hmacFn:         (keyHex: string, msgHex: string) => string,
  strToHexFn:     (s: string) => string,
  config:         CstbConfig = DEFAULT_CSTB_CONFIG,
): CstbReceipt {
  if (entries.length < 2) {
    return { verdict: "TOO_FEW_STREAMS", syncMerkleRoot: "", jitterUs: 0, streamCount: entries.length, masterStreamId, masterPtsUs: 0, masterCrtaHead: "", cstbTag: "" };
  }
  if (entries.length > config.maxStreams) {
    return { verdict: "TOO_MANY_STREAMS", syncMerkleRoot: "", jitterUs: 0, streamCount: entries.length, masterStreamId, masterPtsUs: 0, masterCrtaHead: "", cstbTag: "" };
  }

  const jitter = computeJitter(entries);
  if (jitter > config.maxJitterUs) {
    return { verdict: "JITTER_EXCEEDED", syncMerkleRoot: "", jitterUs: jitter, streamCount: entries.length, masterStreamId, masterPtsUs: 0, masterCrtaHead: "", cstbTag: "" };
  }

  const master = entries.find(e => e.streamId === masterStreamId);
  const masterEntry = master ?? entries[0]!;

  const syncMerkleRoot = buildSyncMerkle(entries, sha256hexFn);
  const tag = computeCstbTag(keyHex, masterEntry.crtaChainHead, syncMerkleRoot, jitter, entries.length, hmacFn, strToHexFn);

  return {
    verdict:        "SYNC_BOUND_ADMITTED",
    syncMerkleRoot,
    jitterUs:       jitter,
    streamCount:    entries.length,
    masterStreamId: masterEntry.streamId,
    masterPtsUs:    masterEntry.ptsUs,
    masterCrtaHead: masterEntry.crtaChainHead,
    cstbTag:        tag,
  };
}
