import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  getMacHubNetworkStatus, observeMacHubNetwork, createMacHubNetworkDraft,
  type MacHubNetworkStatus, type MacHubNetworkBaseline, type MacHubNetworkDraft,
} from "@workspace/api-client-react";
import { useAuth } from "@/lib/authContext";
import { ReadinessGateSwitch, type ReadinessGateStep } from "@/components/ReadinessGateSwitch";

const MAC_NETWORK_GATES: readonly ReadinessGateStep[] = [
  {
    id: "native-hub-session",
    label: "Native macOS Hub session",
    requirement: "Run on the installed macOS Hub host instead of the hosted cloud origin.",
    evidenceSource: "GET /api/mac-hub/network/status → nativeHost: true",
    fieldKey: "nativeHost",
    unmetValue: false,
    metValue: true,
  },
  {
    id: "admin-local-token",
    label: "Active local admin authentication",
    requirement: "Authenticated local Hub administrator session with verified bearer token.",
    evidenceSource: "Authorization: Bearer <local-session-token> (HTTP 200)",
    fieldKey: "adminSessionVerified",
    unmetValue: false,
    metValue: true,
  },
  {
    id: "baseline-observation",
    label: "Fresh read-only network baseline",
    requirement: "Observe non-management macOS interfaces with zero observation gaps and fresh digest.",
    evidenceSource: "POST /api/mac-hub/network/observe → digest + gaps: []",
    fieldKey: "observedDigest",
    unmetValue: null,
    metValue: "sha256:7f4c9a12b8e3...9d01",
  },
  {
    id: "signed-approval-rollback",
    label: "Signed approval & rollback qualification",
    requirement: "Pair networking authority, sign the draft change, and qualify host rollback.",
    evidenceSource: "POST /api/mac-hub/network/draft → signed: true, rollback.qualified: true",
    fieldKey: "rollbackQualified",
    unmetValue: false,
    metValue: true,
  },
];

const IPV4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;
function isDnsIp(value: string) {
  if (IPV4.test(value)) return true;
  if (!value.includes(":") || !/^[0-9a-f:.]+$/i.test(value)) return false;
  try { return new URL(`http://[${value}]/`).hostname.startsWith("["); } catch { return false; }
}
const box = "rounded border border-slate-700/60 bg-slate-900/50 p-3";

function errMsg(e: unknown): string {
  const s = (e as { status?: number })?.status;
  if (s === 401) return "Verified local session required (HTTP 401).";
  if (s === 403) return "Denied: current identity is not an active admin (HTTP 403).";
  if (s === 409) return "Conflict (HTTP 409): observed state drifted. Observe again before drafting.";
  return "Request failed. No state was changed.";
}

function HostedView() {
  return (
    <section className={box} data-testid="mac-network-hosted">
      <h2 className="text-sm font-semibold">Mac network control</h2>
      <p className="mt-1 text-xs text-amber-200">State: NOT_READY</p>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-slate-400">
        <li>Local-only observation: this hosted view never queries Mac data.</li>
        <li>Router target: unknown. MINT target: unknown.</li>
        <li>Regulatory applicability: UNCONFIGURED.</li>
        <li>Networking authority: NOT_PAIRED.</li>
      </ul>
      <ReadinessGateSwitch
        id="mac-hub-network"
        kind="NOT_READY"
        subject="Mac Hub network control"
        gates={MAC_NETWORK_GATES}
        className="mt-3"
      />
    </section>
  );
}

