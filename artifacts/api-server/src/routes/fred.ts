/**
 * Economic Indicators — no API key required
 *
 * Sources:
 *   CPI / PPI    — BLS Public API v2 (Bureau of Labor Statistics)
 *                  https://api.bls.gov/publicAPI/v2/timeseries/data/
 *   10-yr CMT    — US Treasury Daily Yield Curve XML (Fiscal Data)
 *                  https://home.treasury.gov/resource-center/data-chart-center/
 *   Fed Funds    — New York Fed EFFR JSON
 *                  https://markets.newyorkfed.org/api/rates/effr/last/1.json
 *
 * GET /api/fred/indicators
 *   Returns latest CPI (+ YoY), 10-yr Treasury CMT, Fed Funds, and PPI.
 */

import { Router } from "express";

const router = Router();

// ── BLS Public API ─────────────────────────────────────────────────────────
// No key for up to 10 series, up to 10 yrs, 25 req/day (more with free registration)
const BLS_API = "https://api.bls.gov/publicAPI/v2/timeseries/data/";

// Series IDs
const CPI_SERIES = "CUSR0000SA0";  // CPI-U All Items, All Urban
const PPI_SERIES = "WPUFD49104";   // PPI Final Demand All Commodities

interface BlsResult {
  status: string;
  Results?: { series: Array<{ seriesID: string; data: Array<{ year: string; period: string; periodName: string; value: string; latest?: string }> }> };
}

async function fetchBls(seriesIds: string[]): Promise<BlsResult | null> {
  try {
    const now = new Date();
    const year = now.getFullYear().toString();
    const startYear = (now.getFullYear() - 1).toString();

    const res = await fetch(BLS_API, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ seriesid: seriesIds, startyear: startYear, endyear: year }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return null;
    return await res.json() as BlsResult;
  } catch {
    return null;
  }
}

// ── US Treasury Yield Curve XML ─────────────────────────────────────────────

async function fetchTreasury10yr(): Promise<{ value: number; date: string } | null> {
  try {
    const now   = new Date();
    // Try current month first, then prior month (data may lag a few days)
    for (let lag = 0; lag <= 2; lag++) {
      const d = new Date(now.getFullYear(), now.getMonth() - lag, 1);
      const yyyymm = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}`;
      const url = `https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?data=daily_treasury_yield_curve&field_tdr_date_value_month=${yyyymm}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(8_000) });
      if (!res.ok) continue;
      const xml = await res.text();
      // Extract all BC_10YEAR entries and return the latest non-empty one
      const entries = [...xml.matchAll(/<m:properties>([\s\S]*?)<\/m:properties>/gi)];
      for (let i = entries.length - 1; i >= 0; i--) {
        const block = entries[i][1];
        const yr10  = block.match(/<d:BC_10YEAR[^>]*>([0-9.]+)/);
        const dt    = block.match(/<d:NEW_DATE[^>]*>([^<]+)/);
        if (yr10 && dt) {
          return {
            value: parseFloat(yr10[1]),
            date:  dt[1].trim().split("T")[0],
          };
        }
      }
    }
    return null;
  } catch {
    return null;
  }
}

// ── NY Fed Effective Federal Funds Rate ─────────────────────────────────────

