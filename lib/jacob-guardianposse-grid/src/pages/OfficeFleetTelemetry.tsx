import { useEffect, useState } from "react";
import { Link } from "wouter";
import { API_BASE } from "../lib/api";

type GetToken = () => Promise<string | null>;
type OfficePi = {
  nodeId: string;
  status: "reporting" | "stale" | "unconfirmed";
  lastVerifiedAt: string | null;
  receiptHash: string | null;
  capturedAt: string;
  freshnessSeconds: number;
};

async function getJson(path: string, getToken: GetToken): Promise<unknown> {
  const token = await getToken();
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: "include",
    cache: "no-store",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new Error(`Home-bound telemetry unavailable (HTTP ${response.status})`);
  return response.json();
}

export function parseOfficePi(value: unknown): OfficePi | null {
  if (value === null) return null;
  if (!value || typeof value !== "object") throw new Error("Invalid office Pi evidence");
  const pi = value as Record<string, unknown>;
  if (typeof pi.nodeId !== "string" || !/^[A-Za-z0-9._:-]{2,128}$/.test(pi.nodeId)
    || !["reporting", "stale", "unconfirmed"].includes(String(pi.status))
    || typeof pi.capturedAt !== "string" || !Number.isFinite(Date.parse(pi.capturedAt))
    || typeof pi.freshnessSeconds !== "number" || pi.freshnessSeconds <= 0
    || (pi.lastVerifiedAt !== null && (typeof pi.lastVerifiedAt !== "string" || !Number.isFinite(Date.parse(pi.lastVerifiedAt))))
    || (pi.receiptHash !== null && typeof pi.receiptHash !== "string")
    || (pi.status === "reporting" && (!pi.receiptHash || !pi.lastVerifiedAt))) {
    throw new Error("Invalid office Pi evidence");
  }
  return pi as OfficePi;
}

export function effectiveOfficeStatus(pi: OfficePi, now: number): OfficePi["status"] {
  if (pi.status !== "reporting") return pi.status;
  const captured = Date.parse(pi.capturedAt);
  const verified = pi.lastVerifiedAt ? Date.parse(pi.lastVerifiedAt) : NaN;
  return captured <= now && verified <= now
    && now - Math.min(captured, verified) <= pi.freshnessSeconds * 1000
    ? "reporting" : "stale";
}

