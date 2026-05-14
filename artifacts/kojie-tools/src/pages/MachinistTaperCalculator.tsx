import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";

// ─── Taper Standard Data ──────────────────────────────────────────────────────

interface TaperStd {
  key: string; name: string; group: string;
  large_d: number; small_d: number; length: number;
  tpi: number; // taper per inch (half-angle in terms of diameter change per unit length)
  angle_half: number; // half-included angle degrees
  angle_incl: number; // full included angle
  tpf: number; // taper per foot
  notes: string;
  used_in: string;
}

const TAPERS: TaperStd[] = [
  // Morse Tapers
  { key:"mt0", name:"Morse #0",  group:"Morse",   large_d:0.3561, small_d:0.2520, length:2.000, tpi:0.0521, angle_half:1.4906, angle_incl:2.9812, tpf:0.6246, notes:"MT0 – Small lathes & drill presses", used_in:"Small drill chucks, lathe centers" },
  { key:"mt1", name:"Morse #1",  group:"Morse",   large_d:0.4750, small_d:0.3690, length:2.125, tpi:0.0499, angle_half:1.4289, angle_incl:2.8578, tpf:0.5986, notes:"MT1 – Light duty drills & mills", used_in:"Small mills, drill press spindles" },
  { key:"mt2", name:"Morse #2",  group:"Morse",   large_d:0.7000, small_d:0.5720, length:2.562, tpi:0.0500, angle_half:1.4303, angle_incl:2.8606, tpf:0.5999, notes:"MT2 – Most common small lathe", used_in:"Lathe tailstocks, bench drills" },
  { key:"mt3", name:"Morse #3",  group:"Morse",   large_d:0.9380, small_d:0.7780, length:3.188, tpi:0.0502, angle_half:1.4374, angle_incl:2.8748, tpf:0.6024, notes:"MT3 – Medium lathe, knee mills", used_in:"Knee mill spindles, larger lathes" },
  { key:"mt4", name:"Morse #4",  group:"Morse",   large_d:1.2310, small_d:1.0200, length:4.063, tpi:0.0519, angle_half:1.4870, angle_incl:2.9740, tpf:0.6232, notes:"MT4 – Large lathes, big drill press", used_in:"Large lathes, Bridgeport #4 spindles" },
  { key:"mt5", name:"Morse #5",  group:"Morse",   large_d:1.7480, small_d:1.4750, length:5.188, tpi:0.0526, angle_half:1.5067, angle_incl:3.0134, tpf:0.6316, notes:"MT5 – Large milling machines", used_in:"Large mills, heavy lathes" },
  { key:"mt6", name:"Morse #6",  group:"Morse",   large_d:2.4940, small_d:2.1160, length:7.250, tpi:0.0521, angle_half:1.4919, angle_incl:2.9839, tpf:0.6252, notes:"MT6 – Horizontal mills, large equipment", used_in:"Heavy horizontal mills" },
  // CAT/NMTB (7/24 taper = 3.500"/ft = 0.2917"/in)
  { key:"cat30", name:"CAT 30",  group:"CAT/BT",  large_d:1.250,  small_d:0.7500, length:2.000, tpi:0.2500, angle_half:7.1250, angle_incl:14.250, tpf:3.000, notes:"7/24 taper · light-duty VMC", used_in:"Light vertical machining centers" },
  { key:"cat40", name:"CAT 40",  group:"CAT/BT",  large_d:1.750,  small_d:1.0469, length:2.750, tpi:0.2500, angle_half:7.1250, angle_incl:14.250, tpf:3.000, notes:"7/24 taper · most common VMC", used_in:"Most common VMC, Mazak, Haas" },
  { key:"cat50", name:"CAT 50",  group:"CAT/BT",  large_d:2.750,  small_d:1.750,  length:3.938, tpi:0.2500, angle_half:7.1250, angle_incl:14.250, tpf:3.000, notes:"7/24 taper · heavy VMC/HMC", used_in:"Heavy VMC, HMC, big bore work" },
  { key:"bt30", name:"BT 30",    group:"CAT/BT",  large_d:1.250,  small_d:0.7500, length:2.000, tpi:0.2500, angle_half:7.1250, angle_incl:14.250, tpf:3.000, notes:"7/24 taper · metric retention (M12 drawbar)", used_in:"Japanese VMC (Makino, Okuma, Fanuc)" },
  { key:"bt40", name:"BT 40",    group:"CAT/BT",  large_d:1.750,  small_d:1.0469, length:2.750, tpi:0.2500, angle_half:7.1250, angle_incl:14.250, tpf:3.000, notes:"7/24 taper · metric retention knob", used_in:"Standard for Japanese-spec VMC" },
  { key:"bt50", name:"BT 50",    group:"CAT/BT",  large_d:2.750,  small_d:1.750,  length:3.938, tpi:0.2500, angle_half:7.1250, angle_incl:14.250, tpf:3.000, notes:"7/24 taper · large metric", used_in:"Large HMC, horizontal mills" },
  // HSK
  { key:"hsk63a", name:"HSK-A 63", group:"HSK",   large_d:2.480,  small_d:2.480,  length:1.772, tpi:0.0, angle_half:0.0, angle_incl:0.0, tpf:0.0, notes:"Hollow shank taper · 1:10 ratio · dual contact", used_in:"High-speed spindles, HSK flange contact" },
  { key:"hsk100a",name:"HSK-A 100",group:"HSK",   large_d:3.937,  small_d:3.937,  length:2.362, tpi:0.0, angle_half:0.0, angle_incl:0.0, tpf:0.0, notes:"HSK-A100 · heavy duty high-speed", used_in:"5-axis machining, die/mold work" },
  // R8 (Bridgeport)
  { key:"r8", name:"R8 (Bridgeport)", group:"R8 / 5C", large_d:1.114, small_d:0.950, length:1.688, tpi:0.0972, angle_half:2.785, angle_incl:5.571, tpf:1.167, notes:"16.51° included · Bridgeport style mills", used_in:"Bridgeport and clone vertical mills" },
  // 5C Collet
  { key:"5c", name:"5C Collet",  group:"R8 / 5C", large_d:1.250, small_d:1.000, length:1.500, tpi:0.1667, angle_half:4.763, angle_incl:9.527, tpf:2.000, notes:"30° included angle · 1/32 steps to 1-1/16\"", used_in:"Hardinge and 5C spin fixtures, indexing" },
  // Jacobs
  { key:"jt0",  name:"Jacobs #0",  group:"Jacobs", large_d:0.2500, small_d:0.2284, length:0.438, tpi:0.0491, angle_half:1.411, angle_incl:2.822, tpf:0.5904, notes:"JT0 – Small drill chuck", used_in:"Small drill chucks" },
  { key:"jt1",  name:"Jacobs #1",  group:"Jacobs", large_d:0.3840, small_d:0.3334, length:0.656, tpi:0.0772, angle_half:2.212, angle_incl:4.424, tpf:0.9257, notes:"JT1 – Light drill chuck", used_in:"1/4\" capacity drill chucks" },
  { key:"jt2",  name:"Jacobs #2",  group:"Jacobs", large_d:0.5590, small_d:0.4876, length:0.875, tpi:0.0816, angle_half:2.341, angle_incl:4.682, tpf:0.9792, notes:"JT2 – Common small chuck", used_in:"3/8\" capacity drill chucks" },
  { key:"jt3",  name:"Jacobs #3",  group:"Jacobs", large_d:0.8110, small_d:0.7461, length:1.000, tpi:0.0649, angle_half:1.863, angle_incl:3.726, tpf:0.7788, notes:"JT3 – 1/2\" chuck standard", used_in:"1/2\" drill chucks" },
  { key:"jt6",  name:"Jacobs #6",  group:"Jacobs", large_d:0.9760, small_d:0.8750, length:1.000, tpi:0.1010, angle_half:2.895, angle_incl:5.791, tpf:1.2120, notes:"JT6 – Large chuck", used_in:"3/4\" capacity heavy drill chucks" },
  // Brown & Sharpe
  { key:"bs1", name:"B&S #1",   group:"B&S",    large_d:0.2392, small_d:0.2000, length:1.500, tpi:0.0261, angle_half:0.749, angle_incl:1.498, tpf:0.3133, notes:"Brown & Sharpe taper #1", used_in:"Small precision spindles" },
  { key:"bs7", name:"B&S #7",   group:"B&S",    large_d:0.9459, small_d:0.7500, length:3.750, tpi:0.0522, angle_half:1.498, angle_incl:2.997, tpf:0.6267, notes:"B&S #7 – Common size", used_in:"Milling machine spindles" },
  { key:"bs10",name:"B&S #10",  group:"B&S",    large_d:1.2415, small_d:1.0000, length:5.500, tpi:0.0439, angle_half:1.261, angle_incl:2.522, tpf:0.5268, notes:"B&S #10 – Large horizontal mills", used_in:"Horizontal milling machines" },
];

