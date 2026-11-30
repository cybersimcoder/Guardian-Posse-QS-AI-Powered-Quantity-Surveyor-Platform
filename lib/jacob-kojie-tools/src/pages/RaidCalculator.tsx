import { useState, useMemo } from "react";
import { Server, Info, ChevronDown, ChevronUp } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { useCalcParam } from "@/lib/useCalcParams";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

type RaidLevel = "0" | "1" | "5" | "6" | "10";

const RAID_INFO: Record<RaidLevel, { name: string; minDrives: number; faultTolerance: number; readPerf: string; writePerf: string; desc: string }> = {
  "0": { name: "RAID 0 — Striping", minDrives: 2, faultTolerance: 0, readPerf: "N×", writePerf: "N×", desc: "Max performance. Zero fault tolerance. Any single drive failure = total data loss." },
  "1": { name: "RAID 1 — Mirroring", minDrives: 2, faultTolerance: 1, readPerf: "2×", writePerf: "1×", desc: "Full mirror. 50% capacity efficiency. Can lose 1 drive. Excellent for OS and critical data." },
  "5": { name: "RAID 5 — Striping + Parity", minDrives: 3, faultTolerance: 1, readPerf: "(N−1)×", writePerf: "Moderate", desc: "Best capacity efficiency with fault tolerance. Lose 1 drive. Rebuild time is a risk window." },
  "6": { name: "RAID 6 — Dual Parity", minDrives: 4, faultTolerance: 2, readPerf: "(N−2)×", writePerf: "Low", desc: "Survives 2 simultaneous drive failures. Better than RAID 5 for large arrays. Higher rebuild overhead." },
  "10": { name: "RAID 10 — Mirror + Stripe", minDrives: 4, faultTolerance: 1, readPerf: "N×", writePerf: "N/2×", desc: "Combines RAID 1 and 0. Best performance + redundancy. 50% efficiency. Requires even number of drives." },
};

