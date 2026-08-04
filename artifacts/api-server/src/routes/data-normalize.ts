/**
 * POST /api/data/normalize
 *
 * AI-powered nuclear survey data normalization.
 * Accepts raw CSV text from any lab or instrument format.
 * Uses GPT to identify column semantics, then applies deterministic
 * unit conversion math to produce dpm/100cm² output ready for
 * MARSSIM DCGL comparison.
 */

import { Router } from "express";
import {
  resolveOpenAICompatEndpoint,
  adaptChatBodyForEndpoint,
  withoutJsonMode,
  extractJsonObject,
  resolveLocalTimeoutMs,
} from "../lib/localAiConfig.js";
import { normalizeOpenAIChatBody } from "../lib/openaiCompat.js";

const router = Router();

// ── Unit conversion factors to dpm/100cm² ─────────────────────────────────────
// Conversion from common nuclear reporting units → dpm/100cm² (MARSSIM standard)
// These are exact (Bq↔dpm) or NIST-defined (Ci↔Bq).
// CPM and bare-dpm conversions require instrument/collection efficiency (handled in conversion fn).

interface UnitConversion {
  factor: number;        // multiply raw value by this
  needsInstrEff: boolean;  // true if CPM (needs instrument efficiency)
  needsCollEff: boolean;   // true if total-activity unit (dpm from smear without /100cm² qualifier)
}

const SURFACE_UNITS: Record<string, UnitConversion> = {
  "dpm/100cm2":   { factor: 1,          needsInstrEff: false, needsCollEff: false },
  "dpm/100cm²":   { factor: 1,          needsInstrEff: false, needsCollEff: false },
  "dpm/100 cm2":  { factor: 1,          needsInstrEff: false, needsCollEff: false },
  "dpm/cm2":      { factor: 100,        needsInstrEff: false, needsCollEff: false },
  "dpm/cm²":      { factor: 100,        needsInstrEff: false, needsCollEff: false },
  "bq/100cm2":    { factor: 60,         needsInstrEff: false, needsCollEff: false },
  "bq/100cm²":    { factor: 60,         needsInstrEff: false, needsCollEff: false },
  "bq/cm2":       { factor: 6000,       needsInstrEff: false, needsCollEff: false },
  "bq/cm²":       { factor: 6000,       needsInstrEff: false, needsCollEff: false },
  "pci/100cm2":   { factor: 2.22,       needsInstrEff: false, needsCollEff: false },
  "pci/100cm²":   { factor: 2.22,       needsInstrEff: false, needsCollEff: false },
  "pci/cm2":      { factor: 222,        needsInstrEff: false, needsCollEff: false },
  "pci/cm²":      { factor: 222,        needsInstrEff: false, needsCollEff: false },
  "nci/100cm2":   { factor: 2220,       needsInstrEff: false, needsCollEff: false },
  "nci/cm2":      { factor: 222000,     needsInstrEff: false, needsCollEff: false },
  "uci/100cm2":   { factor: 2.22e6,     needsInstrEff: false, needsCollEff: false },
  "uci/cm2":      { factor: 2.22e8,     needsInstrEff: false, needsCollEff: false },
  // Lab reports total activity from smear (not divided by area or collection eff)
  "dpm":          { factor: 1,          needsInstrEff: false, needsCollEff: true  },
  "pci":          { factor: 2.22,       needsInstrEff: false, needsCollEff: true  },
  "bq":           { factor: 60,         needsInstrEff: false, needsCollEff: true  },
  "nci":          { factor: 2220,       needsInstrEff: false, needsCollEff: true  },
  // Field survey: counts per minute (needs instrument detection efficiency)
  "cpm":          { factor: 1,          needsInstrEff: true,  needsCollEff: false },
  // Direct dose-rate (dimensional mismatch — flagged, not converted)
  "mr/hr":        { factor: 0,          needsInstrEff: false, needsCollEff: false },
  "mrem/hr":      { factor: 0,          needsInstrEff: false, needsCollEff: false },
  "usv/hr":       { factor: 0,          needsInstrEff: false, needsCollEff: false },
  "ur/hr":        { factor: 0,          needsInstrEff: false, needsCollEff: false },
};

function normalizeUnitKey(raw: string): string {
  return raw.toLowerCase()
    .trim()
    .replace(/\s+/g, "")
    .replace(/²/g, "2")
    .replace(/·/g, "")
    .replace(/\bper\b/g, "/")
    .replace(/μ/g, "u")
    .replace(/µ/g, "u");
}

function convertToDpm100(
  value: number,
  unitRaw: string,
  instrEff: number,
  collEff: number,
  swabArea: number,
): { result: number | null; note: string } {
  const key = normalizeUnitKey(unitRaw);
  const conv = SURFACE_UNITS[key];

  if (!conv) {
    return { result: null, note: `Unrecognised unit: ${unitRaw}` };
  }
  if (conv.factor === 0) {
    return { result: null, note: `Dose-rate unit (${unitRaw}) cannot be directly converted to dpm/100cm²` };
  }

  let result = value * conv.factor;

  if (conv.needsInstrEff) {
    if (instrEff <= 0) return { result: null, note: "CPM conversion requires instrument efficiency > 0" };
    result = result / instrEff;
  }

  if (conv.needsCollEff) {
    if (collEff <= 0) return { result: null, note: "Total-activity unit requires collection efficiency > 0" };
    const areaFactor = swabArea / 100;
    result = result / (collEff * areaFactor);
  }

  return { result: Math.round(result * 100) / 100, note: "" };
}

