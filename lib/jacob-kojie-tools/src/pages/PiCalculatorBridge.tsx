import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@clerk/react";
import { Link, useLocation } from "wouter";
import { Activity, ArrowRight, HardDrive, RefreshCw, ShieldCheck, Thermometer } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { getApiBase } from "@/components/EnclaveShared";
import {
  currentDeviceCapacity, interfaceRate, latestHostPacket, parsePiPackets, preparePiSurveyHandoff, surveyHandoff,
  type PiPacket,
} from "@/lib/piCalculatorBridge";

const formatBytes = (bytes: number) => `${(bytes / 1024 ** 3).toFixed(2)} GiB`;
const formatTime = (value: string) => new Date(value).toLocaleString();

export default function PiCalculatorBridge() {
  const { isLoaded, isSignedIn, userId, getToken } = useAuth();
  const [, navigate] = useLocation();
  // The same implementation is used in legacy Kojie and root-mounted Hub
  // routes. Keep the localStorage handoff on the current origin in both cases.
  const wrsPath = window.location.pathname.startsWith("/kojie-tools/")
    ? "/wrs-calculator" : "/calc/wrs-calculator";
  const [packets, setPackets] = useState<PiPacket[]>([]);
  const [loadedOwner, setLoadedOwner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    setPackets([]);
    setLoadedOwner(null);
    setError(null);
    if (!isLoaded || !isSignedIn || !userId) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const token = await getToken();
        if (!token) throw new Error("A signed-in session is required.");
        const res = await fetch(`${getApiBase()}/api/telemetry/packets?limit=100`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        if (!res.ok) throw new Error(
          res.status === 401 || res.status === 403 ? "Your account cannot read this Pi fleet." : `Pi receipts unavailable (HTTP ${res.status}).`,
        );
        const data = parsePiPackets(await res.json());
        if (active) {
          setPackets(data);
          setLoadedOwner(userId);
          setError(null);
        }
      } catch (reason) {
        if (active) {
          setPackets([]);
          setLoadedOwner(null);
          setError(reason instanceof Error ? reason.message : "Pi receipts unavailable.");
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    const interval = window.setInterval(() => { void load(); }, 30_000);
    return () => { active = false; window.clearInterval(interval); };
  }, [getToken, isLoaded, isSignedIn, userId, refresh]);

  const scoped = loadedOwner === userId && isSignedIn ? packets : [];
  const signed = useMemo(() => scoped.filter(p => p.accepted && p.verified && p.crypto_status === "verified"), [scoped]);
  const latestHost = latestHostPacket(signed);
  const hostStatus = (latestHost?.payload as {hostDiagnosticsStatus?: unknown} | null)?.hostDiagnosticsStatus;
  const device = currentDeviceCapacity(latestHost);
  const rate = useMemo(() => {
    if (!device) return null;
    const latest = signed.find(p => p.id === device.packetId);
    return latest ? signed.filter(p => p.node_id === latest.node_id && p.id < latest.id)
      .map(p => interfaceRate(latest, p)).find(Boolean) ?? null : null;
  }, [device, signed]);
  const survey = useMemo(() => userId ? signed.map(p => surveyHandoff(p, userId)).find(Boolean) ?? null : null, [signed, userId]);

  return <div className="min-h-screen bg-background text-foreground">
    <SiteMeta title="Pi → Calculator Bridge | Kojie Tools" description="Owner-scoped signed Raspberry Pi diagnostics and explicitly typed survey readings for calculator review." />
    <div className="mx-auto max-w-6xl px-5 py-12 sm:py-16">
      <div className="mb-4 text-xs font-semibold uppercase tracking-[0.2em] text-amber-500">Kojie Tools / Pi data</div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold sm:text-4xl">Pi → calculator bridge</h1>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted-foreground">
            Read signed, owner-scoped Pi packets. Device capacity calculations and survey statistics are separate:
            hardware diagnostics are never treated as radiation measurements.
          </p>
        </div>
        <button type="button" onClick={() => setRefresh(n => n + 1)} disabled={!isSignedIn || loading}
          className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm disabled:opacity-50">
          <RefreshCw size={16} /> Refresh receipts
        </button>
      </div>
      <div className="mt-7 rounded-xl border border-border bg-card p-4 text-sm" role="status">
        {!isLoaded ? "Checking account…" : !isSignedIn ? "Sign in to read your Pi fleet. No device or survey status can be inferred."
          : error ? <span className="text-red-500">{error} No calculator inputs were imported.</span>
          : loading && loadedOwner !== userId ? "Loading signed Pi receipts…"
          : <span><ShieldCheck className="mr-2 inline h-4 w-4 text-emerald-500" />
              {scoped.length} recent owner-scoped packets · {signed.length} server-verified signed and accepted
              {loading ? " · Refreshing…" : ""}. Only valid signed packets are eligible below.</span>}
      </div>
      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <section className="rounded-2xl border border-border bg-card p-6" aria-labelledby="device-calculator">
          <div className="mb-3 flex items-center gap-2 text-amber-500"><HardDrive size={21} /><span className="text-xs font-semibold uppercase tracking-widest">Operational lane · active adapter</span></div>
          <h2 id="device-calculator" className="text-xl font-semibold">Device capacity calculator</h2>
          <p className="mt-2 text-sm text-muted-foreground">Used and available RAM and root storage, calculated from the Pi’s byte counters. This is host capacity, not LAN traffic or a site safety decision.</p>
          {device ? <>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg bg-background p-4"><div className="text-xs text-muted-foreground">Memory in use</div><strong className="mt-1 block text-xl">{device.memoryUsedPercent.toFixed(1)}%</strong><small>{formatBytes(device.memoryUsedBytes)} / {formatBytes(device.memoryTotalBytes)}</small></div>
              <div className="rounded-lg bg-background p-4"><div className="text-xs text-muted-foreground">Root storage in use</div><strong className="mt-1 block text-xl">{device.diskUsedPercent.toFixed(1)}%</strong><small>{formatBytes(device.diskUsedBytes)} / {formatBytes(device.diskTotalBytes)}</small></div>
            </div>
            <div className="mt-4 text-sm text-muted-foreground"><Thermometer className="mr-1 inline h-4 w-4" /> Pi thermal sensor: {device.temperatureC === null ? "Not available" : `${device.temperatureC.toFixed(1)} °C`} (observation only; no limit inferred)</div>
            <div className="mt-4 rounded-lg bg-background p-4 text-sm">
              {rate ? <>Host interface <strong>{rate.interfaceName}</strong> over {rate.intervalSeconds.toFixed(0)}s:
                {" "}receive {(rate.receiveBytesPerSecond / 1024).toFixed(1)} KiB/s · transmit {(rate.transmitBytesPerSecond / 1024).toFixed(1)} KiB/s
                <div className="mt-1 text-xs text-muted-foreground">From Pi packets {rate.olderPacketId} → {rate.newerPacketId}. Host interface counter delta only; not LAN throughput, AP clients or a packet-per-second count.</div>
              </> : "Interface rate unavailable: two valid observations from the same Pi boot and interface are required. No network rate is inferred."}
            </div>
            <p className="mt-4 break-words text-xs text-muted-foreground">Node {device.nodeId} · packet {device.packetId} · received {formatTime(device.receivedAt)} · Pi-reported observation {formatTime(device.observedAt)} · receipt SHA-256 {device.receiptHash}</p>
          </> : <p className="mt-5 rounded-lg bg-background p-4 text-sm text-muted-foreground">No signed local-host diagnostics are available in the last 100 packets.
            {typeof hostStatus === "string" && /^[a-z_]{1,40}$/.test(hostStatus) ? ` Latest Pi report status: ${hostStatus.replaceAll("_", " ")}.` : ""}
            {" "}Install the passive add-on and explicitly enable host diagnostics on the enrolled Sovereign Pi; no capacity values are inferred.</p>}
        </section>
        <section className="rounded-2xl border border-border bg-card p-6" aria-labelledby="survey-calculator">
          <div className="mb-3 flex items-center gap-2 text-amber-500"><Activity size={21} /><span className="text-xs font-semibold uppercase tracking-widest">Nuclear lane · typed adapter</span></div>
          <h2 id="survey-calculator" className="text-xl font-semibold">Survey readings → MARSSIM WRS</h2>
          <p className="mt-2 text-sm text-muted-foreground">Requires a signed Pi packet with explicit survey/reference readings in dpm/100cm² for one unit and nuclide, plus Pi-reported instrument and calibration references. CPM and hardware temperatures cannot be converted into survey values without instrument-specific evidence.</p>
          {survey ? <>
            <div className="mt-5 rounded-lg bg-background p-4 text-sm">
              <strong>{survey.surveyUnitId} · {survey.nuclide}</strong>
              <p className="mt-1 text-muted-foreground">{survey.reference.length} reference and {survey.survey.length} survey readings · packet {survey.packetId} · received {formatTime(survey.receivedAt)}</p>
              <p className="mt-2 text-xs text-muted-foreground">Pi-reported instrument: {survey.instrument.manufacturer} {survey.instrument.model}, serial {survey.instrument.serial}. Calibration record {survey.instrument.calibrationRecordId}, valid through {formatTime(survey.instrument.calibrationValidUntil)}. Verify this record independently before using the values.</p>
              <p className="mt-2 break-words text-xs text-muted-foreground">Pi-reported operator-imported JSON SHA-256: {survey.sourceSha256}. The receipt authenticates this claim, not the original file bytes independently or detector origin.</p>
              <p className="mt-2 break-words text-xs text-muted-foreground">Node {survey.nodeId} · receipt SHA-256 {survey.receiptHash}</p>
            </div>
            <button type="button" className="mt-4 inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-black"
              onClick={() => { preparePiSurveyHandoff(survey); navigate(`${wrsPath}?piImport=1`); }}>
              Review in WRS calculator <ArrowRight size={16} />
            </button>
            <p className="mt-3 text-xs text-muted-foreground">Prefill only. You must independently review instrument calibration, background/reference choice, DCGL basis, and the statistical result. A signed packet is not regulatory approval.</p>
          </> : <div className="mt-5 rounded-lg bg-background p-4 text-sm text-muted-foreground">No eligible signed survey-reading packet in the last 100 packets. MARSSIM is the statistical method, not a detector; an operator must import real, documented readings on an enrolled Sovereign Pi. WRS remains available for manual calculations; nothing has been imported.</div>}
          <Link href={wrsPath} className="mt-4 inline-flex items-center gap-2 text-sm text-amber-500">Open manual WRS calculator <ArrowRight size={15} /></Link>
        </section>
      </div>
      <div className="mt-6 rounded-xl border border-border p-5 text-sm text-muted-foreground">
        <strong className="text-foreground">More adapters can use this boundary.</strong> A future Pi instrument adapter must declare a unit, measurement type, source time and provenance before a calculator consumes its data. Receipt verification proves origin and integrity, not measurement quality, calibration, policy enforcement or a physical stop.
      </div>
      <Link href="/pi-enclave" className="mt-6 inline-flex items-center gap-2 text-sm text-amber-500">View Pi installation and readiness <ArrowRight size={15} /></Link>
    </div>
  </div>;
}