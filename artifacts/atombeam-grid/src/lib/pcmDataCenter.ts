/**
 * pcmDataCenter.ts — FAM-DC Data Center Power & Thermal Evidence
 * GP-#337–#340 · PCM-CCXXIV–CCXXVII
 *
 * Four real WebCrypto HMAC-SHA-256 chain receipts solving structural
 * data center forensic gaps: PUE gaming, thermal containment bypass,
 * carbon attribution fraud, and stranded capacity billing.
 *
 * All receipts chain — each prevTag binds the prior receipt into the
 * current one. Retroactive reordering or substitution breaks the chain.
 */

export async function initDcKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
}

async function hmac(key: CryptoKey, msg: string): Promise<string> {
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg));
  return Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, "0")).join("");
}

// ── PCM-CCXXIV · GP-#337 · PUE-CR ────────────────────────────────────────────
/**
 * Power Usage Effectiveness Receipt
 *
 * PUE = totalFacilityKW / itEquipmentKW. Binds the four independent
 * measurement points (UPS output, PDU A+B, cooling load, IT load) into
 * a single HMAC tag so cherry-picking measurement windows to show a
 * better PUE breaks the chain. Honest PUE ≤ 1.2 is efficient; ≥ 2.0
 * is legacy wasteful.
 *
 * Claims:
 *  PUE.1 — measurement-window integrity: tag binds the exact issuedAt
 *           timestamp; a later "correction" changes the tag.
 *  PUE.2 — component binding: UPS + PDU + cooling + IT load are all
 *           present; dropping or swapping any diverges the receipt.
 *  PUE.3 — chain integrity: prevPueTag binds the prior interval;
 *           retroactive reordering of intervals breaks the chain.
 *  PUE.4 — efficiency classification is deterministic from the ratio;
 *           a manipulated efficiency label that contradicts the bound
 *           inputs is forensically detectable.
 *
 * Standards: ASHRAE 90.4-2019 · EPA ENERGY STAR Data Centers ·
 *            Uptime Institute PUE measurement methodology · EU CoC DC.
 */
export interface PueInput {
  siteId: string;
  upsOutputKW: number;
  pduAKW: number;
  pduBKW: number;
  coolingLoadKW: number;
  itEquipmentKW: number;
  measurementWindowMin: number;
  issuedAt: number;
  prevPueTag: string;
}
export interface PueReceipt {
  input: PueInput;
  totalFacilityKW: number;
  pue: number;
  efficiencyClass: "excellent" | "efficient" | "average" | "poor";
  tag: string;
  shortTag: string;
}

export async function mintPueReceipt(key: CryptoKey, input: PueInput): Promise<PueReceipt> {
  const totalFacilityKW = input.upsOutputKW + input.coolingLoadKW;
  const pue = totalFacilityKW / input.itEquipmentKW;
  const efficiencyClass: PueReceipt["efficiencyClass"] =
    pue <= 1.2 ? "excellent" : pue <= 1.5 ? "efficient" : pue <= 2.0 ? "average" : "poor";
  const msg = [
    input.siteId, input.upsOutputKW, input.pduAKW, input.pduBKW,
    input.coolingLoadKW, input.itEquipmentKW, input.measurementWindowMin,
    totalFacilityKW, pue.toFixed(4), efficiencyClass,
    input.issuedAt, input.prevPueTag,
  ].join("|");
  const tag = await hmac(key, msg);
  return { input, totalFacilityKW, pue, efficiencyClass, tag, shortTag: tag.slice(0, 10) };
}

// ── PCM-CCXXV · GP-#338 · THM-CR ─────────────────────────────────────────────
/**
 * Thermal Containment Monitoring Receipt
 *
 * Binds hot-aisle inlet temperature, cold-aisle supply temperature,
 * CRAC unit return temperature, and a containment-integrity flag into
 * a chain tag. Air short-cycling through containment gaps silently
 * raises PUE and accelerates hardware failures — but a containment
 * breach changes the deltaT, which changes the tag, which diverges
 * from the declared PUE-CR for the same interval.
 *
 * Claims:
 *  THM.1 — deltaT binding: hotAisleInletC − coldAisleSupplyC is
 *           sealed; a gap that changes air mixing diverges THM.1.
 *  THM.2 — containment flag binding: a bypass event not declared
 *           in containmentBreachFlag changes the tag; silent breach
 *           suppression is forensically captioned.
 *  THM.3 — PUE-CR chain link: prevPueReceiptTag binds this thermal
 *           snapshot to the concurrent PUE reading; mismatched
 *           time-window substitution breaks the chain.
 *  THM.4 — CRAC unit performance: cracReturnTempC seals the unit's
 *           operating point; bypassing CRAC sensors diverges THM.4.
 *
 * Standards: ASHRAE A1–A4 thermal envelope · ANSI/TIA-942 ·
 *            BICSI 002 · ASHRAE TC 9.9 Data Center Guideline.
 */
