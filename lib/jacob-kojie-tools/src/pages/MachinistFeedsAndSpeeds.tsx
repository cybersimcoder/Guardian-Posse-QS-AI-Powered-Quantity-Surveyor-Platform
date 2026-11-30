import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";

// ─── Data ─────────────────────────────────────────────────────────────────────

interface Material {
  name: string; group: string;
  sfm_hss: [number, number]; sfm_carbide: [number, number];
  chip_load: [number, number]; // per flute, in inches
  coolant: string; note?: string;
}

const MATERIALS: Material[] = [
  { name:"Aluminum 6061",    group:"Aluminum",  sfm_hss:[200,400],  sfm_carbide:[600,1200], chip_load:[0.002,0.005], coolant:"Flood or mist",  note:"High SFM, watch for built-up edge" },
  { name:"Aluminum 7075",    group:"Aluminum",  sfm_hss:[175,350],  sfm_carbide:[500,900],  chip_load:[0.002,0.004], coolant:"Flood",          note:"Harder, slightly lower speed than 6061" },
  { name:"Aluminum Cast",    group:"Aluminum",  sfm_hss:[150,300],  sfm_carbide:[400,800],  chip_load:[0.001,0.003], coolant:"Flood",          note:"Silica content wears tools" },
  { name:"Mild Steel 1018",  group:"Steel",     sfm_hss:[80,120],   sfm_carbide:[200,400],  chip_load:[0.001,0.003], coolant:"Flood soluble",  note:"Gummy — watch chip clearance" },
  { name:"1045 Steel",       group:"Steel",     sfm_hss:[70,110],   sfm_carbide:[180,350],  chip_load:[0.001,0.002], coolant:"Flood soluble",  note:"Medium carbon — more heat" },
  { name:"4140 Steel (Ann)", group:"Steel",     sfm_hss:[60,90],    sfm_carbide:[150,280],  chip_load:[0.001,0.002], coolant:"Flood",          note:"Chrome-moly alloy" },
  { name:"4140 HT (32 Rc)", group:"Steel",     sfm_hss:[35,55],    sfm_carbide:[100,180],  chip_load:[0.0005,0.0015],coolant:"Flood heavy",   note:"Heat treated — reduce speed 30%" },
  { name:"D2 Tool Steel",    group:"Tool Steel",sfm_hss:[15,30],    sfm_carbide:[60,100],   chip_load:[0.0003,0.001], coolant:"Air or mist",   note:"High Cr content — abrasive" },
  { name:"H13 Tool Steel",   group:"Tool Steel",sfm_hss:[20,35],    sfm_carbide:[70,120],   chip_load:[0.0003,0.001], coolant:"Air or mist",   note:"Hot-work steel" },
  { name:"Stainless 304",    group:"Stainless", sfm_hss:[40,70],    sfm_carbide:[120,200],  chip_load:[0.0007,0.0015],coolant:"Flood heavy",   note:"Work-hardens — no rubbing, keep moving" },
  { name:"Stainless 316",    group:"Stainless", sfm_hss:[35,60],    sfm_carbide:[100,180],  chip_load:[0.0005,0.0012],coolant:"Flood heavy",   note:"More corrosion resistant, harder to cut" },
  { name:"Stainless 17-4 PH",group:"Stainless", sfm_hss:[30,55],    sfm_carbide:[90,160],   chip_load:[0.0005,0.0012],coolant:"Flood heavy",   note:"Precipitation hardened" },
  { name:"Cast Iron Gray",   group:"Cast Iron", sfm_hss:[50,80],    sfm_carbide:[150,250],  chip_load:[0.001,0.003],  coolant:"Dry or air",    note:"Dry cutting OK — flood can crack" },
  { name:"Cast Iron Ductile",group:"Cast Iron", sfm_hss:[40,70],    sfm_carbide:[120,220],  chip_load:[0.001,0.002],  coolant:"Dry or air",    note:"More ductile, slightly harder to chip" },
  { name:"Titanium Ti-6Al-4V",group:"Titanium", sfm_hss:[20,40],    sfm_carbide:[60,120],   chip_load:[0.0005,0.0012],coolant:"Flood heavy",   note:"Low thermal cond — heat in tool, not chip. Sharp edges only" },
  { name:"Inconel 718",      group:"Superalloy",sfm_hss:[10,20],    sfm_carbide:[40,80],    chip_load:[0.0003,0.0008],coolant:"Flood extreme",  note:"Most difficult workpiece. New carbide only. No interrupted cuts" },
  { name:"Hastelloy C276",   group:"Superalloy",sfm_hss:[8,15],     sfm_carbide:[30,60],    chip_load:[0.0003,0.0007],coolant:"Flood extreme",  note:"Extreme work-hardening" },
  { name:"Brass 360",        group:"Copper",    sfm_hss:[150,250],  sfm_carbide:[400,700],  chip_load:[0.002,0.005],  coolant:"Dry or mist",   note:"Free-machining brass — low cutting forces" },
  { name:"Bronze C932",      group:"Copper",    sfm_hss:[100,180],  sfm_carbide:[300,550],  chip_load:[0.001,0.003],  coolant:"Dry or mist",   note:"Bearing bronze" },
  { name:"Copper OFHC",      group:"Copper",    sfm_hss:[100,180],  sfm_carbide:[300,600],  chip_load:[0.001,0.003],  coolant:"Flood",         note:"Very gummy — polished tools, high rake" },
  { name:"Delrin (Acetal)",  group:"Plastic",   sfm_hss:[200,400],  sfm_carbide:[400,800],  chip_load:[0.002,0.006],  coolant:"Air blast",     note:"No liquid coolant — absorbs moisture, warps" },
  { name:"HDPE / Nylon",     group:"Plastic",   sfm_hss:[150,300],  sfm_carbide:[300,600],  chip_load:[0.003,0.008],  coolant:"Air blast",     note:"Softer — watch for melting, not cutting" },
  { name:"PTFE / Teflon",    group:"Plastic",   sfm_hss:[100,200],  sfm_carbide:[200,400],  chip_load:[0.002,0.005],  coolant:"Air",           note:"Deforms under clamp — fixture carefully" },
  { name:"Carbon Fiber (CFRP)",group:"Composite",sfm_hss:[100,200], sfm_carbide:[200,500],  chip_load:[0.001,0.003],  coolant:"Air or vacuum", note:"Diamond or solid carbide only. Delamination risk" },
];