// ── AI column detection ───────────────────────────────────────────────────────
async function detectColumns(
  headerRow: string[],
  sampleRows: string[][],
): Promise<Record<string, string>> {
  const endpoint = resolveOpenAICompatEndpoint();
  if (!endpoint.apiKey && !endpoint.isLocal) {
    return {};
  }

  const preview = [
    headerRow.join(" | "),
    ...sampleRows.slice(0, 5).map(r => r.join(" | ")),
  ].join("\n");

  const prompt = `You are a nuclear radiation survey data expert.
Analyse this CSV preview and identify the role of each column.

Column roles:
- sample_id: unique sample or smear identifier
- location: room, area, grid point, or survey unit
- nuclide: radionuclide or isotope (C-14, H-3, Cs-137, etc.)
- result: the measured activity or count value (the main number)
- units: units of the result (dpm, pCi, Bq, CPM, dpm/100cm², etc.)
- mdc: minimum detectable concentration or activity
- flag: detection qualifier (D, ND, <, U, etc.)
- date: sample or analysis date
- analyst: surveyor or analyst name
- ignore: not useful for normalization

Return ONLY a JSON object mapping each column header exactly as it appears to one of the roles above.
If a column could be the result AND units are embedded in the column name (e.g. "DPM", "pCi", "CPM"), map it to "result".

CSV preview:
${preview}`;

  try {
    const requestUrl = `${endpoint.baseUrl}/chat/completions`;
    const headers = { "Content-Type": "application/json", Authorization: `Bearer ${endpoint.apiKey}` };
    const timeoutMs = endpoint.isLocal ? resolveLocalTimeoutMs(60_000) : 15_000;
    const body = normalizeOpenAIChatBody(adaptChatBodyForEndpoint({
      // gpt-5.4-mini matches the lightweight-classification pattern used by
      // compliance-review.ts and other column/category detection routes.
      // Previous value "gpt-5.2" is not a valid OpenAI model id and caused
      // the AI column detector to silently fall through to {} (manual map).
      model: endpoint.isLocal ? endpoint.model : "gpt-5.4-mini",
      max_tokens: 1024,
      messages: [{ role: "user", content: prompt }],
      response_format: { type: "json_object" },
    }, endpoint));

    let resp = await fetch(requestUrl, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });

    // Some local OpenAI-compat servers reject response_format: json_object.
    // Retry once without JSON mode and recover JSON from raw text.
    if (!resp.ok && endpoint.isLocal && body.response_format) {
      const firstErr = await resp.text();
      const looksLikeJsonModeRejection = resp.status < 500 && /response_format|json_object|json mode/i.test(firstErr);
      if (looksLikeJsonModeRejection) {
        console.warn("[DataNormalize] Local endpoint rejected response_format, retrying without JSON mode:", firstErr);
        resp = await fetch(requestUrl, {
          method: "POST",
          headers,
          body: JSON.stringify(withoutJsonMode(body)),
          signal: AbortSignal.timeout(timeoutMs),
        });
      } else {
        return {};
      }
    }

    if (!resp.ok) return {};
    const data = await resp.json() as any;
    const content = data.choices?.[0]?.message?.content ?? "{}";
    return extractJsonObject(content) as Record<string, string>;
  } catch {
    return {};
  }
}

// ── Parse CSV ─────────────────────────────────────────────────────────────────
function parseCSV(raw: string): { headers: string[]; rows: string[][] } {
  const lines = raw.trim().split(/\r?\n/).filter(l => l.trim());
  if (lines.length < 2) return { headers: [], rows: [] };

  // Auto-detect delimiter
  const first = lines[0]!;
  const delim = first.includes("\t") ? "\t"
    : first.split(",").length > first.split(";").length ? "," : ";";

  const splitLine = (line: string) =>
    line.split(delim).map(cell => cell.trim().replace(/^"|"$/g, ""));

  return {
    headers: splitLine(lines[0]!),
    rows: lines.slice(1).map(splitLine),
  };
}

