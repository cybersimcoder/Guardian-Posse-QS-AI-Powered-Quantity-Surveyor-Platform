import { Router } from "express";

const router = Router();

// EIA API v2 — retail electricity prices by state
// Free key from: https://www.eia.gov/opendata/register.php
// Set EIA_API_KEY env var

const EIA_BASE = "https://api.eia.gov/v2";

// Sector codes: residential=RES, commercial=COM, industrial=IND, transportation=TRA
const SECTOR_MAP: Record<string, string> = {
  commercial:     "COM",
  residential:    "RES",
  industrial:     "IND",
};

router.get("/eia/electricity-rate", async (req, res) => {
  const key = process.env.EIA_API_KEY;
  if (!key) {
    return res.status(503).json({
      error: "EIA_API_KEY not configured",
      message: "Register for a free EIA API key at https://www.eia.gov/opendata/register.php and set the EIA_API_KEY environment variable.",
      fallback_rate_usd_per_kwh: 0.12,
    });
  }

  const state  = String(req.query.state  ?? "US").toUpperCase().slice(0, 2);
  const sector = String(req.query.sector ?? "commercial").toLowerCase();
  const sectorCode = SECTOR_MAP[sector] ?? "COM";

  try {
    const params = new URLSearchParams({
      api_key: key,
      frequency: "monthly",
      "data[0]": "price",
      "facets[stateid][]": state,
      "facets[sectorid][]": sectorCode,
      "sort[0][column]": "period",
      "sort[0][direction]": "desc",
      length: "1",
    });

    const url = `${EIA_BASE}/electricity/retail-sales/data/?${params}`;
    const r = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(15000) });

    if (!r.ok) {
      const txt = await r.text();
      return res.status(502).json({ error: "EIA API error", detail: txt.slice(0, 300) });
    }

    const json = await r.json() as Record<string, any>;
    const rows: any[] = json?.response?.data ?? [];

    if (rows.length === 0) {
      return res.status(404).json({
        error: "No data",
        message: `No electricity rate data found for state=${state}, sector=${sectorCode}. Try a different state or sector.`,
      });
    }

    const row = rows[0];
    // EIA returns price in cents/kWh — convert to USD/kWh
    const cents = parseFloat(row.price);
    const usdKwh = cents / 100;

    res.json({
      state,
      sector: sectorCode,
      period: row.period,          // e.g. "2024-11"
      price_cents_per_kwh: cents,
      price_usd_per_kwh: parseFloat(usdKwh.toFixed(4)),
      statename: row["statename"] ?? state,
      source: "EIA Retail Electricity Sales (Form EIA-861)",
      eia_url: "https://www.eia.gov/electricity/data/browser/",
      retrieved: new Date().toISOString(),
    });
  } catch (err: any) {
    console.error("[EIA]", err?.message);
    res.status(500).json({ error: "fetch_failed", message: err?.message });
  }
});

// Convenience: list available US states
router.get("/eia/states", (_req, res) => {
  res.json({
    states: [
      "AL","AK","AZ","AR","CA","CO","CT","DE","FL","GA",
      "HI","ID","IL","IN","IA","KS","KY","LA","ME","MD",
      "MA","MI","MN","MS","MO","MT","NE","NV","NH","NJ",
      "NM","NY","NC","ND","OH","OK","OR","PA","RI","SC",
      "SD","TN","TX","UT","VT","VA","WA","WV","WI","WY","US",
    ],
    sectors: ["commercial", "residential", "industrial"],
  });
});

export default router;
