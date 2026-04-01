import { Router, type IRouter } from "express";

const router: IRouter = Router();

const SDA_URL = "https://sdmdataaccess.sc.egov.usda.gov/tabular/post.rest";

async function geocodeAddress(address: string): Promise<{ lat: number; lon: number } | null> {
  const url = `https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?address=${encodeURIComponent(address)}&benchmark=Public_AR_Current&format=json`;
  const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
  const data = await res.json() as any;
  const matches = data?.result?.addressMatches ?? [];
  if (!matches.length) return null;
  return { lat: matches[0].coordinates.y, lon: matches[0].coordinates.x };
}

router.get("/soils/profile", async (req, res) => {
  try {
    const { address, latitude, longitude } = req.query as Record<string, string>;
    let lat: number, lon: number;

    if (latitude && longitude) {
      lat = parseFloat(latitude);
      lon = parseFloat(longitude);
    } else if (address) {
      const geo = await geocodeAddress(address);
      if (!geo) return res.status(400).json({ error: "Address could not be geocoded" });
      lat = geo.lat;
      lon = geo.lon;
    } else {
      return res.status(400).json({ error: "Provide address or latitude/longitude" });
    }

    const wkt = `point(${lon} ${lat})`;

    const query = `
      SELECT
        mu.muname AS map_unit,
        mu.mukey,
        c.compname AS component,
        c.comppct_r AS pct,
        c.slope_r AS slope_pct,
        c.drainagecl AS drainage_class,
        ch.hzname AS horizon,
        ch.hzdept_r AS depth_top_cm,
        ch.hzdepb_r AS depth_bot_cm,
        ch.sandtotal_r AS sand_pct,
        ch.silttotal_r AS silt_pct,
        ch.claytotal_r AS clay_pct,
        ch.om_r AS organic_matter_pct,
        ch.ksat_r AS ksat_microms,
        ch.awc_r AS awc_cm_per_cm,
        ch.lep_r AS lep,
        ch.dbthirdbar_r AS bulk_density,
        ch.ph1to1h2o_r AS ph
      FROM
        mapunit mu
        INNER JOIN component c ON mu.mukey = c.mukey
        INNER JOIN chorizon ch ON c.cokey = ch.cokey
      WHERE
        mu.mukey IN (
          SELECT * FROM SDA_Get_Mukey_from_Intersection_with_WktWgs84('${wkt}', 1)
        )
        AND c.majcompflag = 'Yes'
      ORDER BY c.comppct_r DESC, ch.hzdept_r ASC
    `;

    const sdaRes = await fetch(SDA_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query }),
      signal: AbortSignal.timeout(20000),
    });

    if (!sdaRes.ok) {
      const txt = await sdaRes.text();
      return res.status(502).json({ error: `SSURGO returned ${sdaRes.status}`, detail: txt.slice(0, 300) });
    }

    const data = await sdaRes.json() as any;
    const table = data?.Table ?? [];

    if (!table.length) {
      return res.json({
        location: { lat, lon },
        message: "No SSURGO data at this location — may be outside CONUS or in a water body",
        components: [],
      });
    }

    const muname = table[0]?.[0] ?? "Unknown";
    const mukey = table[0]?.[1] ?? "";

    const byComponent: Record<string, any> = {};
    table.forEach((row: any[]) => {
      const comp = row[2];
      if (!byComponent[comp]) {
        byComponent[comp] = {
          name: comp,
          pct: parseFloat(row[3]) || 0,
          slope_pct: row[4],
          drainage_class: row[5],
          horizons: [],
        };
      }
      if (row[6]) {
        byComponent[comp].horizons.push({
          name: row[6],
          depth_top_cm: row[7],
          depth_bot_cm: row[8],
          sand_pct: row[9],
          silt_pct: row[10],
          clay_pct: row[11],
          organic_matter_pct: row[12],
          ksat_microms: row[13],
          awc_cm_per_cm: row[14],
          lep: row[15],
          bulk_density_gcc: row[16],
          ph: row[17],
          texture_class: (() => {
            const s = parseFloat(row[9]); const si = parseFloat(row[10]); const c = parseFloat(row[11]);
            if (isNaN(s) || isNaN(si) || isNaN(c)) return "Unknown";
            if (c >= 40) return c >= 55 ? "Clay" : "Sandy Clay / Silty Clay";
            if (s >= 70) return si < 15 && c < 15 ? "Sand" : "Sandy Loam / Loamy Sand";
            if (si >= 50) return c < 27 ? "Silt Loam / Silt" : "Silty Clay Loam";
            return "Loam / Clay Loam";
          })(),
        });
      }
    });

    res.json({
      location: { lat, lon },
      map_unit: muname,
      mukey,
      components: Object.values(byComponent).sort((a: any, b: any) => b.pct - a.pct),
      source: "USDA NRCS Web Soil Survey — SSURGO",
      retrieved: new Date().toISOString(),
    });
  } catch (err) {
    console.error("[soils] error:", err);
    res.status(500).json({ error: "Soil profile query failed" });
  }
});

export default router;
