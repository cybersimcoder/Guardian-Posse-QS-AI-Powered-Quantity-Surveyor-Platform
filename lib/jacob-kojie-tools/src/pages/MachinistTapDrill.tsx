import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Search, X } from "lucide-react";

// ─── Unified Thread Data ──────────────────────────────────────────────────────

const UNIFIED_THREADS = [
  { thread:"#0-80 UNF",   tpi:80,  tap75:"3/64",   tap75d:0.0469, tap50:"3/64",  tap50d:0.0469, clr:"#51",    clrd:0.0670, nominal:0.0600 },
  { thread:"#1-64 UNC",   tpi:64,  tap75:"#53",    tap75d:0.0595, tap50:"#54",   tap50d:0.0550, clr:"#48",    clrd:0.0760, nominal:0.0730 },
  { thread:"#1-72 UNF",   tpi:72,  tap75:"#53",    tap75d:0.0595, tap50:"#54",   tap50d:0.0550, clr:"#48",    clrd:0.0760, nominal:0.0730 },
  { thread:"#2-56 UNC",   tpi:56,  tap75:"#50",    tap75d:0.0700, tap50:"#51",   tap50d:0.0670, clr:"#43",    clrd:0.0890, nominal:0.0860 },
  { thread:"#2-64 UNF",   tpi:64,  tap75:"#50",    tap75d:0.0700, tap50:"#51",   tap50d:0.0670, clr:"#43",    clrd:0.0890, nominal:0.0860 },
  { thread:"#3-48 UNC",   tpi:48,  tap75:"#47",    tap75d:0.0785, tap50:"#48",   tap50d:0.0760, clr:"#37",    clrd:0.1040, nominal:0.0990 },
  { thread:"#3-56 UNF",   tpi:56,  tap75:"#45",    tap75d:0.0820, tap50:"#47",   tap50d:0.0785, clr:"#37",    clrd:0.1040, nominal:0.0990 },
  { thread:"#4-40 UNC",   tpi:40,  tap75:"#43",    tap75d:0.0890, tap50:"#44",   tap50d:0.0860, clr:"#30",    clrd:0.1285, nominal:0.1120 },
  { thread:"#4-48 UNF",   tpi:48,  tap75:"#42",    tap75d:0.0935, tap50:"#43",   tap50d:0.0890, clr:"#30",    clrd:0.1285, nominal:0.1120 },
  { thread:"#5-40 UNC",   tpi:40,  tap75:"#38",    tap75d:0.1015, tap50:"#39",   tap50d:0.0995, clr:"#21",    clrd:0.1590, nominal:0.1250 },
  { thread:"#5-44 UNF",   tpi:44,  tap75:"#37",    tap75d:0.1040, tap50:"#38",   tap50d:0.1015, clr:"#21",    clrd:0.1590, nominal:0.1250 },
  { thread:"#6-32 UNC",   tpi:32,  tap75:"#36",    tap75d:0.1065, tap50:"#37",   tap50d:0.1040, clr:"#16",    clrd:0.1770, nominal:0.1380 },
  { thread:"#6-40 UNF",   tpi:40,  tap75:"#33",    tap75d:0.1130, tap50:"#35",   tap50d:0.1100, clr:"#16",    clrd:0.1770, nominal:0.1380 },
  { thread:"#8-32 UNC",   tpi:32,  tap75:"#29",    tap75d:0.1360, tap50:"#30",   tap50d:0.1285, clr:"#7",     clrd:0.2010, nominal:0.1640 },
  { thread:"#8-36 UNF",   tpi:36,  tap75:"#29",    tap75d:0.1360, tap50:"#30",   tap50d:0.1285, clr:"#7",     clrd:0.2010, nominal:0.1640 },
  { thread:"#10-24 UNC",  tpi:24,  tap75:"#25",    tap75d:0.1495, tap50:"#26",   tap50d:0.1470, clr:"#1",     clrd:0.2280, nominal:0.1900 },
  { thread:"#10-32 UNF",  tpi:32,  tap75:"#21",    tap75d:0.1590, tap50:"#22",   tap50d:0.1570, clr:"#1",     clrd:0.2280, nominal:0.1900 },
  { thread:"#12-24 UNC",  tpi:24,  tap75:"#16",    tap75d:0.1770, tap50:"#17",   tap50d:0.1730, clr:"7/32",   clrd:0.2188, nominal:0.2160 },
  { thread:"#12-28 UNF",  tpi:28,  tap75:"#15",    tap75d:0.1800, tap50:"#16",   tap50d:0.1770, clr:"7/32",   clrd:0.2188, nominal:0.2160 },
  { thread:"1/4-20 UNC",  tpi:20,  tap75:"#7",     tap75d:0.2010, tap50:"#8",    tap50d:0.1990, clr:"F",      clrd:0.2570, nominal:0.2500 },
  { thread:"1/4-28 UNF",  tpi:28,  tap75:"#3",     tap75d:0.2130, tap50:"#5",    tap50d:0.2055, clr:"F",      clrd:0.2570, nominal:0.2500 },
  { thread:"5/16-18 UNC", tpi:18,  tap75:"F",      tap75d:0.2570, tap50:"H",     tap50d:0.2660, clr:"21/64",  clrd:0.3281, nominal:0.3125 },
  { thread:"5/16-24 UNF", tpi:24,  tap75:"I",      tap75d:0.2720, tap50:"J",     tap50d:0.2770, clr:"21/64",  clrd:0.3281, nominal:0.3125 },
  { thread:"3/8-16 UNC",  tpi:16,  tap75:"5/16",   tap75d:0.3125, tap50:"21/64", tap50d:0.3281, clr:"25/64",  clrd:0.3906, nominal:0.3750 },
  { thread:"3/8-24 UNF",  tpi:24,  tap75:"Q",      tap75d:0.3320, tap50:"R",     tap50d:0.3390, clr:"25/64",  clrd:0.3906, nominal:0.3750 },
  { thread:"7/16-14 UNC", tpi:14,  tap75:"U",      tap75d:0.3680, tap50:"23/64", tap50d:0.3594, clr:"29/64",  clrd:0.4531, nominal:0.4375 },
  { thread:"7/16-20 UNF", tpi:20,  tap75:"25/64",  tap75d:0.3906, tap50:"13/32", tap50d:0.4063, clr:"29/64",  clrd:0.4531, nominal:0.4375 },
  { thread:"1/2-13 UNC",  tpi:13,  tap75:"27/64",  tap75d:0.4219, tap50:"7/16",  tap50d:0.4375, clr:"33/64",  clrd:0.5156, nominal:0.5000 },
  { thread:"1/2-20 UNF",  tpi:20,  tap75:"29/64",  tap75d:0.4531, tap50:"15/32", tap50d:0.4688, clr:"33/64",  clrd:0.5156, nominal:0.5000 },
  { thread:"9/16-12 UNC", tpi:12,  tap75:"31/64",  tap75d:0.4844, tap50:"1/2",   tap50d:0.5000, clr:"37/64",  clrd:0.5781, nominal:0.5625 },
  { thread:"9/16-18 UNF", tpi:18,  tap75:"33/64",  tap75d:0.5156, tap50:"17/32", tap50d:0.5313, clr:"37/64",  clrd:0.5781, nominal:0.5625 },
  { thread:"5/8-11 UNC",  tpi:11,  tap75:"17/32",  tap75d:0.5313, tap50:"35/64", tap50d:0.5469, clr:"41/64",  clrd:0.6406, nominal:0.6250 },
  { thread:"5/8-18 UNF",  tpi:18,  tap75:"37/64",  tap75d:0.5781, tap50:"19/32", tap50d:0.5938, clr:"41/64",  clrd:0.6406, nominal:0.6250 },
  { thread:"3/4-10 UNC",  tpi:10,  tap75:"21/32",  tap75d:0.6563, tap50:"43/64", tap50d:0.6719, clr:"49/64",  clrd:0.7656, nominal:0.7500 },
  { thread:"3/4-16 UNF",  tpi:16,  tap75:"11/16",  tap75d:0.6875, tap50:"45/64", tap50d:0.7031, clr:"49/64",  clrd:0.7656, nominal:0.7500 },
  { thread:"7/8-9 UNC",   tpi:9,   tap75:"49/64",  tap75d:0.7656, tap50:"25/32", tap50d:0.7813, clr:"57/64",  clrd:0.8906, nominal:0.8750 },
  { thread:"7/8-14 UNF",  tpi:14,  tap75:"13/16",  tap75d:0.8125, tap50:"53/64", tap50d:0.8281, clr:"57/64",  clrd:0.8906, nominal:0.8750 },
  { thread:"1-8 UNC",     tpi:8,   tap75:"7/8",    tap75d:0.8750, tap50:"57/64", tap50d:0.8906, clr:"1-1/16", clrd:1.0625, nominal:1.0000 },
  { thread:"1-12 UNF",    tpi:12,  tap75:"59/64",  tap75d:0.9219, tap50:"15/16", tap50d:0.9375, clr:"1-1/16", clrd:1.0625, nominal:1.0000 },
  { thread:"1-14 UNF",    tpi:14,  tap75:"15/16",  tap75d:0.9375, tap50:"61/64", tap50d:0.9531, clr:"1-1/16", clrd:1.0625, nominal:1.0000 },
  { thread:"1-1/4-7 UNC", tpi:7,   tap75:"1-7/64", tap75d:1.1094, tap50:"1-1/8", tap50d:1.1250, clr:"1-5/16", clrd:1.3125, nominal:1.2500 },
  { thread:"1-1/4-12 UNF",tpi:12,  tap75:"1-11/64",tap75d:1.1719, tap50:"1-3/16",tap50d:1.1875, clr:"1-5/16", clrd:1.3125, nominal:1.2500 },
  { thread:"1-1/2-6 UNC", tpi:6,   tap75:"1-11/32",tap75d:1.3438, tap50:"1-23/64",tap50d:1.3594,clr:"1-9/16", clrd:1.5625, nominal:1.5000 },
  { thread:"1-1/2-12 UNF",tpi:12,  tap75:"1-27/64",tap75d:1.4219, tap50:"1-7/16",tap50d:1.4375, clr:"1-9/16", clrd:1.5625, nominal:1.5000 },
];

