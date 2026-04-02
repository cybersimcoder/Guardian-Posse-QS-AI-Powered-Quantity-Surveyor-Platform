import { Router } from "express";

const router = Router();

// NOAA PFDS (Precipitation Frequency Data Server) — Atlas 14
// Public API, no key required
// Returns precipitation depths (inches) by duration and return period for a given lat/lon

const DURATIONS = ["5-min","10-min","15-min","30-min","60-min","2-hr","3-hr","6-hr","12-hr","24-hr","2-day","3-day","4-day","7-day","10-day","20-day","30-day","45-day","60-day"];
const ARI_YEARS = [1,2,5,10,25,50,100,200,500,1000]; // ARI = Annual Recurrence Interval

async function geocodeAddress(address: string): Promise<{ lat: number; lon: number } | null> {
  try {
    const url = `https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?address=${encodeURIComponent(address)}&benchmark=Public_AR_Current&format=json`;
    const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
    const data = await res.json() as any;
    const matches = data?.result?.addressMatches ?? [];
    if (!matches.length) return null;
    const m = matches[0];
    return { lat: m.coordinates.y, lon: m.coordinates.x };
  } catch { return null; }
}

function parsePfdsText(text: string): Record<string, Record<string, number>> | null {
  // PFDS returns text with lines like:
  // duration,1-yr,2-yr,5-yr,10-yr,25-yr,50-yr,100-yr,...
  // 5-min, 0.27, 0.35, 0.48, ...
  const lines = text.split("\n").map(l => l.trim()).filter(Boolean);

  // Find header line
  const headerIdx = lines.findIndex(l => l.match(/5-min|5min/i) || l.match(/duration/i));
  if (headerIdx < 0) return null;

  // Find the line that starts "5-min" data
  // The NOAA text format varies — find lines with duration labels
  const result: Record<string, Record<string, number>> = {};

  // Parse NOAA text output: format is lines like "5-min:  0.269 0.351 0.474 ..."
  // or CSV-like: "5-min, 0.269, 0.351, 0.474, ..."
  for (const line of lines) {
    // Match duration at start of line
    const durMatch = line.match(/^(\d+[-\s](?:min|hr|day))/i);
    if (!durMatch) continue;
    const dur = durMatch[1].trim().toLowerCase().replace(" ", "-");
    // Extract numbers
    const nums = line.match(/[\d]+\.[\d]+/g)?.map(Number) ?? [];
    if (nums.length < 3) continue;
    result[dur] = {};
    ARI_YEARS.slice(0, nums.length).forEach((yr, i) => {
      result[dur][`${yr}yr`] = nums[i];
    });
  }

  return Object.keys(result).length > 0 ? result : null;
}

