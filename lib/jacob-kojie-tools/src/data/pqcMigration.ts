// PQC Migration Roadmap / Wave Planner — data + scoring.
//
// Sequences an OT crypto inventory into migration waves bounded by the
// real regulatory milestones below. Honest model: every numeric weight
// is documented and citeable; nothing is hidden behind a magic constant.
//
// Regulatory anchors (every milestone is a real, dated document):
//   - NSM-10 (May 4, 2022) — Biden Nat'l Security Memorandum:
//     federal NSS migration to PQC.
//   - OMB M-23-02 (Nov 18, 2022) — Migrating to PQC: agency
//     cryptographic inventory + annual progress to OMB / ONCD.
//   - NSA CNSA 2.0 (Sep 2022 / Apr 2024 update) — National Security
//     Systems algorithm transition: software/services begin 2025,
//     prefer 2027, exclusive 2030; networking equipment exclusive 2030;
//     niche/legacy hardware exclusive 2033.
//   - NIST FIPS 203 / 204 / 205 (Aug 2024) — ML-KEM, ML-DSA, SLH-DSA.
//   - NIST IR 8547 (initial public draft, Nov 2024) — algorithm
//     transition: deprecate RSA/ECC ≤112-bit equivalent in 2030,
//     disallow in 2035.
//   - CISA / NSA / NIST "Quantum-Readiness: Migration to PQC"
//     (Aug 2023) — inventory + prioritization guidance.
//   - GSA "PQC Procurement Considerations" (2024) — federal contract
//     language for PQC-ready acquisitions.
//
// HONESTY: NRC has not issued PQC-specific guidance for 10 CFR 73.54 /
// RG 5.71 as of the data above. Nuclear utilities should treat CNSA 2.0
// dates as a defensible benchmark and surface any vendor PQC roadmap
// gaps in their Cyber Security Plan annual review.

import type { OTAssetType } from "./pqcInventory";

// ── Migration difficulty per asset class ────────────────────────────────────
// 1 = trivial (server-side software, frequent patch cycles),
// 5 = very hard (vendor-locked firmware, no remote update path,
//     SIL re-certification required, or air-gapped serial protocol).
//
// Honest source for each tier: vendor support practice + IEC 62443-2-3
// (Patch management for OT) + utility experience reported in the
// CISA OT cyber field guidance. Where a vendor publishes a different
// reality for your specific install, override with `difficultyOverride`.

export interface DifficultyTier {
  type: OTAssetType;
  tier: 1 | 2 | 3 | 4 | 5;
  /** Short human-readable rationale anchored to a real constraint. */
  rationale: string;
  /** Typical effort in person-days per asset (rough order of magnitude). */
  effortDays: number;
}

export const DIFFICULTY: Record<OTAssetType, DifficultyTier> = {
  "historian": {
    type: "historian",
    tier: 1,
    rationale: "Server-class software (PI, Aspen, Canary) with vendor patch channel. TLS stack swap is in-band.",
    effortDays: 5,
  },
  "ews": {
    type: "ews",
    tier: 1,
    rationale: "Windows engineering workstation — OS + browser CNG/OpenSSL update path is well-known.",
    effortDays: 3,
  },
  "jump-server": {
    type: "jump-server",
    tier: 1,
    rationale: "Bastion / SSH server; OpenSSH 9.x already supports hybrid X25519+ML-KEM-768.",
    effortDays: 2,
  },
  "ot-firewall": {
    type: "ot-firewall",
    tier: 2,
    rationale: "NGFW vendors (Palo Alto, Fortinet, Cisco) shipping PQC IKEv2/TLS in 2025–2026 firmware trains.",
    effortDays: 5,
  },
  "hmi": {
    type: "hmi",
    tier: 2,
    rationale: "HMI runtime + browser; vendor-coordinated TLS bump but typically supported via OS crypto provider.",
    effortDays: 4,
  },
  "gateway": {
    type: "gateway",
    tier: 3,
    rationale: "Protocol gateway / data diode — vendor firmware with limited PQC roadmap. May need replacement, not patch.",
    effortDays: 12,
  },
  "rtu": {
    type: "rtu",
    tier: 3,
    rationale: "RTU vendor firmware on DNP3 / IEC 60870-5-104. PQC support depends on protocol revision (DNP3 SAv6 draft).",
    effortDays: 10,
  },
  "plc": {
    type: "plc",
    tier: 3,
    rationale: "Vendor-signed firmware. Causes downtime; coordinated outage required. Major vendors (Siemens, AB, Schneider) have not yet shipped PQC firmware.",
    effortDays: 15,
  },
  "vendor-rmt": {
    type: "vendor-rmt",
    tier: 4,
    rationale: "Vendor-controlled VPN/SSH endpoints — migration depends on vendor's own PQC schedule, often a contract amendment.",
    effortDays: 15,
  },
  "engineering-workstation": {
    type: "engineering-workstation",
    tier: 4,
    rationale: "Vendor programming station, often locked to legacy Windows + bundled crypto. Replacement, not patch.",
    effortDays: 20,
  },
  "safety-system": {
    type: "safety-system",
    tier: 5,
    rationale: "SIL-rated logic solver — IEC 61508 §7.4 / IEC 61511 §11 requires re-validation of any safety-related software change. Crypto change touches safety-related comms.",
    effortDays: 60,
  },
  "field-device": {
    type: "field-device",
    tier: 5,
    rationale: "HART / WirelessHART / FF — many devices have no remote firmware update path. PQC will arrive only at hardware refresh.",
    effortDays: 40,
  },
};