const GROUPS = [...new Set(TAPERS.map(t => t.group))];

// ─── SVG Taper Visual ─────────────────────────────────────────────────────────

function TaperSVG({ large, small, length, name }: { large: number; small: number; length: number; name: string }) {
  if (!large || !small || !length) return null;
  const scale = 80 / Math.max(large, 1);
  const L = Math.min(length * scale * 4, 220);
  const LD = large * scale;
  const SD = small * scale;
  const cx = 240; const cy = 80;
  const halfLD = LD / 2; const halfSD = SD / 2;

  return (
    <svg viewBox="0 0 280 160" className="w-full max-w-xs" style={{ filter: "drop-shadow(0 0 8px rgba(0,204,160,0.15))" }}>
      <defs>
        <linearGradient id="taperGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" style={{ stopColor: "rgba(0,204,160,0.3)" }} />
          <stop offset="100%" style={{ stopColor: "rgba(0,204,160,0.05)" }} />
        </linearGradient>
      </defs>
      {/* Taper body */}
      <polygon points={`${cx - L},${cy - halfLD} ${cx},${cy - halfSD} ${cx},${cy + halfSD} ${cx - L},${cy + halfLD}`} fill="url(#taperGrad)" stroke="rgba(0,204,160,0.6)" strokeWidth="1.5" />
      {/* Center line */}
      <line x1={cx - L - 10} y1={cy} x2={cx + 10} y2={cy} stroke="rgba(255,255,255,0.15)" strokeWidth="0.5" strokeDasharray="4,4" />
      {/* Dimension lines */}
      <line x1={cx - L} y1={cy - halfLD - 8} x2={cx} y2={cy - halfLD - 8} stroke="var(--clr-gold)" strokeWidth="0.5" />
      <text x={cx - L / 2} y={cy - halfLD - 12} textAnchor="middle" fontSize="7" fill="var(--clr-gold)" fontFamily="monospace">{length.toFixed(3)}"</text>
      {/* Large dia label */}
      <text x={cx - L - 4} y={cy + halfLD + 14} textAnchor="end" fontSize="7" fill="rgba(0,204,160,0.9)" fontFamily="monospace">Ø{large.toFixed(4)}"</text>
      {/* Small dia label */}
      <text x={cx + 4} y={cy + halfSD + 14} textAnchor="start" fontSize="7" fill="rgba(0,204,160,0.9)" fontFamily="monospace">Ø{small.toFixed(4)}"</text>
      {/* Name */}
      <text x={cx - L / 2} y={145} textAnchor="middle" fontSize="8" fill="rgba(255,255,255,0.7)" fontFamily="monospace">{name}</text>
    </svg>
  );
}

