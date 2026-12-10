import { useState, type FormEvent } from "react";
import { PI_BRIDGE_LINKS, KIND_LABEL, normalizeQsHubOrigin, resolvePiBridgeHref } from "@/lib/piOperationsLinks";
import { LOCAL_HUB_MODE } from "@/lib/api";
import { ArrowUpRight } from "lucide-react";
import { QS_ORIGIN_EVENT } from "@workspace/brand-tokens/hub-navigation";

const ORDER = ["qs-projects", "grid-fleet", "grid-installer", "qs-kojie", "qs-telemetry", "qs-readiness", "qs-install", "qs-crossover", "qs-fleet-ops"];

/** Operational navigation bridge. Plain anchors only: pages stay separate from the actions they describe. */
const ORIGIN_KEY = "gp.grid.qs-hub-origin";

export function PiOperationsBridge({ current, localHubMode = LOCAL_HUB_MODE }: {
  current?: "pi-fleet" | "installer-pi";
  localHubMode?: boolean;
}) {
  const base = import.meta.env.BASE_URL ?? "/";
  const [qsOrigin, setQsOrigin] = useState(() => {
    try { return normalizeQsHubOrigin(localStorage.getItem(ORIGIN_KEY) ?? "") ?? ""; }
    catch { return ""; }
  });
  const [draftOrigin, setDraftOrigin] = useState(qsOrigin);
  const [addressMessage, setAddressMessage] = useState("");
  function saveOrigin(event: FormEvent) {
    event.preventDefault();
    const origin = draftOrigin.trim() ? normalizeQsHubOrigin(draftOrigin) : "";
    if (origin === null) {
      setAddressMessage("Enter an HTTP or HTTPS address with its port, without credentials, paths or query parameters.");
      return;
    }
    setQsOrigin(origin);
    setAddressMessage("");
    try {
      if (origin) localStorage.setItem(ORIGIN_KEY, origin);
      else localStorage.removeItem(ORIGIN_KEY);
      window.dispatchEvent(new Event(QS_ORIGIN_EVENT));
    } catch {
      setAddressMessage("Using this address on this page only; your browser could not save it.");
    }
  }
  const links = ORDER.map(id => PI_BRIDGE_LINKS.find(l => l.id === id)!).filter(l =>
    !(current === "pi-fleet" && l.id === "grid-fleet") && !(current === "installer-pi" && l.id === "grid-installer"));
  return (
    <nav id="pi-operations" aria-label="Pi operations" data-testid="pi-operations-bridge"
      className="gp-qs-brand gp-qs-surface w-full border-y border-border/50">
     <div className="mx-auto w-full max-w-6xl px-4 py-6">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-cyan-300">Pi operations</h2>
        <span className="text-[11px] text-muted-foreground">Guardian Posse Grid and Guardian QS Hub</span>
      </div>
      <p className="mb-4 text-xs leading-relaxed text-slate-300">
        These links open separate tools. They do not enroll devices, transfer credentials or authorize commands.
      </p>
      {localHubMode && (
        <form onSubmit={saveOrigin} className="mb-4 rounded-xl border border-cyan-500/30 bg-[#111c33] p-4">
          <label htmlFor="qs-hub-origin" className="block text-sm font-medium text-slate-100">QS Hub address on your network</label>
          <p id="qs-hub-origin-help" className="mt-1 text-xs text-slate-300">
            Grid and QS can use different ports. Enter the actual QS address; it is not discovered or verified here.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <input id="qs-hub-origin" type="text" inputMode="url" value={draftOrigin}
              onChange={event => setDraftOrigin(event.target.value)} aria-describedby="qs-hub-origin-help"
              placeholder="http://your-hub:your-qs-port"
              className="min-w-0 flex-1 rounded-lg border border-slate-500 bg-[#0f172a] px-3 py-2 text-sm text-slate-100" />
            <button type="submit" className="rounded-lg bg-cyan-400 px-4 py-2 text-sm font-semibold text-slate-950">Use address</button>
          </div>
          {addressMessage && <p role="status" className="mt-2 text-xs text-amber-300">{addressMessage}</p>}
          {!qsOrigin && <p className="mt-2 text-xs text-amber-300">Configure the address to enable QS destinations. Grid tools remain available.</p>}
        </form>
      )}
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {links.map(l => (
          <li key={l.id}>
            <a href={resolvePiBridgeHref(l, base, { enabled: localHubMode, qsOrigin })}
              aria-disabled={localHubMode && l.app === "qs" && !qsOrigin ? true : undefined}
              data-testid={`pi-bridge-${l.id}`} data-app={l.app}
              className="group flex h-full flex-col gap-1 gp-qs-card rounded-xl p-3 transition-colors">
              <span className="flex items-center justify-between gap-2 text-sm font-semibold text-foreground group-hover:text-primary">
                {l.label}<ArrowUpRight className="h-3.5 w-3.5 shrink-0 opacity-60" />
              </span>
              <span className="font-mono text-[10px] uppercase tracking-widest text-cyan-300/80">
                {KIND_LABEL[l.kind]}{l.app === "qs" ? " · Guardian QS" : " · Grid"}
              </span>
              <span className="text-xs leading-snug text-slate-300">{l.desc}</span>
              {l.auth && <span className="text-[10px] text-amber-300/80">{l.auth}</span>}
              {localHubMode && l.app === "qs" && !qsOrigin && <span className="text-xs text-amber-300">QS address required</span>}
            </a>
          </li>
        ))}
      </ul>
     </div>
    </nav>
  );
}
export default PiOperationsBridge;
