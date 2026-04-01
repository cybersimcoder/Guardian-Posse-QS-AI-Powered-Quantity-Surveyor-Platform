import { Router, type IRouter } from "express";

const router: IRouter = Router();

const FLUIDS: Record<string, { id: string; name: string; symbol: string }> = {
  water:      { id: "C7732185", name: "Water / Steam", symbol: "H₂O" },
  co2:        { id: "C124389", name: "Carbon Dioxide", symbol: "CO₂" },
  nitrogen:   { id: "C7727379", name: "Nitrogen", symbol: "N₂" },
  oxygen:     { id: "C7782447", name: "Oxygen", symbol: "O₂" },
  methane:    { id: "C74828", name: "Methane (Natural Gas)", symbol: "CH₄" },
  propane:    { id: "C74986", name: "Propane", symbol: "C₃H₈" },
  r134a:      { id: "C811972", name: "R-134a (HFC Refrigerant)", symbol: "CH₂FCF₃" },
  r410a:      { id: "C75468", name: "R-32 (R-410A Component)", symbol: "CH₂F₂" },
  hydrogen:   { id: "C1333740", name: "Hydrogen", symbol: "H₂" },
  ammonia:    { id: "C7664417", name: "Ammonia", symbol: "NH₃" },
  helium:     { id: "C7440597", name: "Helium", symbol: "He" },
  argon:      { id: "C7440371", name: "Argon", symbol: "Ar" },
};

function parseNistTable(html: string): { headers: string[]; rows: Record<string, string>[] } {
  const tableMatch = html.match(/<table[^>]*>([\s\S]*?)<\/table>/i);
  if (!tableMatch) return { headers: [], rows: [] };
  const tableHtml = tableMatch[1];
  const headerMatch = tableHtml.match(/<tr[^>]*>([\s\S]*?)<\/tr>/i);
  if (!headerMatch) return { headers: [], rows: [] };
  const headerHtml = headerMatch[1];
  const headers = [...headerHtml.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/gi)]
    .map(m => m[1].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim());
  const rowMatches = [...tableHtml.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].slice(1);
  const rows: Record<string, string>[] = rowMatches.map(rm => {
    const cells = [...rm[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)]
      .map(c => c[1].replace(/<[^>]+>/g, "").trim());
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => { obj[h] = cells[i] ?? ""; });
    return obj;
  }).filter(r => Object.values(r).some(v => v));
  return { headers, rows };
}

router.get("/nist/fluids", (_req, res) => {
  res.json({
    fluids: Object.entries(FLUIDS).map(([key, v]) => ({ key, ...v })),
  });
});

router.get("/nist/properties", async (req, res) => {
  try {
    const {
      fluid = "water",
      type = "SatT",
      tLow = "0", tHigh = "200", tInc = "20",
      pLow = "0.1", pHigh = "10", pInc = "1",
      tUnit = "C", pUnit = "MPa",
    } = req.query as Record<string, string>;

    const f = FLUIDS[fluid.toLowerCase()];
    if (!f) return res.status(400).json({ error: `Unknown fluid. Valid: ${Object.keys(FLUIDS).join(", ")}` });

    let url: string;
    const base = `https://webbook.nist.gov/cgi/fluid.cgi?Action=Load&ID=${f.id}&Digits=5&RefState=DEF&TUnit=${tUnit}&PUnit=${pUnit}&DUnit=kg%2Fm3&HUnit=kJ%2Fkg&WUnit=m%2Fs&VisUnit=uPa*s&STUnit=N%2Fm`;

    if (type === "SatT") {
      url = `${base}&Type=SatT&THigh=${tHigh}&TLow=${tLow}&TInc=${tInc}`;
    } else if (type === "SatP") {
      url = `${base}&Type=SatP&PHigh=${pHigh}&PLow=${pLow}&PInc=${pInc}`;
    } else if (type === "IsoT") {
      url = `${base}&Type=IsoT&THigh=${tHigh}&TLow=${tLow}&TInc=${tInc}&PHigh=${pHigh}&PLow=${pLow}&PInc=${pInc}`;
    } else {
      url = `${base}&Type=SatT&THigh=${tHigh}&TLow=${tLow}&TInc=${tInc}`;
    }

    const nistRes = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!nistRes.ok) return res.status(502).json({ error: `NIST returned ${nistRes.status}` });

    const html = await nistRes.text();
    const { headers, rows } = parseNistTable(html);

    if (!rows.length) {
      return res.status(400).json({ error: "No data returned — check temperature/pressure range for this fluid" });
    }

    res.json({
      fluid: { key: fluid, ...f },
      type,
      units: { temperature: tUnit, pressure: pUnit, density: "kg/m³", enthalpy: "kJ/kg", entropy: "kJ/(kg·K)" },
      headers,
      rows,
      row_count: rows.length,
      source: "NIST Chemistry WebBook (IAPWS-IF97 / NIST REFPROP)",
      retrieved: new Date().toISOString(),
    });
  } catch (err) {
    console.error("[nist] error:", err);
    res.status(500).json({ error: "NIST query failed" });
  }
});

export default router;