// ─── Metric Thread Data ───────────────────────────────────────────────────────

const METRIC_THREADS = [
  { thread:"M2 × 0.4",    pitch:0.4,  tap75mm:1.60, tap75d:0.0630, tap50mm:1.65, tap50d:0.0650, clrmm:2.20, clrd:0.0866 },
  { thread:"M2.5 × 0.45", pitch:0.45, tap75mm:2.05, tap75d:0.0807, tap50mm:2.10, tap50d:0.0827, clrmm:2.70, clrd:0.1063 },
  { thread:"M3 × 0.5",    pitch:0.5,  tap75mm:2.50, tap75d:0.0984, tap50mm:2.55, tap50d:0.1004, clrmm:3.30, clrd:0.1299 },
  { thread:"M3.5 × 0.6",  pitch:0.6,  tap75mm:2.90, tap75d:0.1142, tap50mm:2.95, tap50d:0.1161, clrmm:3.80, clrd:0.1496 },
  { thread:"M4 × 0.7",    pitch:0.7,  tap75mm:3.30, tap75d:0.1299, tap50mm:3.40, tap50d:0.1339, clrmm:4.30, clrd:0.1693 },
  { thread:"M5 × 0.8",    pitch:0.8,  tap75mm:4.20, tap75d:0.1654, tap50mm:4.30, tap50d:0.1693, clrmm:5.30, clrd:0.2087 },
  { thread:"M6 × 1.0",    pitch:1.0,  tap75mm:5.00, tap75d:0.1969, tap50mm:5.10, tap50d:0.2008, clrmm:6.50, clrd:0.2559 },
  { thread:"M7 × 1.0",    pitch:1.0,  tap75mm:6.00, tap75d:0.2362, tap50mm:6.10, tap50d:0.2402, clrmm:7.50, clrd:0.2953 },
  { thread:"M8 × 1.25",   pitch:1.25, tap75mm:6.80, tap75d:0.2677, tap50mm:6.90, tap50d:0.2717, clrmm:8.50, clrd:0.3346 },
  { thread:"M8 × 1.0",    pitch:1.0,  tap75mm:7.00, tap75d:0.2756, tap50mm:7.10, tap50d:0.2795, clrmm:8.50, clrd:0.3346 },
  { thread:"M10 × 1.5",   pitch:1.5,  tap75mm:8.50, tap75d:0.3346, tap50mm:8.60, tap50d:0.3386, clrmm:10.5, clrd:0.4134 },
  { thread:"M10 × 1.25",  pitch:1.25, tap75mm:8.75, tap75d:0.3445, tap50mm:8.90, tap50d:0.3504, clrmm:10.5, clrd:0.4134 },
  { thread:"M10 × 1.0",   pitch:1.0,  tap75mm:9.00, tap75d:0.3543, tap50mm:9.10, tap50d:0.3583, clrmm:10.5, clrd:0.4134 },
  { thread:"M12 × 1.75",  pitch:1.75, tap75mm:10.2, tap75d:0.4016, tap50mm:10.4, tap50d:0.4094, clrmm:12.5, clrd:0.4921 },
  { thread:"M12 × 1.25",  pitch:1.25, tap75mm:10.8, tap75d:0.4252, tap50mm:11.0, tap50d:0.4331, clrmm:12.5, clrd:0.4921 },
  { thread:"M14 × 2.0",   pitch:2.0,  tap75mm:12.0, tap75d:0.4724, tap50mm:12.2, tap50d:0.4803, clrmm:14.5, clrd:0.5709 },
  { thread:"M14 × 1.5",   pitch:1.5,  tap75mm:12.5, tap75d:0.4921, tap50mm:12.7, tap50d:0.5000, clrmm:14.5, clrd:0.5709 },
  { thread:"M16 × 2.0",   pitch:2.0,  tap75mm:14.0, tap75d:0.5512, tap50mm:14.2, tap50d:0.5591, clrmm:16.5, clrd:0.6496 },
  { thread:"M16 × 1.5",   pitch:1.5,  tap75mm:14.5, tap75d:0.5709, tap50mm:14.7, tap50d:0.5787, clrmm:16.5, clrd:0.6496 },
  { thread:"M18 × 2.5",   pitch:2.5,  tap75mm:15.5, tap75d:0.6102, tap50mm:15.7, tap50d:0.6181, clrmm:18.5, clrd:0.7283 },
  { thread:"M20 × 2.5",   pitch:2.5,  tap75mm:17.5, tap75d:0.6890, tap50mm:17.7, tap50d:0.6969, clrmm:21.0, clrd:0.8268 },
  { thread:"M20 × 1.5",   pitch:1.5,  tap75mm:18.5, tap75d:0.7283, tap50mm:18.7, tap50d:0.7362, clrmm:21.0, clrd:0.8268 },
  { thread:"M22 × 2.5",   pitch:2.5,  tap75mm:19.5, tap75d:0.7677, tap50mm:19.7, tap50d:0.7756, clrmm:23.0, clrd:0.9055 },
  { thread:"M24 × 3.0",   pitch:3.0,  tap75mm:21.0, tap75d:0.8268, tap50mm:21.2, tap50d:0.8346, clrmm:25.0, clrd:0.9843 },
  { thread:"M24 × 2.0",   pitch:2.0,  tap75mm:22.0, tap75d:0.8661, tap50mm:22.2, tap50d:0.8740, clrmm:25.0, clrd:0.9843 },
  { thread:"M27 × 3.0",   pitch:3.0,  tap75mm:24.0, tap75d:0.9449, tap50mm:24.2, tap50d:0.9528, clrmm:28.0, clrd:1.1024 },
  { thread:"M30 × 3.5",   pitch:3.5,  tap75mm:26.5, tap75d:1.0433, tap50mm:26.7, tap50d:1.0512, clrmm:31.5, clrd:1.2402 },
  { thread:"M36 × 4.0",   pitch:4.0,  tap75mm:32.0, tap75d:1.2598, tap50mm:32.2, tap50d:1.2677, clrmm:37.5, clrd:1.4764 },
];

