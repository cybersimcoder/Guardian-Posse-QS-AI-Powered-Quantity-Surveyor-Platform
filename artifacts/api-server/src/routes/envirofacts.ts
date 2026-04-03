/**
 * EPA ECHO Facility Lookup — No API key required.
 *
 * Uses EPA's ECHO (Enforcement and Compliance History Online) public API:
 *   Step 1: echo_rest_services.get_facilities → returns QueryID + summary
 *   Step 2: echo_rest_services.get_download?output=CSV → actual facility list
 *
 * Useful for Guardian QS project setup — auto-populates facility name, address,
 * and EPA program status (RCRA hazardous waste, CAA air, CWA water, TRI, SDWA).
 *
 * GET /api/epa/facility?zip=66160
 * GET /api/epa/facility?address=3901+Rainbow+Blvd+Kansas+City+KS+66160
 * GET /api/epa/facility?state=KS&name=university+of+kansas
 */

import { Router } from "express";

const router = Router();

const ECHO_BASE    = "https://echodata.epa.gov/echo";
const TIMEOUT_MS   = 15_000;

// ── NAICS / SIC codes associated with radiation/nuclear work ─────────────────
const NUCLEAR_NAICS = new Set([
  "221113", // Nuclear Electric Power Generation
  "236220", // Commercial and Institutional Building Construction (nuclear cleanup)
  "562112", // Hazardous Waste Collection
  "562119", // Other Waste Collection
  "562211", // Hazardous Waste Treatment and Disposal
  "562212", // Solid Waste Landfills
  "562219", // Other Nonhazardous Waste Treatment and Disposal
  "621610", // Home Health Care Services
  "622110", // General Medical and Surgical Hospitals
  "923110", // Administration of Education Programs
  "924110", // Administration of Air and Water Resource Programs
  "924120", // Administration of Conservation Programs
  "925120", // Administration of Urban Planning Programs
  "928110", // National Security
]);

const NUCLEAR_SIC = new Set([
  "4911", // Electric Services
  "4991", // Cogeneration Services
  "7389", // Services-Equipment Rental & Leasing
  "8011", // Offices and Clinics of Doctors of Medicine
  "8062", // General Medical & Surgical Hospitals
  "8099", // Health Services, NEC (includes radiation therapy)
  "8711", // Engineering Services
  "8731", // Commercial Physical & Biological Research
  "8999", // Services, NEC
]);

// ── Geocode address via Census Bureau ─────────────────────────────────────────

async function geocodeAddress(address: string): Promise<{ zip: string; lat: number; lon: number } | null> {
  try {
    const url = `https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?address=${encodeURIComponent(address)}&benchmark=Public_AR_Current&format=json`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8_000) });
    const data = await res.json() as any;
    const match = data?.result?.addressMatches?.[0];
    if (!match) return null;
    const zipMatch = match.matchedAddress?.match(/\b(\d{5})\b/);
    return {
      zip: zipMatch?.[1] ?? "",
      lat: match.coordinates?.y ?? 0,
      lon: match.coordinates?.x ?? 0,
    };
  } catch { return null; }
}

// ── Parse CSV line respecting quoted fields ───────────────────────────────────

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let cur = "", inQuote = false;
  for (const ch of line) {
    if (ch === '"') { inQuote = !inQuote; }
    else if (ch === "," && !inQuote) { fields.push(cur.trim()); cur = ""; }
    else { cur += ch; }
  }
  fields.push(cur.trim());
  return fields;
}

// ── ECHO two-step query ───────────────────────────────────────────────────────

type EchoQueryParams = {
  zip?:    string;
  state?:  string;
  name?:   string;
  lat?:    number;
  lon?:    number;
  radius?: number; // miles
};

