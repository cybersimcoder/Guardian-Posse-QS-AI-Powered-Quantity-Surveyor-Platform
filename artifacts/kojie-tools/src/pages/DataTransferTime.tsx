import { useState, useMemo } from "react";
import { Wifi, Info, ChevronDown, ChevronUp } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { useCalcParams } from "@/lib/useCalcParams";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

const SIZE_UNITS = ["bits", "bytes", "KB", "MB", "GB", "TB"];
const BW_UNITS = ["bps", "Kbps", "Mbps", "Gbps"];
const TO_BITS: Record<string, number> = { bits: 1, bytes: 8, KB: 8e3, MB: 8e6, GB: 8e9, TB: 8e12 };
const BW_TO_BPS: Record<string, number> = { bps: 1, Kbps: 1e3, Mbps: 1e6, Gbps: 1e9 };

function fmtTime(sec: number): string {
  if (sec < 1) return `${(sec * 1000).toFixed(1)} ms`;
  if (sec < 60) return `${sec.toFixed(2)} seconds`;
  if (sec < 3600) return `${(sec / 60).toFixed(2)} minutes`;
  if (sec < 86400) return `${(sec / 3600).toFixed(2)} hours`;
  return `${(sec / 86400).toFixed(2)} days`;
}

export default function DataTransferTime() {
  const [size, setSize] = useCalcParams("size", "1");
  const [sizeUnit, setSizeUnit] = useCalcParams("sizeUnit", "GB");
  const [bw, setBw] = useCalcParams("bw", "100");
  const [bwUnit, setBwUnit] = useCalcParams("bwUnit", "Mbps");
  const [overhead, setOverhead] = useCalcParams("overhead", "10");
  const [showRef, setShowRef] = useState(false);

  const r = useMemo(() => {
    const sz = parseFloat(size) || 0;
    const b = parseFloat(bw) || 0;
    const ovhd = parseFloat(overhead) || 0;
    if (!sz || !b) return null;
    const totalBits = sz * (TO_BITS[sizeUnit] ?? 8e9);
    const bps = b * (BW_TO_BPS[bwUnit] ?? 1e6);
    const effectiveBps = bps * (1 - ovhd / 100);
    const timeSec = totalBits / effectiveBps;
    const timePure = totalBits / bps;
    const throughputMbps = effectiveBps / 1e6;
    return { timeSec, timePure, throughputMbps, totalBits, bps, effectiveBps };
  }, [size, sizeUnit, bw, bwUnit, overhead]);

  return (
    <>
      <SiteMeta
        title="Data Transfer Time Calculator | Bandwidth to File Size — Kojie Tools"
        description="Calculate data transfer time from file size and bandwidth. Supports bits to TB and bps to Gbps with configurable protocol overhead. Ethernet, fiber, USB, Wi-Fi speeds."
        canonical={`https://kojie.works${BASE_URL}/data-transfer-time`}
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-6">
        <div>
          <p className="text-xs font-mono uppercase tracking-widest text-primary mb-1">Computer Engineering</p>
          <h1 className="text-3xl font-display font-bold text-foreground">Data Transfer Time</h1>
          <p className="text-muted-foreground mt-2">Transfer time for any file or dataset size at any network or storage bandwidth with configurable protocol overhead.</p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
          <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Transfer Parameters</p>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-semibold text-foreground">File / Data Size</label>
              <div className="flex gap-2 mt-1">
                <input type="number" min="0.001" step="any" value={size} onChange={e => setSize(e.target.value)} className="flex-1 rounded-xl border border-border bg-background px-3 py-2 text-sm" />
                <select value={sizeUnit} onChange={e => setSizeUnit(e.target.value)} className="rounded-xl border border-border bg-background px-2 py-2 text-sm">
                  {SIZE_UNITS.map(u => <option key={u}>{u}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label className="text-sm font-semibold text-foreground">Bandwidth</label>
              <div className="flex gap-2 mt-1">
                <input type="number" min="0.001" step="any" value={bw} onChange={e => setBw(e.target.value)} className="flex-1 rounded-xl border border-border bg-background px-3 py-2 text-sm" />
                <select value={bwUnit} onChange={e => setBwUnit(e.target.value)} className="rounded-xl border border-border bg-background px-2 py-2 text-sm">
                  {BW_UNITS.map(u => <option key={u}>{u}</option>)}
                </select>
              </div>
            </div>
            <div className="col-span-2">
              <label className="text-sm font-semibold text-foreground">Protocol Overhead (%)</label>
              <p className="text-xs text-muted-foreground mb-1">TCP/IP ≈ 5–10%, FTP ≈ 5%, encrypted HTTPS ≈ 8–12%</p>
              <input type="number" min="0" max="50" step="1" value={overhead} onChange={e => setOverhead(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
            </div>
          </div>
        </div>

        {r && (
          <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
            <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Transfer Results</p>
            <div className="grid grid-cols-2 gap-4">
              {[
                { label: "Transfer Time (with overhead)", value: fmtTime(r.timeSec), sub: `At ${overhead}% protocol overhead` },
                { label: "Transfer Time (raw)", value: fmtTime(r.timePure), sub: "At line rate, no overhead" },
                { label: "Effective Throughput", value: `${r.throughputMbps.toFixed(2)} Mbps`, sub: `After ${overhead}% overhead` },
                { label: "Total Data", value: r.totalBits >= 1e9 ? `${(r.totalBits / 1e9).toFixed(2)} Gbits` : `${(r.totalBits / 1e6).toFixed(2)} Mbits`, sub: "In bits" },
              ].map(({ label, value, sub }) => (
                <div key={label} className="rounded-xl border border-border bg-background p-4">
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className="text-xl font-bold text-primary mt-1">{value}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="rounded-2xl border border-border bg-card overflow-hidden">
          <button onClick={() => setShowRef(v => !v)} className="w-full flex items-center justify-between px-6 py-4 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors">
            <span className="flex items-center gap-2"><Info className="w-4 h-4" /> Bandwidth Reference</span>
            {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {showRef && (
            <div className="px-6 pb-6 pt-4 border-t border-border text-sm text-muted-foreground space-y-3">
              <p>Common speeds: USB 2.0 = 480 Mbps, USB 3.0 = 5 Gbps, Gigabit Ethernet = 1 Gbps (actual ≈ 940 Mbps), 10GbE = 10 Gbps, Wi-Fi 6 = up to 9.6 Gbps theoretical (real-world ≈ 1–2 Gbps), SATA III SSD ≈ 6 Gbps.</p>
              <p>Storage vs. network: drives use SI prefixes (1 GB = 1,000,000,000 bytes) while OS shows binary (GiB = 1,073,741,824 bytes). A "1 TB" drive is 931 GiB. This calculator uses SI (decimal) prefixes.</p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