// ─── Number & Letter Drills ───────────────────────────────────────────────────

const NUMBER_DRILLS = [
  {n:"#80",d:0.0135},{n:"#79",d:0.0145},{n:"#78",d:0.0160},{n:"#77",d:0.0180},{n:"#76",d:0.0200},
  {n:"#75",d:0.0210},{n:"#74",d:0.0225},{n:"#73",d:0.0240},{n:"#72",d:0.0250},{n:"#71",d:0.0260},
  {n:"#70",d:0.0280},{n:"#69",d:0.0292},{n:"#68",d:0.0310},{n:"#67",d:0.0320},{n:"#66",d:0.0330},
  {n:"#65",d:0.0350},{n:"#64",d:0.0360},{n:"#63",d:0.0370},{n:"#62",d:0.0380},{n:"#61",d:0.0390},
  {n:"#60",d:0.0400},{n:"#59",d:0.0410},{n:"#58",d:0.0420},{n:"#57",d:0.0430},{n:"#56",d:0.0465},
  {n:"#55",d:0.0520},{n:"#54",d:0.0550},{n:"#53",d:0.0595},{n:"#52",d:0.0635},{n:"#51",d:0.0670},
  {n:"#50",d:0.0700},{n:"#49",d:0.0730},{n:"#48",d:0.0760},{n:"#47",d:0.0785},{n:"#46",d:0.0810},
  {n:"#45",d:0.0820},{n:"#44",d:0.0860},{n:"#43",d:0.0890},{n:"#42",d:0.0935},{n:"#41",d:0.0960},
  {n:"#40",d:0.0980},{n:"#39",d:0.0995},{n:"#38",d:0.1015},{n:"#37",d:0.1040},{n:"#36",d:0.1065},
  {n:"#35",d:0.1100},{n:"#34",d:0.1110},{n:"#33",d:0.1130},{n:"#32",d:0.1160},{n:"#31",d:0.1200},
  {n:"#30",d:0.1285},{n:"#29",d:0.1360},{n:"#28",d:0.1405},{n:"#27",d:0.1440},{n:"#26",d:0.1470},
  {n:"#25",d:0.1495},{n:"#24",d:0.1520},{n:"#23",d:0.1540},{n:"#22",d:0.1570},{n:"#21",d:0.1590},
  {n:"#20",d:0.1610},{n:"#19",d:0.1660},{n:"#18",d:0.1695},{n:"#17",d:0.1730},{n:"#16",d:0.1770},
  {n:"#15",d:0.1800},{n:"#14",d:0.1820},{n:"#13",d:0.1850},{n:"#12",d:0.1890},{n:"#11",d:0.1910},
  {n:"#10",d:0.1935},{n:"#9",d:0.1960},{n:"#8",d:0.1990},{n:"#7",d:0.2010},{n:"#6",d:0.2040},
  {n:"#5",d:0.2055},{n:"#4",d:0.2090},{n:"#3",d:0.2130},{n:"#2",d:0.2210},{n:"#1",d:0.2280},
];