async function echoQuery(params: EchoQueryParams): Promise<{
  queryId:    string;
  totalCount: number;
  rcraCount:  number;
  triCount:   number;
  facilities: EpaFacilityRecord[];
} | null> {
  try {
    const qs = new URLSearchParams({ output: "JSON" });
    if (params.zip)    qs.set("p_zip",    params.zip);
    if (params.state)  qs.set("p_st",     params.state.toUpperCase());
    if (params.name)   qs.set("p_fn",     params.name);
    if (params.lat && params.lon && params.radius) {
      qs.set("p_lat",    params.lat.toFixed(6));
      qs.set("p_long",   params.lon.toFixed(6));
      qs.set("p_radius", params.radius.toString());
    }

    const step1Url = `${ECHO_BASE}/echo_rest_services.get_facilities?${qs}`;
    const step1Res = await fetch(step1Url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!step1Res.ok) return null;

    const step1 = await step1Res.json() as any;
    const r     = step1?.Results;
    if (!r || r.Error) return null;

    const queryId    = r.QueryID ?? "";
    const totalCount = parseInt(r.QueryRows ?? "0", 10);
    const rcraCount  = parseInt(r.RCRRows   ?? "0", 10);
    const triCount   = parseInt(r.TRIRows   ?? "0", 10);

    if (!queryId || totalCount === 0) {
      return { queryId, totalCount: 0, rcraCount: 0, triCount: 0, facilities: [] };
    }

    // Step 2 — download CSV
    const step2Url = `${ECHO_BASE}/echo_rest_services.get_download?output=CSV&qid=${queryId}`;
    const step2Res = await fetch(step2Url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!step2Res.ok) return { queryId, totalCount, rcraCount, triCount, facilities: [] };

    const csvText = await step2Res.text();
    const lines   = csvText.trim().split("\n").filter(l => l.trim());
    if (lines.length < 2) return { queryId, totalCount, rcraCount, triCount, facilities: [] };

    const header   = parseCsvLine(lines[0]);
    const nameIdx  = header.findIndex(h => h.toLowerCase().includes("facname"));
    const strtIdx  = header.findIndex(h => h.toLowerCase().includes("facstreet"));
    const cityIdx  = header.findIndex(h => h.toLowerCase().includes("faccity"));
    const stIdx    = header.findIndex(h => h.toLowerCase().includes("facstate"));
    const zipIdx   = header.findIndex(h => h.toLowerCase().includes("faczip"));
    const regIdx   = header.findIndex(h => h.toLowerCase().includes("registryid"));
    const lonIdx   = header.findIndex(h => h.toLowerCase().includes("faclong"));
    const latIdx   = header.findIndex(h => h.toLowerCase().includes("faclat"));
    const naicsIdx = header.findIndex(h => h.toLowerCase().includes("naics"));
    const sicIdx   = header.findIndex(h => h.toLowerCase().includes("sic"));
    const rcraIdx  = header.findIndex(h => h.toLowerCase().includes("rcraid") || h.toLowerCase().includes("rcrids"));
    const triIdx   = header.findIndex(h => h.toLowerCase().includes("triid"));

    const facilities: EpaFacilityRecord[] = lines.slice(1).map(line => {
      const fields = parseCsvLine(line);
      const naics  = fields[naicsIdx] ?? "";
      const sic    = fields[sicIdx]   ?? "";
      const programs: string[] = [];
      if (fields[rcraIdx])   programs.push("RCRA");
      if (fields[triIdx])    programs.push("TRI");

      const naicsCodes = naics.split(";").map(s => s.trim()).filter(Boolean);
      const sicCodes   = sic.split(";").map(s => s.trim()).filter(Boolean);
      const isNuclear  = naicsCodes.some(n => NUCLEAR_NAICS.has(n)) || sicCodes.some(s => NUCLEAR_SIC.has(s));

      return {
        epaId:        fields[regIdx]  ?? null,
        name:         fields[nameIdx] ?? "Unknown",
        address:      fields[strtIdx] ?? "",
        city:         fields[cityIdx] ?? "",
        state:        fields[stIdx]   ?? "",
        zip:          fields[zipIdx]  ?? "",
        programs,
        naicsCodes,
        sicCodes,
        radInfo:      isNuclear,
        rcraHazWaste: (fields[rcraIdx] ?? "") !== "",
        latitude:     latIdx >= 0  ? parseFloat(fields[latIdx])  || null : null,
        longitude:    lonIdx >= 0  ? parseFloat(fields[lonIdx])  || null : null,
      };
    }).filter(f => f.name && f.name !== "Unknown");

    return { queryId, totalCount, rcraCount, triCount, facilities };
  } catch {
    return null;
  }
}

