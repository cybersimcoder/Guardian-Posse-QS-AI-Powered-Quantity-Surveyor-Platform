import { useState, useMemo } from "react";
import { Ruler, Plus, Trash2, Printer, Info, ChevronDown } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { DownloadGate } from "@/components/DownloadGate";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}wall-framing-calculator`;

// IRC 2021 Table R602.7 — Header sizes for exterior/interior bearing walls
// [opening span → header size for 2×4 / 2×6 wall]
const HEADERS = [
  { maxSpan: 3.5,  hdr2x4: "2 - 2×4",  hdr2x6: "2 - 2×4" },
  { maxSpan: 5.0,  hdr2x4: "2 - 2×6",  hdr2x6: "2 - 2×6" },
  { maxSpan: 6.0,  hdr2x4: "2 - 2×8",  hdr2x6: "2 - 2×6" },
  { maxSpan: 8.0,  hdr2x4: "2 - 2×10", hdr2x6: "2 - 2×8" },
  { maxSpan: 10.0, hdr2x4: "2 - 2×12", hdr2x6: "2 - 2×10" },
  { maxSpan: 12.0, hdr2x4: "Engineer", hdr2x6: "2 - 2×12" },
  { maxSpan: 999,  hdr2x4: "Engineer", hdr2x6: "Engineer" },
];

function getHeader(spanFt: number, stud: "2×4" | "2×6"): string {
  const row = HEADERS.find(h => spanFt <= h.maxSpan) ?? HEADERS[HEADERS.length - 1];
  return stud === "2×4" ? row.hdr2x4 : row.hdr2x6;
}

interface Opening {
  id: number;
  type: "Window" | "Door";
  label: string;
  widthFt: string;
  heightFt: string;
}

let nextId = 1;
function mkOpening(type: "Window" | "Door"): Opening {
  return { id: nextId++, type, label: "", widthFt: "3", heightFt: type === "Door" ? "6.833" : "4" };
}

const EXAMPLE_OPENINGS: Opening[] = [
  { id: nextId++, type: "Window", label: "Living Room Window", widthFt: "4",     heightFt: "4" },
  { id: nextId++, type: "Window", label: "Bedroom Window",     widthFt: "3",     heightFt: "3.5" },
  { id: nextId++, type: "Door",   label: "Entry Door",         widthFt: "3",     heightFt: "6.833" },
];

export default function WallFramingCalculator() {
  const [wallLenFt,  setWallLenFt]  = useState("24");
  const [wallHtFt,   setWallHtFt]   = useState("9");
  const [spacing,    setSpacing]    = useState<16 | 24>(16);
  const [studSize,   setStudSize]   = useState<"2×4" | "2×6">("2×4");
  const [corners,    setCorners]    = useState("2");
  const [tees,       setTees]       = useState("1");
  const [openings,   setOpenings]   = useState<Opening[]>(EXAMPLE_OPENINGS);
  const [showDetail, setShowDetail] = useState(false);

  const addOpening = (type: "Window" | "Door") => setOpenings(o => [...o, mkOpening(type)]);
  const delOpening = (id: number) => setOpenings(o => o.filter(x => x.id !== id));
  const updOpening = (id: number, patch: Partial<Opening>) =>
    setOpenings(o => o.map(x => x.id === id ? { ...x, ...patch } : x));

  const res = useMemo(() => {
    const L    = parseFloat(wallLenFt) || 0;
    const H    = parseFloat(wallHtFt) || 9;
    const sp   = spacing;
    const nc   = parseInt(corners) || 0;
    const nt   = parseInt(tees) || 0;

    if (L <= 0) return null;

    // Full studs: ceiling(L / (sp/12)) + 1 end stud
    // Then subtract for openings and add back trimmers/kings
    const fullStuds = Math.ceil(L / (sp / 12)) + 1;

    // Opening analysis
    const openingData = openings.map(op => {
      const w   = parseFloat(op.widthFt) || 0;
      const h   = parseFloat(op.heightFt) || 0;
      const header = getHeader(w, studSize);
      // Each opening: 2 king studs (full height) + 2 trimmer studs (height of opening + plate gap)
      // remove the studs that would have been in the opening bay
      const studsBypassed = Math.max(0, Math.ceil(w / (sp / 12)) - 1);
      const cripplesAbove = Math.ceil(w / (sp / 12)) + 1; // above header (if window)
      const cripplesBelow = op.type === "Window" ? (Math.ceil(w / (sp / 12)) + 1) : 0; // below sill
      return { ...op, header, studsBypassed, cripplesAbove, cripplesBelow, w, h };
    });

    const studsBypassed = openingData.reduce((s, o) => s + o.studsBypassed, 0);
    const kingStuds     = openingData.length * 2;
    const trimmerStuds  = openingData.length * 2;
    const cripplesAbove = openingData.reduce((s, o) => s + o.cripplesAbove, 0);
    const cripplesBelow = openingData.reduce((s, o) => s + o.cripplesBelow, 0);

    // Corner: 3-stud corner — adds 2 extra studs per corner
    // T-intersection (channel): 3-stud — adds 2 extra studs per T
    const cornerStuds = nc * 2;
    const teeStuds    = nt * 2;

    const totalStuds = fullStuds - studsBypassed + kingStuds + trimmerStuds + cripplesAbove + cripplesBelow + cornerStuds + teeStuds;

    // Plates
    const botPlate = L;          // single bottom plate, LF
    const topPlate = L * 2;      // double top plate, LF

    // Lumber LF total (studs as H-ft members, approximate)
    const studLF    = totalStuds * H;
    const totalLF   = studLF + botPlate + topPlate;

    // Board feet: 2×4 = 2/3 BF per LF, 2×6 = 1 BF per LF (approx)
    const bfFactor  = studSize === "2×4" ? (2 * 4) / 144 : (2 * 6) / 144;
    const totalBF   = totalLF * bfFactor * 12; // LF × (thickness × width / 144) × 12

    // Wall area and opening area
    const wallArea   = L * H;
    const openingArea = openingData.reduce((s, o) => s + o.w * o.h, 0);
    const netWallArea = wallArea - openingArea;

    return {
      fullStuds, studsBypassed, kingStuds, trimmerStuds,
      cripplesAbove, cripplesBelow, cornerStuds, teeStuds,
      totalStuds, botPlate, topPlate, totalLF, totalBF,
      wallArea, openingArea, netWallArea, openingData,
    };
  }, [wallLenFt, wallHtFt, spacing, studSize, corners, tees, openings]);

  return (
    <>
      <SiteMeta
        title="Wall Framing Calculator — Stud Count, Plates & Headers | Kojie Tools"
        description="Calculate wall framing lumber quantities: stud count at 16-in or 24-in OC, double top plate, single bottom plate, header sizes per IRC Table R602.7, cripple studs above and below openings, and corner/T-intersection extras."
        keywords="wall framing calculator, stud count calculator, framing lumber calculator, header size calculator, IRC wall framing, 16 OC stud calculator, board feet wall framing, construction calculator"
        canonical={canonical}
        jsonLd={[{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Kojie Tools", item: "https://kojie.works/kojie-tools/" },
            { "@type": "ListItem", position: 2, name: "Wall Framing Calculator", item: canonical },
          ],
        }]}
      />

      <div className="min-h-screen bg-background text-foreground">
        <div className="max-w-3xl mx-auto px-4 py-10">

          <div className="mb-8">
            <div className="flex items-center gap-3 mb-2">
              <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/20">
                <Ruler className="w-5 h-5 text-amber-400" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground font-mono uppercase tracking-widest">Construction & Carpentry</p>
                <h1 className="text-2xl font-bold text-foreground">Wall Framing Calculator</h1>
              </div>
            </div>
            <p className="text-muted-foreground text-sm mt-1">
              Stud count, top and bottom plates, headers per IRC Table R602.7, cripple studs, corner and T-intersection extras, and total lumber quantities for one wall section.
            </p>
          </div>

          <div className="bg-card border border-border rounded-xl p-6 mb-5 space-y-5">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-widest">Wall Dimensions</h2>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-foreground mb-1">Wall Length (ft)</label>
                <input type="number" min="2" max="500" step="0.5"
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm"
                  value={wallLenFt} onChange={e => setWallLenFt(e.target.value)} />
              </div>
              <div>
                <label className="block text-sm font-medium text-foreground mb-1">Wall Height / Stud Length (ft)</label>
                <select className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm"
                  value={wallHtFt} onChange={e => setWallHtFt(e.target.value)}>
                  <option value="7.667">7'-8" precut stud (92⅝")</option>
                  <option value="8">8'</option>
                  <option value="9">9'</option>
                  <option value="10">10'</option>
                  <option value="12">12'</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-foreground mb-1">Stud Spacing</label>
                <div className="flex gap-3">
                  {([16, 24] as const).map(s => (
                    <button key={s} onClick={() => setSpacing(s)}
                      className={`flex-1 py-2 rounded-lg border text-sm font-medium transition-colors ${spacing === s ? "bg-amber-500/10 border-amber-500/50 text-amber-400" : "border-border text-muted-foreground hover:border-amber-500/30"}`}>
                      {s}" OC
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-foreground mb-1">Stud Size</label>
                <div className="flex gap-3">
                  {(["2×4", "2×6"] as const).map(s => (
                    <button key={s} onClick={() => setStudSize(s)}
                      className={`flex-1 py-2 rounded-lg border text-sm font-medium transition-colors ${studSize === s ? "bg-amber-500/10 border-amber-500/50 text-amber-400" : "border-border text-muted-foreground hover:border-amber-500/30"}`}>
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-foreground mb-1">Exterior Corners (in this wall)</label>
                <input type="number" min="0" max="20" className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm" value={corners} onChange={e => setCorners(e.target.value)} />
                <p className="text-xs text-muted-foreground mt-1">+2 extra studs per corner (3-stud corner)</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-foreground mb-1">T-Intersections / Channels</label>
                <input type="number" min="0" max="20" className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm" value={tees} onChange={e => setTees(e.target.value)} />
                <p className="text-xs text-muted-foreground mt-1">+2 extra studs per T-intersection</p>
              </div>
            </div>
          </div>

          {/* Openings */}
          <div className="bg-card border border-border rounded-xl p-6 mb-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-widest">Windows & Doors</h2>
              <div className="flex gap-2">
                <button onClick={() => addOpening("Window")} className="flex items-center gap-1 text-xs text-primary hover:text-primary/80 transition-colors">
                  <Plus className="w-3.5 h-3.5" /> Window
                </button>
                <button onClick={() => addOpening("Door")} className="flex items-center gap-1 text-xs text-primary hover:text-primary/80 transition-colors ml-2">
                  <Plus className="w-3.5 h-3.5" /> Door
                </button>
              </div>
            </div>
            {openings.length === 0 && (
              <p className="text-xs text-muted-foreground text-center py-4">No openings — click above to add windows or doors.</p>
            )}
            <div className="space-y-3">
              {openings.map(op => (
                <div key={op.id} className="bg-muted/20 rounded-lg p-3">
                  <div className="flex items-center gap-2 mb-2">
                    <span className={`text-xs px-2 py-0.5 rounded font-medium ${op.type === "Door" ? "bg-amber-500/10 text-amber-400" : "bg-sky-500/10 text-sky-400"}`}>{op.type}</span>
                    <input className="flex-1 bg-transparent border-none outline-none text-sm text-foreground placeholder-muted-foreground/50"
                      placeholder="Label (optional)" value={op.label} onChange={e => updOpening(op.id, { label: e.target.value })} />
                    <button onClick={() => delOpening(op.id)} className="text-muted-foreground hover:text-red-400 transition-colors">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-muted-foreground mb-1">Rough Opening Width (ft)</label>
                      <input type="number" min="1" max="20" step="0.25" className="w-full bg-background border border-border rounded px-2 py-1 text-sm"
                        value={op.widthFt} onChange={e => updOpening(op.id, { widthFt: e.target.value })} />
                    </div>
                    <div>
                      <label className="block text-xs text-muted-foreground mb-1">Opening Height (ft)</label>
                      <input type="number" min="1" max="12" step="0.083" className="w-full bg-background border border-border rounded px-2 py-1 text-sm"
                        value={op.heightFt} onChange={e => updOpening(op.id, { heightFt: e.target.value })} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {res && (
            <div className="bg-card border border-border rounded-xl p-6 mb-5">
              <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-widest mb-4">Framing Results</h2>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                <div className="bg-primary/10 border border-primary/30 rounded-lg p-4">
                  <div className="text-xs text-primary uppercase tracking-widest mb-1">Total Studs</div>
                  <div className="text-3xl font-bold text-primary">{res.totalStuds}</div>
                  <div className="text-sm text-muted-foreground">{studSize} @ {spacing}" OC</div>
                </div>
                <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-4">
                  <div className="text-xs text-amber-400 uppercase tracking-widest mb-1">Total Plate Length</div>
                  <div className="text-3xl font-bold text-amber-400">{(res.botPlate + res.topPlate).toFixed(0)}</div>
                  <div className="text-sm text-muted-foreground">LF ({res.topPlate.toFixed(0)} LF dbl top + {res.botPlate.toFixed(0)} LF bot)</div>
                </div>
                <div className="bg-secondary/10 border border-secondary/20 rounded-lg p-4">
                  <div className="text-xs text-secondary uppercase tracking-widest mb-1">Total Lumber</div>
                  <div className="text-3xl font-bold text-secondary">{res.totalLF.toFixed(0)}</div>
                  <div className="text-sm text-muted-foreground">LF total ({res.totalBF.toFixed(0)} BF approx)</div>
                </div>
              </div>

              {/* Stud Breakdown */}
              <div className="bg-card border border-border rounded-xl mb-4 overflow-hidden">
                <button className="w-full flex items-center justify-between px-5 py-3 text-sm font-medium text-foreground"
                  onClick={() => setShowDetail(d => !d)}>
                  <span>Stud Count Breakdown</span>
                  <ChevronDown className={`w-4 h-4 transition-transform ${showDetail ? "rotate-180" : ""}`} />
                </button>
                {showDetail && (
                  <div className="px-5 pb-4">
                    <table className="w-full text-xs text-left">
                      <tbody className="text-foreground/80">
                        {[
                          ["Full studs (layout @ spacing)", res.fullStuds],
                          ["Studs bypassed by openings", -res.studsBypassed],
                          ["King studs (2 per opening)", res.kingStuds],
                          ["Trimmer studs (2 per opening)", res.trimmerStuds],
                          ["Cripple studs above header", res.cripplesAbove],
                          ["Cripple studs below sill (windows)", res.cripplesBelow],
                          ["Corner extra studs", res.cornerStuds],
                          ["T-intersection extra studs", res.teeStuds],
                        ].map(([label, val]) => (
                          <tr key={label as string} className="border-b border-border/50 last:border-0">
                            <td className="py-1.5 pr-4">{label}</td>
                            <td className={`py-1.5 text-right font-mono font-bold ${(val as number) < 0 ? "text-red-400" : "text-foreground"}`}>
                              {(val as number) >= 0 ? "+" : ""}{val}
                            </td>
                          </tr>
                        ))}
                        <tr className="border-t-2 border-border">
                          <td className="py-2 font-bold text-foreground">Total Studs</td>
                          <td className="py-2 text-right font-mono font-bold text-primary">{res.totalStuds}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Opening Headers */}
              {res.openingData.length > 0 && (
                <div>
                  <h3 className="text-xs text-muted-foreground uppercase tracking-widest mb-2">Header Sizes (IRC 2021 Table R602.7)</h3>
                  <div className="space-y-2">
                    {res.openingData.map(op => (
                      <div key={op.id} className="flex items-center justify-between bg-muted/20 rounded-lg px-3 py-2 text-sm">
                        <span className="text-foreground/80">{op.type} — {op.label || `${op.w}' wide`}</span>
                        <span className="font-mono font-medium text-amber-400">{op.header}</span>
                      </div>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground mt-2">Based on {studSize} stud wall, single-story, ≤10 psf ceiling load per IRC Table R602.7. "Engineer" = engineered header required.</p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 mt-4">
                <div className="bg-muted/20 rounded-lg p-3">
                  <div className="text-xs text-muted-foreground mb-1">Gross Wall Area</div>
                  <div className="text-lg font-bold text-foreground">{res.wallArea.toFixed(0)} <span className="text-sm font-normal text-muted-foreground">ft²</span></div>
                </div>
                <div className="bg-muted/20 rounded-lg p-3">
                  <div className="text-xs text-muted-foreground mb-1">Net Wall Area (less openings)</div>
                  <div className="text-lg font-bold text-foreground">{res.netWallArea.toFixed(0)} <span className="text-sm font-normal text-muted-foreground">ft²</span></div>
                </div>
              </div>
            </div>
          )}

          <div className="flex items-start gap-2 bg-muted/20 rounded-lg p-3 mb-5 text-xs text-muted-foreground">
            <Info className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              IRC 2021 §R602. Stud counts include framing members only — blocking, shear panels, hold-down hardware, and anchor bolts are not included. Header sizes are for single-story bearing walls with ≤10 psf ceiling dead load per IRC Table R602.7. Add 10–15% waste factor for actual lumber order. Board feet calculation assumes nominal dimensions.
            </span>
          </div>

          <DownloadGate toolName="wall-framing-calculator">
            <button className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border border-border text-sm text-muted-foreground hover:text-foreground hover:border-foreground/30 transition-colors"
              onClick={() => window.print()}>
              <Printer className="w-4 h-4" /> Print Framing Summary
            </button>
          </DownloadGate>
        </div>
      </div>
    </>
  );
}