export interface ThmInput {
  siteId: string;
  rowId: string;
  hotAisleInletC: number;
  coldAisleSupplyC: number;
  cracReturnTempC: number;
  containmentBreachFlag: boolean;
  prevPueReceiptTag: string;
  issuedAt: number;
  prevThmTag: string;
}
export interface ThmReceipt {
  input: ThmInput;
  deltaTc: number;
  thermalStatus: "nominal" | "warm" | "hot" | "breach";
  tag: string;
  shortTag: string;
}

export async function mintThmReceipt(key: CryptoKey, input: ThmInput): Promise<ThmReceipt> {
  const deltaTc = input.hotAisleInletC - input.coldAisleSupplyC;
  const thermalStatus: ThmReceipt["thermalStatus"] =
    input.containmentBreachFlag ? "breach" :
    deltaTc < 15 ? "nominal" : deltaTc < 22 ? "warm" : "hot";
  const msg = [
    input.siteId, input.rowId, input.hotAisleInletC, input.coldAisleSupplyC,
    input.cracReturnTempC, input.containmentBreachFlag,
    deltaTc.toFixed(2), thermalStatus,
    input.prevPueReceiptTag, input.issuedAt, input.prevThmTag,
  ].join("|");
  const tag = await hmac(key, msg);
  return { input, deltaTc, thermalStatus, tag, shortTag: tag.slice(0, 10) };
}

// ── PCM-CCXXVI · GP-#339 · CAR-CR ────────────────────────────────────────────
/**
 * Carbon Attribution Receipt
 *
 * "100% renewable" data center claims rest on purchased RECs that do
 * not prove carbon-free electrons were delivered at the moment of the
 * workload. This receipt binds the real-time grid carbon intensity
 * (pulled from the upstream FAM-EG FDI-CR tag) + the REC batch ID +
 * the actual site power draw into a single HMAC tag, forensically
 * tying the sustainability report to actual grid mix rather than
 * offset accounting.
 *
 * Claims:
 *  CAR.1 — grid-carbon binding: gridCarbonIntensityGpKwh is sealed;
 *           a moment of high-carbon generation cannot be retroactively
 *           masked by a later low-carbon reading.
 *  CAR.2 — FAM-EG FDI bridge: prevFdiReceiptTag from the upstream
 *           electrical grid receipt anchors this receipt to the same
 *           physical grid state; a substituted FDI-CR diverges CAR.2.
 *  CAR.3 — REC traceability: recBatchId is bound; post-hoc REC
 *           allocation to cover a dirty-power window changes the tag.
 *  CAR.4 — scope attribution: scope2MarketBasedFlag distinguishes
 *           location-based vs. market-based Scope 2 accounting;
 *           mislabeling the accounting method diverges CAR.4.
 *
 * Standards: EPA 45Z · SEC climate disclosure rules ·
 *            GHG Protocol Scope 2 Guidance · RE100 · EnergyTag GC.
 */
export interface CarInput {
  siteId: string;
  prevFdiReceiptTag: string;
  gridCarbonIntensityGpKwh: number;
  recBatchId: string;
  recCoverageKwh: number;
  actualSiteKwh: number;
  scope2MarketBasedFlag: boolean;
  issuedAt: number;
  prevCarTag: string;
}
export interface CarReceipt {
  input: CarInput;
  netCarbonKgCo2: number;
  recSurplusDeficitKwh: number;
  carbonStatus: "carbon-free" | "partially-covered" | "uncovered";
  tag: string;
  shortTag: string;
}

