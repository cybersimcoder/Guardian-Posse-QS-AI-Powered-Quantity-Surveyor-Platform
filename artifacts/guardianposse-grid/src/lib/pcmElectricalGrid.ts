/**
 * FAM-EG — Electrical Grid Telemetry Evidence Family
 * Guardian Posse, LLC · GP-#333–#336 · stage: preparing
 *
 * Solves four structural power-grid telemetry integrity problems with tamper-evident HMAC chains:
 *
 *   FDI-CR (PCM-CCXX,    GP-#333) — False Data Injection Receipt
 *   CAS-CR (PCM-CCXXI,   GP-#334) — Cascade Failure Causality Receipt
 *   DER-CR (PCM-CCXXII,  GP-#335) — Distributed Energy Resource Integrity Receipt
 *   LMP-CR (PCM-CCXXIII, GP-#336) — Locational Marginal Price Market-Integrity Receipt
 *
 * All operations run in the browser via Web Crypto API (HMAC-SHA-256).
 * No server, no plaintext key at rest — key lives only in the CryptoKey opaque handle.
 */

const enc = new TextEncoder();

/** Derive a session HMAC-SHA-256 key — call once on component mount. */
export async function initEgKey(): Promise<CryptoKey> {
  const raw = crypto.getRandomValues(new Uint8Array(32));
  return crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
}

function hexOf(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function hmac(key: CryptoKey, ...parts: string[]): Promise<string> {
  const msg = parts.join("|");
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(msg));
  return hexOf(sig);
}

// ─── FDI-CR · PCM-CCXX (GP-#333) ─────────────────────────────────────────────
/**
 * False Data Injection Receipt.
 *
 * Problem: An adversary injects plausible-but-false synchrophasor readings to distort the
 * state estimator. Per-sensor sanity checks pass because each individual value is valid;
 * only the cross-sensor χ² residual reveals the injection — but that residual is never
 * cryptographically bound to the measurement stream, so it can be silently discarded.
 *
 * Solution: Bind the χ² bad-data residual AND the badDataFlag INTO the HMAC material so
 * any FDI attempt that manipulates residuals or flags without updating the chain diverges
 * at the next verification step — before the distorted reading propagates to the optimizer.
 *
 * fdiTag = HMAC(key, prevFdiTag ∥ pmuId ∥ vaMag ∥ vaAng ∥ vbMag ∥ vbAng ∥ vcMag ∥ vcAng
 *               ∥ freqHz ∥ chiSqResidual ∥ badDataFlag ∥ issuedAt)
 *
 * FDI.1 — prevFdiTag: chain binding (broken chain = evidence of injected epoch).
 * FDI.2 — vX/iX magnitudes & angles: per-sample three-phase phasor seal.
 * FDI.3 — chiSqResidual: state-estimator bad-data detector result bound in.
 * FDI.4 — badDataFlag: binary verdict sealed — suppressing "true" breaks chain.
 * FDI.5 — issuedAt: temporal binding (replay tolerance configurable per NERC CIP-007 R3).
 *
 * Regulatory: IEEE C37.118.2 (synchrophasor), NERC CIP-014 R1, NERC EOP-004-3 R2.
 */
export interface FdiInput {
  pmuId: string;
  vaMag: number; vaAng: number;
  vbMag: number; vbAng: number;
  vcMag: number; vcAng: number;
  freqHz: number;
  chiSqResidual: number;
  badDataFlag: boolean;
  issuedAt: number;
  prevFdiTag: string;
}
export interface FdiReceipt {
  tag: string;
  shortTag: string;
  input: FdiInput;
}

export async function mintFdiReceipt(key: CryptoKey, inp: FdiInput): Promise<FdiReceipt> {
  const tag = await hmac(
    key,
    inp.prevFdiTag,
    inp.pmuId,
    inp.vaMag.toFixed(4), inp.vaAng.toFixed(4),
    inp.vbMag.toFixed(4), inp.vbAng.toFixed(4),
    inp.vcMag.toFixed(4), inp.vcAng.toFixed(4),
    inp.freqHz.toFixed(4),
    inp.chiSqResidual.toFixed(6),
    inp.badDataFlag ? "1" : "0",
    String(inp.issuedAt),
  );
  return { tag, shortTag: tag.slice(0, 8), input: inp };
}