router.get("/noaa/precipitation-idf", async (req, res) => {
  try {
    const { address, latitude, longitude } = req.query as Record<string, string>;

    let lat: number, lon: number, resolvedAddr = "";

    if (latitude && longitude) {
      lat = parseFloat(latitude);
      lon = parseFloat(longitude);
      resolvedAddr = `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
    } else if (address) {
      const geo = await geocodeAddress(address);
      if (!geo) return res.status(400).json({ error: "Address could not be geocoded — try a more specific US address" });
      lat = geo.lat;
      lon = geo.lon;
      resolvedAddr = address;
    } else {
      return res.status(400).json({ error: "Provide address, or latitude and longitude" });
    }

    if (lat < 18 || lat > 72 || lon < -180 || lon > -65) {
      return res.status(400).json({ error: "Location must be within the continental US, Alaska, Hawaii, or Puerto Rico" });
    }

    // NOAA PFDS API — depth data in inches, english units, partial duration series
    const pfdsUrl = `https://hdsc.nws.noaa.gov/cgi-bin/hdsc/new/fe_text_mean.csv?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}&data=depth&units=english&series=pds`;

    const pfdsRes = await fetch(pfdsUrl, {
      headers: { "User-Agent": "Kojie-Works Engineering Tools (kojie@kojie.works)" },
      signal: AbortSignal.timeout(20000),
    });

    if (!pfdsRes.ok) {
      return res.status(502).json({ error: "NOAA PFDS returned an error", status: pfdsRes.status });
    }

    const text = await pfdsRes.text();

    // Parse the CSV/text response
    // NOAA returns CSV like:
    // "by duration for return period in (years)",1,2,5,10,25,50,100,200,500,1000
    // "5-min",0.121,0.158,...
    const lines = text.split("\n").map(l => l.trim()).filter(Boolean);

    // Find header row with return periods
    let headerRow: number[] = [];
    let dataRows: { dur: string; depths: number[] }[] = [];

    for (const line of lines) {
      // Header: looks like "by duration for return period in (years)",1,2,5,10,25...
      if (line.match(/return period|years/i)) {
        const parts = line.split(",");
        headerRow = parts.slice(1).map(p => parseFloat(p.trim())).filter(n => !isNaN(n));
        continue;
      }
      // Duration data row: "5-min",0.121,0.158,...
      const durMatch = line.match(/^"?(\d+[- ](?:min|hr|day))"?/i);
      if (durMatch && headerRow.length > 0) {
        const parts = line.split(",");
        const depths = parts.slice(1).map(p => parseFloat(p.trim())).filter(n => !isNaN(n));
        if (depths.length > 0) {
          dataRows.push({ dur: durMatch[1].toLowerCase().replace(" ", "-"), depths });
        }
      }
    }

    // If CSV parsing worked, build result
    if (dataRows.length > 0 && headerRow.length > 0) {
      const idf: Record<string, Record<string, { depth_in: number; intensity_inh: number }>> = {};

      for (const row of dataRows) {
        idf[row.dur] = {};
        headerRow.forEach((yr, i) => {
          if (row.depths[i] !== undefined && !isNaN(row.depths[i])) {
            // Convert duration to hours for intensity calculation
            const durHr = parseDurationToHours(row.dur);
            const depth = row.depths[i];
            const intensity = durHr > 0 ? depth / durHr : 0;
            idf[row.dur][`${yr}yr`] = {
              depth_in: parseFloat(depth.toFixed(3)),
              intensity_inh: parseFloat(intensity.toFixed(3)),
            };
          }
        });
      }

      return res.json({
        location: { lat, lon, address: resolvedAddr },
        units: { depth: "inches", intensity: "in/hr" },
        return_periods_yr: headerRow,
        idf,
        source: "NOAA Atlas 14, Precipitation-Frequency Atlas of the United States",
        noaa_url: `https://hdsc.nws.noaa.gov/hdsc/pfds/pfds_map_cont.html?bkmrkLat=${lat.toFixed(4)}&bkmrkLon=${lon.toFixed(4)}&bkmrkZoom=8`,
        retrieved: new Date().toISOString(),
      });
    }

    return res.status(502).json({
      error: "Could not parse NOAA PFDS response",
      detail: "NOAA returned data but format was not recognized. Check the NOAA URL directly.",
      noaa_url: `https://hdsc.nws.noaa.gov/hdsc/pfds/pfds_map_cont.html?bkmrkLat=${lat.toFixed(4)}&bkmrkLon=${lon.toFixed(4)}&bkmrkZoom=8`,
    });

  } catch (err: any) {
    console.error("[NOAA]", err?.message);
    if (err?.name === "TimeoutError") {
      return res.status(504).json({ error: "NOAA PFDS request timed out — try again in a moment" });
    }
    res.status(500).json({ error: "fetch_failed", message: err?.message });
  }
});

function parseDurationToHours(dur: string): number {
  const d = dur.toLowerCase();
  if (d.includes("min")) return parseInt(d) / 60;
  if (d.includes("hr"))  return parseInt(d);
  if (d.includes("day")) return parseInt(d) * 24;
  return 1;
}

export default router;
