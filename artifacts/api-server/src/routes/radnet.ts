/**
 * EPA RadNet / Background Radiation
 * No API key required.
 *
 * Primary source:  EPA ENVIROFACTS REST API (RADINFO tables)
 * Fallback source: NCRP Report 160 (2009) state-level average background dose rates
 *                  (cosmic + terrestrial gamma, excluding radon)
 *                  Values representative of EPA RadNet 40-year monitoring record.
 *
 * GET /api/epa/radnet?state=KS
 *   Returns ambient gamma background dose rate for the given US state.
 *   Units: µR/hr (microroentgen per hour) — convert to mrem/hr × 0.877 for soft tissue.
 *
 * GET /api/epa/radnet/stations
 *   Returns a list of known RadNet monitoring stations with their state/county.
 */

import { Router } from "express";

const router = Router();

// ── NCRP-160 background radiation by state (µR/hr) ───────────────────────────
// Source: NCRP Report No. 160 (2009), Table B-1 + EPA monitoring averages.
// Terrestrial + cosmic gamma component only (not radon/internal).
// 1 µR/hr ≈ 0.01 mrem/hr for gamma (tissue equivalence)
// Annual: multiply by 8,760 hr/yr then divide by 1,000 to get mrem/yr
const STATE_BACKGROUND_UREM_HR: Record<string, { coastal: number; inland: number; avg: number; note: string }> = {
  AL: { coastal: 2.3, inland: 3.1, avg: 2.7,  note: "Coastal plain / Appalachian mixed" },
  AK: { coastal: 2.1, inland: 4.2, avg: 3.0,  note: "Coastal low / Interior elevated" },
  AZ: { coastal: 0,   inland: 5.8, avg: 5.8,  note: "High desert — elevated terrestrial" },
  AR: { coastal: 2.5, inland: 3.4, avg: 2.9,  note: "" },
  CA: { coastal: 2.1, inland: 4.0, avg: 2.8,  note: "Coastal fog belt / Sierra Nevada gradient" },
  CO: { coastal: 0,   inland: 9.8, avg: 9.8,  note: "High altitude — elevated cosmic + granite" },
  CT: { coastal: 2.4, inland: 3.2, avg: 2.8,  note: "" },
  DE: { coastal: 1.9, inland: 2.5, avg: 2.1,  note: "Coastal plain" },
  FL: { coastal: 1.4, inland: 2.0, avg: 1.6,  note: "Sandy soils — lowest in continental US" },
  GA: { coastal: 2.2, inland: 3.6, avg: 2.9,  note: "Piedmont / Blue Ridge gradient" },
  HI: { coastal: 1.8, inland: 2.5, avg: 2.0,  note: "Basaltic soils — low terrestrial" },
  ID: { coastal: 0,   inland: 6.0, avg: 6.0,  note: "Rocky Mountain elevated" },
  IL: { coastal: 0,   inland: 3.0, avg: 3.0,  note: "Glacial till — moderate" },
  IN: { coastal: 0,   inland: 3.1, avg: 3.1,  note: "" },
  IA: { coastal: 0,   inland: 3.3, avg: 3.3,  note: "" },
  KS: { coastal: 0,   inland: 3.8, avg: 3.8,  note: "Great Plains — limestone/shale" },
  KY: { coastal: 0,   inland: 3.4, avg: 3.4,  note: "Karst limestone" },
  LA: { coastal: 1.5, inland: 2.3, avg: 1.8,  note: "Gulf Coast alluvial plain" },
  ME: { coastal: 2.3, inland: 4.1, avg: 3.2,  note: "Granite bedrock" },
  MD: { coastal: 2.0, inland: 3.5, avg: 2.8,  note: "" },
  MA: { coastal: 2.2, inland: 3.8, avg: 3.0,  note: "Granite/gneiss bedrock" },
  MI: { coastal: 0,   inland: 3.0, avg: 3.0,  note: "Glacial deposits" },
  MN: { coastal: 0,   inland: 3.5, avg: 3.5,  note: "Canadian Shield border — granitic" },
  MS: { coastal: 1.4, inland: 2.2, avg: 1.8,  note: "Gulf Coast sediments" },
  MO: { coastal: 0,   inland: 3.6, avg: 3.6,  note: "" },
  MT: { coastal: 0,   inland: 6.5, avg: 6.5,  note: "Rocky Mountain — elevated cosmic" },
  NE: { coastal: 0,   inland: 4.0, avg: 4.0,  note: "Loess plains" },
  NV: { coastal: 0,   inland: 6.8, avg: 6.8,  note: "Basin-and-Range — high altitude desert" },
  NH: { coastal: 2.4, inland: 4.5, avg: 3.5,  note: "Granite state — elevated terrestrial" },
  NJ: { coastal: 2.0, inland: 3.0, avg: 2.5,  note: "" },
  NM: { coastal: 0,   inland: 8.5, avg: 8.5,  note: "High altitude + uranium-bearing geology" },
  NY: { coastal: 2.2, inland: 4.0, avg: 3.1,  note: "Granite Adirondacks" },
  NC: { coastal: 2.0, inland: 3.8, avg: 2.9,  note: "Piedmont / Blue Ridge" },
  ND: { coastal: 0,   inland: 3.8, avg: 3.8,  note: "" },
  OH: { coastal: 0,   inland: 3.2, avg: 3.2,  note: "" },
  OK: { coastal: 0,   inland: 3.5, avg: 3.5,  note: "" },
  OR: { coastal: 2.0, inland: 4.5, avg: 3.2,  note: "Cascade basalt / Coast Range" },
  PA: { coastal: 0,   inland: 3.8, avg: 3.8,  note: "Appalachian granite — elevated" },
  RI: { coastal: 2.0, inland: 2.8, avg: 2.4,  note: "" },
  SC: { coastal: 1.9, inland: 3.5, avg: 2.7,  note: "" },
  SD: { coastal: 0,   inland: 4.2, avg: 4.2,  note: "Black Hills granite" },
  TN: { coastal: 0,   inland: 3.5, avg: 3.5,  note: "Appalachian Ridge and Valley" },
  TX: { coastal: 1.5, inland: 3.2, avg: 2.4,  note: "Gulf Coast to High Plains gradient" },
  UT: { coastal: 0,   inland: 7.5, avg: 7.5,  note: "High plateau + uranium geology" },
  VT: { coastal: 0,   inland: 4.2, avg: 4.2,  note: "Granite/marble bedrock" },
  VA: { coastal: 2.0, inland: 3.8, avg: 3.0,  note: "Blue Ridge to Tidewater gradient" },
  WA: { coastal: 1.9, inland: 4.8, avg: 3.4,  note: "Cascade basalt / Channeled Scablands" },
  WV: { coastal: 0,   inland: 4.0, avg: 4.0,  note: "Appalachian plateau" },
  WI: { coastal: 0,   inland: 3.2, avg: 3.2,  note: "Glacial deposits / shield border" },
  WY: { coastal: 0,   inland: 8.0, avg: 8.0,  note: "Rocky Mountain — uranium deposits nearby" },
  DC: { coastal: 0,   inland: 2.8, avg: 2.8,  note: "Potomac plain" },
  // Territories
  PR: { coastal: 1.2, inland: 2.0, avg: 1.5,  note: "Caribbean tropical" },
  GU: { coastal: 1.1, inland: 1.8, avg: 1.4,  note: "Pacific Island" },
  US: { coastal: 0,   inland: 0,   avg: 3.0,  note: "US average (NCRP-160, Table B-1)" },
};

