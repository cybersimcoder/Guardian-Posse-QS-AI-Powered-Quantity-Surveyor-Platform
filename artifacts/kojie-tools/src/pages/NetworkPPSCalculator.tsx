import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Zap, Info } from "lucide-react";

const FRAME_SIZES = [
  { bytes: 64, label: "64B (min Ethernet / worst case)" },
  { bytes: 128, label: "128B" },
  { bytes: 256, label: "256B" },
  { bytes: 512, label: "512B" },
  { bytes: 1024, label: "1024B" },
  { bytes: 1280, label: "1280B (IPv6 min MTU)" },
  { bytes: 1500, label: "1500B (standard MTU / best case)" },
  { bytes: 9000, label: "9000B (jumbo frame)" },
];

const LINK_PRESETS = [
  { label: "1GbE", gbps: "1" },
  { label: "10GbE", gbps: "10" },
  { label: "25GbE", gbps: "25" },
  { label: "40GbE", gbps: "40" },
  { label: "100GbE", gbps: "100" },
  { label: "400GbE", gbps: "400" },
];

function pps(lineRateGbps: number, frameSizeBytes: number): number {
  const frameBits = (frameSizeBytes + 20) * 8;
  return (lineRateGbps * 1e9) / frameBits;
}
function fmt(n: number): string {
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)} Gpps`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)} Mpps`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)} Kpps`;
  return `${Math.round(n)} pps`;
}

export default function NetworkPPSCalculator() {
  const [gbps, setGbps] = useState("10");
  const [customFrame, setCustomFrame] = useState("256");
  const [mixFrames, setMixFrames] = useState({ s64: "25", s256: "25", s512: "25", s1500: "25" });

  const r = useMemo(() => {
    const g = parseFloat(gbps);
    const cf = parseInt(customFrame) || 256;
    if (!g || g <= 0) return null;

    const table = FRAME_SIZES.map(fs => ({
      ...fs,
      ppsVal: pps(g, fs.bytes),
      throughputGbps: g,
    }));

    const customPPS = pps(g, cf);

    const mix = {
      s64:  parseInt(mixFrames.s64)  || 0,
      s256: parseInt(mixFrames.s256) || 0,
      s512: parseInt(mixFrames.s512) || 0,
      s1500: parseInt(mixFrames.s1500) || 0,
    };
    const totalPct = mix.s64 + mix.s256 + mix.s512 + mix.s1500;
    const avgFrame = totalPct > 0
      ? (64 * mix.s64 + 256 * mix.s256 + 512 * mix.s512 + 1500 * mix.s1500) / totalPct
      : 256;
    const mixPPS = pps(g, avgFrame);
    const mixMpps = mixPPS / 1e6;

    return { table, customPPS, mixPPS, mixMpps, avgFrame: avgFrame.toFixed(0), totalPct };
  }, [gbps, customFrame, mixFrames]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteMeta
        title="Network PPS Calculator — Packets Per Second & Switch Forwarding Rate | Kojie Tools"
        description="Calculate packets per second (PPS) for any Ethernet link rate and frame size. Size routers and switches for wire-rate forwarding. Includes Ethernet interframe gap, mixed traffic profiles, and MPPS table. Free."
        keywords="packets per second calculator, pps calculator, network throughput calculator, switch forwarding rate, mpps calculator, router capacity calculator, wire rate ethernet, network sizing tool, 1gbe 10gbe pps"
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 rounded-xl bg-violet-500/10 border border-violet-500/20">
              <Zap className="w-6 h-6 text-violet-400" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-foreground">Network PPS Calculator</h1>
              <p className="text-sm text-muted-foreground">Packets Per Second · Switch Forwarding Rate · MPPS sizing</p>
            </div>
          </div>
          <div className="bg-card border border-violet-500/15 rounded-xl p-3 flex gap-2 text-xs text-muted-foreground mt-3">
            <Info className="w-3.5 h-3.5 text-violet-400 shrink-0 mt-0.5" />
            <span>PPS = line rate / ((frame size + 20 bytes IFG/preamble) × 8 bits). Worst case is 64-byte minimum Ethernet frames — a 10GbE port at wire rate must forward 14.88 Mpps. Size your switch/router ASIC to handle the <em>worst-case</em> frame mix, not the average.</span>
          </div>
        </div>

        <div className="bg-card border border-border rounded-xl p-5 space-y-5">
          <div>
            <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-2">Line Rate</label>
            <div className="flex flex-wrap gap-2 mb-3">
              {LINK_PRESETS.map(p => (
                <button key={p.gbps} onClick={() => setGbps(p.gbps)}
                  className={`text-xs px-3 py-1.5 rounded-full border font-mono transition-colors ${gbps === p.gbps ? "bg-violet-500/20 border-violet-500/50 text-violet-300" : "bg-violet-500/5 border-violet-500/20 text-violet-400 hover:bg-violet-500/15"}`}>
                  {p.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <input type="number" value={gbps} onChange={e => setGbps(e.target.value)} step="0.1"
                className="w-32 bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono text-foreground focus:border-violet-500 focus:outline-none" />
              <span className="text-sm text-muted-foreground">Gbps</span>
            </div>
          </div>

          <div>
            <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-2">Custom Frame Size</label>
            <div className="flex items-center gap-2">
              <input type="number" value={customFrame} onChange={e => setCustomFrame(e.target.value)} min="64" max="9000"
                className="w-32 bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono text-foreground focus:border-violet-500 focus:outline-none" />
              <span className="text-sm text-muted-foreground">bytes</span>
            </div>
          </div>

          <div>
            <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-2">Traffic Mix (% of packets)</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {([
                ["s64", "64B frames"], ["s256", "256B frames"], ["s512", "512B frames"], ["s1500", "1500B frames"],
              ] as [keyof typeof mixFrames, string][]).map(([k, lbl]) => (
                <div key={k}>
                  <label className="text-[10px] text-muted-foreground block mb-1">{lbl}</label>
                  <div className="flex items-center gap-1">
                    <input type="number" value={mixFrames[k]} min="0" max="100"
                      onChange={e => setMixFrames(m => ({ ...m, [k]: e.target.value }))}
                      className="w-full bg-background border border-border rounded-lg px-2 py-1.5 text-sm font-mono text-foreground focus:border-violet-500 focus:outline-none" />
                    <span className="text-xs text-muted-foreground">%</span>
                  </div>
                </div>
              ))}
            </div>
            {r && r.totalPct !== 100 && (
              <p className="text-xs text-yellow-400 mt-1">Mix total: {r.totalPct}% (should sum to 100%)</p>
            )}
          </div>
        </div>

        {r && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { label: `At ${customFrame}B frames`, value: fmt(r.customPPS), sub: `${(r.customPPS / 1e6).toFixed(2)} Mpps` },
                { label: "Worst case (64B)", value: fmt(r.table[0].ppsVal), sub: `${(r.table[0].ppsVal / 1e6).toFixed(2)} Mpps` },
                { label: `Mixed (avg ${r.avgFrame}B)`, value: fmt(r.mixPPS), sub: `${r.mixMpps.toFixed(2)} Mpps`, warn: r.totalPct !== 100 },
              ].map(k => (
                <div key={k.label} className={`bg-card border ${k.warn ? "border-yellow-500/30" : "border-border"} rounded-xl p-4`}>
                  <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-1">{k.label}</p>
                  <p className="text-2xl font-mono font-bold text-violet-400">{k.value}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{k.sub}</p>
                </div>
              ))}
            </div>

            <div className="bg-card border border-border rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 border-b border-border bg-background/50">
                <p className="text-xs font-mono font-bold text-muted-foreground uppercase tracking-wider">Wire-rate PPS by frame size — {gbps} Gbps</p>
              </div>
              <div className="divide-y divide-border/50">
                {r.table.map(row => {
                  const mpps = row.ppsVal / 1e6;
                  const maxMpps = r.table[0].ppsVal / 1e6;
                  const barPct = Math.round((mpps / maxMpps) * 100);
                  return (
                    <div key={row.bytes} className="px-4 py-2.5 flex items-center gap-4 text-sm">
                      <span className="font-mono text-foreground/60 w-32 shrink-0">{row.label}</span>
                      <span className="font-mono text-foreground font-semibold w-28 shrink-0">{mpps.toFixed(2)} Mpps</span>
                      <div className="flex-1 h-1.5 bg-white/10 rounded-full overflow-hidden">
                        <div className="h-full bg-violet-500 rounded-full" style={{ width: `${barPct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bg-card border border-border rounded-xl p-4 text-xs text-muted-foreground space-y-1">
              <p className="font-semibold text-foreground/80">Sizing rule of thumb</p>
              <p>A {gbps} Gbps port at wire rate with 64-byte frames needs <strong className="text-foreground">{(r.table[0].ppsVal / 1e6).toFixed(2)} Mpps</strong> forwarding capacity. Routers and switches are rated in Mpps for the ASIC — make sure the chosen platform's Mpps rating exceeds your worst-case frame mix at the intended line rate.</p>
              <p className="mt-1">For data center fabrics running jumbo frames (9000B), the same {gbps} Gbps port only needs <strong className="text-foreground">{(r.table[r.table.length - 1].ppsVal / 1e6).toFixed(3)} Mpps</strong> — {Math.round(r.table[0].ppsVal / r.table[r.table.length - 1].ppsVal)}× less.</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