function NativeView() {
  const { getApiToken, userId, isSignedIn } = useAuth() as {
    getApiToken: () => Promise<string | null>; userId?: string; isSignedIn: boolean;
  };
  const [status, setStatus] = useState<MacHubNetworkStatus | null>(null);
  const [obs, setObs] = useState<MacHubNetworkBaseline | null>(null);
  const [draft, setDraft] = useState<MacHubNetworkDraft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"" | "status" | "observe" | "draft">("");
  const [service, setService] = useState("");
  const [domain, setDomain] = useState<"home" | "mint">("home");
  const [dns, setDns] = useState("");
  const [reason, setReason] = useState("");
  const rev = useRef(0);
  const ctl = useRef<AbortController | null>(null);
  const tokenRef = useRef(getApiToken);
  tokenRef.current = getApiToken;

  const identity = isSignedIn ? userId ?? "" : "";
  useEffect(() => {
    rev.current++; ctl.current?.abort();
    setStatus(null); setObs(null); setDraft(null); setError(null); setBusy("");
    setService(""); setDomain("home"); setDns(""); setReason("");
    if (!identity) return;
    const mine = rev.current;
    const c = new AbortController(); ctl.current = c;
    setBusy("status");
    (async () => {
      try {
        const t = await tokenRef.current();
        if (!t) throw Object.assign(new Error("Local session unavailable"), { status: 401 });
        const r = await getMacHubNetworkStatus({
          signal: c.signal, credentials: "omit", headers: { Authorization: `Bearer ${t}` },
        });
        if (mine === rev.current) setStatus(r);
      } catch (e) { if (mine === rev.current && !c.signal.aborted) setError(errMsg(e)); }
      finally { if (mine === rev.current) setBusy(""); }
    })();
    return () => { rev.current++; c.abort(); };
  }, [identity]);

  const opts = useCallback(async (signal: AbortSignal) => {
    const t = await tokenRef.current();
    if (!t) throw Object.assign(new Error("Local session unavailable"), { status: 401 });
    return { signal, credentials: "omit" as const, headers: { Authorization: `Bearer ${t}` } };
  }, []);

  const observe = async () => {
    const mine = ++rev.current; ctl.current?.abort();
    const c = new AbortController(); ctl.current = c;
    setBusy("observe"); setError(null); setDraft(null); setService("");
    try {
      const r = await observeMacHubNetwork({}, await opts(c.signal));
      if (mine === rev.current) setObs(r);
    } catch (e) { if (mine === rev.current && !c.signal.aborted) { setObs(null); setError(errMsg(e)); } }
    finally { if (mine === rev.current) setBusy(""); }
  };

  const eligible = useMemo(() => (!obs || obs.gaps.length ? [] :
    obs.services.filter(s => !s.management && !s.disabled && s.dnsState !== "unknown" &&
      !obs.managementInterfaces.includes(s.interface))), [obs]);
  const servers = dns.split(/[\s,]+/).filter(Boolean);
  const valid = !!obs && !!service && eligible.some(s => s.name === service) &&
    servers.length > 0 && servers.length <= 4 && servers.every(isDnsIp) &&
    reason.trim().length >= 10 && reason.trim().length <= 1000;

  const makeDraft = async () => {
    if (!obs || !valid) return;
    const mine = ++rev.current; ctl.current?.abort();
    const c = new AbortController(); ctl.current = c;
    setBusy("draft"); setError(null);
    try {
      const r = await createMacHubNetworkDraft(
        { service, domain, dnsServers: servers, observedDigest: obs.digest, reason: reason.trim() },
        await opts(c.signal));
      if (mine === rev.current) setDraft(r);
    } catch (e) { if (mine === rev.current && !c.signal.aborted) { setDraft(null); setError(errMsg(e)); } }
    finally { if (mine === rev.current) setBusy(""); }
  };

  const download = () => {
    if (!draft) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(draft, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url; a.download = "mac-hub-network-draft-UNSIGNED.json"; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className={`${box} space-y-3`} data-testid="mac-network-native">
      <h2 className="text-sm font-semibold">Mac network control</h2>
      <p className="text-xs text-slate-400">
        Admins is an access scope, not regulatory applicability. This is a read-only observation and unsigned draft slice;
        it is not a completed cloud pairing or enforcement installation.
      </p>
      {error && <p role="alert" className="rounded border border-red-800/60 bg-red-950/30 p-2 text-xs text-red-200">{error}</p>}
      {busy === "status" && <p className="text-xs text-slate-500">Reading status…</p>}
      {status && (
        <div className="space-y-2 text-xs" data-testid="mac-network-status">
          <p>State: <b>{status.state}</b> · Execution enabled: {String(status.executionEnabled)} · Cloud authority: {status.cloudAuthority} · Regulatory applicability: {status.regulatoryApplicability}</p>
          <p className="text-slate-400">Expected platform: {status.expectedPlatform}. Declared agent roles (not verified running health): {status.agents.map(a => `${a.id} (${a.role})`).join(", ") || "none"}.</p>
          <ul className="space-y-1">
            {status.capabilities.map(c => (
              <li key={c.id} className="text-slate-300">{c.id} [{c.domain}]: {c.available ? "available" : "unavailable"} - {c.reason}</li>
            ))}
          </ul>
          {status.blockers.length > 0 && <ul className="list-disc pl-5 text-amber-200">{status.blockers.map(b => <li key={b}>{b}</li>)}</ul>}
        </div>
      )}
      <button type="button" onClick={observe} disabled={!identity || !status?.nativeHost || busy !== ""}
        className="rounded border border-cyan-700 px-3 py-1 text-xs text-cyan-100 disabled:opacity-50">
        {busy === "observe" ? "Observing…" : "Run read-only observation"}
      </button>
      {obs && (
        <div className="space-y-2 text-xs" data-testid="mac-network-observation">
          <p className="text-slate-400">Observed {String(obs.observedAt)} · macOS {obs.macOSVersion} · digest {obs.digest} · management interfaces: {obs.managementInterfaces.join(", ") || "none"}</p>
          {obs.gaps.length > 0 && <ul className="list-disc pl-5 text-amber-200">{obs.gaps.map(g => <li key={g}>Gap: {g}</li>)}</ul>}
          <ul className="space-y-1">
            {obs.services.map(s => (
              <li key={s.name} className="text-slate-300">
                {s.name} ({s.interface}) · {s.disabled ? "disabled" : "enabled"} · DNS {s.dnsState}: {s.dnsServers.join(", ") || "none"}
                {(s.management || obs.managementInterfaces.includes(s.interface)) && <b className="text-amber-300"> · current management path, protected</b>}
              </li>
            ))}
          </ul>
          <div className="grid gap-2 md:grid-cols-2">
            <label className="block">Service
              <select aria-label="Service" value={service} onChange={e => setService(e.target.value)} className="mt-1 w-full rounded bg-slate-800 p-1">
                <option value="">Select eligible service</option>
                {eligible.map(s => <option key={s.name} value={s.name}>{s.name}</option>)}
              </select>
            </label>
            <label className="block">Domain label (operator label, not proven device identity)
              <select aria-label="Domain" value={domain} onChange={e => setDomain(e.target.value as "home" | "mint")} className="mt-1 w-full rounded bg-slate-800 p-1">
                <option value="home">home</option><option value="mint">mint</option>
              </select>
            </label>
            <label className="block">Desired DNS IPs
              <input aria-label="DNS servers" value={dns} onChange={e => setDns(e.target.value)} placeholder="IPv4 or IPv6 DNS addresses" className="mt-1 w-full rounded bg-slate-800 p-1" />
            </label>
            <label className="block">Reason
              <input aria-label="Reason" maxLength={1000} value={reason} onChange={e => setReason(e.target.value)} className="mt-1 w-full rounded bg-slate-800 p-1" />
            </label>
          </div>
          {eligible.length === 0 && <p className="text-amber-200">No eligible service: need a nonmanagement enabled service with known DNS and no observation gaps.</p>}
          <button type="button" onClick={makeDraft} disabled={!valid || busy !== ""}
            className="rounded border border-slate-500 px-3 py-1 disabled:opacity-50">
            {busy === "draft" ? "Creating…" : "Create unsigned draft"}
          </button>
        </div>
      )}
      {draft && (
        <div className="space-y-2 text-xs" data-testid="mac-network-draft">
          <p>{draft.state} · signed: {String(draft.signed)} · approval: {draft.approval === null ? "none" : "present"} · execution enabled: {String(draft.executionEnabled)} · rollback qualified: {String(draft.rollback?.qualified)}</p>
          {draft.blockers?.length > 0 && <ul className="list-disc pl-5 text-amber-200">{draft.blockers.map(b => <li key={b}>{b}</li>)}</ul>}
          <pre className="max-h-64 overflow-auto rounded bg-slate-950 p-2">{JSON.stringify(draft, null, 2)}</pre>
          <button type="button" onClick={download} className="rounded border border-slate-500 px-3 py-1">Download unsigned draft JSON</button>
        </div>
      )}
    </section>
  );
}

export function MacHubNetworkControl({ localAccount }: { localAccount: boolean }) {
  return localAccount ? <NativeView /> : <HostedView />;
}