// ── Regulatory milestones (real, dated) ─────────────────────────────────────

export interface RegMilestone {
  /** ISO date (used for sorting + timeline). */
  date: string;
  short: string;
  full: string;
  /** Why a planner should care. */
  impact: string;
  /** Whether this milestone is binding or advisory. */
  binding: "binding" | "advisory" | "draft";
}

export const REG_MILESTONES: RegMilestone[] = [
  {
    date: "2022-05-04",
    short: "NSM-10",
    full: "National Security Memorandum 10 — Promoting U.S. Leadership in Quantum Computing While Mitigating Risks to Vulnerable Cryptographic Systems",
    impact: "Directs federal NSS migration to PQC and inventory of vulnerable systems.",
    binding: "binding",
  },
  {
    date: "2022-09-07",
    short: "CNSA 2.0 published",
    full: "NSA Commercial National Security Algorithm Suite 2.0 (initial release; Apr 2024 timeline update)",
    impact: "Replaces CNSA 1.0 / Suite B for National Security Systems with ML-KEM-1024, ML-DSA-87, SLH-DSA-256, AES-256, SHA-384/512.",
    binding: "binding",
  },
  {
    date: "2022-11-18",
    short: "OMB M-23-02",
    full: "OMB M-23-02 — Migrating to Post-Quantum Cryptography",
    impact: "Federal civil agencies must inventory cryptographic systems and report annual PQC migration progress to OMB / ONCD.",
    binding: "binding",
  },
  {
    date: "2023-08-21",
    short: "CISA QR PQC",
    full: "CISA / NSA / NIST — Quantum-Readiness: Migration to Post-Quantum Cryptography",
    impact: "Inventory + risk-prioritization guidance for critical infrastructure (incl. energy, water).",
    binding: "advisory",
  },
  {
    date: "2024-08-13",
    short: "FIPS 203/204/205",
    full: "NIST FIPS 203 (ML-KEM), 204 (ML-DSA), 205 (SLH-DSA) — final standards",
    impact: "PQC algorithms are now FIPS-approved and procurable.",
    binding: "binding",
  },
  {
    date: "2024-11-12",
    short: "NIST IR 8547 IPD",
    full: "NIST IR 8547 — Transition to Post-Quantum Cryptography Standards (initial public draft)",
    impact: "Deprecate RSA / ECC ≤112-bit equivalent in 2030; disallow in 2035.",
    binding: "draft",
  },
  {
    date: "2027-01-01",
    short: "CNSA 2.0 prefer",
    full: "CNSA 2.0 — software & services SHOULD use PQC by Jan 2027",
    impact: "NSS owners are expected to begin selecting PQC-capable software & services for new acquisitions per the CNSA 2.0 transition guidance.",
    binding: "binding",
  },
  {
    date: "2030-01-01",
    short: "CNSA 2.0 software exclusive",
    full: "CNSA 2.0 — software, services, networking equipment MUST use PQC by Jan 2030",
    impact: "Hard deadline for NSS software stacks. Concurrent with NIST IR 8547 deprecation of RSA/ECC.",
    binding: "binding",
  },
  {
    date: "2033-01-01",
    short: "CNSA 2.0 hardware exclusive",
    full: "CNSA 2.0 — niche / legacy hardware MUST use PQC by Jan 2033",
    impact: "Final deadline. Field devices, RTUs, SIS bound by this date for NSS-adjacent OT.",
    binding: "binding",
  },
  {
    date: "2035-01-01",
    short: "NIST disallow",
    full: "NIST IR 8547 — RSA / ECC at ≤112-bit quantum-equivalent strength DISALLOWED",
    impact: "Federal use prohibited; commercial-best-practice baseline.",
    binding: "draft",
  },
];

// ── Wave plan ───────────────────────────────────────────────────────────────
// Four migration waves. Wave dates anchored to real CNSA 2.0 milestones so a
// utility can defend the schedule in front of an auditor.

export type WaveId = 1 | 2 | 3 | 4;