export default function RaidCalculator() {
  const [drives, setDrives] = useCalcParam("drives", "4");
  const [driveSize, setDriveSize] = useCalcParam("driveSize", "4");
  const [raidLevel, setRaidLevel] = useCalcParam("raidLevel", "5");
  const [showRef, setShowRef] = useState(false);

  const r = useMemo(() => {
    const n = parseInt(drives) || 0;
    const sz = parseFloat(driveSize) || 0;
    const info = RAID_INFO[raidLevel as RaidLevel];
    if (!n || !sz || n < info.minDrives) return null;
    let usable = 0;
    if (raidLevel === "0") usable = n * sz;
    else if (raidLevel === "1") usable = sz;
    else if (raidLevel === "5") usable = (n - 1) * sz;
    else if (raidLevel === "6") usable = (n - 2) * sz;
    else if (raidLevel === "10") usable = (n / 2) * sz;
    const total = n * sz;
    const overhead = total - usable;
    const efficiency = (usable / total) * 100;
    return { usable, total, overhead, efficiency, info, n };
  }, [drives, driveSize, raidLevel]);

  const fmt2 = (v: number) => v.toFixed(2);

  return (
    <>
      <SiteMeta
        title="RAID Calculator | RAID 0/1/5/6/10 Usable Capacity & Fault Tolerance — Kojie Tools"
        description="Calculate RAID array usable storage capacity, overhead, efficiency, and fault tolerance for RAID 0, 1, 5, 6, and 10. Enter drive count and size for instant results."
        canonical={`https://kojie.works${BASE_URL}/raid-calculator`}
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-6">
        <div>
          <p className="text-xs font-mono uppercase tracking-widest text-primary mb-1">Computer Engineering</p>
          <h1 className="text-3xl font-display font-bold text-foreground">RAID Storage Calculator</h1>
          <p className="text-muted-foreground mt-2">Usable capacity, overhead, efficiency, and fault tolerance for RAID 0, 1, 5, 6, and 10 arrays.</p>
        </div>

        <div className="flex gap-2 flex-wrap">
          {(Object.keys(RAID_INFO) as RaidLevel[]).map(lvl => (
            <button key={lvl} onClick={() => setRaidLevel(lvl)} className={`px-4 py-1.5 rounded-lg text-sm font-semibold border transition-colors ${raidLevel === lvl ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary"}`}>RAID {lvl}</button>
          ))}
        </div>

        {raidLevel && (
          <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm text-muted-foreground leading-relaxed">
            <strong className="text-foreground">{RAID_INFO[raidLevel as RaidLevel].name}.</strong> {RAID_INFO[raidLevel as RaidLevel].desc}
            <span className="ml-2 text-xs">Min drives: <strong className="text-foreground">{RAID_INFO[raidLevel as RaidLevel].minDrives}</strong></span>
          </div>
        )}

        <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
          <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Array Configuration</p>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-semibold text-foreground">Number of Drives</label>
              <p className="text-xs text-muted-foreground mb-1">Must meet minimum for selected RAID level</p>
              <input type="number" min="2" max="64" value={drives} onChange={e => setDrives(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-sm font-semibold text-foreground">Drive Capacity (TB)</label>
              <p className="text-xs text-muted-foreground mb-1">Each drive size. Mixed sizes = use smallest.</p>
              <input type="number" min="0.1" step="0.5" value={driveSize} onChange={e => setDriveSize(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
            </div>
          </div>
        </div>

        {r ? (
          <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
            <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">RAID Results</p>
            <div className="grid grid-cols-2 gap-4">
              {[
                { label: "Usable Capacity", value: `${fmt2(r.usable)} TB`, sub: "Available for data" },
                { label: "Total Raw", value: `${fmt2(r.total)} TB`, sub: `${r.n} × ${driveSize} TB` },
                { label: "Overhead", value: `${fmt2(r.overhead)} TB`, sub: "Parity + redundancy" },
                { label: "Efficiency", value: `${fmt2(r.efficiency)} %`, sub: "Usable / total raw" },
                { label: "Drives Can Fail", value: `${r.info.faultTolerance}`, sub: r.info.faultTolerance === 0 ? "Zero fault tolerance" : `Survive ${r.info.faultTolerance} drive loss` },
                { label: "Read Performance", value: r.info.readPerf, sub: "Relative to single drive" },
              ].map(({ label, value, sub }) => (
                <div key={label} className="rounded-xl border border-border bg-background p-4">
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className="text-xl font-bold text-primary mt-1">{value}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>
                </div>
              ))}
            </div>
          </div>
        ) : (
          r === null && <div className="rounded-xl border border-yellow-500/20 bg-yellow-500/5 px-5 py-3 text-sm text-yellow-400">RAID {raidLevel} requires at least {RAID_INFO[raidLevel as RaidLevel].minDrives} drives.</div>
        )}

        <div className="rounded-2xl border border-border bg-card overflow-hidden">
          <button onClick={() => setShowRef(v => !v)} className="w-full flex items-center justify-between px-6 py-4 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors">
            <span className="flex items-center gap-2"><Info className="w-4 h-4" /> RAID Reference</span>
            {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {showRef && (
            <div className="px-6 pb-6 pt-4 border-t border-border text-sm text-muted-foreground space-y-3">
              <p>RAID is not a backup. A RAID array protects against drive failure, not against accidental deletion, ransomware, fire, or flood. Follow 3-2-1 backup rule: 3 copies, 2 media types, 1 offsite.</p>
              <p>RAID 5 rebuild risk: with large drives (6–16 TB), rebuild takes 12–36+ hours. URE (unrecoverable read error) probability during rebuild is significant for large arrays. RAID 6 or ZFS with redundancy preferred for large capacity arrays.</p>
              <p>ZFS (ZFS-on-Linux, TrueNAS): RAIDZ1/Z2/Z3 are equivalent to RAID 5/6 with better data integrity (copy-on-write, checksums, scrubbing). RAIDZ cannot change stripe width after creation.</p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