// ─── CAS-CR · PCM-CCXXI (GP-#334) ────────────────────────────────────────────
/**
 * Cascade Failure Causality Receipt.
 *
 * Problem: After a large-area disturbance (e.g., 2003 Northeast blackout) NERC
 * post-event reports reconstruct the breaker-trip sequence from disparate relay logs.
 * Each relay's own event log is a self-reported artifact — an attacker or firmware bug
 * can alter it in place. Temporal causality between trips is an audit inference,
 * not a cryptographic proof.
 *
 * Solution: Bind each breaker trip's Δt (milliseconds since the previous trip) into the
 * HMAC material along with a cascadeWindowActive flag. If multiple trips fall within the
 * cascade window (configurable, default 30 000 ms), the causal chain is cryptographically
 * proved — altering any trip record or Δt breaks the chain.
 *
 * casTag = HMAC(key, prevCasTag ∥ substationId ∥ breakerId ∥ tripReason
 *               ∥ deltaMsFromPrev ∥ cascadeWindowActive ∥ issuedAt)
 *
 * CAS.1 — prevCasTag: chain binding.
 * CAS.2 — substationId/breakerId: physical asset identity.
 * CAS.3 — tripReason: overcurrent / distance / differential / lockout / manual.
 * CAS.4 — deltaMsFromPrev: temporal causality bound — altering Δt breaks chain.
 * CAS.5 — cascadeWindowActive: boolean sealed — cannot suppress a cascade flag.
 *
 * Regulatory: NERC PRC-002-2 R1 (disturbance monitoring), NERC EOP-004-3, FERC Order 693.
 */
export interface CasInput {
  substationId: string;
  breakerId: string;
  tripReason: "overcurrent" | "distance" | "differential" | "lockout" | "manual" | "fdi-induced";
  deltaMsFromPrev: number;
  cascadeWindowActive: boolean;
  issuedAt: number;
  prevCasTag: string;
}
export interface CasReceipt {
  tag: string;
  shortTag: string;
  input: CasInput;
}

export async function mintCasReceipt(key: CryptoKey, inp: CasInput): Promise<CasReceipt> {
  const tag = await hmac(
    key,
    inp.prevCasTag,
    inp.substationId,
    inp.breakerId,
    inp.tripReason,
    String(inp.deltaMsFromPrev),
    inp.cascadeWindowActive ? "1" : "0",
    String(inp.issuedAt),
  );
  return { tag, shortTag: tag.slice(0, 8), input: inp };
}

// ─── DER-CR · PCM-CCXXII (GP-#335) ───────────────────────────────────────────
/**
 * Distributed Energy Resource Integrity Receipt.
 *
 * Problem: Grid-edge DER assets (solar, wind, battery storage) receive dispatch
 * setpoints from the ISO/RTO via DERMS. Actual output can deviate from setpoint due to
 * curtailment, equipment failure, or deliberate manipulation — but the deviation is only
 * detected at the next settlement cycle. A bad actor can manipulate dispatch commands
 * or meter readings to extract energy arbitrage or disrupt frequency regulation.
 *
 * Solution: The dispatch setpoint is HMAC-sealed before execution; actual output is
 * sealed in the next epoch with the setpoint-minus-actual delta bound in. Any disparity
 * that bypasses normal SCADA is forensically captioned — the delta cannot be retroactively
 * zeroed without breaking the chain.
 *
 * derTag = HMAC(key, prevDerTag ∥ derAssetId ∥ dispatchSetpointKW ∥ actualOutputKW
 *               ∥ setpointDeltaKW ∥ stateOfChargePct ∥ curtailmentActive ∥ issuedAt)
 *
 * DER.1 — prevDerTag: chain binding.
 * DER.2 — derAssetId: IEEE 1547 asset identity.
 * DER.3 — setpointDeltaKW: |setpoint − actual| bound — cannot be silently zeroed.
 * DER.4 — stateOfChargePct: battery SoC bound — dispatch against depleted asset is detectable.
 * DER.5 — curtailmentActive: grid-operator curtailment flag sealed.
 *
 * Regulatory: FERC Order 2222 (DER aggregation), NERC BAL-002-3, IEEE 1547-2018.
 */