export interface Wave {
  id: WaveId;
  label: string;
  /** End-of-wave target date. */
  target: string;
  /** Plain-English window for UI. */
  window: string;
  rationale: string;
  /** Citations a utility can quote. */
  cite: string[];
}

export const WAVES: Wave[] = [
  {
    id: 1,
    label: "Wave 1 · Quick wins (high HNDL, low difficulty)",
    target: "2026-12-31",
    window: "Now → end-2026",
    rationale: "Burn down the highest harvest-now-decrypt-later exposure on assets we already know how to patch (servers, bastions, firewalls). Buys credibility for the harder waves.",
    cite: ["CISA Quantum-Readiness §3 (inventory then prioritize)", "OMB M-23-02 §III (annual progress)"],
  },
  {
    id: 2,
    label: "Wave 2 · CNSA 2.0 'prefer' compliance",
    target: "2027-12-31",
    window: "2027",
    rationale: "Begin deploying PQC on the rest of the software estate ahead of the CNSA 2.0 'prefer' milestone (Jan 2027). Includes hybrid TLS / IKEv2 across HMIs, gateways, NGFWs.",
    cite: ["CNSA 2.0 — software & services SHOULD use PQC by 2027", "NIST IR 8547 IPD §5"],
  },
  {
    id: 3,
    label: "Wave 3 · CNSA 2.0 software/network exclusive",
    target: "2029-12-31",
    window: "2028 → 2029",
    rationale: "Close out PLCs, RTUs, vendor RMT, and engineering workstations before the 2030 hard deadline for software & networking equipment. Coordinate with vendor firmware roadmaps.",
    cite: ["CNSA 2.0 — exclusive PQC for software/network equipment by 2030", "NIST IR 8547 IPD — deprecate 2030"],
  },
  {
    id: 4,
    label: "Wave 4 · CNSA 2.0 niche/legacy hardware",
    target: "2032-12-31",
    window: "2030 → 2032",
    rationale: "Field devices and SIS — the assets that often only get PQC at hardware refresh. Close out before the 2033 niche/legacy hardware exclusive date.",
    cite: ["CNSA 2.0 — exclusive PQC for niche/legacy hardware by 2033", "IEC 61508 §7.4 / IEC 61511 §11 (SIS re-validation)"],
  },
];

// ── Scoring ─────────────────────────────────────────────────────────────────
// priority = HNDL_score / difficulty_tier
//   - HNDL captures urgency (data lifetime × confidentiality × algo break).
//   - Dividing by difficulty surfaces "high-impact, easy" first.
//
// Wave assignment combines HNDL band + difficulty:
//   tier 1–2 + HNDL ≥ moderate         → Wave 1
//   tier 1–2 + HNDL low/none, OR
//     tier 3 + HNDL ≥ moderate          → Wave 2
//   tier 3 + HNDL low/none, OR
//     tier 4 + any HNDL                 → Wave 3
//   tier 5 + any HNDL                   → Wave 4
// Then escalate one wave earlier if HNDL is critical.

export type HndlBand = "none" | "low" | "moderate" | "high" | "critical";

export function priorityScore(hndlScore: number, difficultyTier: number): number {
  const t = Math.max(1, Math.min(5, difficultyTier));
  return Math.round((hndlScore / t) * 10) / 10;
}

export function assignWave(
  hndlBand: HndlBand,
  difficultyTier: 1 | 2 | 3 | 4 | 5,
): WaveId {
  const highHndl = hndlBand === "high" || hndlBand === "critical" || hndlBand === "moderate";
  let wave: WaveId;
  if (difficultyTier <= 2 && highHndl) wave = 1;
  else if (difficultyTier <= 2) wave = 2;
  else if (difficultyTier === 3 && highHndl) wave = 2;
  else if (difficultyTier === 3) wave = 3;
  else if (difficultyTier === 4) wave = 3;
  else wave = 4;
  // Critical-HNDL escalation: pull one wave earlier (but never above Wave 1).
  if (hndlBand === "critical" && wave > 1) {
    wave = (wave - 1) as WaveId;
  }
  return wave;
}

export function lookupDifficulty(type: OTAssetType): DifficultyTier {
  return DIFFICULTY[type];
}

// ── CBOM 1.6 import ─────────────────────────────────────────────────────────
// Reads a CycloneDX 1.6 CBOM as exported by /pqc-inventory. The export
// stores asset metadata under each component's `properties` array (keys
// prefixed `kojie:`) so we can round-trip without inventing new fields.

export interface ImportedAsset {
  id: string;
  name: string;
  type: OTAssetType;
  zone: string;
  lifetimeYears: number;
  confidentiality: "low" | "moderate" | "high" | "critical";
  algorithmIds: string[];
}

