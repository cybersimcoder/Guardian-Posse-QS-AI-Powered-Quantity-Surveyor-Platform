import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/authContext";
import { apiHeaders, getApiBase, getStoredToken } from "@/lib/api";
import { Link } from "wouter";

type Interface = { name: string; address: string; netmask: string };
type Neighbor = { ip: string; mac: string; interface: string; hardwareHint: string; identity: "unverified"; reachability: "unknown" };
type Snapshot = { source: "macos_neighbor_cache"; capturedAt: string; interfaces: Interface[]; neighbors: Neighbor[]; registration: "not_performed" };

export function parseLocalDiscovery(value: unknown): Snapshot {
  const data = value as Snapshot | null;
  if (!data || data.source !== "macos_neighbor_cache" || data.registration !== "not_performed" ||
      !Number.isFinite(Date.parse(data.capturedAt)) || !Array.isArray(data.interfaces) || !Array.isArray(data.neighbors) ||
      data.interfaces.some(row => !row || typeof row.name !== "string" || typeof row.address !== "string" || typeof row.netmask !== "string") ||
      data.neighbors.some(row => !row || typeof row.ip !== "string" || typeof row.mac !== "string" ||
        typeof row.interface !== "string" || row.identity !== "unverified" || row.reachability !== "unknown")) {
    throw new Error("Unexpected local discovery response; no device claim can be made.");
  }
  return data;
}