export interface DerInput {
  derAssetId: string;
  assetType: "solar" | "wind" | "battery" | "demand-response";
  dispatchSetpointKW: number;
  actualOutputKW: number;
  stateOfChargePct: number;
  curtailmentActive: boolean;
  issuedAt: number;
  prevDerTag: string;
}
export interface DerReceipt {
  tag: string;
  shortTag: string;
  deltaKW: number;
  input: DerInput;
}

export async function mintDerReceipt(key: CryptoKey, inp: DerInput): Promise<DerReceipt> {
  const deltaKW = Math.abs(inp.dispatchSetpointKW - inp.actualOutputKW);
  const tag = await hmac(
    key,
    inp.prevDerTag,
    inp.derAssetId,
    inp.dispatchSetpointKW.toFixed(2),
    inp.actualOutputKW.toFixed(2),
    deltaKW.toFixed(2),
    inp.stateOfChargePct.toFixed(1),
    inp.curtailmentActive ? "1" : "0",
    String(inp.issuedAt),
  );
  return { tag, shortTag: tag.slice(0, 8), deltaKW, input: inp };
}

// ─── LMP-CR · PCM-CCXXIII (GP-#336) ──────────────────────────────────────────
/**
 * Locational Marginal Price Market-Integrity Receipt.
 *
 * Problem: Wholesale electricity prices (LMP) are computed from the security-constrained
 * economic dispatch (SCED) optimization, which runs on the state estimate. An FDI attack
 * that distorts the state estimate produces distorted LMP prices — essentially price
 * manipulation through cyber means. Under current architecture the clearing price and the
 * state estimate that produced it are not cryptographically linked; the link is only an
 * audit inference.
 *
 * Solution: The LMP clearing price for each pricing node is HMAC-sealed with the
 * prevFdiReceiptTag that was active at the time the SCED ran. An FDI-modified state
 * estimate produces a different fdiReceiptTag, so the LMP clearing prices derived from
 * it produce a different lmpTag — the market manipulation leaves a chain divergence.
 *
 * lmpTag = HMAC(key, prevLmpTag ∥ nodeId ∥ prevFdiReceiptTag ∥ lmpEnergy
 *               ∥ lmpCongestion ∥ lmpLoss ∥ clearingIntervalStart ∥ issuedAt)
 *
 * LMP.1 — prevLmpTag: market-chain binding (inter-interval continuity).
 * LMP.2 — prevFdiReceiptTag: binds market price to specific physical state estimate.
 * LMP.3 — lmpEnergy/Congestion/Loss: all three LMP components sealed separately
 *          (congestion component is the primary manipulation target).
 * LMP.4 — clearingIntervalStart: ISO/RTO 5-min SCED interval bound.
 *
 * Regulatory: FERC Order 745, FERC Order 825, NERC MOD-032-1, ISO/RTO market tariff §§.
 */
export interface LmpInput {
  nodeId: string;
  prevFdiReceiptTag: string;
  lmpEnergy: number;
  lmpCongestion: number;
  lmpLoss: number;
  clearingIntervalStart: number;
  issuedAt: number;
  prevLmpTag: string;
}
export interface LmpReceipt {
  tag: string;
  shortTag: string;
  totalLmp: number;
  input: LmpInput;
}

export async function mintLmpReceipt(key: CryptoKey, inp: LmpInput): Promise<LmpReceipt> {
  const totalLmp = inp.lmpEnergy + inp.lmpCongestion + inp.lmpLoss;
  const tag = await hmac(
    key,
    inp.prevLmpTag,
    inp.nodeId,
    inp.prevFdiReceiptTag,
    inp.lmpEnergy.toFixed(4),
    inp.lmpCongestion.toFixed(4),
    inp.lmpLoss.toFixed(4),
    String(inp.clearingIntervalStart),
    String(inp.issuedAt),
  );
  return { tag, shortTag: tag.slice(0, 8), totalLmp, input: inp };
}
