/**
 * Shared navigation presentation primitives (Kojie-Tools Nav reference).
 * Plain class strings so both Guardian QS and Kojie-Tools render the same
 * typography, spacing, and dropdown/mobile treatment without a new dependency.
 */
export const NAV_TRIGGER_BASE =
  "flex items-center gap-0.5 px-1.5 py-1.5 text-[10.5px] font-mono font-normal tracking-tight rounded-md transition-colors duration-150 whitespace-nowrap select-none shrink-0";
export const NAV_TRIGGER_IDLE = "text-sky-400 hover:text-sky-300 hover:bg-sky-400/10";
export const NAV_TRIGGER_ACTIVE = "text-primary bg-primary/10";

export const NAV_PANEL =
  "rounded-xl border border-border bg-card/98 backdrop-blur-xl shadow-2xl";
export const NAV_PANEL_HEADING =
  "text-[11px] font-mono text-amber-400/70 uppercase tracking-widest px-2 pb-2 border-b border-amber-400/20 mb-2";
export const NAV_GROUP_HEADING =
  "text-[10px] font-mono font-bold text-amber-400 uppercase tracking-widest";

export const NAV_MOBILE_TRIGGER =
  "w-full flex items-center justify-between px-3 py-2.5 text-xs font-mono font-bold rounded-lg transition-colors";
export const NAV_MOBILE_ITEM = "w-full text-left px-3 py-2 text-xs rounded-lg transition-colors";

export function navTriggerClass(active: boolean): string {
  return `${NAV_TRIGGER_BASE} ${active ? NAV_TRIGGER_ACTIVE : NAV_TRIGGER_IDLE}`;
}