// ─── Custom Taper Calculator ───────────────────────────────────────────────────

function CustomTaperCalc() {
  const [large, setLarge] = useState("");
  const [small, setSmall] = useState("");
  const [length, setLength] = useState("");
  const [ballDia, setBallDia] = useState("");

  const L = useMemo(() => {
    const D = parseFloat(large); const d = parseFloat(small); const l = parseFloat(length);
    if (!isNaN(D) && !isNaN(d) && !isNaN(l) && l > 0) {
      const tpi = (D - d) / l;
      const tpf = tpi * 12;
      const halfAngleDeg = Math.atan(tpi / 2) * 180 / Math.PI;
      const inclAngle = halfAngleDeg * 2;
      return { tpi, tpf, halfAngleDeg, inclAngle, D, d, l };
    }
    return null;
  }, [large, small, length]);

  const ballOffset = useMemo(() => {
    if (!L || !ballDia) return null;
    const bd = parseFloat(ballDia);
    if (isNaN(bd)) return null;
    const halfAngleRad = (L.halfAngleDeg * Math.PI) / 180;
    const offset = (bd / 2) / Math.sin(halfAngleRad);
    return offset;
  }, [L, ballDia]);

  return (
    <div className="rounded-xl border border-border p-4 space-y-4 bg-card">
      <p className="text-[13px] font-mono font-bold uppercase tracking-widest text-muted-foreground">Custom Taper Calculator</p>
      <div className="grid sm:grid-cols-3 gap-3">
        {[{ label:"Large Dia (in)", val:large, set:setLarge, ph:"1.2500" },
          { label:"Small Dia (in)", val:small, set:setSmall, ph:"1.0200" },
          { label:"Length (in)",    val:length,set:setLength, ph:"4.0630" }].map(f => (
          <div key={f.label}>
            <label className="text-[13px] font-mono text-muted-foreground uppercase mb-1 block">{f.label}</label>
            <input type="number" step="0.0001" value={f.val} onChange={e => f.set(e.target.value)} placeholder={f.ph}
              className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm font-mono text-foreground focus:outline-none focus:border-primary/60" />
          </div>
        ))}
      </div>
      {L && (
        <>
          <div className="grid sm:grid-cols-2 gap-3">
            {[
              { label:"Taper Per Inch (TPI)",    val:`${L.tpi.toFixed(5)}"`, color:"var(--clr-ok)" },
              { label:"Taper Per Foot (TPF)",    val:`${L.tpf.toFixed(4)}"`, color:"var(--clr-ok)" },
              { label:"Half-Included Angle",     val:`${L.halfAngleDeg.toFixed(4)}°`, color:"#818cf8" },
              { label:"Full Included Angle",     val:`${L.inclAngle.toFixed(4)}°`, color:"#818cf8" },
            ].map(r => (
              <div key={r.label} className="rounded-lg p-3 bg-background border border-border">
                <p className="text-[13px] font-mono text-muted-foreground">{r.label}</p>
                <p className="text-lg font-black font-mono mt-0.5" style={{ color: r.color }}>{r.val}</p>
              </div>
            ))}
          </div>
          <div className="flex justify-center">
            <TaperSVG large={L.D} small={L.d} length={L.l} name="Custom Taper" />
          </div>
        </>
      )}

      {/* Ball gauge offset */}
      <div className="border-t border-border pt-4 space-y-2">
        <p className="text-[13px] font-mono font-bold uppercase tracking-widest text-muted-foreground">Ball / Pin Gauge Offset Calculator</p>
        <p className="text-[13px] text-muted-foreground">Place a ball bearing against the taper — calculate how far the ball center sits from the small end face. Used for CMM and surface plate measurement.</p>
        <div className="flex gap-3 items-end">
          <div className="flex-1">
            <label className="text-[13px] font-mono text-muted-foreground uppercase mb-1 block">Ball Diameter (in)</label>
            <input type="number" step="0.0001" value={ballDia} onChange={e => setBallDia(e.target.value)} placeholder="0.5000"
              className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm font-mono text-foreground focus:outline-none focus:border-primary/60" />
          </div>
          {ballOffset && (
            <div className="rounded-lg px-4 py-2 text-right" style={{ background: "rgba(0,204,160,0.1)", border: "1px solid rgba(0,204,160,0.3)" }}>
              <p className="text-[13px] font-mono text-muted-foreground">Ball Center Offset</p>
              <p className="text-xl font-black font-mono" style={{ color: "var(--clr-ok)" }}>{ballOffset.toFixed(4)}"</p>
              <p className="text-[13px] font-mono text-muted-foreground">{(ballOffset * 25.4).toFixed(3)} mm</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────

export default function MachinistTaperCalculator() {
  const [selected, setSelected] = useState<TaperStd | null>(null);
  const [filterGroup, setFilterGroup] = useState("");

  const filtered = filterGroup ? TAPERS.filter(t => t.group === filterGroup) : TAPERS;

  return (
    <>
      <SiteMeta title="Taper Reference Calculator — Morse CAT BT R8 HSK Jacobs | Kojie.works" description="Complete taper reference for Morse MT0-MT6, CAT 30/40/50, BT 30/40/50, HSK, R8, 5C, Jacobs. Custom taper angle calculator, TPI, TPF, and ball gauge offset for CMM measurement." keywords="taper calculator, Morse taper, CAT taper, BT taper, R8 taper, HSK taper, Jacobs taper, machinist taper reference, taper per inch" path="/machinist-taper-calculator" />

      <div className="max-w-5xl mx-auto px-4 py-8 space-y-6">
        <div>
          <p className="text-[13px] font-mono font-bold uppercase tracking-widest mb-1" style={{ color: "var(--clr-gold)" }}>Machine Shop · Taper Reference</p>
          <h1 className="text-3xl font-display font-black text-foreground mb-1">Taper Reference & Calculator</h1>
          <p className="text-sm text-muted-foreground">Morse · CAT/BT · HSK · R8 · 5C · Jacobs · Brown & Sharpe · Custom taper angle · Ball gauge offset</p>
        </div>

        <div className="flex gap-2 flex-wrap">
          <button onClick={() => setFilterGroup("")} className={`px-3 py-1.5 text-xs font-mono rounded-lg transition-all ${!filterGroup ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground"}`}>All Standards</button>
          {GROUPS.map(g => <button key={g} onClick={() => setFilterGroup(g)} className={`px-3 py-1.5 text-xs font-mono rounded-lg transition-all ${filterGroup === g ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground"}`}>{g}</button>)}
        </div>

        <div className="grid lg:grid-cols-[1fr_auto] gap-6">
          <div className="rounded-xl border border-border overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-card">
                  <tr>
                    <th className="px-3 py-2 text-left text-[13px] font-mono font-bold uppercase text-muted-foreground">Standard</th>
                    <th className="px-3 py-2 text-left text-[13px] font-mono font-bold uppercase text-muted-foreground">Large Ø (in)</th>
                    <th className="px-3 py-2 text-left text-[13px] font-mono font-bold uppercase text-muted-foreground">Small Ø (in)</th>
                    <th className="px-3 py-2 text-left text-[13px] font-mono font-bold uppercase text-muted-foreground">Length (in)</th>
                    <th className="px-3 py-2 text-left text-[13px] font-mono font-bold uppercase text-muted-foreground">Incl. Angle</th>
                    <th className="px-3 py-2 text-left text-[13px] font-mono font-bold uppercase text-muted-foreground">TPF</th>
                    <th className="px-3 py-2 text-left text-[13px] font-mono font-bold uppercase text-muted-foreground">Used In</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(t => (
                    <tr key={t.key} onClick={() => setSelected(t)} className={`cursor-pointer transition-colors hover:bg-primary/5 ${selected?.key === t.key ? "bg-primary/10" : ""}`}>
                      <td className="px-3 py-2.5 text-xs font-mono font-bold text-foreground border-t border-border/50">{t.name}</td>
                      <td className="px-3 py-2.5 text-xs font-mono border-t border-border/50" style={{ color: "var(--clr-ok)" }}>{t.large_d.toFixed(4)}</td>
                      <td className="px-3 py-2.5 text-xs font-mono border-t border-border/50" style={{ color: "var(--clr-ok)" }}>{t.small_d.toFixed(4)}</td>
                      <td className="px-3 py-2.5 text-xs font-mono text-muted-foreground border-t border-border/50">{t.length.toFixed(3)}</td>
                      <td className="px-3 py-2.5 text-xs font-mono border-t border-border/50" style={{ color: "#818cf8" }}>{t.angle_incl > 0 ? t.angle_incl.toFixed(3) + "°" : "Dual Contact"}</td>
                      <td className="px-3 py-2.5 text-xs font-mono text-muted-foreground border-t border-border/50">{t.tpf > 0 ? t.tpf.toFixed(4) : "N/A"}</td>
                      <td className="px-3 py-2.5 text-[13px] font-mono text-muted-foreground border-t border-border/50 max-w-[180px] truncate">{t.used_in}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {selected && (
            <div className="lg:w-64 space-y-4">
              <div className="rounded-xl border border-border p-4 space-y-3 bg-card">
                <p className="text-[13px] font-mono font-bold uppercase tracking-wider" style={{ color: "var(--clr-gold)" }}>{selected.name}</p>
                <TaperSVG large={selected.large_d} small={selected.small_d} length={selected.length} name={selected.name} />
                <div className="space-y-1.5">
                  {[
                    { l:"Large Ø", v:`${selected.large_d.toFixed(4)}" / ${(selected.large_d*25.4).toFixed(3)} mm` },
                    { l:"Small Ø", v:`${selected.small_d.toFixed(4)}" / ${(selected.small_d*25.4).toFixed(3)} mm` },
                    { l:"Length",  v:`${selected.length.toFixed(3)}"` },
                    { l:"Incl. Angle", v: selected.angle_incl > 0 ? `${selected.angle_incl.toFixed(3)}°` : "Dual contact" },
                    { l:"Half Angle",  v: selected.angle_half > 0 ? `${selected.angle_half.toFixed(4)}°` : "—" },
                    { l:"TPI",    v: selected.tpi > 0 ? selected.tpi.toFixed(5) + `"/in` : "—" },
                    { l:"TPF",    v: selected.tpf > 0 ? selected.tpf.toFixed(4) + `"/ft` : "—" },
                  ].map(r => (
                    <div key={r.l} className="flex justify-between items-center">
                      <span className="text-[13px] font-mono text-muted-foreground">{r.l}</span>
                      <span className="text-[13px] font-mono font-bold text-foreground">{r.v}</span>
                    </div>
                  ))}
                </div>
                <p className="text-[13px] text-muted-foreground leading-relaxed border-t border-border pt-2">{selected.notes}</p>
                <p className="text-[13px] font-mono leading-relaxed" style={{ color: "var(--clr-gold)" }}>{selected.used_in}</p>
              </div>
            </div>
          )}
        </div>

        <CustomTaperCalc />
      </div>
    </>
  );
}
