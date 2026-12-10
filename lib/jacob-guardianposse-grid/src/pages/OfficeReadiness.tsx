import { useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import { useAuth } from "@clerk/react";
import { ArrowUpRight, Building2, Database, Info, Save, Search, Wifi } from "lucide-react";
import { API_BASE } from "@/lib/api";
import OfficePiLink from "./OfficePiLink";

export type OfficeProfile = {
  targetUsers: number;
  routerModel: string;
  apModel: string;
  accessPointCount: number | null;
  estimatedClientsPerAp: number | null;
  dhcpPoolSize: number | null;
  wifiSecurity: "unknown" | "wpa2-personal" | "wpa3-personal" | "wpa2-enterprise" | "wpa3-enterprise";
  guestIsolation: "unknown" | "configured" | "not-configured";
};

type OfficeApiProfile = OfficeProfile & { homeId?: string };

function clientOfficeProfile(office: OfficeApiProfile): OfficeProfile {
  const { homeId: _homeId, ...profile } = office;
  return profile;
}

export const defaultOfficeProfile: OfficeProfile = {
  targetUsers: 50, routerModel: "", apModel: "", accessPointCount: null,
  estimatedClientsPerAp: null, dhcpPoolSize: null, wifiSecurity: "unknown", guestIsolation: "unknown",
};

export function officeCapacity(profile: OfficeProfile) {
  const apCapacity = profile.accessPointCount != null && profile.estimatedClientsPerAp != null
    ? profile.accessPointCount * profile.estimatedClientsPerAp : null;
  return {
    apCapacity,
    apGap: apCapacity == null ? null : Math.max(0, profile.targetUsers - apCapacity),
    dhcpGap: profile.dhcpPoolSize == null ? null : Math.max(0, profile.targetUsers - profile.dhcpPoolSize),
  };
}

async function officeRequest(homeId: string, getToken: () => Promise<string | null>, profile?: OfficeProfile): Promise<OfficeProfile | null> {
  const token = await getToken();
  const response = await fetch(`${API_BASE}hns/office/${encodeURIComponent(homeId)}`, {
    method: profile ? "PUT" : "GET",
    credentials: "include",
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(profile ? { "Content-Type": "application/json" } : {}) },
    body: profile ? JSON.stringify(profile) : undefined,
  });
  let result: { ok?: boolean; office?: OfficeApiProfile | null; error?: string };
  try { result = await response.json(); }
  catch { throw new Error(`Office profile request failed (${response.status}). Try again.`); }
  if (!response.ok || !result.ok) throw new Error(result.error || `Office profile request failed (${response.status}). Check your sign-in and Home ID.`);
  return result.office ? clientOfficeProfile(result.office) : null;
}