// ── Types ─────────────────────────────────────────────────────────────────────

interface EpaFacilityRecord {
  epaId:        string | null;
  name:         string;
  address:      string;
  city:         string;
  state:        string;
  zip:          string;
  programs:     string[];
  naicsCodes:   string[];
  sicCodes:     string[];
  radInfo:      boolean;
  rcraHazWaste: boolean;
  latitude:     number | null;
  longitude:    number | null;
}

// ── Route ─────────────────────────────────────────────────────────────────────

router.get("/epa/facility", async (req, res) => {
  try {
    const { address, zip, state, name } = req.query as Record<string, string | undefined>;

    if (!address && !zip && !state && !name) {
      return res.status(400).json({
        error:   "Provide at least one of: address, zip, state, name",
        example: "/api/epa/facility?zip=66160",
      });
    }

    let resolvedZip   = zip?.replace(/\D/g, "").slice(0, 5) ?? undefined;
    let resolvedState = state?.toUpperCase().slice(0, 2)    ?? undefined;
    let geocode: { zip: string; lat: number; lon: number } | null = null;

    // Extract zip embedded in address string (user intent takes priority over geocoder)
    if (address && !resolvedZip) {
      const zipInAddr = address.match(/\b(\d{5})(?:-\d{4})?\b/);
      if (zipInAddr) resolvedZip = zipInAddr[1];
    }

    // Geocode for lat/lon (used as fallback when zip unknown)
    if (address && !resolvedZip) {
      geocode     = await geocodeAddress(address);
      resolvedZip = geocode?.zip || resolvedZip;
    } else if (address && resolvedZip) {
      // Still geocode for lat/lon (used if zip query returns no results)
      geocode = await geocodeAddress(address);
    }

    const params: EchoQueryParams = {};
    if (resolvedZip)           params.zip   = resolvedZip;
    if (resolvedState && !resolvedZip) params.state = resolvedState;
    if (name)                  params.name  = name;
    if (!resolvedZip && geocode?.lat && geocode?.lon) {
      params.lat    = geocode.lat;
      params.lon    = geocode.lon;
      params.radius = 1;
    }

    const result = await echoQuery(params);

    if (!result) {
      return res.status(502).json({
        error:     "EPA ECHO API unavailable",
        echoUrl:   `https://echo.epa.gov/facilities/facility-search/results?p_zip=${resolvedZip ?? ""}`,
        fallback:  "Use the ECHO facility search directly to find EPA records for this site.",
      });
    }

    // Sort: nuclear/RCRA first
    const sorted = [...result.facilities].sort((a, b) => {
      const aScore = (a.radInfo ? 2 : 0) + (a.rcraHazWaste ? 1 : 0);
      const bScore = (b.radInfo ? 2 : 0) + (b.rcraHazWaste ? 1 : 0);
      return bScore - aScore;
    });

    return res.json({
      source:    "EPA ECHO (Enforcement and Compliance History Online)",
      sourceUrl: "https://echo.epa.gov",
      echoSearchUrl: `https://echo.epa.gov/facilities/facility-search/results?p_zip=${resolvedZip ?? ""}`,
      query:     { address: address ?? null, zip: resolvedZip ?? null, state: resolvedState ?? null, name: name ?? null },
      summary: {
        totalFacilities: result.totalCount,
        rcraHazWaste:    result.rcraCount,
        triReporting:    result.triCount,
      },
      count:     sorted.length,
      facilities: sorted,
      note: "radInfo=true: facility has NAICS/SIC codes associated with nuclear/medical/research activities. rcraHazWaste=true: facility is a RCRA hazardous waste generator/handler. Programs listed (RCRA, TRI) are cross-program flags from ECHO.",
    });
  } catch (err: any) {
    console.error("[EPA-Facility] Error:", err?.message);
    return res.status(500).json({ error: "Internal error querying EPA ECHO" });
  }
});

export default router;
