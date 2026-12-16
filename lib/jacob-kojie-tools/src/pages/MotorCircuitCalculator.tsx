import { useState } from "react";
import { Zap, ChevronDown, ChevronUp, AlertTriangle } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}motor-circuit-calculator`;

// ── NEC Table 430.250 — Three-Phase AC Motor Full-Load Currents ──
// Columns: HP, 115V, 200V, 208V, 230V, 460V, 575V
type FlaRow = { hp: number; v115?: number; v200: number; v208: number; v230: number; v460: number; v575: number };
const FLA_3PH: FlaRow[] = [
  { hp: 0.5,  v115: 4.4,  v200: 2.5,  v208: 2.4,  v230: 2.2,  v460: 1.1,  v575: 0.9  },
  { hp: 0.75, v115: 6.4,  v200: 3.7,  v208: 3.5,  v230: 3.2,  v460: 1.6,  v575: 1.3  },
  { hp: 1,    v115: 8.4,  v200: 4.8,  v208: 4.6,  v230: 4.2,  v460: 2.1,  v575: 1.7  },
  { hp: 1.5,  v115: 12.0, v200: 6.9,  v208: 6.6,  v230: 6.0,  v460: 3.0,  v575: 2.4  },
  { hp: 2,    v115: 13.6, v200: 7.8,  v208: 7.5,  v230: 6.8,  v460: 3.4,  v575: 2.7  },
  { hp: 3,    v200: 11.0, v208: 10.6, v230: 9.6,  v460: 4.8,  v575: 3.9  },
  { hp: 5,    v200: 17.5, v208: 16.7, v230: 15.2, v460: 7.6,  v575: 6.1  },
  { hp: 7.5,  v200: 25.3, v208: 24.2, v230: 22.0, v460: 11.0, v575: 9.0  },
  { hp: 10,   v200: 32.2, v208: 30.8, v230: 28.0, v460: 14.0, v575: 11.0 },
  { hp: 15,   v200: 48.3, v208: 46.2, v230: 42.0, v460: 21.0, v575: 17.0 },
  { hp: 20,   v200: 62.1, v208: 59.4, v230: 54.0, v460: 27.0, v575: 22.0 },
  { hp: 25,   v200: 78.2, v208: 74.8, v230: 68.0, v460: 34.0, v575: 27.0 },
  { hp: 30,   v200: 92.0, v208: 88.0, v230: 80.0, v460: 40.0, v575: 32.0 },
  { hp: 40,   v200: 120,  v208: 114,  v230: 104,  v460: 52.0, v575: 41.0 },
  { hp: 50,   v200: 150,  v208: 143,  v230: 130,  v460: 65.0, v575: 52.0 },
  { hp: 60,   v200: 177,  v208: 169,  v230: 154,  v460: 77.0, v575: 62.0 },
  { hp: 75,   v200: 221,  v208: 211,  v230: 192,  v460: 96.0, v575: 77.0 },
  { hp: 100,  v200: 285,  v208: 273,  v230: 248,  v460: 124,  v575: 99.0 },
  { hp: 125,  v200: 359,  v208: 343,  v230: 312,  v460: 156,  v575: 125  },
  { hp: 150,  v200: 414,  v208: 396,  v230: 360,  v460: 180,  v575: 144  },
  { hp: 200,  v200: 552,  v208: 528,  v230: 480,  v460: 240,  v575: 192  },
];

// NEC Table 430.248 — Single-Phase Full-Load Currents
type FlaRow1 = { hp: number; v115: number; v200: number; v208: number; v230: number };
const FLA_1PH: FlaRow1[] = [
  { hp: 0.167, v115: 4.4,  v200: 2.5,  v208: 2.4,  v230: 2.2  },
  { hp: 0.25,  v115: 5.8,  v200: 3.3,  v208: 3.2,  v230: 2.9  },
  { hp: 0.333, v115: 7.2,  v200: 4.1,  v208: 4.0,  v230: 3.6  },
  { hp: 0.5,   v115: 9.8,  v200: 5.6,  v208: 5.4,  v230: 4.9  },
  { hp: 0.75,  v115: 13.8, v200: 7.9,  v208: 7.6,  v230: 6.9  },
  { hp: 1,     v115: 16.0, v200: 9.2,  v208: 8.8,  v230: 8.0  },
  { hp: 1.5,   v115: 20.0, v200: 11.5, v208: 11.0, v230: 10.0 },
  { hp: 2,     v115: 24.0, v200: 13.8, v208: 13.2, v230: 12.0 },
  { hp: 3,     v115: 34.0, v200: 19.6, v208: 18.7, v230: 17.0 },
  { hp: 5,     v115: 56.0, v200: 32.2, v208: 30.8, v230: 28.0 },
  { hp: 7.5,   v115: 80.0, v200: 46.0, v208: 44.0, v230: 40.0 },
  { hp: 10,    v115: 100,  v200: 57.5, v208: 55.0, v230: 50.0 },
];

// NEC 310.15(B)(16) — 75°C copper conductors (used for motor circuits)
const WIRE_TABLE: { label: string; ampacity: number }[] = [
  { label: "14 AWG",     ampacity: 20   },
  { label: "12 AWG",     ampacity: 25   },
  { label: "10 AWG",     ampacity: 35   },
  { label: "8 AWG",      ampacity: 50   },
  { label: "6 AWG",      ampacity: 65   },
  { label: "4 AWG",      ampacity: 85   },
  { label: "3 AWG",      ampacity: 100  },
  { label: "2 AWG",      ampacity: 115  },
  { label: "1 AWG",      ampacity: 130  },
  { label: "1/0 AWG",    ampacity: 150  },
  { label: "2/0 AWG",    ampacity: 175  },
  { label: "3/0 AWG",    ampacity: 200  },
  { label: "4/0 AWG",    ampacity: 230  },
  { label: "250 kcmil",  ampacity: 255  },
  { label: "300 kcmil",  ampacity: 285  },
  { label: "350 kcmil",  ampacity: 310  },
  { label: "400 kcmil",  ampacity: 335  },
  { label: "500 kcmil",  ampacity: 380  },
  { label: "600 kcmil",  ampacity: 420  },
  { label: "700 kcmil",  ampacity: 460  },
  { label: "750 kcmil",  ampacity: 475  },
  { label: "1000 kcmil", ampacity: 545  },
];

// Standard breaker sizes (NEC 240.6)
const STD_BREAKERS = [15,20,25,30,35,40,45,50,60,70,80,90,100,110,125,150,175,200,225,250,300,350,400,450,500,600,700,800,1000,1200,1600,2000];

// NEMA Starter Sizes at 460V
const NEMA_STARTERS: { size: string; maxFLA: number; maxHP460: number }[] = [
  { size: "00", maxFLA: 9,    maxHP460: 1.5  },
  { size: "0",  maxFLA: 18,   maxHP460: 3    },
  { size: "1",  maxFLA: 27,   maxHP460: 7.5  },
  { size: "2",  maxFLA: 45,   maxHP460: 15   },
  { size: "3",  maxFLA: 90,   maxHP460: 30   },
  { size: "4",  maxFLA: 135,  maxHP460: 50   },
  { size: "5",  maxFLA: 270,  maxHP460: 100  },
  { size: "6",  maxFLA: 540,  maxHP460: 200  },
  { size: "7",  maxFLA: 810,  maxHP460: 300  },
  { size: "8",  maxFLA: 1215, maxHP460: 450  },
  { size: "9",  maxFLA: 2250, maxHP460: 800  },
];

const HP_LIST_3PH = FLA_3PH.map(r => r.hp);
const HP_LIST_1PH = FLA_1PH.map(r => r.hp);
const HP_LABELS: Record<number, string> = {
  0.167:"1/6", 0.25:"1/4", 0.333:"1/3", 0.5:"1/2", 0.75:"3/4",
  1:"1", 1.5:"1.5", 2:"2", 3:"3", 5:"5", 7.5:"7.5", 10:"10", 15:"15",
  20:"20", 25:"25", 30:"30", 40:"40", 50:"50", 60:"60", 75:"75", 100:"100",
  125:"125", 150:"150", 200:"200",
};

type Phase = "3" | "1";
type Voltage3 = "200"|"208"|"230"|"460"|"575";
type Voltage1 = "115"|"200"|"208"|"230";

function getFLA(hp: number, phase: Phase, voltage: string): number | null {
  if (phase === "3") {
    const row = FLA_3PH.find(r => r.hp === hp);
    if (!row) return null;
    const v = voltage as Voltage3;
    return (row as any)[`v${v}`] ?? null;
  } else {
    const row = FLA_1PH.find(r => r.hp === hp);
    if (!row) return null;
    const v = voltage as Voltage1;
    return (row as any)[`v${v}`] ?? null;
  }
}

function nextWire(amps: number): string {
  return WIRE_TABLE.find(w => w.ampacity >= amps)?.label ?? ">1000 kcmil (parallel runs)";
}

function nextBreaker(amps: number, maxPct = 2.5): string {
  const max = amps * maxPct;
  const b = STD_BREAKERS.find(s => s >= amps);
  if (!b) return ">2000A";
  // Must not exceed max per NEC 430.52
  const capped = STD_BREAKERS.filter(s => s <= Math.ceil(max));
  return String(capped.length ? Math.max(...capped) : b) + "A";
}

function nemaStarter(fla: number): string {
  return NEMA_STARTERS.find(s => s.maxFLA >= fla)?.size ?? "9+";
}

interface Result {
  hp: number; phase: Phase; voltage: string;
  FLA: number;
  conductor125: number;
  wire: string;
  maxBreaker: string;
  maxFuse: string;
  olSetting: [number, number];
  starter: string;
  kVA: number;
}

export default function MotorCircuitCalculator() {
  const [phase,   setPhase]   = useState<Phase>("3");
  const [voltage, setVoltage] = useState("460");
  const [hp,      setHp]      = useState<number>(10);
  const [showRef, setShowRef] = useState(false);
  const [result,  setResult]  = useState<Result | null>(null);
  const [error,   setError]   = useState("");

  const voltages3 = ["200","208","230","460","575"];
  const voltages1 = ["115","200","208","230"];
  const voltages  = phase === "3" ? voltages3 : voltages1;
  const hpList    = phase === "3" ? HP_LIST_3PH : HP_LIST_1PH;

  function calculate() {
    setError(""); setResult(null);
    const fla = getFLA(hp, phase, voltage);
    if (fla === null) {
      setError(`NEC Table does not list ${HP_LABELS[hp] ?? hp} HP at ${voltage}V for ${phase}-phase service`);
      return;
    }

    // NEC 430.22 — conductor must be ≥ 125% FLA
    const conductor125 = fla * 1.25;
    const wire = nextWire(conductor125);

    // NEC 430.52 — inverse-time breaker max = 250% FLA (or next larger standard)
    // Dual-element fuse max = 175% FLA
    const maxBreaker = nextBreaker(fla, 2.5);
    const maxFuse    = nextBreaker(fla, 1.75);

    // NEC 430.32 — thermal OL relay: 115% FLA for SF ≥ 1.15 / 125% for all others (use 125%)
    const olSetting: [number, number] = [parseFloat((fla * 1.15).toFixed(1)), parseFloat((fla * 1.25).toFixed(1))];

    // NEMA starter size
    const starter = nemaStarter(fla);

    // Apparent kVA
    const kVA = phase === "3"
      ? parseFloat(((fla * parseFloat(voltage) * Math.sqrt(3)) / 1000).toFixed(2))
      : parseFloat(((fla * parseFloat(voltage)) / 1000).toFixed(2));

    setResult({ hp, phase, voltage, FLA: fla, conductor125, wire, maxBreaker, maxFuse, olSetting, starter, kVA });
  }

  return (
    <>
      <SiteMeta
        title="Motor Circuit Calculator — NEC 430 FLA, Wire, Breaker, Starter Size"
        description="NEC Article 430 motor circuit sizing: full-load amps from NEC Tables 430.248/250, 125% conductor, inverse-time breaker and fuse limits, NEMA starter size, and OL relay setting."
        canonical={canonical}
      />

      <div className="max-w-2xl mx-auto px-4 py-10">
        <nav className="text-xs text-muted-foreground mb-4 flex items-center gap-1.5">
          <span>ELECTRICAL</span><span className="opacity-40">/</span><span>MOTOR CIRCUITS</span>
        </nav>

        <div className="flex items-start gap-3 mb-6">
          <Zap className="text-yellow-400 mt-1 shrink-0" size={22} />
          <div>
            <h1 className="text-3xl font-display font-bold tracking-tight">Motor Circuit Calculator</h1>
            <p className="text-muted-foreground mt-1">
              NEC Article 430 — full-load amps, branch circuit conductor, overcurrent protection, NEMA starter size, and thermal overload setting from nameplate HP and voltage.
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-6 mb-5 space-y-5">
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="block text-xs text-muted-foreground mb-1 uppercase tracking-widest">Phase</label>
              <div className="flex gap-2">
                {(["3","1"] as Phase[]).map(p => (
                  <button key={p} onClick={() => { setPhase(p); setVoltage(p === "3" ? "460" : "115"); setResult(null); }}
                    className={`flex-1 py-2 rounded-lg text-sm font-semibold border transition-colors ${
                      phase === p ? "bg-primary text-black border-primary" : "border-border text-muted-foreground hover:border-primary/50"
                    }`}>
                    {p}Ø
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1 uppercase tracking-widest">Voltage</label>
              <select value={voltage} onChange={e => { setVoltage(e.target.value); setResult(null); }}
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary">
                {voltages.map(v => <option key={v} value={v}>{v}V</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1 uppercase tracking-widest">Motor HP</label>
              <select value={hp} onChange={e => { setHp(parseFloat(e.target.value)); setResult(null); }}
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary">
                {hpList.map(h => <option key={h} value={h}>{HP_LABELS[h] ?? h} HP</option>)}
              </select>
            </div>
          </div>

          {error && (
            <div className="flex gap-2 text-sm text-red-400 bg-red-400/10 border border-red-400/30 rounded-xl p-3">
              <AlertTriangle size={14} className="shrink-0 mt-0.5"/>{error}
            </div>
          )}

          <button onClick={calculate}
            className="w-full bg-primary text-black font-bold py-3 rounded-xl hover:bg-primary/90 transition-colors">
            Size Motor Circuit →
          </button>
        </div>

        {result && (
          <div className="space-y-4">
            {/* FLA banner */}
            <div className="rounded-xl border border-yellow-400/40 bg-yellow-400/5 px-6 py-5">
              <div className="flex items-center justify-between mb-1">
                <p className="text-xs font-mono text-yellow-400 uppercase tracking-widest">NEC Table FLA — {result.phase}Ø, {result.voltage}V, {HP_LABELS[result.hp]} HP</p>
                <p className="text-xs text-muted-foreground">{result.kVA} kVA apparent</p>
              </div>
              <p className="text-4xl font-mono font-bold text-yellow-400">{result.FLA} A</p>
              <p className="text-xs text-muted-foreground mt-1">Per NEC Table {result.phase === "3" ? "430.250" : "430.248"}</p>
            </div>

            {/* Results grid */}
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-xs text-muted-foreground uppercase tracking-widest mb-1">Branch Circuit Conductor</p>
                <p className="text-xl font-mono font-bold text-primary">{result.wire}</p>
                <p className="text-xs text-muted-foreground">75°C Cu · {result.conductor125.toFixed(1)} A min (125% FLA)</p>
                <p className="text-xs text-muted-foreground">NEC 430.22 · Table 310.15(B)(16)</p>
              </div>
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-xs text-muted-foreground uppercase tracking-widest mb-1">Inverse-Time Breaker Max</p>
                <p className="text-xl font-mono font-bold text-primary">{result.maxBreaker}</p>
                <p className="text-xs text-muted-foreground">250% FLA — NEC 430.52 Table</p>
              </div>
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-xs text-muted-foreground uppercase tracking-widest mb-1">Dual-Element Fuse Max</p>
                <p className="text-xl font-mono font-bold text-foreground">{result.maxFuse}</p>
                <p className="text-xs text-muted-foreground">175% FLA — NEC 430.52 Table</p>
              </div>
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-xs text-muted-foreground uppercase tracking-widest mb-1">NEMA Starter Size</p>
                <p className="text-xl font-mono font-bold text-foreground">NEMA {result.starter}</p>
                <p className="text-xs text-muted-foreground">For {result.voltage}V motor FLA</p>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-xs text-muted-foreground uppercase tracking-widest mb-2">Thermal Overload (OL) Relay Setting</p>
              <div className="flex items-baseline gap-2">
                <p className="text-xl font-mono font-bold text-foreground">{result.olSetting[0]}–{result.olSetting[1]} A</p>
                <p className="text-xs text-muted-foreground">(115–125% × FLA)</p>
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                NEC 430.32(A)(1) — set at 115% FLA if service factor ≥ 1.15; otherwise 125% FLA. Never exceed 125% without motor nameplate data.
              </p>
            </div>
          </div>
        )}

        <button onClick={() => setShowRef(r => !r)}
          className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors mt-5">
          {showRef ? <ChevronUp size={14}/> : <ChevronDown size={14}/>}
          NEC 430 code basis
        </button>
        {showRef && (
          <div className="rounded-xl border border-border bg-card p-5 text-xs text-muted-foreground space-y-2 mt-2">
            <p><strong className="text-foreground">FLA source:</strong> NEC Table 430.250 (3Ø) and 430.248 (1Ø). These are design values — use nameplate FLA for OL relay setting on installed equipment.</p>
            <p><strong className="text-foreground">Conductor:</strong> NEC 430.22 — must be ≥ 125% of Table FLA. Ampacity from 310.15(B)(16) at 75°C copper in conduit, not more than 3 current-carrying conductors, 86°F ambient.</p>
            <p><strong className="text-foreground">Overcurrent protection:</strong> NEC 430.52 Table — inverse-time CB max 250% FLA; dual-element fuse max 175% FLA. If calculated value doesn't correspond to standard size, use next larger (must not exceed max).</p>
            <p><strong className="text-foreground">OL relay:</strong> NEC 430.32(A)(1) — for motors with service factor ≥ 1.15 or temperature rise ≤ 40°C, set at 115% FLA. All others: 125% FLA.</p>
            <p><strong className="text-foreground">NEMA starter:</strong> From NEMA ICS 2 Table 2-321-1. Verify contactor FLA rating and duty cycle with the manufacturer.</p>
          </div>
        )}
      </div>
    </>
  );
}