async function fetchOwnedHomeIds(getToken: () => Promise<string | null>): Promise<string[]> {
  const token = await getToken();
  const response = await fetch(`${API_BASE}hns/office-homes`, {
    credentials: "include",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || data?.ok !== true) throw new Error(data?.error || "Home IDs unavailable");
  if (!Array.isArray(data.homeIds) || !data.homeIds.every((id: unknown) => typeof id === "string")) {
    throw new Error("Invalid Home ID list");
  }
  return data.homeIds;
}

const fieldStyle = "mt-1.5 w-full rounded-lg border border-border/50 bg-background/70 px-3 py-2.5 text-sm text-foreground outline-none transition-colors focus:border-cyan-400/70";
const labelStyle = "block text-xs font-medium text-foreground/80";

export default function OfficeReadiness({ initialHomeId = "" }: { initialHomeId?: string }) {
  const { getToken } = useAuth();
  const [inputId, setInputId] = useState(initialHomeId);
  const [ownedHomeIds, setOwnedHomeIds] = useState<string[]>([]);
  const [homesError, setHomesError] = useState("");
  const [homesLoading, setHomesLoading] = useState(true);
  const [loadedId, setLoadedId] = useState("");
  const [profile, setProfile] = useState<OfficeProfile>(defaultOfficeProfile);
  const [savedProfile, setSavedProfile] = useState<OfficeProfile | null>(null);
  const [phase, setPhase] = useState<"idle" | "loading" | "saving">("idle");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const requestSequence = useRef(0);

  useEffect(() => {
    let active = true;
    setHomesLoading(true);
    void fetchOwnedHomeIds(getToken).then(ids => {
      if (active) { setOwnedHomeIds(ids); setHomesError(""); }
    }).catch(e => {
      if (active) { setOwnedHomeIds([]); setHomesError(e instanceof Error ? e.message : "Home IDs unavailable"); }
    }).finally(() => { if (active) setHomesLoading(false); });
    return () => { active = false; };
  }, [getToken]);

  async function load(id: string) {
    const cleanId = id.trim();
    if (!cleanId) { setError("Enter a Home ID to load an owner-scoped deployment."); return; }
    const sequence = ++requestSequence.current;
    setLoadedId("");
    setSavedProfile(null);
    setError("");
    setNotice("");
    setPhase("loading");
    try {
      const found = await officeRequest(cleanId, getToken);
      if (sequence !== requestSequence.current) return;
      setProfile(found ?? { ...defaultOfficeProfile });
      setSavedProfile(found);
      setLoadedId(cleanId);
      setNotice(found ? "Saved office plan loaded." : "No office plan yet for this Home ID. Start with the 50-user baseline.");
    } catch (e) {
      if (sequence !== requestSequence.current) return;
      setError(e instanceof Error ? e.message : "Could not load this deployment.");
    } finally {
      if (sequence === requestSequence.current) setPhase("idle");
    }
  }

  useEffect(() => {
    if (initialHomeId) {
      setInputId(initialHomeId);
      void load(initialHomeId);
    }
  // A new deployment ID is the only automatic load trigger; editing the input never fetches.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialHomeId]);

  function update<K extends keyof OfficeProfile>(key: K, value: OfficeProfile[K]) {
    setProfile(current => ({ ...current, [key]: value }));
    setNotice("");
  }
  async function save() {
    if (!loadedId || phase !== "idle") return;
    setPhase("saving");
    setError("");
    setNotice("");
    const sequence = ++requestSequence.current;
    try {
      const echoed = await officeRequest(loadedId, getToken, profile);
      if (sequence !== requestSequence.current) return;
      if (!echoed) throw new Error("The server did not return a saved office profile.");
      setProfile(echoed);
      setSavedProfile(echoed);
      setNotice("Office planning estimates saved. No network equipment was changed.");
    } catch (e) {
      if (sequence === requestSequence.current) setError(e instanceof Error ? e.message : "Could not save office plan.");
    } finally {
      if (sequence === requestSequence.current) setPhase("idle");
    }
  }

  const capacity = officeCapacity(profile);
  const valid = Number.isInteger(profile.targetUsers) && profile.targetUsers > 0 && profile.targetUsers <= 2147483647
    && (profile.accessPointCount === null || (Number.isInteger(profile.accessPointCount) && profile.accessPointCount >= 0 && profile.accessPointCount <= 100))
    && (profile.estimatedClientsPerAp === null || (Number.isInteger(profile.estimatedClientsPerAp) && profile.estimatedClientsPerAp >= 1 && profile.estimatedClientsPerAp <= 500))
    && (profile.dhcpPoolSize === null || (Number.isInteger(profile.dhcpPoolSize) && profile.dhcpPoolSize >= 1 && profile.dhcpPoolSize <= 10000))
    && profile.routerModel.length <= 120 && profile.apModel.length <= 120;
  const dirty = savedProfile === null || JSON.stringify(profile) !== JSON.stringify(savedProfile);
  function numberField(key: "targetUsers" | "accessPointCount" | "estimatedClientsPerAp" | "dhcpPoolSize", label: string, hint: string) {
    return <label className={labelStyle} key={key}>{label}
      <input data-testid={`input-office-${key}`} className={fieldStyle} type="number" min={key === "accessPointCount" ? "0" : "1"} max={key === "accessPointCount" ? "100" : key === "estimatedClientsPerAp" ? "500" : key === "dhcpPoolSize" ? "10000" : "2147483647"} step="1"
        value={profile[key] ?? ""} placeholder={key === "targetUsers" ? undefined : "Not entered"}
        onChange={e => update(key, e.target.value === "" ? (key === "targetUsers" ? 0 : null) : Number(e.target.value))} />
      <span className="mt-1 block text-[11px] font-normal text-muted-foreground">{hint}</span>
    </label>;
  }

  return (
    <section aria-labelledby="office-readiness-heading" className="mt-12 overflow-hidden rounded-2xl border border-cyan-500/25 bg-card/40">
      <div className="border-b border-border/30 bg-cyan-500/5 p-5 sm:p-7">
        <div className="mb-3 flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[.2em] text-cyan-300"><Building2 className="h-4 w-4" /> Small office / passive assessment</div>
        <h2 id="office-readiness-heading" className="text-2xl font-bold tracking-tight sm:text-3xl">Plan for 50 people. Keep your Wi-Fi.</h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">Sovereign Pi can monitor alongside your existing router and access points without taking over traffic. This worksheet records your equipment and operator estimates; it does not configure VLANs, change Wi-Fi, or validate hardware.</p>
      </div>

      <div className="space-y-7 p-5 sm:p-7">
        <div>
          <label htmlFor="office-home-id" className={labelStyle}>Owner-scoped Home ID</label>
          <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
            <input id="office-home-id" data-testid="input-office-home-id" className={`${fieldStyle} mt-0 font-mono sm:flex-1`} value={inputId} onChange={e => setInputId(e.target.value)} placeholder="HOME-YOUR-OFFICE" />
            <button type="button" data-testid="button-load-office" disabled={phase !== "idle"} onClick={() => void load(inputId)}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-4 py-2.5 text-xs font-bold text-cyan-200 hover:bg-cyan-500/20 disabled:opacity-50">
              <Search className="h-4 w-4" /> {phase === "loading" ? "Loading…" : "Load office plan"}
            </button>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">Use the Home ID from your HNS configuration record. Sign in as its owner; an unknown or unauthorized ID returns an API error.</p>
          {homesLoading ? <p className="mt-2 text-xs text-muted-foreground">Finding your saved Home IDs…</p>
            : homesError ? <p role="status" className="mt-2 text-xs text-amber-300">Could not list your Home IDs: {homesError}</p>
              : ownedHomeIds.length > 0 ? <div data-testid="list-owned-home-ids" className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                <span className="text-muted-foreground">Your saved Home IDs:</span>
                {ownedHomeIds.map(id => <button key={id} type="button" onClick={() => { setInputId(id); void load(id); }} className="rounded-lg border border-cyan-500/40 px-2 py-1 font-mono text-cyan-200 hover:bg-cyan-500/10">{id}</button>)}
              </div> : <p className="mt-2 text-xs text-muted-foreground">No owner-scoped Home IDs yet. Record a Home Network configuration first; existing ownerless records are not automatically claimed.</p>}
        </div>

        {phase === "loading" && <div role="status" data-testid="status-office-loading" className="animate-pulse space-y-2"><div className="h-5 w-40 rounded bg-muted/60" /><div className="h-24 rounded bg-muted/40" /></div>}
        {error && <div role="alert" data-testid="status-office-error" className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">{error}</div>}
        {notice && <p role="status" data-testid="status-office-notice" className="text-xs text-cyan-200">{notice}</p>}

        {loadedId && phase !== "loading" && <>
          <OfficePiLink key={loadedId} homeId={loadedId} />
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/30 pb-4">
            <div><div className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Planning record</div><div data-testid="text-office-loaded-id" className="font-mono text-sm text-foreground">{loadedId}</div></div>
            <span className="rounded-full border border-border/40 px-3 py-1 font-mono text-[10px] text-muted-foreground">{savedProfile ? "Saved estimate" : "Not saved yet"}</span>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            {numberField("targetUsers", "Planning target · users", "Default is 50. Change this if your office differs.")}
             <label className={labelStyle}>Router model<input data-testid="input-office-routerModel" className={fieldStyle} maxLength={120} value={profile.routerModel} onChange={e => update("routerModel", e.target.value)} placeholder="Enter your existing router model" /></label>
             <label className={labelStyle}>Access point model<input data-testid="input-office-apModel" className={fieldStyle} maxLength={120} value={profile.apModel} onChange={e => update("apModel", e.target.value)} placeholder="Enter your existing AP model" /></label>
            {numberField("accessPointCount", "Number of access points", "Enter the AP count you expect to use.")}
            {numberField("estimatedClientsPerAp", "Estimated clients per AP", "Your planning assumption, not a measured limit.")}
            {numberField("dhcpPoolSize", "DHCP address pool size", "Enter available leases if you know the range.")}
            <label className={labelStyle}>Wi-Fi security · operator-reported
              <select data-testid="select-office-wifiSecurity" className={fieldStyle} value={profile.wifiSecurity} onChange={e => update("wifiSecurity", e.target.value as OfficeProfile["wifiSecurity"])}>
                <option value="unknown">Unknown / not checked</option><option value="wpa2-personal">WPA2 Personal</option><option value="wpa3-personal">WPA3 Personal</option><option value="wpa2-enterprise">WPA2 Enterprise</option><option value="wpa3-enterprise">WPA3 Enterprise</option>
              </select>
            </label>
            <label className={labelStyle}>Guest isolation · operator-reported
              <select data-testid="select-office-guestIsolation" className={fieldStyle} value={profile.guestIsolation} onChange={e => update("guestIsolation", e.target.value as OfficeProfile["guestIsolation"])}>
                <option value="unknown">Unknown / not checked</option><option value="configured">Configured</option><option value="not-configured">Not configured</option>
              </select>
            </label>
          </div>

          <div className="rounded-xl border border-border/40 bg-background/40 p-4 sm:p-5">
            <div className="mb-4 flex items-center gap-2"><Wifi className="h-4 w-4 text-cyan-300" /><h3 className="text-sm font-semibold">Capacity worksheet</h3><span className="ml-auto font-mono text-[10px] text-muted-foreground">ESTIMATES ONLY</span></div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div data-testid="text-office-ap-gap" className="border-l-2 border-cyan-500/60 pl-3">
                <div className="font-mono text-[10px] uppercase text-muted-foreground">Access point estimate</div>
                <strong className="mt-1 block text-lg">{capacity.apCapacity === null ? "Awaiting inputs" : `${capacity.apCapacity} estimated client places`}</strong>
                <p className="mt-1 text-xs text-muted-foreground">{capacity.apCapacity === null ? "Enter AP count and estimated clients per AP." : `${profile.accessPointCount} APs × ${profile.estimatedClientsPerAp} estimated clients/AP − ${profile.targetUsers} target users = ${capacity.apGap} shortfall${capacity.apGap === 0 ? " (no estimated gap)" : ""}.`}</p>
              </div>
              <div data-testid="text-office-dhcp-gap" className="border-l-2 border-amber-500/60 pl-3">
                <div className="font-mono text-[10px] uppercase text-muted-foreground">DHCP address estimate</div>
                <strong className="mt-1 block text-lg">{capacity.dhcpGap === null ? "Awaiting input" : `${capacity.dhcpGap} addresses short`}</strong>
                <p className="mt-1 text-xs text-muted-foreground">{capacity.dhcpGap === null ? "Enter the available DHCP pool size." : `${profile.targetUsers} target users − ${profile.dhcpPoolSize} available addresses; shortfall floored at zero.`}</p>
              </div>
            </div>
            <p className="mt-4 flex items-start gap-2 text-xs text-muted-foreground"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />One user may have several devices. These calculations do not measure associated clients, throughput, coverage, AP health, DHCP utilization, or active isolation.</p>
          </div>
           {!valid && <p role="alert" className="text-xs text-amber-300">Check the input limits: access points 0–100, clients per AP 1–500, DHCP addresses 1–10,000, and model names up to 120 characters.</p>}
          <button type="button" data-testid="button-save-office" disabled={!valid || !dirty || phase !== "idle"} onClick={() => void save()}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-cyan-500 px-5 py-3 text-sm font-bold text-slate-950 hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto"><Save className="h-4 w-4" />{phase === "saving" ? "Saving…" : "Save planning estimates"}</button>
        </>}

        <div className="grid gap-4 border-t border-border/30 pt-6 sm:grid-cols-2">
          <div className="rounded-xl border border-border/30 bg-muted/10 p-4"><Database className="mb-3 h-5 w-5 text-cyan-300" /><h3 className="text-sm font-semibold">What passive Pi can observe</h3><p className="mt-2 text-xs leading-relaxed text-muted-foreground">Use the existing network as-is. A Pi's signed telemetry can report its own status; measured Wi-Fi client counts require router/AP syslog, SNMP, or managed-controller integration details and authorized read-only access. No router credentials are requested here.</p></div>
          <div className="rounded-xl border border-border/30 bg-muted/10 p-4"><Wifi className="mb-3 h-5 w-5 text-cyan-300" /><h3 className="text-sm font-semibold">Separate evidence from plans</h3><p className="mt-2 text-xs leading-relaxed text-muted-foreground">An HNS receipt records a configuration request, not proof that VLANs, firewall rules, guest isolation, or Wi-Fi protection are active on hardware.</p><Link data-testid="link-office-pi-fleet" href="/pi-fleet" className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-cyan-300 hover:underline">View signed Pi telemetry <ArrowUpRight className="h-3.5 w-3.5" /></Link></div>
        </div>
      </div>
    </section>
  );
}