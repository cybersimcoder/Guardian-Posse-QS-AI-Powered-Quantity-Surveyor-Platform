/**
 * D&D Waste Volume Estimator
 *
 * Estimates Low-Level Radioactive Waste volumes from nuclear decommissioning
 * projects based on room dimensions, contaminated surfaces, and ancillary
 * waste streams. Outputs container counts, weights, and disposal cost ranges.
 */
import { useState, useMemo, useEffect } from "react";
import CalcLeadCapture from "@/components/CalcLeadCapture";
import { trackCalcUse } from "@/lib/calcTrack";
import { Plus, Trash2, Layers, AlertTriangle, Package } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from "recharts";
import SiteMeta from "@/components/SiteMeta";

// ── Constants ────────────────────────────────────────────────────────────────
const SURFACE_DEPTHS: Record<string, number> = { // inches (decon depth)
  "Concrete / slab": 0.5,
  "Painted concrete": 0.25,
  "Drywall":          0.375,
  "Tile / vinyl":     0.25,
  "Metal panel":      0.125,
  "Wood":             0.25,
};

const MATERIAL_DENSITY_LB_FT3: Record<string, number> = {
  "Concrete / slab":  140,
  "Painted concrete": 140,
  "Drywall":           50,
  "Tile / vinyl":      90,
  "Metal panel":      490,
  "Wood":              35,
};

const CONTAINERS = [
  { name: "55-gal drum",       vol_ft3: 7.35,  maxLb: 800  },
  { name: "30-gal drum",       vol_ft3: 4.0,   maxLb: 400  },
  { name: "Super sack",        vol_ft3: 35,    maxLb: 2000 },
  { name: "4×4×7 steel box",   vol_ft3: 112,   maxLb: 8000 },
  { name: "B-25 box",          vol_ft3: 104,   maxLb: 7000 },
];

const DISPOSAL_COST: Record<string, { low: number; high: number }> = {
  "Class A": { low: 40,   high: 120  },
  "Class B": { low: 200,  high: 800  },
  "Class C": { low: 1000, high: 5000 },
  "GTCC":    { low: 10000,high: 50000},
};

const STREAM_COLORS = ["var(--clr-ok)","var(--clr-gold)","#7c3aed","#10b981","#f97316","#06b6d4","#ec4899","#84cc16"];

interface Surface {
  id: string;
  name: string;
  enabled: boolean;
  material: string;
  depthIn: string;
}

interface Room {
  id: number;
  name: string;
  lengthFt: string;
  widthFt:  string;
  heightFt: string;
  surfaces: Surface[];
}

interface AncillaryStream {
  id: number;
  name: string;
  vol_ft3: string;
}

const SURFACE_DEFS = [
  { id: "floor",    name: "Floor"       },
  { id: "ceiling",  name: "Ceiling"     },
  { id: "wall_n",   name: "North wall"  },
  { id: "wall_s",   name: "South wall"  },
  { id: "wall_e",   name: "East wall"   },
  { id: "wall_w",   name: "West wall"   },
];

function makeSurfaces(): Surface[] {
  return SURFACE_DEFS.map(s => ({
    id:       s.id,
    name:     s.name,
    enabled:  s.id === "floor",
    material: "Concrete / slab",
    depthIn:  "0.5",
  }));
}

function newRoom(id: number): Room {
  return { id, name: `Room ${id}`, lengthFt: "", widthFt: "", heightFt: "10", surfaces: makeSurfaces() };
}

function surfaceArea(room: Room, surfId: string): number {
  const L = parseFloat(room.lengthFt) || 0;
  const W = parseFloat(room.widthFt)  || 0;
  const H = parseFloat(room.heightFt) || 0;
  switch (surfId) {
    case "floor":   return L * W;
    case "ceiling": return L * W;
    case "wall_n":  return L * H;
    case "wall_s":  return L * H;
    case "wall_e":  return W * H;
    case "wall_w":  return W * H;
    default: return 0;
  }
}

function surfaceVol(room: Room, surf: Surface): number {
  const area = surfaceArea(room, surf.id);
  const depthFt = (parseFloat(surf.depthIn) || 0) / 12;
  return area * depthFt; // ft³
}

function surfaceWeight(room: Room, surf: Surface): number {
  const vol = surfaceVol(room, surf);
  const den = MATERIAL_DENSITY_LB_FT3[surf.material] ?? 140;
  return vol * den;
}