// ── POST /api/data/normalize ──────────────────────────────────────────────────
router.post("/data/normalize", async (req, res) => {
  try {
    const {
      csv,
      column_map,
      sample_type = "smear",
      instrument_efficiency = 0.04,   // 4% default (GM pancake for C-14)
      collection_efficiency = 0.10,   // 10% default per NUREG-1507
      swab_area_cm2 = 100,
      dcgl = {},
      use_ai = true,
    } = req.body as {
      csv: string;
      column_map?: Record<string, string>;
      sample_type?: string;
      instrument_efficiency?: number;
      collection_efficiency?: number;
      swab_area_cm2?: number;
      dcgl?: Record<string, number>;
      use_ai?: boolean;
    };

    if (!csv || typeof csv !== "string") {
      return res.status(400).json({ error: "csv (string) is required" });
    }

    const { headers, rows } = parseCSV(csv);

    if (headers.length === 0) {
      return res.status(400).json({ error: "Could not parse CSV — check format and ensure at least one data row" });
    }

    // Step 1: Detect columns (AI or provided map)
    let colMap: Record<string, string> = column_map ?? {};
    if (use_ai && Object.keys(colMap).length === 0) {
      colMap = await detectColumns(headers, rows);
    }

    // Step 2: Find column indices by role
    const idxFor = (role: string) => {
      const col = Object.entries(colMap).find(([, v]) => v === role)?.[0];
      return col ? headers.indexOf(col) : -1;
    };

    const idxSampleId  = idxFor("sample_id");
    const idxLocation  = idxFor("location");
    const idxNuclide   = idxFor("nuclide");
    const idxResult    = idxFor("result");
    const idxUnits     = idxFor("units");
    const idxMdc       = idxFor("mdc");
    const idxFlag      = idxFor("flag");
    const idxDate      = idxFor("date");
    const idxAnalyst   = idxFor("analyst");

    // Step 3: Convert rows
    const normalized = rows.map((row, i) => {
      const get = (idx: number) => (idx >= 0 ? row[idx]?.trim() ?? "" : "");

      const rawResult = get(idxResult);
      const rawUnits  = idxUnits >= 0 ? get(idxUnits) : sample_type === "smear" ? "dpm" : "cpm";
      const numResult = parseFloat(rawResult.replace(/[<>]/g, "").replace(/,/g, ""));

      let result_dpm: number | null = null;
      let mdc_dpm:    number | null = null;
      let note = "";

      if (!isNaN(numResult)) {
        const conv = convertToDpm100(numResult, rawUnits, instrument_efficiency, collection_efficiency, swab_area_cm2);
        result_dpm = conv.result;
        note = conv.note;
      }

      const rawMdc = get(idxMdc);
      const numMdc = parseFloat(rawMdc.replace(/[<>]/g, "").replace(/,/g, ""));
      if (!isNaN(numMdc)) {
        const conv = convertToDpm100(numMdc, rawUnits, instrument_efficiency, collection_efficiency, swab_area_cm2);
        mdc_dpm = conv.result;
      }

      // DCGL comparison
      const nuclide = get(idxNuclide);
      const dcglVal = nuclide ? dcgl[nuclide] ?? dcgl[nuclide.replace("-", "")] ?? null : null;
      let dcgl_fraction: number | null = null;
      let dcgl_status: "pass" | "fail" | "unknown" = "unknown";

      if (result_dpm !== null && dcglVal !== null) {
        dcgl_fraction = Math.round((result_dpm / dcglVal) * 10000) / 10000;
        dcgl_status = dcgl_fraction <= 1 ? "pass" : "fail";
      }

      return {
        row: i + 2,
        sample_id:         get(idxSampleId)  || `Row-${i + 2}`,
        location:          get(idxLocation),
        nuclide,
        date:              get(idxDate),
        analyst:           get(idxAnalyst),
        raw_result:        rawResult,
        raw_units:         rawUnits,
        detected:          !get(idxFlag).match(/^(nd|u|<|non.?detect)/i),
        result_dpm_100cm2: result_dpm,
        mdc_dpm_100cm2:    mdc_dpm,
        dcgl_w:            dcglVal,
        dcgl_fraction,
        dcgl_status,
        note,
      };
    });

    // Step 4: Summary
    const converted = normalized.filter(r => r.result_dpm_100cm2 !== null).length;
    const fractions = normalized.filter(r => r.dcgl_fraction !== null).map(r => r.dcgl_fraction!);
    const maxFraction = fractions.length ? Math.max(...fractions) : null;
    const clearanceStatus = fractions.length === 0 ? "no_dcgl"
      : maxFraction! <= 1 ? "pass" : "fail";

    // Step 5: CSV download string
    const csvHeaders = [
      "sample_id", "location", "nuclide", "date", "raw_result", "raw_units",
      "result_dpm_100cm2", "mdc_dpm_100cm2", "dcgl_w", "dcgl_fraction", "dcgl_status", "note",
    ];
    const csvLines = [
      csvHeaders.join(","),
      ...normalized.map(r =>
        csvHeaders.map(h => {
          const v = (r as any)[h] ?? "";
          const s = String(v);
          return s.includes(",") ? `"${s}"` : s;
        }).join(",")
      ),
    ];

    return res.json({
      success: true,
      columns_detected: colMap,
      headers,
      params: { sample_type, instrument_efficiency, collection_efficiency, swab_area_cm2 },
      rows: normalized,
      summary: {
        total_rows:       normalized.length,
        converted,
        unconverted:      normalized.length - converted,
        max_dcgl_fraction: maxFraction,
        clearance_status: clearanceStatus,
      },
      csv_download: csvLines.join("\n"),
    });
  } catch (err: any) {
    console.error("data/normalize error:", err);
    return res.status(500).json({ error: "normalize_failed", message: err?.message });
  }
});

export default router;