const OPERATIONS = [
  { key:"end_mill",     label:"End Milling",     sfm_factor:1.0,   feed_factor:1.0,  flutes_default:4 },
  { key:"face_mill",    label:"Face Milling",     sfm_factor:1.1,   feed_factor:1.2,  flutes_default:6 },
  { key:"slot_mill",    label:"Slot Milling",     sfm_factor:0.75,  feed_factor:0.5,  flutes_default:4 },
  { key:"drilling",     label:"Drilling",         sfm_factor:0.5,   feed_factor:1.0,  flutes_default:2 },
  { key:"reaming",      label:"Reaming",          sfm_factor:0.65,  feed_factor:3.0,  flutes_default:6 },
  { key:"tapping",      label:"Tapping",          sfm_factor:0.3,   feed_factor:1.0,  flutes_default:2 },
  { key:"turning_od",   label:"OD Turning",       sfm_factor:1.0,   feed_factor:1.0,  flutes_default:1 },
  { key:"boring",       label:"Boring",           sfm_factor:0.9,   feed_factor:0.5,  flutes_default:1 },
];

const GROUPS = [...new Set(MATERIALS.map(m => m.group))];

// ─── Gauge Component ──────────────────────────────────────────────────────────

function GaugeArc({ value, max, label, unit, color }: { value: number; max: number; label: string; unit: string; color: string }) {
  const pct = Math.min(value / max, 1);
  const r = 42; const cx = 60; const cy = 60;
  const startAngle = -210; const endAngle = 30;
  const range = endAngle - startAngle;
  const angle = startAngle + pct * range;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const arcX = (a: number) => cx + r * Math.cos(toRad(a));
  const arcY = (a: number) => cy + r * Math.sin(toRad(a));
  const describeArc = (from: number, to: number) => {
    const x1 = arcX(from); const y1 = arcY(from);
    const x2 = arcX(to);   const y2 = arcY(to);
    const lg = Math.abs(to - from) > 180 ? 1 : 0;
    return `M ${x1} ${y1} A ${r} ${r} 0 ${lg} 1 ${x2} ${y2}`;
  };
  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 120 80" className="w-32 h-24">
        <path d={describeArc(startAngle, endAngle)} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="8" strokeLinecap="round" />
        {pct > 0 && <path d={describeArc(startAngle, angle)} fill="none" stroke={color} strokeWidth="8" strokeLinecap="round" />}
        <circle cx={arcX(angle)} cy={arcY(angle)} r="5" fill={color} />
        <text x="60" y="72" textAnchor="middle" fontSize="9" fill="rgba(255,255,255,0.7)">{label}</text>
      </svg>
      <div className="text-center -mt-2">
        <div className="text-2xl font-black font-mono" style={{ color }}>{isFinite(value) ? value.toLocaleString() : "—"}</div>
        <div className="text-[13px] font-mono text-muted-foreground">{unit}</div>
      </div>
    </div>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────

export default function MachinistFeedsAndSpeeds() {
  const [diameter, setDiameter] = useState("");
  const [matIdx, setMatIdx] = useState(0);
  const [opKey, setOpKey] = useState("end_mill");
  const [toolMat, setToolMat] = useState<"hss" | "carbide">("carbide");
  const [flutes, setFlutes] = useState(4);
  const [sfmPct, setSfmPct] = useState(85); // 85% of max — conservative default
  const [filterGroup, setFilterGroup] = useState("");

  const mat = MATERIALS[matIdx];
  const op = OPERATIONS.find(o => o.key === opKey)!;
  const d = parseFloat(diameter);

  const sfmRange = toolMat === "hss" ? mat.sfm_hss : mat.sfm_carbide;
  const sfmBase = sfmRange[0] + ((sfmRange[1] - sfmRange[0]) * sfmPct) / 100;
  const sfm = sfmBase * op.sfm_factor;
  const rpm = (sfm * 12) / (Math.PI * d);
  const chipLoad = (mat.chip_load[0] + mat.chip_load[1]) / 2 * op.feed_factor;
  const feedRate = rpm * flutes * chipLoad;
  const mrrPerTooth = chipLoad * d * 0.5; // approx MRR contribution

  const filtered = filterGroup ? MATERIALS.filter(m => m.group === filterGroup) : MATERIALS;

  return (
    <>
      <SiteMeta title="Feeds & Speeds Calculator — CNC Machining SFM RPM Feed Rate | Kojie.works" description="CNC machining feeds and speeds calculator. Material SFM tables for HSS and carbide tooling. RPM, feed rate, and chip load for end milling, drilling, turning, reaming." keywords="feeds speeds calculator, CNC machining, SFM RPM feed rate, chip load, machinist calculator, carbide HSS" path="/machinist-feeds-speeds" />

      <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">
        <div>
          <p className="text-[13px] font-mono font-bold uppercase tracking-widest mb-1" style={{ color: "var(--clr-gold)" }}>Machine Shop · Feeds & Speeds</p>
          <h1 className="text-3xl font-display font-black text-foreground mb-1">Feeds & Speeds Calculator</h1>
          <p className="text-sm text-muted-foreground">24 materials · HSS & carbide · End mill, drilling, turning, reaming, tapping</p>
        </div>

        <div className="grid lg:grid-cols-[1fr_auto] gap-6">
          {/* Inputs */}
          <div className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="text-[13px] font-mono font-bold uppercase tracking-wider text-muted-foreground mb-1.5 block">Tool Diameter (inches)</label>
                <input type="number" step="0.0625" min="0.0313" value={diameter} onChange={e => setDiameter(e.target.value)} placeholder="0.5000"
                  className="w-full px-3 py-2.5 rounded-xl bg-card border border-border text-sm font-mono text-foreground focus:outline-none focus:border-primary/60" />
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {["0.125","0.250","0.375","0.500","0.625","0.750","1.000","1.500"].map(v => (
                    <button key={v} onClick={() => setDiameter(v)} className="px-2 py-0.5 text-[13px] font-mono rounded bg-primary/10 text-primary hover:bg-primary/20">{v}"</button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-[13px] font-mono font-bold uppercase tracking-wider text-muted-foreground mb-1.5 block">Operation</label>
                <select value={opKey} onChange={e => setOpKey(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-card border border-border text-sm text-foreground focus:outline-none focus:border-primary/60">
                  {OPERATIONS.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}
                </select>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="text-[13px] font-mono font-bold uppercase tracking-wider text-muted-foreground mb-1.5 block">Tool Material</label>
                <div className="flex gap-2">
                  <button onClick={() => setToolMat("carbide")} className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all ${toolMat === "carbide" ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground hover:text-foreground"}`}>Carbide</button>
                  <button onClick={() => setToolMat("hss")} className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all ${toolMat === "hss" ? "bg-amber-500 text-black" : "bg-card border border-border text-muted-foreground hover:text-foreground"}`}>HSS</button>
                </div>
              </div>
              <div>
                <label className="text-[13px] font-mono font-bold uppercase tracking-wider text-muted-foreground mb-1.5 block">Number of Flutes / Inserts</label>
                <div className="flex gap-2">
                  {[1,2,3,4,5,6,8].map(n => (
                    <button key={n} onClick={() => setFlutes(n)} className={`flex-1 py-2 rounded-lg text-xs font-mono font-bold transition-all ${flutes === n ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground hover:text-foreground"}`}>{n}</button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[13px] font-mono font-bold uppercase tracking-wider text-muted-foreground">SFM Aggressiveness · {sfmPct}%</label>
                <span className="text-[13px] font-mono text-muted-foreground">Range: {sfmRange[0]}–{sfmRange[1]} SFM ({toolMat.toUpperCase()})</span>
              </div>
              <input type="range" min={40} max={100} value={sfmPct} onChange={e => setSfmPct(Number(e.target.value))}
                className="w-full h-2 rounded-full appearance-none cursor-pointer" style={{ accentColor: "var(--clr-ok)" }} />
              <div className="flex justify-between text-[13px] font-mono text-muted-foreground mt-0.5">
                <span>Conservative (40%)</span><span>Mid-point (70%)</span><span>Aggressive (100%)</span>
              </div>
            </div>

            {/* Material picker */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-[13px] font-mono font-bold uppercase tracking-wider text-muted-foreground">Workpiece Material</label>
                <div className="flex gap-1 flex-wrap">
                  <button onClick={() => setFilterGroup("")} className={`px-2 py-0.5 text-[13px] font-mono rounded transition-all ${!filterGroup ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground"}`}>All</button>
                  {GROUPS.map(g => <button key={g} onClick={() => setFilterGroup(g)} className={`px-2 py-0.5 text-[13px] font-mono rounded transition-all ${filterGroup === g ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground"}`}>{g}</button>)}
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-1.5 max-h-52 overflow-y-auto pr-1">
                {filtered.map((m, i) => {
                  const realIdx = MATERIALS.indexOf(m);
                  return (
                    <button key={realIdx} onClick={() => setMatIdx(realIdx)}
                      className={`text-left px-3 py-2 rounded-lg border text-xs transition-all ${realIdx === matIdx ? "border-primary bg-primary/10" : "border-border bg-card hover:border-primary/40"}`}>
                      <div className={`font-semibold ${realIdx === matIdx ? "text-primary" : "text-foreground"}`}>{m.name}</div>
                      <div className="text-[13px] text-muted-foreground">{toolMat === "carbide" ? `${m.sfm_carbide[0]}–${m.sfm_carbide[1]}` : `${m.sfm_hss[0]}–${m.sfm_hss[1]}`} SFM</div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Output gauges */}
          <div className="lg:w-64 space-y-4">
            <div className="rounded-2xl border border-border p-4 bg-card space-y-2">
              <p className="text-[13px] font-mono font-bold uppercase tracking-wider text-muted-foreground text-center">Calculated Values</p>
              <div className="flex justify-around">
                <GaugeArc value={isFinite(rpm) ? Math.round(rpm) : 0} max={Math.round(rpm * 1.5) || 5000} label="RPM" unit="rev/min" color="var(--clr-ok)" />
                <GaugeArc value={isFinite(feedRate) ? Math.round(feedRate * 10) / 10 : 0} max={(isFinite(feedRate) ? feedRate * 1.5 : 50) || 50} label="FEED" unit="in/min" color="var(--clr-gold)" />
              </div>
              <div className="space-y-2 border-t border-border pt-3 mt-1">
                {[
                  { label:"Target SFM",    val: isFinite(sfm) ? sfm.toFixed(0) + " SFM" : "—",   color:"var(--clr-ok)" },
                  { label:"Chip Load",     val: (chipLoad * 1000).toFixed(1) + " thou/tooth", color:"#818cf8" },
                  { label:"RPM",           val: isFinite(rpm) ? Math.round(rpm).toLocaleString() : "—", color:"var(--clr-ok)" },
                  { label:"Feed Rate",     val: isFinite(feedRate) ? feedRate.toFixed(1) + " IPM" : "—", color:"var(--clr-gold)" },
                ].map(r => (
                  <div key={r.label} className="flex justify-between items-center">
                    <span className="text-[13px] font-mono text-muted-foreground">{r.label}</span>
                    <span className="text-xs font-mono font-bold" style={{ color: r.color }}>{r.val}</span>
                  </div>
                ))}
              </div>
            </div>

            {mat && (
              <div className="rounded-xl border p-3 space-y-2" style={{ borderColor: "var(--clr-gold-border)", background: "var(--clr-gold-bg)" }}>
                <p className="text-[13px] font-mono font-bold uppercase tracking-widest" style={{ color: "var(--clr-gold)" }}>Shop Notes · {mat.name}</p>
                <p className="text-[13px] text-muted-foreground leading-relaxed">{mat.note}</p>
                <p className="text-[13px] font-mono" style={{ color: "var(--clr-gold)" }}>Coolant: {mat.coolant}</p>
              </div>
            )}

            {!diameter && (
              <div className="rounded-xl border border-dashed border-border p-3 text-center">
                <p className="text-[13px] text-muted-foreground">Enter a tool diameter to calculate RPM and feed rate</p>
              </div>
            )}
          </div>
        </div>

        {/* SFM Reference Table */}
        <div className="rounded-xl border border-border overflow-hidden">
          <div className="px-4 py-2 bg-card border-b border-border">
            <p className="text-[13px] font-mono font-bold uppercase tracking-widest text-muted-foreground">SFM Quick Reference — All Materials</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-card">
                <tr>
                  <th className="px-3 py-2 text-left text-[13px] font-mono font-bold uppercase text-muted-foreground">Material</th>
                  <th className="px-3 py-2 text-left text-[13px] font-mono font-bold uppercase text-muted-foreground">Group</th>
                  <th className="px-3 py-2 text-left text-[13px] font-mono font-bold uppercase text-muted-foreground">HSS SFM</th>
                  <th className="px-3 py-2 text-left text-[13px] font-mono font-bold uppercase text-muted-foreground">Carbide SFM</th>
                  <th className="px-3 py-2 text-left text-[13px] font-mono font-bold uppercase text-muted-foreground">Chip Load / Tooth</th>
                </tr>
              </thead>
              <tbody>
                {MATERIALS.map((m, i) => (
                  <tr key={i} onClick={() => setMatIdx(i)} className={`cursor-pointer transition-colors hover:bg-primary/5 ${i === matIdx ? "bg-primary/10" : ""}`}>
                    <td className="px-3 py-2 text-xs font-mono text-foreground border-t border-border/50">{m.name}</td>
                    <td className="px-3 py-2 text-[13px] font-mono text-muted-foreground border-t border-border/50">{m.group}</td>
                    <td className="px-3 py-2 text-xs font-mono border-t border-border/50" style={{ color: "var(--clr-gold)" }}>{m.sfm_hss[0]}–{m.sfm_hss[1]}</td>
                    <td className="px-3 py-2 text-xs font-mono border-t border-border/50" style={{ color: "var(--clr-ok)" }}>{m.sfm_carbide[0]}–{m.sfm_carbide[1]}</td>
                    <td className="px-3 py-2 text-[13px] font-mono text-muted-foreground border-t border-border/50">{(m.chip_load[0]*1000).toFixed(1)}–{(m.chip_load[1]*1000).toFixed(1)} thou</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="text-[13px] font-mono text-muted-foreground leading-relaxed p-3 rounded-xl border border-border bg-card">
          RPM = (SFM × 12) / (π × D) · Feed Rate = RPM × Flutes × Chip Load · Values are starting points — adjust based on machine rigidity, toolholder runout, and depth/width of cut. Slotting: reduce feed 40–50%. Deep pockets: reduce SFM 20–30%.
        </div>
      </div>
    </>
  );
}