interface CbomProperty { name: string; value: string }
interface CbomComponent {
  "bom-ref"?: string;
  name?: string;
  properties?: CbomProperty[];
  cryptoProperties?: {
    algorithmProperties?: {
      executionEnvironment?: string;
      parameterSetIdentifier?: string;
    };
  };
}
interface CbomDoc {
  bomFormat?: string;
  specVersion?: string;
  components?: CbomComponent[];
}

const CONF_VALUES = new Set(["low", "moderate", "high", "critical"]);
const ASSET_TYPES = new Set<string>([
  "hmi", "historian", "rtu", "plc", "ews", "jump-server", "gateway",
  "field-device", "safety-system", "ot-firewall", "engineering-workstation",
  "vendor-rmt",
]);

export interface ImportResult {
  assets: ImportedAsset[];
  warnings: string[];
}

/**
 * Import a CycloneDX 1.6 CBOM as written by /pqc-inventory.
 *
 * That writer does not emit a parent "asset" component — instead, each
 * cryptographic-asset component carries the asset metadata under
 * properties (`ot:asset-type`, `ot:zone`, `ot:data-lifetime-years`,
 * `ot:confidentiality`) and the asset name is stored under
 * `cryptoProperties.algorithmProperties.executionEnvironment`. The bom-ref
 * follows the convention `${assetId}:${algoId}` (or
 * `${assetId}:unknown:${id}`), so we group by the asset-id prefix.
 */
export function importCbom(json: unknown): ImportResult {
  const warnings: string[] = [];
  if (!json || typeof json !== "object") {
    return { assets: [], warnings: ["Input is not a JSON object."] };
  }
  const doc = json as CbomDoc;
  if (doc.bomFormat !== "CycloneDX") {
    warnings.push(`bomFormat is "${doc.bomFormat ?? "missing"}" — expected "CycloneDX".`);
  }
  if (doc.specVersion && !doc.specVersion.startsWith("1.6")) {
    warnings.push(`specVersion "${doc.specVersion}" — written for 1.6; some fields may not parse.`);
  }
  const components = Array.isArray(doc.components) ? doc.components : [];
  const assets: Record<string, ImportedAsset> = {};

  for (const c of components) {
    const ref = c["bom-ref"];
    if (!ref) continue;
    const props: Record<string, string> = Object.fromEntries((c.properties ?? []).map(p => [p.name, p.value]));
    const assetType = props["ot:asset-type"];
    if (!assetType || !ASSET_TYPES.has(assetType)) continue;

    // Asset id = portion of bom-ref before the first colon.
    const assetId = ref.split(":")[0];
    if (!assetId) continue;

    if (!assets[assetId]) {
      const rawLifetime = props["ot:data-lifetime-years"];
      const rawConf = props["ot:confidentiality"];
      const rawName = c.cryptoProperties?.algorithmProperties?.executionEnvironment;
      const rawZone = props["ot:zone"];

      let lifetime = Number(rawLifetime ?? "");
      if (!Number.isFinite(lifetime) || lifetime <= 0) {
        warnings.push(`Asset "${assetId}": missing/invalid ot:data-lifetime-years (got "${rawLifetime ?? "missing"}") — defaulted to 1 year.`);
        lifetime = 1;
      }
      let conf = rawConf;
      if (!conf || !CONF_VALUES.has(conf)) {
        warnings.push(`Asset "${assetId}": missing/invalid ot:confidentiality (got "${rawConf ?? "missing"}") — defaulted to moderate.`);
        conf = "moderate";
      }
      let name = rawName;
      if (!name) {
        warnings.push(`Asset "${assetId}": missing executionEnvironment (asset name) — labelled "Unnamed asset".`);
        name = "Unnamed asset";
      }
      let zone = rawZone;
      if (!zone) {
        warnings.push(`Asset "${assetId}": missing ot:zone — defaulted to "Level-2 (Control LAN)".`);
        zone = "Level-2 (Control LAN)";
      }

      assets[assetId] = {
        id: assetId,
        name,
        type: assetType as OTAssetType,
        zone,
        lifetimeYears: lifetime,
        confidentiality: conf as ImportedAsset["confidentiality"],
        algorithmIds: [],
      };
    }
    // Algorithm id: prefer parameterSetIdentifier, else parse from bom-ref.
    const paramId = c.cryptoProperties?.algorithmProperties?.parameterSetIdentifier;
    let algoId = paramId;
    if (!algoId) {
      // bom-ref is `${assetId}:${algoId}` OR `${assetId}:unknown:${id}`.
      const tail = ref.slice(assetId.length + 1);
      algoId = tail.startsWith("unknown:") ? tail.slice("unknown:".length) : tail;
    }
    if (algoId) assets[assetId].algorithmIds.push(algoId);
  }

  const list = Object.values(assets);
  if (list.length === 0) {
    warnings.push("No `ot:asset-type` components found. Was this CBOM exported from the Kojie PQC Inventory tool?");
  }
  return { assets: list, warnings };
}
