import { resolveHubUrl } from "@/lib/hubUrl";
import { ArrowUpRight } from "lucide-react";

export const GRID_PI_LINKS = [
  { id: "grid-fleet", label: "Grid Pi Fleet dashboard", path: "/guardianposse-grid/pi-fleet",
    desc: "Signed fleet presence and evidence panels. Sign in on Grid to see your nodes." },
  { id: "grid-installer", label: "Grid InstallerPi simulation", path: "/guardianposse-grid/installer-pi",
    desc: "Illustrative installer walkthrough. It installs and enrolls nothing." },
] as const;

/** Reciprocal bridge to Guardian Posse Grid. Plain anchors; hub-aware via resolveHubUrl. */
export function GridPiBridge({ className = "" }: { className?: string }) {
  return (
    <nav aria-label="Grid Pi operations" data-testid="grid-pi-bridge" className={`grid grid-cols-1 gap-2 sm:grid-cols-2 ${className}`}>
      {GRID_PI_LINKS.map(l => (
        <a key={l.id} href={resolveHubUrl(l.path)} data-testid={`grid-pi-bridge-${l.id}`}
          className="group flex flex-col gap-1 rounded-xl border border-cyan-500/25 bg-[#111c33] p-3 hover:border-cyan-400/60">
          <span className="flex items-center justify-between text-sm font-semibold text-cyan-200">
            {l.label}<ArrowUpRight className="h-3.5 w-3.5 opacity-60" />
          </span>
          <span className="text-xs text-slate-400">{l.desc}</span>
        </a>
      ))}
    </nav>
  );
}