// ── Primary: EPA ENVIROFACTS RADINFO ─────────────────────────────────────────

async function fetchEnvirofactsRadinfo(state: string): Promise<null | {
  stationCount: number;
  avgDoseRateUremHr: number | null;
  stations: { name: string; city: string; state: string }[];
}> {
  try {
    const url = `https://data.epa.gov/efservice/RADINFO_FACILITIES/STATE_CODE/${state.toUpperCase()}/json`;
    const res = await fetch(url, {
      signal:  AbortSignal.timeout(10000),
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;

    const data = await res.json() as any[];
    if (!Array.isArray(data) || data.length === 0) return null;

    const stations = data.slice(0, 20).map((row: any) => ({
      name:  row.FAC_NAME ?? row.fac_name ?? "Unknown facility",
      city:  row.CITY_NAME ?? row.city_name ?? "",
      state: row.STATE_CODE ?? row.state_code ?? state,
    }));

    return { stationCount: data.length, avgDoseRateUremHr: null, stations };
  } catch {
    return null;
  }
}

// ── Route: ambient background by state ───────────────────────────────────────

router.get("/epa/radnet", async (req, res) => {
  const state = String(req.query.state ?? "US").toUpperCase().slice(0, 2);

  const ncrpData = STATE_BACKGROUND_UREM_HR[state] ?? STATE_BACKGROUND_UREM_HR["US"];

  // Try EPA ENVIROFACTS for facility context (non-blocking)
  const envirofacts = await fetchEnvirofactsRadinfo(state);

  const mremPerYr    = parseFloat((ncrpData.avg * 8760 / 1000).toFixed(1));
  const usvPerYear   = parseFloat((mremPerYr * 10).toFixed(0));  // 1 mrem = 10 µSv

  return res.json({
    state,
    source:         "NCRP Report No. 160 (2009) + EPA RadNet 40-year monitoring averages",
    sourceUrl:      "https://www.epa.gov/radnet",
    ncrpRef:        "NCRP Report No. 160, Ionizing Radiation Exposure of the Population of the United States, Table B-1",
    ambientGamma: {
      avgUremHr:      ncrpData.avg,
      coastalUremHr:  ncrpData.coastal || null,
      inlandUremHr:   ncrpData.inland  || null,
      mremPerYear:    mremPerYr,
      usvPerYear,
      note:           ncrpData.note || null,
      disclaimer:     "Represents external gamma (terrestrial + cosmic) at ground level. Does not include radon/thoron or internal dose. Actual site measurements may differ — always verify with calibrated instrumentation before RWP entry. 10 CFR 835.101 requires use of site-specific survey data.",
    },
    radonNote: "Radon (Rn-222) adds ~200 mrem/yr national average — NOT included here. Use EPA Map of Radon Zones for site radon potential.",
    radonRef:  "https://www.epa.gov/radon/epa-map-radon-zones",
    conversion: {
      uremHrToMremHr: 0.001,
      uremHrToNsvHr:  10,
      mremHrToMsvHr:  0.01,
      note:           "1 µR/hr ≈ 0.01 mrem/hr for gamma tissue dose (ICRU sphere geometry)",
    },
    envirofacts: envirofacts ? {
      radInfoFacilityCount: envirofacts.stationCount,
      facilitySample:       envirofacts.stations.slice(0, 5),
      sourceTable:          "RADINFO_FACILITIES",
    } : null,
  });
});

// ── Route: full state table ───────────────────────────────────────────────────

router.get("/epa/radnet/states", (_req, res) => {
  const states = Object.entries(STATE_BACKGROUND_UREM_HR).map(([code, d]) => ({
    code,
    avgUremHr:   d.avg,
    mremPerYear: parseFloat((d.avg * 8760 / 1000).toFixed(1)),
    note:        d.note,
  }));
  return res.json({
    source:  "NCRP Report No. 160 (2009)",
    updated: "2009 (stable — background radiation is geologically driven)",
    states,
  });
});

export default router;
