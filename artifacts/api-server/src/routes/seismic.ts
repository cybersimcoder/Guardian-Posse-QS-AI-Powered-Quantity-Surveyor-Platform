import { Router, type IRouter } from "express";

const router: IRouter = Router();

async function geocodeAddress(address: string): Promise<{ lat: number; lon: number; matched: string } | null> {
  const url = `https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?address=${encodeURIComponent(address)}&benchmark=Public_AR_Current&format=json`;
  const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
  const data = await res.json() as any;
  const matches = data?.result?.addressMatches ?? [];
  if (!matches.length) return null;
  const m = matches[0];
  return {
    lat: m.coordinates.y,
    lon: m.coordinates.x,
    matched: [m.addressComponents.fromAddress, m.addressComponents.streetName, m.addressComponents.city, m.addressComponents.zip].join(" "),
  };
}

router.get("/seismic/hazard", async (req, res) => {
  try {
    const { address, latitude, longitude, siteClass = "D", riskCategory = "II", edition = "asce7-22" } = req.query as Record<string, string>;

    let lat: number, lon: number, resolvedAddress = "";

    if (latitude && longitude) {
      lat = parseFloat(latitude);
      lon = parseFloat(longitude);
      resolvedAddress = `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
    } else if (address) {
      const geo = await geocodeAddress(address);
      if (!geo) return res.status(400).json({ error: "Address could not be geocoded — try a more specific US address" });
      lat = geo.lat;
      lon = geo.lon;
      resolvedAddress = address;
    } else {
      return res.status(400).json({ error: "Provide address or latitude/longitude" });
    }

    const validEditions = ["asce7-22", "asce7-16", "asce7-10"];
    const ed = validEditions.includes(edition) ? edition : "asce7-22";

    const url = `https://earthquake.usgs.gov/ws/designmaps/${ed}.json?latitude=${lat}&longitude=${lon}&riskCategory=${riskCategory}&siteClass=${siteClass}&title=KojieTools`;
    const usgsRes = await fetch(url, { signal: AbortSignal.timeout(20000) });

    if (!usgsRes.ok) {
      const txt = await usgsRes.text();
      return res.status(502).json({ error: `USGS returned ${usgsRes.status}`, detail: txt.slice(0, 300) });
    }

    const usgs = await usgsRes.json() as any;
    const d = usgs?.response?.data ?? {};

    const spectra: Array<{ T: number; Sa: number }> = [];
    if (usgs?.response?.spectra?.['5-percentDamped']?.['MCEg']) {
      const s = usgs.response.spectra['5-percentDamped']['MCEg'];
      if (Array.isArray(s.periods) && Array.isArray(s.ordinates)) {
        s.periods.forEach((T: number, i: number) => spectra.push({ T, Sa: s.ordinates[i] }));
      }
    }

    res.json({
      edition: ed,
      location: { latitude: lat, longitude: lon, address: resolvedAddress },
      site_class: siteClass,
      risk_category: riskCategory,
      parameters: {
        pgam: d.pgam ?? null,
        ss: d.ss ?? null,
        s1: d.s1 ?? null,
        sms: d.sms ?? null,
        sm1: d.sm1 ?? null,
        sds: d.sds ?? null,
        sd1: d.sd1 ?? null,
        sdc: d.sdc ?? null,
        t_l: d.tl ?? null,
        cr1: d.cr1 ?? null,
        crs: d.crs ?? null,
        cv: d.cv ?? null,
      },
      design_spectrum: spectra,
      source: `USGS Seismic Hazard Design Web Services — ${ed.toUpperCase()}`,
      retrieved: new Date().toISOString(),
    });
  } catch (err) {
    console.error("[seismic] error:", err);
    res.status(500).json({ error: "Seismic hazard query failed" });
  }
});

export default router;