export function OfficeFleetTelemetry({ getToken, enabled }: { getToken: GetToken; enabled: boolean }) {
  const [homes, setHomes] = useState<string[]>([]);
  const [selected, setSelected] = useState("");
  const [pi, setPi] = useState<OfficePi | null>(null);
  const [homesError, setHomesError] = useState("");
  const [piError, setPiError] = useState("");
  const [loading, setLoading] = useState(false);
  const [piLoading, setPiLoading] = useState(false);
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    if (!enabled) {
      setHomes([]); setSelected(""); setPi(null); setHomesError(""); setPiError("");
      return;
    }
    let active = true;
    setHomes([]); setSelected(""); setPi(null); setHomesError("");
    setLoading(true);
    void getJson("hns/office-homes", getToken).then(data => {
      if (!data || typeof data !== "object" || (data as { ok?: unknown }).ok !== true
        || !Array.isArray((data as { homeIds?: unknown }).homeIds)
        || !(data as { homeIds: unknown[] }).homeIds.every(id => typeof id === "string" && /^[A-Za-z0-9._:-]{2,128}$/.test(id))) {
        throw new Error("Invalid owned Home ID list");
      }
      if (active) { setHomes((data as { homeIds: string[] }).homeIds); setHomesError(""); }
    }).catch(error => {
      if (active) { setHomes([]); setHomesError(error instanceof Error ? error.message : "Home IDs unavailable"); }
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [enabled, getToken]);

  useEffect(() => {
    if (!enabled || !selected) { setPi(null); setPiError(""); setPiLoading(false); return; }
    let active = true;
    const poll = async () => {
      if (active) setPiLoading(true);
      try {
        const body = await getJson(`hns/office/${encodeURIComponent(selected)}/pi`, getToken);
        if (!body || typeof body !== "object" || (body as { ok?: unknown }).ok !== true
          || !Object.prototype.hasOwnProperty.call(body, "pi")) throw new Error("Invalid office Pi response");
        const parsed = parseOfficePi((body as { pi: unknown }).pi);
        if (active) { setPi(parsed); setPiError(""); }
      } catch (error) {
        if (active) { setPi(null); setPiError(error instanceof Error ? error.message : "Office Pi status unavailable"); }
      } finally {
        if (active) setPiLoading(false);
      }
    };
    setPi(null); setPiError("");
    void poll();
    const interval = window.setInterval(() => void poll(), 30_000);
    return () => { active = false; window.clearInterval(interval); };
  }, [enabled, getToken, selected]);

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  return (
    <section aria-label="Home network Pi reporting" className="rounded-2xl border border-border/30 bg-card/20 p-5 sm:p-6">
      <h2 className="text-lg font-bold">Home network · signed Pi reporting</h2>
      <p className="mt-1 text-xs text-muted-foreground">
        Choose an owned Home ID to see whether its linked Sovereign Pi has sent a fresh, verified receipt claiming that exact ID.
        This does not confirm its physical position on the router or measure network traffic.
      </p>
      {loading && <p role="status" className="mt-4 text-xs">Loading your Home IDs…</p>}
      {homesError && <p role="alert" className="mt-4 text-xs text-amber-300">{homesError}. Home reporting is unknown.</p>}
      {!loading && !homesError && homes.length === 0 && <p className="mt-4 text-xs text-muted-foreground">No Home Network deployments are owned by this account. Set one up on the Home Network page to enable a home-bound Pi check.</p>}
      {homes.length > 0 && <div className="mt-4">
        <label htmlFor="fleet-home-id" className="mr-2 text-xs font-medium">Home ID</label>
        <select id="fleet-home-id" value={selected} onChange={event => setSelected(event.target.value)}
          className="max-w-full rounded-lg border border-border/40 bg-background px-3 py-2 text-xs">
          <option value="">Select a Home ID</option>
          {homes.map(id => <option value={id} key={id}>{id}</option>)}
        </select>
      </div>}
      {selected && piError && <p role="alert" className="mt-4 text-xs text-amber-300">{piError}. Signed home reporting is unknown.</p>}
      {selected && piLoading && !pi && !piError && <p role="status" className="mt-4 text-xs text-muted-foreground">Checking home-bound signed receipts…</p>}
      {selected && !piError && pi && <div data-testid="fleet-home-pi-status" className="mt-4 rounded-xl border border-cyan-500/25 bg-cyan-500/5 p-4 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <strong className="break-all font-mono">{pi.nodeId}</strong>
          <span className={effectiveOfficeStatus(pi, now) === "reporting" ? "text-emerald-300" : "text-amber-300"}>
            {effectiveOfficeStatus(pi, now) === "reporting" ? "Fresh signed Home ID claim" : effectiveOfficeStatus(pi, now) === "stale" ? "Stale · not currently reporting" : "Unconfirmed · link only"}
          </span>
        </div>
        {pi.lastVerifiedAt && <p className="mt-2">Last verified: {new Date(pi.lastVerifiedAt).toLocaleString()}</p>}
        {pi.receiptHash && <p className="mt-1 break-all font-mono text-muted-foreground">Receipt: {pi.receiptHash}</p>}
        <p className="mt-2 text-muted-foreground">Verified by the API against an active Sovereign signing key and this exact Home ID. No router/AP client measurements are included.</p>
      </div>}
      {selected && !piError && !piLoading && !pi && <p className="mt-4 text-xs text-muted-foreground">No Pi linked to this Home ID.</p>}
      <p className="mt-4 text-xs text-muted-foreground">
        Router/AP clients, Wi-Fi signal, traffic and enforcement: <strong>not measured</strong>. Those require an authorized read-only router/AP integration or a separately qualified sensor.
        {" "}<Link href="/home-network" className="text-cyan-300 underline underline-offset-2">Open Home Network setup</Link>.
      </p>
    </section>
  );
}