function fmt(n: number): string {
  if (n >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (n >= 1000) return `$${(n / 1000).toFixed(0)}K`;
  return `$${n.toFixed(0)}`;
}

export default function VolumeEstimator() {
  const [rooms, setRooms]   = useState<Room[]>([newRoom(1)]);
  const [nextId, setNextId] = useState(2);
  const [ancillary, setAncillary] = useState<AncillaryStream[]>([
    { id: 1, name: "Dry active waste (DAW / PPE)", vol_ft3: "" },
    { id: 2, name: "Contaminated labware / glassware", vol_ft3: "" },
    { id: 3, name: "HEPA filters", vol_ft3: "" },
  ]);
  const [nextAncId, setNextAncId] = useState(4);
  const [wasteClass, setWasteClass] = useState("Class A");

  useEffect(() => { trackCalcUse("volume-estimator"); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Room helpers ────────────────────────────────────────────────────────
  const addRoom = () => {
    setRooms(r => [...r, newRoom(nextId)]);
    setNextId(n => n + 1);
  };

  const removeRoom = (id: number) => setRooms(r => r.filter(x => x.id !== id));

  const updateRoom = (id: number, field: string, value: string) =>
    setRooms(r => r.map(x => x.id === id ? { ...x, [field]: value } : x));

  const updateSurface = (roomId: number, surfId: string, field: string, value: string | boolean) =>
    setRooms(r => r.map(room =>
      room.id === roomId
        ? { ...room, surfaces: room.surfaces.map(s => s.id === surfId ? { ...s, [field]: value } : s) }
        : room
    ));

  // ── Calculations ────────────────────────────────────────────────────────
  interface StreamResult { name: string; vol: number; weight: number }

  const streamResults: StreamResult[] = useMemo(() => {
    const byMaterial: Record<string, { vol: number; weight: number }> = {};

    for (const room of rooms) {
      for (const surf of room.surfaces) {
        if (!surf.enabled) continue;
        const v = surfaceVol(room, surf);
        const w = surfaceWeight(room, surf);
        if (!byMaterial[surf.material]) byMaterial[surf.material] = { vol: 0, weight: 0 };
        byMaterial[surf.material].vol    += v;
        byMaterial[surf.material].weight += w;
      }
    }

    const result: StreamResult[] = Object.entries(byMaterial).map(([name, d]) => ({ name, ...d }));

    for (const a of ancillary) {
      const v = parseFloat(a.vol_ft3) || 0;
      if (v > 0) result.push({ name: a.name, vol: v, weight: v * 15 }); // ~15 lb/ft³ for soft waste
    }

    return result;
  }, [rooms, ancillary]);

  const totalVol    = streamResults.reduce((s, r) => s + r.vol, 0);
  const totalWeight = streamResults.reduce((s, r) => s + r.weight, 0);

  const costs = DISPOSAL_COST[wasteClass];
  const costLow  = totalVol * costs.low;
  const costHigh = totalVol * costs.high;

  // Container counts
  const containerCounts = CONTAINERS.map(c => {
    const byVol    = Math.ceil(totalVol    / c.vol_ft3);
    const byWeight = Math.ceil(totalWeight / c.maxLb);
    return { ...c, count: Math.max(byVol, byWeight) };
  });

  return (
    <>
      <SiteMeta
        title="D&D Waste Volume Estimator — Nuclear Decommissioning LLW Planning | Kojie"
        description="Licensed nuclear decommissioning waste volume estimator. Calculate LLW container counts, weights, and disposal cost ranges from room dimensions and contaminated surface areas. Supports concrete, steel, piping, and ancillary waste streams."
        keywords="nuclear decommissioning waste volume, LLW volume estimator, D&D waste calculator, nuclear waste container estimate, decommissioning cost estimate, radioactive waste disposal cost, 55-gallon drum nuclear waste, nuclear D&D planning tool"
        canonical="https://kojie.works/kojie-tools/volume-estimator"
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            "name": "Kojie D&D Waste Volume Estimator",
            "applicationCategory": "BusinessApplication",
            "applicationSubCategory": "Nuclear Engineering",
            "operatingSystem": "Web",
            "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
            "description": "Estimates LLW volumes from nuclear decommissioning projects based on room dimensions, contaminated surfaces, and ancillary waste streams. Outputs container counts, weights, and disposal cost ranges.",
            "url": "https://kojie.works/kojie-tools/volume-estimator",
            "publisher": { "@type": "Organization", "name": "Guardian Posse, LLC" }
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
              { "@type": "ListItem", "position": 1, "name": "Kojie Tools", "item": "https://kojie.works/kojie-tools/" },
              { "@type": "ListItem", "position": 2, "name": "Waste Volume Estimator", "item": "https://kojie.works/kojie-tools/volume-estimator" }
            ]
          }
        ]}
      />
      <div className="min-h-screen bg-background text-foreground">
      {/* Header */}
      <div className="border-b border-border">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-16 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-orange-500/40 bg-orange-500/10 text-orange-400 font-mono text-xs uppercase tracking-wider mb-6">
            <Layers className="w-3.5 h-3.5" />
            Nuclear D&D Project Planning
          </div>
          <h1 className="text-4xl sm:text-5xl font-display font-black mb-4 leading-tight">
            Waste Volume<br />
            <span className="text-orange-400">Estimator</span>
          </h1>
          <p className="text-muted-foreground text-base max-w-2xl mx-auto leading-relaxed">
            Estimate LLW waste volumes for nuclear decommissioning projects from room dimensions,
            contaminated surfaces, and ancillary waste streams. Outputs container counts,
            weights, and disposal cost ranges.
          </p>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8">

        {/* Room builder */}
        <div className="rounded-2xl border border-border bg-card p-6">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="font-display font-bold text-lg">Contaminated Rooms</h2>
              <p className="text-xs text-muted-foreground mt-0.5">Add rooms and select which surfaces are contaminated</p>
            </div>
            <div className="flex gap-2">
              <button onClick={() => {
                  const kumc = [
                    { id: nextId,     name: "Level B1 — Lab",    lengthFt: "80", widthFt: "40", heightFt: "10", surfaces: makeSurfaces() },
                    { id: nextId + 1, name: "Level B2 — Offices", lengthFt: "60", widthFt: "30", heightFt: "10", surfaces: makeSurfaces() },
                  ];
                  setRooms(kumc);
                  setNextId(n => n + 2);
                }}
                className="px-3 py-1.5 rounded-lg text-[13px] font-mono border font-bold hover:opacity-80 transition-all"
                style={{ background: "#f9731615", borderColor: "#f9731640", color: "#f97316" }}>
                KUMC typical rooms
              </button>
              <button onClick={addRoom}
                className="px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-1.5 bg-orange-500/20 text-orange-300 border border-orange-500/30 hover:bg-orange-500/30 transition-all">
                <Plus className="w-4 h-4" /> Add Room
              </button>
            </div>
          </div>

          <div className="space-y-5">
            {rooms.map(room => (
              <div key={room.id} className="rounded-2xl border border-border bg-muted/10 p-5">
                {/* Room header */}
                <div className="flex items-center gap-3 mb-4">
                  <input
                    value={room.name}
                    onChange={e => updateRoom(room.id, "name", e.target.value)}
                    className="flex-1 px-3 py-2 rounded-lg border border-border bg-background text-sm font-bold focus:outline-none focus:ring-2 focus:ring-orange-500/30"
                    placeholder="Room name"
                  />
                  <div className="flex gap-2">
                    {[["lengthFt","L (ft)"],["widthFt","W (ft)"],["heightFt","H (ft)"]].map(([f,l]) => (
                      <div key={f} className="text-center">
                        <label className="text-[13px] font-mono text-muted-foreground block mb-1">{l}</label>
                        <input type="number" min="0" step="0.5"
                          value={(room as any)[f]}
                          onChange={e => updateRoom(room.id, f, e.target.value)}
                          className="w-20 px-2 py-1.5 rounded-lg border border-border bg-background text-sm font-mono text-center focus:outline-none focus:ring-2 focus:ring-orange-500/30"
                          placeholder="0" />
                      </div>
                    ))}
                  </div>
                  {rooms.length > 1 && (
                    <button onClick={() => removeRoom(room.id)}
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-red-400 hover:bg-red-400/10 transition-all">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Surface grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                  {room.surfaces.map(surf => {
                    const area = surfaceArea(room, surf.id);
                    const vol  = surfaceVol(room, surf);
                    return (
                      <div key={surf.id}
                        className={`rounded-xl border p-3 transition-all ${surf.enabled ? "border-orange-500/40 bg-orange-500/5" : "border-border bg-muted/5 opacity-60"}`}>
                        <label className="flex items-center gap-2 cursor-pointer mb-2">
                          <input type="checkbox"
                            checked={surf.enabled}
                            onChange={e => updateSurface(room.id, surf.id, "enabled", e.target.checked)}
                            className="w-3.5 h-3.5 accent-orange-500 cursor-pointer"
                          />
                          <span className="text-xs font-medium">{surf.name}</span>
                          <span className="text-[13px] text-muted-foreground ml-auto">{area > 0 ? `${area.toFixed(0)} ft²` : "—"}</span>
                        </label>
                        {surf.enabled && (
                          <div className="space-y-1.5 mt-1">
                            <select value={surf.material}
                              onChange={e => updateSurface(room.id, surf.id, "material", e.target.value)}
                              className="w-full px-2 py-1 rounded-lg border border-border bg-muted/30 text-[13px] appearance-none focus:outline-none">
                              {Object.keys(SURFACE_DEPTHS).map(m => <option key={m}>{m}</option>)}
                            </select>
                            <div className="flex items-center gap-1.5">
                              <input type="number" min="0.1" step="0.1"
                                value={surf.depthIn}
                                onChange={e => updateSurface(room.id, surf.id, "depthIn", e.target.value)}
                                className="w-16 px-2 py-1 rounded-lg border border-border bg-background text-[13px] font-mono text-center focus:outline-none" />
                              <span className="text-[13px] text-muted-foreground">inches decon depth</span>
                              {vol > 0 && <span className="text-[13px] text-orange-400 ml-auto font-bold">{vol.toFixed(2)} ft³</span>}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Ancillary streams */}
        <div className="rounded-2xl border border-border bg-card p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display font-bold text-lg">Additional Waste Streams</h2>
            <button onClick={() => {
                setAncillary(a => [...a, { id: nextAncId, name: "Custom waste stream", vol_ft3: "" }]);
                setNextAncId(n => n + 1);
              }}
              className="px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 border border-orange-500/30 text-orange-300 hover:bg-orange-500/10 transition-all">
              <Plus className="w-3.5 h-3.5" /> Add stream
            </button>
          </div>
          <div className="space-y-2">
            {ancillary.map(a => (
              <div key={a.id} className="flex items-center gap-3 p-3 rounded-xl border border-border bg-muted/10">
                <input value={a.name}
                  onChange={e => setAncillary(anc => anc.map(x => x.id === a.id ? { ...x, name: e.target.value } : x))}
                  className="flex-1 px-3 py-1.5 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/20" />
                <div className="flex items-center gap-1.5 shrink-0">
                  <input type="number" min="0" step="0.5"
                    value={a.vol_ft3}
                    onChange={e => setAncillary(anc => anc.map(x => x.id === a.id ? { ...x, vol_ft3: e.target.value } : x))}
                    placeholder="ft³"
                    className="w-20 px-2 py-1.5 rounded-lg border border-border bg-background text-sm font-mono text-center focus:outline-none focus:ring-2 focus:ring-orange-500/20" />
                  <span className="text-xs text-muted-foreground">ft³</span>
                </div>
                <button onClick={() => setAncillary(anc => anc.filter(x => x.id !== a.id))}
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-muted-foreground hover:text-red-400 hover:bg-red-400/10 transition-all">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Results */}
        {totalVol > 0 && (
          <>
            {/* Summary */}
            <div className="grid md:grid-cols-3 gap-4">
              {[
                { label: "Total Volume", value: `${totalVol.toFixed(1)} ft³`, sub: `${(totalVol * 0.0283).toFixed(2)} m³` },
                { label: "Total Weight", value: `${(totalWeight / 2000).toFixed(2)} tons`, sub: `${totalWeight.toLocaleString()} lb` },
                { label: "Waste Streams", value: streamResults.length.toString(), sub: "material categories" },
              ].map((s, i) => (
                <div key={i} className="rounded-2xl border border-orange-500/30 bg-orange-500/5 p-5 text-center">
                  <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-2">{s.label}</p>
                  <p className="text-3xl font-display font-black text-orange-400">{s.value}</p>
                  <p className="text-xs text-muted-foreground mt-1">{s.sub}</p>
                </div>
              ))}
            </div>

            {/* Stream breakdown chart */}
            {streamResults.length > 0 && (
              <div className="rounded-2xl border border-border bg-card p-6">
                <h3 className="font-display font-bold mb-5">Volume by Material Stream (ft³)</h3>
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={streamResults} layout="vertical" margin={{ left: 160, right: 20, top: 5, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--clr-chart-grid)" />
                    <XAxis type="number" tick={{ fill: "#b8b8b8", fontSize: 10 }} tickFormatter={v => `${v.toFixed(0)}`} />
                    <YAxis type="category" dataKey="name" tick={{ fill: "#c8c8c8", fontSize: 10 }} width={150} />
                    <Tooltip
                      contentStyle={{ background: "var(--clr-chart-bg)", border: "1px solid #ffffff15", borderRadius: 8, fontSize: 11 }}
                      formatter={(v: number) => [`${v.toFixed(2)} ft³`, "Volume"]}
                    />
                    <Bar dataKey="vol" radius={[0, 6, 6, 0]}>
                      {streamResults.map((_, i) => <Cell key={i} fill={STREAM_COLORS[i % STREAM_COLORS.length]} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}

            {/* Disposal cost */}
            <div className="rounded-2xl border border-border bg-card p-6">
              <h3 className="font-display font-bold mb-4">Disposal Cost Estimate</h3>
              <div className="grid md:grid-cols-2 gap-6">
                <div className="space-y-3">
                  <div>
                    <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-1.5">Waste Class</label>
                    <div className="flex rounded-xl border border-border overflow-hidden">
                      {Object.keys(DISPOSAL_COST).map(cls => (
                        <button key={cls} onClick={() => setWasteClass(cls)}
                          className={`flex-1 py-2 text-xs font-mono font-bold transition-all ${wasteClass === cls ? "bg-orange-500/20 text-orange-300" : "text-muted-foreground hover:text-foreground"}`}>
                          {cls}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="rounded-xl border border-orange-500/30 bg-orange-500/8 p-4">
                    <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-1">Estimated Disposal Cost</p>
                    <p className="text-3xl font-display font-black text-orange-400">{fmt(costLow)} – {fmt(costHigh)}</p>
                    <p className="text-xs text-muted-foreground mt-1">{totalVol.toFixed(1)} ft³ × ${costs.low}–${costs.high}/ft³</p>
                  </div>
                </div>

                {/* Container count */}
                <div>
                  <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-3">Container Count Estimate</p>
                  <div className="space-y-2">
                    {containerCounts.map(c => (
                      <div key={c.name} className="flex items-center justify-between p-2.5 rounded-lg border border-border bg-muted/10">
                        <div className="flex items-center gap-2">
                          <Package className="w-3.5 h-3.5 text-orange-400" />
                          <span className="text-sm">{c.name}</span>
                          <span className="text-[13px] text-muted-foreground">({c.vol_ft3} ft³, max {c.maxLb.toLocaleString()} lb)</span>
                        </div>
                        <span className="font-display font-black text-lg text-orange-400">{c.count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Per-room table */}
            <div className="rounded-2xl border border-border bg-card p-6">
              <h3 className="font-display font-bold mb-4">Detailed Breakdown by Room & Surface</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider border-b border-border">
                      <th className="text-left py-2 pr-3">Room</th>
                      <th className="text-left pr-3">Surface</th>
                      <th className="text-left pr-3">Material</th>
                      <th className="text-right pr-3">Area (ft²)</th>
                      <th className="text-right pr-3">Depth (in)</th>
                      <th className="text-right pr-3">Volume (ft³)</th>
                      <th className="text-right">Weight (lb)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rooms.map(room =>
                      room.surfaces.filter(s => s.enabled).map((surf, j) => (
                        <tr key={`${room.id}-${surf.id}`} className="border-b border-border/50">
                          {j === 0 && (
                            <td className="py-2 pr-3 font-bold text-foreground/80" rowSpan={room.surfaces.filter(s => s.enabled).length}>
                              {room.name}
                            </td>
                          )}
                          <td className="py-2 pr-3 text-muted-foreground">{surf.name}</td>
                          <td className="pr-3 text-muted-foreground">{surf.material}</td>
                          <td className="text-right pr-3 font-mono">{surfaceArea(room, surf.id).toFixed(1)}</td>
                          <td className="text-right pr-3 font-mono">{parseFloat(surf.depthIn).toFixed(2)}</td>
                          <td className="text-right pr-3 font-mono text-orange-400 font-bold">{surfaceVol(room, surf).toFixed(2)}</td>
                          <td className="text-right font-mono">{surfaceWeight(room, surf).toFixed(0)}</td>
                        </tr>
                      ))
                    )}
                    <tr className="border-t-2 border-orange-500/30 bg-orange-500/5">
                      <td colSpan={5} className="py-2 pr-3 font-bold">Total</td>
                      <td className="text-right pr-3 font-mono font-black text-orange-400">{totalVol.toFixed(2)}</td>
                      <td className="text-right font-mono font-bold">{totalWeight.toFixed(0)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {/* Disclaimer */}
        <div className="rounded-2xl border border-yellow-500/20 bg-yellow-500/5 p-5 flex gap-3">
          <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
          <div className="text-xs text-muted-foreground leading-relaxed">
            <strong className="text-foreground">Planning Estimate Only.</strong> Actual waste volumes depend on site-specific
            characterisation results, measured contamination depths, and actual material removals determined during decommissioning.
            This tool assumes uniform contamination at the specified depth — actual removal depths and volumes may vary significantly.
            Engage a licensed Radiation Protection professional for project scoping and formal waste volume estimates.
          </div>
        </div>

        <CalcLeadCapture hasResult={true} source="volume-estimator" />
      </div>
    </div>
    </>
  );
}
