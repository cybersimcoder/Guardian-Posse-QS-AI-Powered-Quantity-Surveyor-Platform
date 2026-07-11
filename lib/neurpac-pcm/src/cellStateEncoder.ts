/**
 * rtosPCM — FAM-S Codec Core (PCM-LXIX–LXXII)
 * ─────────────────────────────────────────────────────────────────────────────
 * Hardware-rooted PCM encoding primitives. Distinct from AtomBeam NeurPac
 * (software codec, RAM codebook): rtosPCM roots the encoding alphabet in
 * PCM multi-level cell (MLC) physical resistance states — not software
 * centroid tables.
 *
 * PCM-LXIX  CSE  Cell-State Encoder              (MLC states as encoding alphabet)
 * PCM-LXX   WES  Wear-Leveled Entropy Source     (endurance cycles → entropy bound)
 * PCM-LXXI  RWA  RTOS Write Attestation          (scheduler-bound write receipt)
 * PCM-LXXII FCP  Formal Correctness Predicate    (encode↔decode round-trip proof)
 *
 * Browser-safe: no node:crypto, no node:fs — WebCrypto only where needed.
 */

// 2-bit MLC states: 0=SET (low-R), 1=weak-SET, 2=weak-RESET, 3=RESET (high-R)
export type MlcState = 0 | 1 | 2 | 3;

// ── PCM-LXIX: Cell-State Encoder (CSE) ────────────────────────────────────────
// Each MLC state maps to a 2-bit binary string; the mapping is injective by
// construction (distinct values → distinct codes).
//
// Formal property CSE.1: ∀ s,t ∈ {0,1,2,3}: s ≠ t ⇒ encode(s) ≠ encode(t)
// (Proved by inspection of MLC_ALPHABET: four distinct strings.)

export const MLC_ALPHABET: Record<MlcState, string> = {
  0: "00", // SET — lowest resistance
  1: "01", // weak SET
  2: "10", // weak RESET
  3: "11", // RESET — highest resistance
};

export function encodeState(state: MlcState): string {
  return MLC_ALPHABET[state];
}

export function decodeState(bits: string): MlcState {
  const entry = (Object.entries(MLC_ALPHABET) as [string, string][]).find(([, v]) => v === bits);
  if (!entry) throw new Error(`rtosPCM-CSE: invalid bit pattern "${bits}"`);
  return Number(entry[0]) as MlcState;
}

/** CSE.1 structural check — no two states share a code. */
export function verifyInjectivity(): boolean {
  const codes = Object.values(MLC_ALPHABET);
  return new Set(codes).size === codes.length;
}

// ── PCM-LXX: Wear-Leveled Entropy Source (WES) ────────────────────────────────
// Each PCM write cycle consumes cell endurance. The remaining endurance fraction
// determines how much entropy this cell can still reliably contribute.
//
// WES.1: wesEntropyBound(cell) ≥ 0 always (clamped at 0 on exhaustion)
// WES.2: wesEntropyBound is non-increasing as writeCycles increases

export interface WesCell {
  cellAddr: string;
  writeCycles: number;   // current number of write cycles (0 ≤ writeCycles ≤ maxEndurance)
  maxEndurance: number;  // rated max write cycles (e.g. 1e8 for Intel Optane-class PCM)
  bitsPerCell: number;   // MLC bits per cell (2 for SLC-class, 4 for QLC-class)
}

export function wesEntropyBound(cell: WesCell): number {
  const remaining = Math.max(0, 1 - cell.writeCycles / cell.maxEndurance);
  return remaining * cell.bitsPerCell;
}

/** WES gate: returns true iff this cell can still provide ≥ requiredBits of entropy. */
export function wesGate(cell: WesCell, requiredBits: number): boolean {
  return wesEntropyBound(cell) >= requiredBits;
}

// ── PCM-LXXI: RTOS Write Attestation (RWA) ────────────────────────────────────
// A PCM write operation is only authorized if the issuing RTOS task is in the
// per-cell authorized-writers list. An unauthorized write produces a divergent
// HMAC tag when bound into the STC chain.
//
// RWA.1: authorized ⟺ taskId ∈ authorizedWriters
// RWA.2: unauthorized write → chain divergence at next STC tag

export interface RwaWriteContext {
  taskId: string;
  priorityLevel: number;       // RTOS task priority (lower = higher in most RTOSes)
  cellAddr: string;
  prevState: MlcState;
  nextState: MlcState;
  authorizedWriters: string[];  // set of taskIds permitted to write to this cell address
}

export interface RwaVerdict {
  authorized: boolean;
  reason: string;
  taskId: string;
  cellAddr: string;
  prevState: MlcState;
  nextState: MlcState;
}

export function rwaGate(ctx: RwaWriteContext): RwaVerdict {
  const authorized = ctx.authorizedWriters.includes(ctx.taskId);
  return {
    authorized,
    reason: authorized
      ? `Task "${ctx.taskId}" (priority ${ctx.priorityLevel}) is authorized to write cell ${ctx.cellAddr}`
      : `Task "${ctx.taskId}" (priority ${ctx.priorityLevel}) is NOT in authorized writers for cell ${ctx.cellAddr} — write denied`,
    taskId: ctx.taskId,
    cellAddr: ctx.cellAddr,
    prevState: ctx.prevState,
    nextState: ctx.nextState,
  };
}

// ── PCM-LXXII: Formal Correctness Predicate (FCP) ────────────────────────────
// Structural source-level predicate: encode→decode round-trip identity + injectivity.
// This is a compile-time/load-time structural check — not a Z3 runtime call.
// Both properties are established by inspection of MLC_ALPHABET (4 entries, all distinct).
//
// FCP.1: ∀ s ∈ {0,1,2,3}: decodeState(encodeState(s)) = s  (round-trip identity)
// FCP.2: verifyInjectivity()                                  (no alias codes)

export interface FcpResult {
  roundTripOk: boolean;   // FCP.1: all 4 states survive encode→decode
  injectiveOk: boolean;   // FCP.2: no two states share a code
  verdictOk: boolean;     // FCP.1 ∧ FCP.2
  witness: string;        // human-readable evidence: "0→00→0 | 1→01→1 | ..."
}

export function fcpVerify(): FcpResult {
  const states: MlcState[] = [0, 1, 2, 3];
  const roundTrips = states.map(s => decodeState(encodeState(s)) === s);
  const roundTripOk = roundTrips.every(Boolean);
  const injectiveOk = verifyInjectivity();
  const witness = states
    .map(s => `${s}→${encodeState(s)}→${decodeState(encodeState(s))}`)
    .join(" | ");
  return { roundTripOk, injectiveOk, verdictOk: roundTripOk && injectiveOk, witness };
}