async function fetchEffrRate(): Promise<{ value: number; date: string } | null> {
  try {
    const res = await fetch("https://markets.newyorkfed.org/api/rates/all/last/5.json", {
      headers: { Accept: "application/json", "User-Agent": "KojieWorks/1.0 (cpwe.biz)" },
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return null;
    const json = await res.json() as any;
    const rates: any[] = json.refRates ?? [];
    const effr = rates.find((r: any) => r.type === "EFFR" || r.rateType === "EFFR");
    if (!effr) return null;
    return {
      value: parseFloat(effr.percentRate ?? effr.rate),
      date:  effr.effectiveDate ?? effr.date,
    };
  } catch {
    return null;
  }
}

// ── Route ─────────────────────────────────────────────────────────────────────

router.get("/fred/indicators", async (_req, res) => {
  try {
    const [blsData, treasury, effr] = await Promise.all([
      fetchBls([CPI_SERIES, PPI_SERIES]),
      fetchTreasury10yr(),
      fetchEffrRate(),
    ]);

    const result: Record<string, any> = {
      source:      "BLS Public API v2 + US Treasury + NY Fed",
      retrievedAt: new Date().toISOString(),
    };

    // ── CPI ──────────────────────────────────────────────────────────────────
    const cpiSeries = blsData?.Results?.series?.find(s => s.seriesID === CPI_SERIES);
    if (cpiSeries && cpiSeries.data.length >= 13) {
      const data   = cpiSeries.data; // Sorted newest-first by BLS
      const latest = data[0];
      const yAgo   = data[12]; // 12 months prior

      const current = parseFloat(latest.value);
      const prior   = parseFloat(yAgo.value);
      const pct     = ((current - prior) / prior) * 100;

      result.cpi = {
        seriesId:       CPI_SERIES,
        name:           "CPI-U All Items — All Urban Consumers",
        value:          current,
        priorYearValue: prior,
        yoyChangePct:   parseFloat(pct.toFixed(2)),
        date:           `${latest.year}-${latest.period.replace("M", "")}`,
        source:         "BLS",
        sourceUrl:      "https://www.bls.gov/cpi/",
        note:           "Year-over-year inflation. Use to escalate labor/material rates on multi-year contracts.",
      };
    }

    // ── PPI ──────────────────────────────────────────────────────────────────
    const ppiSeries = blsData?.Results?.series?.find(s => s.seriesID === PPI_SERIES);
    if (ppiSeries && ppiSeries.data.length >= 2) {
      const latest = ppiSeries.data[0];
      const prior  = ppiSeries.data[12] ?? ppiSeries.data[ppiSeries.data.length - 1];
      const pct    = prior ? ((parseFloat(latest.value) - parseFloat(prior.value)) / parseFloat(prior.value)) * 100 : null;

      result.ppi = {
        seriesId: PPI_SERIES,
        name:     "PPI — Final Demand, All Commodities",
        value:    parseFloat(latest.value),
        yoyChangePct: pct !== null ? parseFloat(pct.toFixed(2)) : null,
        date:     `${latest.year}-${latest.period.replace("M", "")}`,
        source:   "BLS",
        note:     "Tracks upstream cost pressure on construction materials, energy, and industrial equipment.",
      };
    }

    // ── 10-yr Treasury ───────────────────────────────────────────────────────
    if (treasury) {
      result.treasury10yr = {
        name:     "10-Year Treasury Constant Maturity Rate",
        value:    treasury.value,
        unit:     "% per annum",
        date:     treasury.date,
        source:   "US Treasury Fiscal Data",
        sourceUrl:"https://home.treasury.gov/resource-center/data-chart-center/interest-rates/",
        note:     "OMB Circular A-94 recommends Treasury rates as real discount rates for Federal project analyses.",
      };
    }

    // ── Fed Funds / EFFR ─────────────────────────────────────────────────────
    if (effr) {
      result.fedFunds = {
        name:     "Effective Federal Funds Rate (EFFR)",
        value:    effr.value,
        unit:     "% per annum",
        date:     effr.date,
        source:   "New York Fed",
        note:     "Benchmark short-term rate — use as opportunity cost of capital.",
      };
    }

    if (!result.cpi && !result.treasury10yr && !result.fedFunds && !result.ppi) {
      return res.status(502).json({ error: "All economic data sources unavailable", source: "MULTI" });
    }

    return res.json(result);
  } catch (err: any) {
    console.error("[EconIndicators] Error:", err?.message);
    return res.status(500).json({ error: "Internal error fetching economic indicators" });
  }
});

export default router;