const LETTER_DRILLS = [
  {n:"A",d:0.2340},{n:"B",d:0.2380},{n:"C",d:0.2420},{n:"D",d:0.2460},{n:"E",d:0.2500},
  {n:"F",d:0.2570},{n:"G",d:0.2610},{n:"H",d:0.2660},{n:"I",d:0.2720},{n:"J",d:0.2770},
  {n:"K",d:0.2810},{n:"L",d:0.2900},{n:"M",d:0.2950},{n:"N",d:0.3020},{n:"O",d:0.3160},
  {n:"P",d:0.3230},{n:"Q",d:0.3320},{n:"R",d:0.3390},{n:"S",d:0.3480},{n:"T",d:0.3580},
  {n:"U",d:0.3680},{n:"V",d:0.3770},{n:"W",d:0.3860},{n:"X",d:0.3970},{n:"Y",d:0.4040},
  {n:"Z",d:0.4130},
];

// ─── Fraction to Decimal Converter ───────────────────────────────────────────

const FRACTIONS: { frac: string; dec: number }[] = [];
for (let d of [2,4,8,16,32,64]) {
  for (let n = 1; n < d; n++) {
    const dec = n / d;
    const gcd = (a: number, b: number): number => b === 0 ? a : gcd(b, a % b);
    const g = gcd(n, d);
    if (g === 1 || n === g) {
      FRACTIONS.push({ frac: `${n}/${d}`, dec });
    }
  }
}
const uniqueFracs = FRACTIONS.filter((f, i, arr) => arr.findIndex(x => Math.abs(x.dec - f.dec) < 0.00001) === i).sort((a, b) => a.dec - b.dec);

