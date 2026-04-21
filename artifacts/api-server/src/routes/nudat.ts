import { Router, type IRouter } from "express";

const router: IRouter = Router();

const IAEA_BASE = "https://nds.iaea.org/relnsd/v1/data";

function parseCSV(csv: string): Record<string, string>[] {
  const lines = csv.trim().split("\n").filter(l => l.trim());
  if (lines.length < 2) return [];
  const headers = lines[0].split(",").map(h => h.trim());
  return lines.slice(1).map(line => {
    const vals = line.split(",");
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => { obj[h] = (vals[i] ?? "").trim(); });
    return obj;
  });
}

function normalizeSymbol(input: string): string {
  const s = input.trim().toLowerCase().replace(/\s+/g, "");
  const match = s.match(/^([a-z]+)-?(\d+)$/) || s.match(/^(\d+)([a-z]+)$/);
  if (!match) return s;
  const [, a, b] = match;
  const sym = /^\d+$/.test(a) ? b : a;
  const num = /^\d+$/.test(a) ? a : b;
  return `${sym}${num}`;
}

router.get("/nudat/nuclide", async (req, res) => {
  try {
    const raw = String(req.query.symbol ?? "");
    if (!raw) return res.status(400).json({ error: "symbol required" });
    const nuclide = normalizeSymbol(raw);

    const signal = AbortSignal.timeout(15000);
    const [gsRes, grRes] = await Promise.all([
      fetch(`${IAEA_BASE}?fields=ground_states&nuclides=${nuclide}`, { signal }),
      fetch(`${IAEA_BASE}?fields=decay_rads&nuclides=${nuclide}&rad_types=g`, { signal }),
    ]);

    const [gsCsv, grCsv] = await Promise.all([gsRes.text(), grRes.text()]);
    const gs = parseCSV(gsCsv);
    const gammas = parseCSV(grCsv);

    if (!gs.length) return res.status(404).json({ error: `Nuclide '${nuclide}' not found` });

    const g = gs[0];
    const halfLifeRaw = g["half_life"] || "";
    const hlUnit = g["unit_hl"] || "";
    const hlSec = parseFloat(g["half_life_sec"] || "0");

    const gammaParsed = gammas
      .filter(r => r["energy"] && r["intensity"])
      .map(r => ({
        energy_keV: parseFloat(r["energy"]),
        intensity_pct: parseFloat(r["intensity"]),
        unc_energy: r["unc_en"] || "",
        unc_intensity: r["unc_i"] || "",
        multipolarity: r["multipolarity"] || "",
      }))
      .filter(r => !isNaN(r.energy_keV) && !isNaN(r.intensity_pct))
      .sort((a, b) => b.intensity_pct - a.intensity_pct);

    const gammaConstantApprox = gammaParsed.reduce((sum, gm) => {
      const E_MeV = gm.energy_keV / 1000;
      const I = gm.intensity_pct / 100;
      return sum + 0.5 * E_MeV * I;
    }, 0);

    res.json({
      symbol: g["symbol"] || "",
      z: parseInt(g["z"] || "0"),
      n: parseInt(g["n"] || "0"),
      a: parseInt(g["z"] || "0") + parseInt(g["n"] || "0"),
      jp: g["jp"] || "",
      half_life: halfLifeRaw ? `${halfLifeRaw} ${hlUnit}` : "Stable",
      half_life_sec: hlSec,
      decay_modes: [
        g["decay_1"] ? { mode: g["decay_1"], pct: g["decay_1_%"] } : null,
        g["decay_2"] ? { mode: g["decay_2"], pct: g["decay_2_%"] } : null,
        g["decay_3"] ? { mode: g["decay_3"], pct: g["decay_3_%"] } : null,
      ].filter(Boolean),
      atomic_mass: g["atomic_mass"] || "",
      binding_energy: g["binding"] || "",
      mass_excess: g["massexcess"] || "",
      gammas: gammaParsed,
      gamma_constant_approx: parseFloat(gammaConstantApprox.toFixed(4)),
      gamma_constant_note: "Approximate Γ (R·cm²/mCi·hr) = Σ 0.5 × E_MeV × I_frac. Use published shielding tables for regulatory work.",
      source: "IAEA NuDat 3 / ENSDF",
      retrieved: new Date().toISOString(),
    });
  } catch (err) {
    console.error("[nudat] error:", err);
    res.status(500).json({ error: "NuDat query failed" });
  }
});

router.get("/nudat/search", async (req, res) => {
  try {
    const q = String(req.query.q ?? "").trim();
    if (!q) return res.status(400).json({ error: "q required" });
    const url = `${IAEA_BASE}?fields=ground_states&nuclides=all`;
    const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
    const csv = await response.text();
    const rows = parseCSV(csv);
    const lq = q.toLowerCase();
    const matches = rows
      .filter(r => {
        const sym = (r["symbol"] || "").toLowerCase();
        const z = r["z"] || "";
        const n = r["n"] || "";
        const a = String(parseInt(z) + parseInt(n));
        return sym.includes(lq) || `${sym}${a}`.includes(lq.replace("-", "")) || a === lq;
      })
      .slice(0, 20)
      .map(r => ({
        symbol: r["symbol"],
        z: r["z"],
        a: String(parseInt(r["z"] || "0") + parseInt(r["n"] || "0")),
        half_life: r["half_life"] ? `${r["half_life"]} ${r["unit_hl"]}` : "Stable",
        jp: r["jp"],
        decay_1: r["decay_1"],
      }));
    res.json({ results: matches, count: matches.length });
  } catch (err) {
    console.error("[nudat/search] error:", err);
    res.status(500).json({ error: "Search failed" });
  }
});

export default router;