/** Native observations only; no device adoption, key generation or role changes. */
export function LocalLanDiscoveryPanel() {
  const { userId, isSignedIn, apiSessionStatus } = useAuth();
  const ready = isSignedIn && apiSessionStatus === "ready";
  const authKey = JSON.stringify([userId ?? "", ready, getStoredToken()]);
  const keyRef = useRef(authKey); keyRef.current = authKey;
  const [snapshot, setSnapshot] = useState<{ key: string; data: Snapshot } | null>(null);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [interfaceName, setInterfaceName] = useState("");
  const [ip, setIp] = useState("");
  const [port, setPort] = useState(8080);
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<{ key: string; text: string } | null>(null);
  const probeAbort = useRef<AbortController | null>(null);
  useEffect(() => {
    setSnapshot(null); setError(""); setResult(null); setInterfaceName(""); setIp(""); setChecking(false);
    return () => { probeAbort.current?.abort(); };
  }, [authKey]);
  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    let busy = false;
    async function read() {
      if (busy) return;
      busy = true;
      try {
        const response = await fetch(`${getApiBase()}/api/telemetry/lan-discovery`, {
          credentials: "include", cache: "no-store", headers: apiHeaders(), signal: controller.signal,
        });
        if (!response.ok) throw new Error(response.status === 409
          ? "Discovery must run on the installed Mac Hub, not the hosted API."
          : `Local discovery unavailable (HTTP ${response.status}). Check the local session and installed API.`);
        const data = parseLocalDiscovery(await response.json());
        if (controller.signal.aborted || keyRef.current !== authKey) return;
        setSnapshot({ key: authKey, data }); setError("");
      } catch (failure) {
        if (controller.signal.aborted || keyRef.current !== authKey) return;
        setSnapshot(null); setError(failure instanceof Error ? failure.message : "Local discovery failed.");
      } finally { busy = false; }
    }
    void read();
    const timer = window.setInterval(() => void read(), 30_000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [ready, authKey, revision]);
  const data = snapshot?.key === authKey ? snapshot.data : null;
  async function check() {
    if (!ready || !data || !interfaceName || !ip || checking) return;
    const controller = new AbortController(); probeAbort.current = controller;
    setChecking(true); setResult(null);
    try {
      const response = await fetch(`${getApiBase()}/api/telemetry/lan-discovery/probe`, {
        method: "POST", credentials: "include", cache: "no-store",
        headers: apiHeaders({ "Content-Type": "application/json" }), signal: controller.signal,
        body: JSON.stringify({ interface: interfaceName, ip, port }),
      });
      if (!response.ok) throw new Error(response.status === 403 ? "A local Hub admin must approve this one-service check."
        : response.status === 429 ? "Another local service check is in progress. Wait and try again."
        : response.status === 409 ? "Run the service check on the installed local Mac Hub."
        : response.status === 400 ? "Select an address on the selected local subnet and an allowed service port."
        : `Local service check unavailable (HTTP ${response.status}).`);
      const body = await response.json();
      const labels: Record<string, string> = {
        tcp_connected: "TCP connection accepted. Device identity, service health and enrollment remain unverified.",
        connection_refused: "The address responded but refused this service port. This is not proof the device is offline.",
        timeout: "Connection timed out. Check routing, firewall and service; do not infer that the device is off.",
        network_unreachable: "The selected network is unreachable from this Hub.",
        host_unreachable: "The selected host is unreachable from this Hub.",
        connection_error: "The connection could not be checked.",
      };
      if (body.ip !== ip || body.port !== port || body.interface !== interfaceName || !Number.isFinite(Date.parse(body.checkedAt)) ||
          body.identity !== "unverified" || body.registration !== "not_performed" || !labels[body.result]) {
        throw new Error("Invalid service-check response; no reachability claim can be made.");
      }
      if (!controller.signal.aborted && keyRef.current === authKey) {
        setResult({ key: authKey, text: `Check at ${new Date(body.checkedAt).toLocaleString()}: ${labels[body.result]}` });
        setRevision(value => value + 1);
      }
    } catch (failure) {
      if (!controller.signal.aborted && keyRef.current === authKey)
        setResult({ key: authKey, text: failure instanceof Error ? failure.message : "Service check failed." });
    } finally { if (!controller.signal.aborted && keyRef.current === authKey) setChecking(false); }
  }
  return <section aria-label="Local discovery and registration review" className="space-y-3 rounded-xl border border-sky-800 bg-slate-950/50 p-4">
    <h2 className="text-lg font-semibold">Local discovery → registration review</h2>
    <p className="text-sm text-slate-300">Native neighbor observations refresh every 30 seconds. Quiet devices may be missing from the cache.
      An IP, MAC address or vendor hint is not a trusted identity and never automatically creates a fleet record.</p>
    {!ready && <p>Local Hub sign-in is required.</p>}
    {ready && error && <p role="alert" className="text-amber-200">{error}</p>}
    {ready && !data && !error && <p role="status">Reading native neighbor observations…</p>}
    {data && <>
      <p className="text-xs text-slate-400">Source: macOS ARP cache · snapshot {new Date(data.capturedAt).toLocaleString()} · not a live heartbeat</p>
      <button className="rounded border border-slate-600 px-3 py-1" onClick={() => setRevision(value => value + 1)}>Refresh discovery</button>
      {data.neighbors.length === 0 ? <p>No neighbors observed. This does not prove the LAN is empty.</p> :
        <ul className="space-y-2">{data.neighbors.map(neighbor => <li key={`${neighbor.interface}:${neighbor.ip}:${neighbor.mac}`} className="rounded border border-slate-700 p-2 text-sm">
          <span className="font-mono">{neighbor.ip} · {neighbor.mac} · {neighbor.interface}</span>
          <span className="ml-2 text-amber-200">Observed / identity unverified</span>
          {neighbor.hardwareHint === "possible_raspberry_pi" && <p className="text-xs text-slate-400">Possible Raspberry Pi—OUI hint only; Pi1/Pi2 role unknown.</p>}
          <button className="mt-1 underline" onClick={() => { setIp(neighbor.ip); setInterfaceName(neighbor.interface); setResult(null); }}>Select for service check</button>
        </li>)}</ul>}
      <fieldset disabled={checking} className="space-y-2 border-t border-slate-700 pt-3">
        <legend className="text-sm font-semibold">Check one selected address and service (local admin only)</legend>
        <p className="text-xs text-slate-400">One explicit TCP connection, no payload or credentials. No subnet sweep or Pi2 pentest command. Existing network configuration is not changed.</p>
        <label className="block text-sm">Network interface <select aria-label="Network interface" className="ml-2 rounded bg-slate-800 p-2"
          value={interfaceName} onChange={event => { setInterfaceName(event.target.value); setResult(null); }}>
          <option value="">Select the intended LAN</option>
          {data.interfaces.map(row => <option key={`${row.name}:${row.address}`} value={row.name}>{row.name} · {row.address} · mask {row.netmask}</option>)}
        </select></label>
        <label className="block text-sm">Device IPv4 address <input aria-label="Device IPv4 address" className="ml-2 rounded bg-slate-800 p-2"
          value={ip} onChange={event => { setIp(event.target.value); setResult(null); }} placeholder="For example 10.0.0.2" maxLength={15} /></label>
        <label className="block text-sm">Service port <select aria-label="Service port" className="ml-2 rounded bg-slate-800 p-2"
          value={port} onChange={event => { setPort(Number(event.target.value)); setResult(null); }}>
          {[22, 443, 8080, 8090].map(value => <option key={value} value={value}>{value}</option>)}
        </select></label>
        <button disabled={!interfaceName || !ip || checking} onClick={() => void check()} className="rounded border border-sky-600 px-3 py-2 disabled:opacity-50">
          {checking ? "Checking selected service…" : "Check selected service"}
        </button>
      </fieldset>
    </>}
    {result?.key === authKey && <p role="status" className="text-sm text-sky-200">{result.text}</p>}
    <details className="border-t border-slate-700 pt-3">
      <summary className="cursor-pointer font-semibold">Registration handoff—what must happen next</summary>
      <ol className="mt-2 list-inside list-decimal space-y-2 text-sm text-slate-300">
        <li>Identify the installed device and read its existing Node ID/public-key fingerprint on that device. Do not infer identity or role from its address, OUI or service advertisement.</li>
        <li>Keep Sovereign Pi1, pentesting Pi2 and the Edge relay distinct. Do not rerun full installers, overwrite credentials or adopt legacy history to populate this view.</li>
        <li>For an unenrolled device, an authorized operator approves a short-lived ticket for the exact Node ID on this local Hub, then the device proves possession of its key. LAN credential transfer requires trusted HTTPS reachable from that device.</li>
        <li>Already-enrolled devices keep their identities. Diagnose their upstream, owner binding and signed reporting instead of re-enrolling.</li>
        <li>Only an owner-bound accepted signed heartbeat/receipt can populate trusted presence. Check the separate fleet evidence below; a connection test never counts as registration.</li>
      </ol>
      <p className="mt-3 text-xs text-amber-200">If your local Hub still uses HTTP, secure LAN pairing is blocked until trusted TLS is available.
        Discovery still works. The hosted Hub has separate ownership; hosted presence does not register a device locally.</p>
      <Link href="/kojie" className="mt-3 inline-block text-sm text-sky-300 underline">Open local Hub / Edge pairing review</Link>
    </details>
  </section>;
}