// ─── Fraction Converter Component ─────────────────────────────────────────────

function FracConverter() {
  const [frac, setFrac] = useState("");
  const [dec, setDec] = useState("");

  const onFrac = (v: string) => {
    setFrac(v);
    const m = v.match(/^(\d+)\s*\/\s*(\d+)$/);
    if (m && Number(m[2]) !== 0) setDec((Number(m[1]) / Number(m[2])).toFixed(4));
    else setDec("");
  };

  const onDec = (v: string) => {
    setDec(v);
    const n = parseFloat(v);
    if (!isNaN(n)) {
      let best = uniqueFracs.reduce((a, b) => Math.abs(b.dec - n) < Math.abs(a.dec - n) ? b : a);
      setFrac(best.frac);
    }
  };

  const mm = dec ? (parseFloat(dec) * 25.4).toFixed(3) : "";

  return (
    <div className="rounded-xl border border-border p-4 bg-card">
      <p className="text-[13px] font-mono font-bold uppercase tracking-widest text-muted-foreground mb-3">Quick Converter · Fraction ↔ Decimal ↔ mm</p>
      <div className="grid grid-cols-3 gap-3">
        <div>
          <label className="text-[13px] font-mono text-muted-foreground uppercase mb-1 block">Fraction</label>
          <input value={frac} onChange={e => onFrac(e.target.value)} placeholder="3/8" className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm text-foreground font-mono focus:outline-none focus:border-primary/60" />
        </div>
        <div>
          <label className="text-[13px] font-mono text-muted-foreground uppercase mb-1 block">Decimal (in)</label>
          <input value={dec} onChange={e => onDec(e.target.value)} placeholder="0.3750" className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm text-foreground font-mono focus:outline-none focus:border-primary/60" />
        </div>
        <div>
          <label className="text-[13px] font-mono text-muted-foreground uppercase mb-1 block">Millimeters</label>
          <input value={mm} readOnly placeholder="9.525" className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm font-mono focus:outline-none cursor-default" style={{ color: "var(--clr-ok)" }} />
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {["1/64","1/32","1/16","3/32","1/8","5/32","3/16","7/32","1/4","5/16","3/8","7/16","1/2","9/16","5/8","11/16","3/4","13/16","7/8","15/16","1"].map(f => (
          <button key={f} onClick={() => onFrac(f)} className="px-2 py-0.5 rounded text-[13px] font-mono bg-primary/10 text-primary hover:bg-primary/20 transition-colors">{f}</button>
        ))}
      </div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

type Tab = "unified" | "metric" | "drills";

export default function MachinistTapDrill() {
  const [tab, setTab] = useState<Tab>("unified");
  const [search, setSearch] = useState("");
  const [engagement, setEngagement] = useState<"75" | "50">("75");

  const filteredUnified = useMemo(() =>
    UNIFIED_THREADS.filter(r => r.thread.toLowerCase().includes(search.toLowerCase()) || String(r.tpi).includes(search)),
    [search]
  );
  const filteredMetric = useMemo(() =>
    METRIC_THREADS.filter(r => r.thread.toLowerCase().includes(search.toLowerCase())),
    [search]
  );
  const allDrills = useMemo(() => {
    const q = search.toLowerCase();
    const nums = NUMBER_DRILLS.filter(d => d.n.toLowerCase().includes(q) || d.d.toFixed(4).includes(q));
    const lets = LETTER_DRILLS.filter(d => d.n.toLowerCase() === q || d.d.toFixed(4).includes(q) || q === "");
    return { nums, lets };
  }, [search]);

  const thClass = "px-3 py-2 text-[13px] font-mono font-bold uppercase tracking-wider text-muted-foreground text-left whitespace-nowrap";
  const tdClass = "px-3 py-2.5 text-xs font-mono text-foreground border-t border-border/50";
  const hiClass = "px-3 py-2.5 text-xs font-mono font-bold border-t border-border/50";

  return (
    <>
      <SiteMeta title="Tap & Drill Master — Thread Chart UNC UNF Metric | Kojie.works" description="Complete tap drill size chart for UNC, UNF, and metric threads. 75% and 50% thread engagement. Number, letter, and fractional drill decimal equivalents. Fraction-to-decimal converter." keywords="tap drill size chart, UNC thread, UNF thread, metric tap drill, drill decimal equivalent, machinist reference" path="/machinist-tap-drill" />

      <div className="max-w-5xl mx-auto px-4 py-8 space-y-5">
        <div>
          <p className="text-[13px] font-mono font-bold uppercase tracking-widest mb-1" style={{ color: "var(--clr-gold)" }}>Machine Shop · Tap & Drill Master</p>
          <h1 className="text-3xl font-display font-black text-foreground mb-1">Tap & Drill Size Chart</h1>
          <p className="text-sm text-muted-foreground">UNC · UNF · Metric · Number Drills · Letter Drills · Fraction ↔ Decimal ↔ mm</p>
        </div>

        <FracConverter />

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search thread, TPI, drill size…" className="w-full pl-9 pr-8 py-2.5 rounded-xl bg-card border border-border text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary/60" />
            {search && <button onClick={() => setSearch("")} className="absolute right-3 top-1/2 -translate-y-1/2"><X className="w-3.5 h-3.5 text-muted-foreground" /></button>}
          </div>
          {tab !== "drills" && (
            <div className="flex gap-1 p-1 rounded-xl bg-card border border-border">
              <button onClick={() => setEngagement("75")} className={`px-4 py-1.5 rounded-lg text-xs font-mono font-bold transition-all ${engagement === "75" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>75% Thread</button>
              <button onClick={() => setEngagement("50")} className={`px-4 py-1.5 rounded-lg text-xs font-mono font-bold transition-all ${engagement === "50" ? "bg-amber-500 text-black" : "text-muted-foreground hover:text-foreground"}`}>50% Thread</button>
            </div>
          )}
        </div>

        <div className="flex gap-1 p-1 rounded-xl bg-card border border-border">
          {(["unified","metric","drills"] as Tab[]).map(t => (
            <button key={t} onClick={() => setTab(t)} className={`flex-1 py-2 rounded-lg text-xs font-mono font-bold transition-all ${tab === t ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>
              {t === "unified" ? "UNC / UNF" : t === "metric" ? "Metric" : "Number & Letter Drills"}
            </button>
          ))}
        </div>

        {tab === "unified" && (
          <div className="rounded-xl border border-border overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-card">
                  <tr>
                    <th className={thClass}>Thread</th>
                    <th className={thClass}>TPI</th>
                    <th className={thClass}>Tap Drill ({engagement}%)</th>
                    <th className={thClass}>Tap Drill (in)</th>
                    <th className={thClass}>Clearance Drill</th>
                    <th className={thClass}>Clearance (in)</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUnified.map((r, i) => {
                    const isUNF = r.thread.includes("UNF");
                    const drill = engagement === "75" ? r.tap75 : r.tap50;
                    const drillDec = engagement === "75" ? r.tap75d : r.tap50d;
                    return (
                      <tr key={i} className="hover:bg-primary/5 transition-colors">
                        <td className={`${hiClass} text-foreground`} style={{ color: isUNF ? "var(--clr-ok)" : undefined }}>{r.thread}</td>
                        <td className={tdClass}>{r.tpi}</td>
                        <td className={`${hiClass}`} style={{ color: "var(--clr-gold)" }}>{drill}</td>
                        <td className={`${tdClass}`}>{drillDec.toFixed(4)}"</td>
                        <td className={tdClass}>{r.clr}</td>
                        <td className={tdClass}>{r.clrd.toFixed(4)}"</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="px-4 py-2 bg-card/50 border-t border-border">
              <p className="text-[13px] font-mono text-muted-foreground">UNC = Coarse · UNF = Fine (teal) · Tap drill = {engagement}% thread engagement · Use 50% in hard materials (stainless, titanium, tool steel)</p>
            </div>
          </div>
        )}

        {tab === "metric" && (
          <div className="rounded-xl border border-border overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-card">
                  <tr>
                    <th className={thClass}>Thread</th>
                    <th className={thClass}>Pitch (mm)</th>
                    <th className={thClass}>Tap Drill ({engagement}%) mm</th>
                    <th className={thClass}>Tap Drill (in)</th>
                    <th className={thClass}>Clearance mm</th>
                    <th className={thClass}>Clearance (in)</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredMetric.map((r, i) => {
                    const tapMm = engagement === "75" ? r.tap75mm : r.tap50mm;
                    const tapDec = engagement === "75" ? r.tap75d : r.tap50d;
                    return (
                      <tr key={i} className="hover:bg-primary/5 transition-colors">
                        <td className={`${hiClass} text-foreground`}>{r.thread}</td>
                        <td className={tdClass}>{r.pitch}</td>
                        <td className={`${hiClass}`} style={{ color: "var(--clr-gold)" }}>{tapMm.toFixed(2)} mm</td>
                        <td className={tdClass}>{tapDec.toFixed(4)}"</td>
                        <td className={tdClass}>{r.clrmm.toFixed(1)} mm</td>
                        <td className={tdClass}>{r.clrd.toFixed(4)}"</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="px-4 py-2 bg-card/50 border-t border-border">
              <p className="text-[13px] font-mono text-muted-foreground">Tap drill = {engagement}% thread engagement · ISO metric · Standard and fine pitch included</p>
            </div>
          </div>
        )}

        {tab === "drills" && (
          <div className="grid sm:grid-cols-2 gap-5">
            <div className="rounded-xl border border-border overflow-hidden">
              <div className="px-4 py-2 bg-card border-b border-border">
                <p className="text-[13px] font-mono font-bold uppercase tracking-wider" style={{ color: "var(--clr-gold)" }}>Number Drills — #{allDrills.nums.length} shown</p>
              </div>
              <div className="overflow-y-auto max-h-[50vh]">
                <table className="w-full">
                  <thead className="bg-card sticky top-0">
                    <tr><th className={thClass}>Drill</th><th className={thClass}>Decimal (in)</th><th className={thClass}>mm</th></tr>
                  </thead>
                  <tbody>
                    {allDrills.nums.map((d, i) => (
                      <tr key={i} className="hover:bg-primary/5">
                        <td className={`${hiClass} text-foreground`}>{d.n}</td>
                        <td className={tdClass} style={{ color: "var(--clr-ok)" }}>{d.d.toFixed(4)}"</td>
                        <td className={tdClass}>{(d.d * 25.4).toFixed(3)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="rounded-xl border border-border overflow-hidden">
              <div className="px-4 py-2 bg-card border-b border-border">
                <p className="text-[13px] font-mono font-bold uppercase tracking-wider" style={{ color: "var(--clr-gold)" }}>Letter Drills A–Z</p>
              </div>
              <table className="w-full">
                <thead className="bg-card">
                  <tr><th className={thClass}>Letter</th><th className={thClass}>Decimal (in)</th><th className={thClass}>mm</th><th className={thClass}>Nearest Frac</th></tr>
                </thead>
                <tbody>
                  {allDrills.lets.map((d, i) => {
                    const nearest = uniqueFracs.reduce((a, b) => Math.abs(b.dec - d.d) < Math.abs(a.dec - d.d) ? b : a);
                    return (
                      <tr key={i} className="hover:bg-primary/5">
                        <td className={`${hiClass} text-foreground`}>{d.n}</td>
                        <td className={tdClass} style={{ color: "var(--clr-ok)" }}>{d.d.toFixed(4)}"</td>
                        <td className={tdClass}>{(d.d * 25.4).toFixed(3)}</td>
                        <td className={tdClass} style={{ color: "var(--clr-gold)" }}>{nearest.frac}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
