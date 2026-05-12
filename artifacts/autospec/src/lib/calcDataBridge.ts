// ─────────────────────────────────────────────────────────────────────────────
// AutoSpec → Guardian / Kojie cross-app bridges (R12)
//
// Mirrors the writer-side architecture in
// `kojie-tools/src/lib/calcDataBridge.ts`:
//   • Each handoff goes through a `makeBridge<T>(key, name, validator)`
//     factory so the validator is a single source of truth used by both the
//     writer-side dev assertion and the (eventual) typed reader.
//   • `save()` runs the validator in development mode (`import.meta.env.DEV`)
//     and aborts the write with a console.error if the would-be payload
//     fails an invariant. Production behaviour is unchanged: the write
//     proceeds and the reader-side validator catches & self-heals.
//   • TTL is 24 hours — stale payloads are cleared on read.
//
// Two bridges are registered today; the registry-driven Active Bridges card
// in Guardian QS picks them up automatically once their entries are added
// to `bridgeReaders.ts::BRIDGE_REGISTRY`.
// ─────────────────────────────────────────────────────────────────────────────

const TTL_MS = 24 * 60 * 60 * 1000;

const v = {
  finiteNum:   (x: unknown): x is number  => typeof x === "number" && Number.isFinite(x),
  posNum:      (x: unknown): x is number  => typeof x === "number" && Number.isFinite(x) && x > 0,
  nonNegNum:   (x: unknown): x is number  => typeof x === "number" && Number.isFinite(x) && x >= 0,
  nonNegInt:   (x: unknown): x is number  => typeof x === "number" && Number.isInteger(x) && x >= 0,
  str:         (x: unknown): x is string  => typeof x === "string",
  bool:        (x: unknown): x is boolean => typeof x === "boolean",
};

function save<T extends object>(
  key: string,
  data: T,
  validator?: (d: T & { _ts: number }) => boolean,
  bridgeName?: string,
): void {
  try {
    const payload = { ...data, _ts: Date.now() } as T & { _ts: number };
    if (import.meta.env.DEV && validator && !validator(payload)) {
      // eslint-disable-next-line no-console
      console.error(
        `[autospec calcDataBridge] writer-side validator FAILED for ${bridgeName ?? key}. ` +
        `Payload would be cleared on next read. Fix the writer.`,
        { key, payload },
      );
      return;
    }
    localStorage.setItem(key, JSON.stringify(payload));
  } catch {}
}

function load<T>(key: string, validator: (d: T & { _ts: number }) => boolean): (T & { _ts: number }) | null {
  const clear = () => { try { localStorage.removeItem(key); } catch {} };
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const data = JSON.parse(raw) as T & { _ts?: unknown };
    if (typeof data !== "object" || data === null
        || typeof data._ts !== "number" || !Number.isFinite(data._ts)) { clear(); return null; }
    const typed = data as T & { _ts: number };
    if (Date.now() - typed._ts > TTL_MS) { clear(); return null; }
    if (!validator(typed)) { clear(); return null; }
    return typed;
  } catch { clear(); return null; }
}

function makeBridge<T extends object>(
  key: string,
  bridgeName: string,
  validator: (d: T & { _ts: number }) => boolean,
) {
  return {
    save:  (data: T) => save<T>(key, data, validator, bridgeName),
    load:  () => load<T>(key, validator),
    clear: () => { try { localStorage.removeItem(key); } catch {} },
  };
}

// ── SIL PFD → Guardian Risk Register ─────────────────────────────────────────
// IEC 61511 / ISA-84: pfdTotal > 0 (zero PFD is unphysical — every SIF has
// some failure probability). RRF = 1/PFD; when pfdTotal is so small the
// reciprocal would overflow to Infinity, the writer normalises it to `null`
// so the JSON round-trip is stable. silAchieved is the band string from
// silLevel() ("—", "a", "1", "2", "3", "4").
//
// dc_pct is the diagnostic coverage percentage; per IEC 61511 the UI caps
// it at 99 (a 100% DC claim is not credible without proof by analysis).
export interface SilPfdBridgeData {
  pfdTotal: number;
  silAchieved: string;
  /** Risk Reduction Factor = 1/PFD. `null` represents +Infinity for stable JSON. */
  rrf: number | null;
  mttfD_yr: number;
  arch: string;
  dc_pct: number;
  componentCount: number;
}

const K_SIL_PFD = "autospec_bridge_sil_pfd";

export const bridgeSilPfd = makeBridge<SilPfdBridgeData>(K_SIL_PFD, "bridgeSilPfd", (d) =>
  v.posNum(d.pfdTotal) && v.str(d.silAchieved)
  // RRF is either a positive finite number (typical) or null (Infinity-equivalent
  // when pfdTotal is at the floating-point floor — rare but legitimate).
  && (d.rrf === null || v.posNum(d.rrf))
  && v.posNum(d.mttfD_yr) && v.str(d.arch)
  && v.nonNegNum(d.dc_pct) && d.dc_pct <= 99
  && v.nonNegInt(d.componentCount) && d.componentCount > 0);

// ── PSM Applicability → Guardian Compliance Dashboard ────────────────────────
// 29 CFR 1910.119: PSM applies iff ≥ 1 chemical exceeds its Appendix A TQ.
// EPA RMP (40 CFR Part 68) thresholds are a strict subset — RMP triggers
// imply PSM triggers. triggeredChems must be a subset of totalChemicals,
// and `psmTriggered` must agree with `triggeredChems.length > 0`.
export interface PsmBridgeData {
  facilityName: string;
  psmTriggered: boolean;
  rmpTriggered: boolean;
  triggeredChems: string[];
  totalChemicals: number;
}

const K_PSM = "autospec_bridge_psm_applicability";

export const bridgePsm = makeBridge<PsmBridgeData>(K_PSM, "bridgePsm", (d) =>
  v.str(d.facilityName)
  && v.bool(d.psmTriggered) && v.bool(d.rmpTriggered)
  && Array.isArray(d.triggeredChems) && v.nonNegInt(d.totalChemicals)
  && d.triggeredChems.length <= d.totalChemicals
  && d.triggeredChems.every((c: unknown) => typeof c === "string" && c.length > 0)
  // psmTriggered ⇔ at least one chem in the triggered list
  && (d.psmTriggered === (d.triggeredChems.length > 0))
  // RMP is a strict subset of PSM — RMP triggered ⇒ PSM must also be triggered
  && (!d.rmpTriggered || d.psmTriggered));