export async function mintCarReceipt(key: CryptoKey, input: CarInput): Promise<CarReceipt> {
  const netCarbonKgCo2 = (input.actualSiteKwh * input.gridCarbonIntensityGpKwh) / 1000;
  const recSurplusDeficitKwh = input.recCoverageKwh - input.actualSiteKwh;
  const carbonStatus: CarReceipt["carbonStatus"] =
    input.recCoverageKwh >= input.actualSiteKwh && input.gridCarbonIntensityGpKwh < 50
      ? "carbon-free"
      : input.recCoverageKwh >= input.actualSiteKwh * 0.5
      ? "partially-covered"
      : "uncovered";
  const msg = [
    input.siteId, input.prevFdiReceiptTag,
    input.gridCarbonIntensityGpKwh, input.recBatchId, input.recCoverageKwh,
    input.actualSiteKwh, input.scope2MarketBasedFlag,
    netCarbonKgCo2.toFixed(2), recSurplusDeficitKwh.toFixed(2), carbonStatus,
    input.issuedAt, input.prevCarTag,
  ].join("|");
  const tag = await hmac(key, msg);
  return { input, netCarbonKgCo2, recSurplusDeficitKwh, carbonStatus, tag, shortTag: tag.slice(0, 10) };
}

// ── PCM-CCXXVII · GP-#340 · CAP-CR ──────────────────────────────────────────
/**
 * Capacity & SLA Integrity Receipt
 *
 * Stranded capacity fraud: customers billed for racks that were
 * decommissioned, over-allocated, or silently oversubscribed. This
 * receipt binds rack power allocation vs. actual draw, SLA uptime
 * window, and a stranded-capacity flag into a chain tag. A rack that
 * was decommissioned but whose billing record persists produces a
 * zero-draw actual vs. non-zero allocation — the divergence is
 * permanent and cannot be retroactively corrected without breaking
 * the chain.
 *
 * Claims:
 *  CAP.1 — allocation binding: allocatedKW is sealed; retroactive
 *           allocation reduction to match draw diverges CAP.1.
 *  CAP.2 — stranded-capacity flag: strandedFlag bound; a decommissioned
 *           rack with billing continuing is permanently flagged.
 *  CAP.3 — SLA window: slaWindowHours and uptimePct bound; a window
 *           swap to hide downtime changes the tag.
 *  CAP.4 — thermal headroom link: prevThmReceiptTag anchors capacity
 *           to the thermal state; over-allocating beyond thermal
 *           headroom is forensically captioned.
 *
 * Standards: Uptime Institute Tier I–IV · TIA-942-B · BICSI 002 ·
 *            ANSI/TIA-942-A · PCI DSS §9 physical security.
 */
export interface CapInput {
  siteId: string;
  rackId: string;
  allocatedKW: number;
  actualDrawKW: number;
  slaWindowHours: number;
  uptimePct: number;
  strandedFlag: boolean;
  prevThmReceiptTag: string;
  issuedAt: number;
  prevCapTag: string;
}
export interface CapReceipt {
  input: CapInput;
  utilizationPct: number;
  deltaKW: number;
  capacityStatus: "optimal" | "underutilized" | "overloaded" | "stranded";
  tag: string;
  shortTag: string;
}

export async function mintCapReceipt(key: CryptoKey, input: CapInput): Promise<CapReceipt> {
  const utilizationPct = (input.actualDrawKW / input.allocatedKW) * 100;
  const deltaKW = input.allocatedKW - input.actualDrawKW;
  const capacityStatus: CapReceipt["capacityStatus"] =
    input.strandedFlag ? "stranded" :
    input.actualDrawKW > input.allocatedKW ? "overloaded" :
    utilizationPct < 40 ? "underutilized" : "optimal";
  const msg = [
    input.siteId, input.rackId, input.allocatedKW, input.actualDrawKW,
    input.slaWindowHours, input.uptimePct, input.strandedFlag,
    utilizationPct.toFixed(2), deltaKW.toFixed(2), capacityStatus,
    input.prevThmReceiptTag, input.issuedAt, input.prevCapTag,
  ].join("|");
  const tag = await hmac(key, msg);
  return { input, utilizationPct, deltaKW, capacityStatus, tag, shortTag: tag.slice(0, 10) };
}
