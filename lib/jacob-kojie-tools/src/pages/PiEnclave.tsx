/**
 * FAM-PIE — Pi Installer Enclave  GP-#2220–#2229  GP-NP-133
 * FAM-PTP — Pi2 Pen Testing Pi    GP-#1766–#1775
 *
 * Two-tab page:
 *   Pi1 — "The One Pi to Rule Them All" — crossover cable, super-admin Hub installer
 *   Pi2 — Pen Testing + Networking Pi   — LAN-connected, PIE-style ingest provisioner
 *
 * Pi1 retains its existing PIE-style session controls. Pi2 is a read-only
 * evidence surface; physical Pi identity and host execution cannot be created
 * by browser controls.
 */

import { useState, useEffect, useCallback, useRef } from "react";
import {
  Cable, Shield, Terminal, Zap, CheckCircle2, AlertTriangle,
  Download, RefreshCw, Lock, Layers, Activity, ChevronRight,
  Cpu, Network, Key, Bug,
} from "lucide-react";
import { useUser } from "@clerk/react";
import { Link } from "wouter";
import { getApiBase, Badge, Card, SectionTitle, Btn } from "../components/EnclaveShared";
import { Pi2ReadinessPanel } from "../components/Pi2ReadinessPanel";

// ── Pi1 tab data ──────────────────────────────────────────────────────────────

type Pi1StepId =
  | "verify-hub-connectivity" | "configure-networking" | "apply-offline-bundle"
  | "run-db-migrations" | "configure-hub-identity" | "configure-enclave-credentials"
  | "configure-relay" | "apply-security-hardening" | "verify-services" | "full-install";

const PI1_STEPS: Array<{ id: Pi1StepId; label: string; desc: string; icon: React.ReactNode }> = [
  { id: "verify-hub-connectivity",      label: "Verify Hub",            desc: "Confirm Hub API reachable on enclave subnet",       icon: <Network className="w-3.5 h-3.5" /> },
  { id: "configure-networking",          label: "Network Config",        desc: "Apply enclave subnet 10.0.0.0/30",                  icon: <Cable className="w-3.5 h-3.5" /> },
  { id: "apply-offline-bundle",          label: "Apply Bundle",          desc: "Stream and verify offline install bundle",          icon: <Download className="w-3.5 h-3.5" /> },
  { id: "run-db-migrations",             label: "DB Migrations",         desc: "Apply schema migrations to Hub database",           icon: <Layers className="w-3.5 h-3.5" /> },
  { id: "configure-hub-identity",        label: "Hub Identity",          desc: "Set Hub identity, node ID, and signing key",        icon: <Key className="w-3.5 h-3.5" /> },
  { id: "configure-enclave-credentials", label: "Enclave Credentials",   desc: "Rotate and seal enclave session credentials",       icon: <Lock className="w-3.5 h-3.5" /> },
  { id: "configure-relay",               label: "Relay Config",          desc: "Provision Guardian Posse relay credentials",        icon: <Activity className="w-3.5 h-3.5" /> },
  { id: "apply-security-hardening",      label: "Security Hardening",    desc: "Firewall, SSH lockdown, AIDE baseline",             icon: <Shield className="w-3.5 h-3.5" /> },
  { id: "verify-services",               label: "Verify Services",       desc: "Health-check all Hub services",                     icon: <CheckCircle2 className="w-3.5 h-3.5" /> },
];

interface ProgressEvent {
  step: string;
  status: string;
  result?: string;
  ts?: string;
}

// ── Pi1 Panel ─────────────────────────────────────────────────────────────────

const isLocalHubMode = import.meta.env.VITE_GP_AUTH_MODE === "local";

function Pi1ClerkPanel() {
  const { user } = useUser();
  return <Pi1Controls actorId={user?.id} />;
}

function Pi1Panel() {
  if (isLocalHubMode) return <Pi1Controls actorId={undefined} />;
  return <Pi1ClerkPanel />;
}

function Pi1Controls({ actorId }: { actorId?: string }) {
  const [token, setToken] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [announcing, setAnnouncing] = useState(false);
  const [progress, setProgress] = useState<ProgressEvent[]>([]);
  const [stepStates, setStepStates] = useState<Record<string, "idle" | "running" | "done" | "error">>({});
  const [sealing, setSealing] = useState(false);
  const [sealed, setSealed] = useState<Record<string, unknown> | null>(null);
  const [pingResult, setPingResult] = useState<Record<string, unknown> | null>(null);
  const [pinging, setPinging] = useState(false);
  const [hubIp, setHubIp] = useState("10.0.0.2");
  const [hubPort, setHubPort] = useState("8080");
  const esRef = useRef<EventSource | null>(null);
  const logRef = useRef<HTMLDivElement>(null);

  const authHeaders = useCallback((): Record<string, string> => ({
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    "x-admin-key": (import.meta.env.VITE_ADMIN_KEY as string) ?? "",
  }), [token]);

  // SSE
  useEffect(() => {
    if (!sessionId) return;
    const es = new EventSource(`${getApiBase()}/api/pi-enclave/install/progress/${sessionId}?token=${encodeURIComponent(token ?? "")}`);
    esRef.current = es;
    es.addEventListener("pie-progress", (e: MessageEvent) => {
      try {
        const data: ProgressEvent = JSON.parse(e.data);
        setProgress(prev => [...prev.slice(-99), data]);
        if (data.status === "complete") setStepStates(s => ({ ...s, [data.step]: "done" }));
        else if (data.status === "started") setStepStates(s => ({ ...s, [data.step]: "running" }));
        setTimeout(() => logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: "smooth" }), 50);
      } catch { /* ignore */ }
    });
    return () => { es.close(); };
  }, [sessionId, token]);

  const ping = useCallback(async () => {
    setPinging(true);
    try {
      const res = await fetch(`${getApiBase()}/api/pi-enclave/ping`);
      if (res.ok) setPingResult(await res.json());
    } catch { setPingResult({ ok: false, message: "Hub unreachable" }); }
    finally { setPinging(false); }
  }, []);

  const announce = useCallback(async () => {
    setAnnouncing(true);
    try {
      const hardwareId = actorId ?? `pie-${Date.now()}`;
      const ceremonyRes = await fetch(`${getApiBase()}/api/pi-enclave/key-ceremony`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hardwareId }),
      });
      if (!ceremonyRes.ok) {
        const err = await ceremonyRes.json().catch(() => ({})) as { error?: string };
        setProgress(prev => [...prev, { step: "key-ceremony", status: "error", result: err.error ?? `HTTP ${ceremonyRes.status}`, ts: new Date().toISOString() }]);
        return;
      }
      const { nonce, serverChallenge } = await ceremonyRes.json() as { nonce: string; serverChallenge: string };
      const keyMaterial = await crypto.subtle.importKey("raw", new TextEncoder().encode(nonce), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
      const sigBuf = await crypto.subtle.sign("HMAC", keyMaterial, new TextEncoder().encode(serverChallenge));
      const ceremonyResponse = Array.from(new Uint8Array(sigBuf)).map(b => b.toString(16).padStart(2, "0")).join("");
      setProgress(prev => [...prev, { step: "key-ceremony", status: "complete", result: "PIEF-CR ceremony signed", ts: new Date().toISOString() }]);

      const res = await fetch(`${getApiBase()}/api/pi-enclave/announce`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hardwareId, ceremonyResponse, role: "installer" }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({})) as { error?: string };
        setProgress(prev => [...prev, { step: "announce", status: "error", result: err.error ?? `HTTP ${res.status}`, ts: new Date().toISOString() }]);
        return;
      }
      const data = await res.json() as { token: string; sessionId: string };
      setToken(data.token);
      setSessionId(data.sessionId);
      setProgress(prev => [...prev, { step: "announce", status: "complete", result: `Session: ${data.sessionId} — PIEB-CR JWT issued`, ts: new Date().toISOString() }]);
    } finally { setAnnouncing(false); }
  }, [actorId]);

  const runStep = useCallback(async (stepId: Pi1StepId) => {
    if (!token) return;
    setStepStates(s => ({ ...s, [stepId]: "running" }));
    try {
      const res = await fetch(`${getApiBase()}/api/pi-enclave/install/run-step`, {
        method: "POST", headers: authHeaders(),
        body: JSON.stringify({ step: stepId }),
      });
      if (!res.ok) { setStepStates(s => ({ ...s, [stepId]: "error" })); return; }
      const data = await res.json();
      setStepStates(s => ({ ...s, [stepId]: "done" }));
      setProgress(prev => [...prev, { step: stepId, status: "complete", result: data.result, ts: new Date().toISOString() }]);
    } catch { setStepStates(s => ({ ...s, [stepId]: "error" })); }
  }, [token, authHeaders]);

  const runAll = useCallback(async () => {
    for (const step of PI1_STEPS) {
      await runStep(step.id);
      await new Promise(r => setTimeout(r, 300));
    }
  }, [runStep]);

  const sealSession = useCallback(async () => {
    if (!token) return;
    setSealing(true);
    try {
      const res = await fetch(`${getApiBase()}/api/pi-enclave/seal`, {
        method: "POST", headers: authHeaders(), body: JSON.stringify({}),
      });
      if (res.ok) { setSealed(await res.json()); setToken(""); }
    } finally { setSealing(false); }
  }, [token, authHeaders]);

  const isConnected = !!token && !sealed;
  const pingOk = pingResult && (pingResult as { ok?: boolean }).ok;

  return (
    <div className="space-y-6">
      {/* Hero */}
      <Card className="bg-gradient-to-br from-emerald-950/70 to-sky-950/50 border-emerald-500/30">
        <div className="flex items-start gap-4">
          <div className="p-3 bg-emerald-500/10 rounded-xl border border-emerald-500/20">
            <Cable className="w-8 h-8 text-emerald-400" />
          </div>
          <div className="flex-1">
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <h2 className="text-xl font-bold">Pi Installer Enclave — Pi1</h2>
              <Badge color="green">FAM-PIE</Badge>
              <Badge color="sky">GP-#2220–#2229</Badge>
              <Badge color="violet">GP-NP-133</Badge>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              <strong className="text-foreground">"The One Pi to Rule Them All."</strong>{" "}
              Connect Pi1 to the Hub via a <strong>crossover Ethernet cable</strong>.
              The physical wire is the trust anchor — the Hub grants super-admin because only a device
              on the enclave subnet (10.0.0.0/30) can have plugged in that cable.
              No password. Cable in → full install authority.
            </p>
            <div className="flex gap-2 mt-3 flex-wrap">
              <Badge color="green">PIEA-CR Crossover Trust Anchor</Badge>
              <Badge color="green">PIEB-CR Super-Admin JWT</Badge>
              <Badge color="sky">PIEF-CR Key Ceremony</Badge>
              <Badge color="violet">PIEQ-CR Merkle Seal</Badge>
            </div>
          </div>
        </div>
      </Card>

      {/* Network setup */}
      <Card>
        <SectionTitle icon={<Cable className="w-4 h-4" />}>Step 1 — Crossover Cable Setup (PIEA-CR)</SectionTitle>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
          <div className="bg-muted/30 rounded-lg p-3 space-y-1.5">
            <div className="text-xs font-semibold text-emerald-400">Pi1 (Installer Pi)</div>
            <code className="text-xs font-mono text-foreground block">sudo ip addr add 10.0.0.1/30 dev eth0</code>
            <code className="text-xs font-mono text-foreground block">sudo ip link set eth0 up</code>
          </div>
          <div className="bg-muted/30 rounded-lg p-3 space-y-1.5">
            <div className="text-xs font-semibold text-sky-400">Hub (silicon host)</div>
            <code className="text-xs font-mono text-foreground block">sudo ip addr add 10.0.0.2/30 dev eth0</code>
            <code className="text-xs font-mono text-foreground block">sudo ip link set eth0 up</code>
          </div>
        </div>
        <div className="text-[11px] text-muted-foreground bg-amber-950/30 border border-amber-500/20 rounded-lg p-3 mb-4">
          <AlertTriangle className="w-3.5 h-3.5 inline mr-1 text-amber-400" />
          <strong>Crossover cable, not a patch cable.</strong> The /30 subnet gives exactly 2 host addresses — one for Pi1, one for the Hub. No other device can be on this subnet.
        </div>
        <div className="flex items-end gap-3 flex-wrap">
          <div>
            <label className="text-[11px] text-muted-foreground block mb-1">Hub IP (enclave side)</label>
            <input value={hubIp} onChange={e => setHubIp(e.target.value)} className="bg-muted/40 border border-border/50 rounded px-2 py-1 text-xs font-mono w-36" />
          </div>
          <div>
            <label className="text-[11px] text-muted-foreground block mb-1">Hub Port</label>
            <input value={hubPort} onChange={e => setHubPort(e.target.value)} className="bg-muted/40 border border-border/50 rounded px-2 py-1 text-xs font-mono w-20" />
          </div>
          <Btn variant="ghost" size="sm" onClick={ping} loading={pinging}><Network className="w-3 h-3" /> Ping Hub</Btn>
        </div>
        {pingResult && (
          <div className={`mt-3 rounded-lg p-3 text-xs font-mono ${pingOk ? "bg-emerald-950/40 border border-emerald-500/30" : "bg-red-950/40 border border-red-500/30"}`}>
            {pingOk
              ? <span className="text-emerald-400">✓ Enclave subnet confirmed (PIEA-CR) · Source: {(pingResult as {sourceIp?: string}).sourceIp}</span>
              : <span className="text-red-400">✗ {(pingResult as {message?: string}).message}</span>}
          </div>
        )}
      </Card>

      {/* Session */}
      <Card>
        <SectionTitle icon={<Key className="w-4 h-4" />}>Step 2 — Announce &amp; Get Super-Admin JWT (PIEB-CR)</SectionTitle>
        <p className="text-xs text-muted-foreground mb-4 leading-relaxed">
          Hub checks that the request originates from the enclave subnet (PIEG-CR). If the cable is in and IPs are configured,
          it issues a 30-minute super-admin JWT bound to this session.
        </p>
        {!isConnected && !sealed && (
          <Btn onClick={announce} loading={announcing}>
            <Zap className="w-3.5 h-3.5" />{announcing ? "Establishing enclave session…" : "Announce Pi1 → Get Super-Admin Token"}
          </Btn>
        )}
        {isConnected && (
          <div className="space-y-2">
            <div className="flex items-center gap-2"><div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" /><span className="text-xs text-emerald-400 font-medium">Enclave session active</span><Badge color="green">PIEB-CR</Badge></div>
            <div className="bg-muted/30 rounded-lg p-2 font-mono text-[10px] text-muted-foreground break-all">Session: {sessionId}</div>
          </div>
        )}
        {sealed && (
          <div className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-400" /><span className="text-xs text-emerald-400 font-medium">Session sealed — audit chain closed (PIEQ-CR)</span></div>
        )}
      </Card>

      {/* Install wizard */}
      <Card className={isConnected ? "" : "opacity-60 pointer-events-none"}>
        <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
          <SectionTitle icon={<Terminal className="w-4 h-4" />}>Step 3 — Install Wizard (PIEH-CR / PIEI-CR)</SectionTitle>
          {isConnected && (
            <Btn variant="secondary" size="sm" onClick={runAll}><ChevronRight className="w-3 h-3" /> Run All Steps</Btn>
          )}
        </div>
        <div className="space-y-2">
          {PI1_STEPS.map(step => {
            const state = stepStates[step.id] ?? "idle";
            return (
              <div key={step.id} className={`flex items-center gap-3 p-2.5 rounded-lg border transition-colors ${state === "done" ? "border-emerald-500/40 bg-emerald-950/20" : state === "running" ? "border-sky-500/40 bg-sky-950/20 animate-pulse" : state === "error" ? "border-red-500/40 bg-red-950/20" : "border-border/40 bg-muted/20"}`}>
                <span className={`shrink-0 ${state === "done" ? "text-emerald-400" : state === "running" ? "text-sky-400" : "text-muted-foreground"}`}>
                  {state === "done" ? <CheckCircle2 className="w-4 h-4" /> : state === "running" ? <RefreshCw className="w-4 h-4 animate-spin" /> : state === "error" ? <AlertTriangle className="w-4 h-4 text-red-400" /> : step.icon}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-medium">{step.label}</div>
                  <div className="text-[10px] text-muted-foreground truncate">{step.desc}</div>
                </div>
                {isConnected && state === "idle" && <Btn variant="ghost" size="sm" onClick={() => runStep(step.id)}>Run</Btn>}
                {state === "done" && <Badge color="green">Done</Badge>}
                {state === "running" && <Badge color="sky">Running…</Badge>}
                {state === "error" && <Badge color="red">Error</Badge>}
              </div>
            );
          })}
        </div>
      </Card>

      {progress.length > 0 && (
        <Card>
          <SectionTitle icon={<Activity className="w-4 h-4" />}>Install Progress Log</SectionTitle>
          <div ref={logRef} className="h-40 overflow-y-auto font-mono text-[10px] leading-relaxed p-3 space-y-0.5 bg-black/30 rounded-lg">
            {progress.map((ev, i) => (
              <div key={i} className="flex gap-2">
                <span className="text-muted-foreground shrink-0">{ev.ts ? new Date(ev.ts).toLocaleTimeString() : "--:--:--"}</span>
                <span className={ev.status === "complete" ? "text-emerald-400" : ev.status === "started" ? "text-sky-400" : "text-muted-foreground"}>{ev.status}</span>
                <span className="text-foreground/80">{ev.step}</span>
                {ev.result && <span className="text-muted-foreground truncate">— {ev.result}</span>}
              </div>
            ))}
          </div>
        </Card>
      )}

      {isConnected && (
        <Card className="border-violet-500/30 bg-violet-950/20">
          <SectionTitle icon={<Shield className="w-4 h-4" />}>Step 4 — Seal Session (PIEQ-CR)</SectionTitle>
          <p className="text-xs text-muted-foreground mb-4 leading-relaxed">
            Closes the session and generates a <strong>Merkle sovereignty capstone</strong> over all install operations. Once sealed, the super-admin token is revoked.
          </p>
          <Btn variant="primary" onClick={sealSession} loading={sealing} className="bg-violet-600 hover:bg-violet-700">
            <Lock className="w-3.5 h-3.5" />{sealing ? "Sealing…" : "Seal & Close Enclave Session"}
          </Btn>
          {sealed && <pre className="mt-3 text-[10px] font-mono text-violet-300 bg-black/40 rounded p-3 overflow-x-auto whitespace-pre-wrap break-all">{JSON.stringify(sealed, null, 2)}</pre>}
        </Card>
      )}

      {/* Download script */}
      <Card>
        <SectionTitle icon={<Download className="w-4 h-4" />}>Download Installer Script — Run on Pi1</SectionTitle>
        <p className="text-xs text-muted-foreground mb-3 leading-relaxed">
          Handles everything automatically: configures crossover IP, pings Hub, gets JWT, runs all install steps, seals session. Copy to Pi1 via USB or SSH, run as root.
        </p>
        <div className="bg-muted/30 rounded-lg p-3 font-mono text-xs mb-3 space-y-1">
          <div className="text-muted-foreground"># On Pi1:</div>
          <div>curl -sf {getApiBase()}/api/pi-enclave/install-script \</div>
          <div className="pl-4">?hubIp={hubIp}&amp;hubPort={hubPort} \</div>
          <div className="pl-4">-o gp-pie-installer.sh &amp;&amp; sudo bash gp-pie-installer.sh</div>
        </div>
        <Btn variant="secondary" onClick={() => window.open(`${getApiBase()}/api/pi-enclave/install-script?hubIp=${hubIp}&hubPort=${hubPort}`, "_blank")}>
          <Download className="w-3.5 h-3.5" /> Download gp-pie-installer.sh
        </Btn>
      </Card>

      {/* Invention registry */}
      <Card>
        <SectionTitle icon={<Cpu className="w-4 h-4" />}>FAM-PIE Invention Registry — GP-#2220–#2229 · GP-NP-133</SectionTitle>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {[
            { id: "PIEA-CR", label: "Crossover-Cable Trust Anchor",   desc: "Source IP in enclave subnet = physical-wire trust; no pre-shared credential" },
            { id: "PIEB-CR", label: "Enclave Super Admin Bootstrap",   desc: "Short-lived JWT (source:enclave-crossover) — 30-min super-admin role" },
            { id: "PIEC-CR", label: "Enclave Bundle Push",             desc: "Pi streams offline bundle over crossover with hash-verified integrity chain" },
            { id: "PIED-CR", label: "Enclave Link-Drop Guard",         desc: "Heartbeat detects cable unplug; session auto-expires on silence" },
            { id: "PIEE-CR", label: "Enclave Audit CRTA Chain",        desc: "All super-admin ops write to isolated HMAC-chained audit log" },
            { id: "PIEF-CR", label: "Enclave Key Ceremony",            desc: "One-time HMAC challenge/response over the physical wire" },
            { id: "PIEG-CR", label: "Enclave IP-Fenced Role Gate",     desc: "Hub enforces subnet check before any super-admin grant" },
            { id: "PIEH-CR", label: "Enclave Install Wizard",          desc: "Guided step-by-step Hub config with real-time SSE progress stream" },
            { id: "PIEI-CR", label: "Enclave Rollback Guard",          desc: "Pre-step checkpoint snapshot; rollback restores Hub state on failure" },
            { id: "PIEQ-CR", label: "Pi Enclave Sovereignty Seal",     desc: "Merkle root over all enclave ops — single attestable proof of the full install" },
          ].map(inv => (
            <div key={inv.id} className="flex items-start gap-2 p-2.5 rounded-lg border border-border/40 bg-muted/10">
              <Badge color="green">{inv.id}</Badge>
              <div>
                <div className="text-xs font-semibold">{inv.label}</div>
                <div className="text-[10px] text-muted-foreground mt-0.5 leading-relaxed">{inv.desc}</div>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

// ── Main page with tabs ───────────────────────────────────────────────────────

type Tab = "pi1" | "pi2";

export default function PiEnclave({ localHub = false }: { localHub?: boolean; params?: unknown } = {}) {
  const [tab, setTab] = useState<Tab>("pi2");

  return (
    <div className="max-w-5xl mx-auto p-4 md:p-8">
      <Link href="/pi-calculator-bridge" className="mb-5 inline-flex items-center gap-2 rounded-lg border border-amber-500/40 px-4 py-2 text-sm text-amber-500">
        Pi data → calculator bridge <ChevronRight className="h-4 w-4" />
      </Link>
      {/* Tab bar */}
      <div className="flex gap-1 mb-6 bg-muted/30 rounded-xl p-1 w-fit border border-border/50">
        <button
          onClick={() => setTab("pi1")}
          data-testid="tab-pi1"
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${tab === "pi1" ? "bg-card text-foreground shadow-sm border border-border/50" : "text-muted-foreground hover:text-foreground"}`}
        >
          <Cable className="w-4 h-4 text-emerald-400" />
          <span>Pi 1</span>
          <span className="text-[10px] text-muted-foreground hidden sm:inline">— Sovereign Enclave</span>
        </button>
        <button
          onClick={() => setTab("pi2")}
          data-testid="tab-pi2-readiness"
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${tab === "pi2" ? "bg-card text-foreground shadow-sm border border-border/50" : "text-muted-foreground hover:text-foreground"}`}
        >
          <Bug className="w-4 h-4 text-orange-400" />
          <span>Pi 2</span>
          <span className="text-[10px] text-muted-foreground hidden sm:inline">— Operational Readiness</span>
        </button>
      </div>

      {tab === "pi1" ? (localHub ? <Pi1Controls /> : <Pi1Panel />) : localHub ? (
        <section className="space-y-3 rounded-xl border border-border p-5">
          <h1 className="text-xl font-bold">Pi 2 operational readiness</h1>
          <p>This readiness view uses Clerk-owned fleet data. A local Hub identity does not authorize that data; no hosted readiness observations have been loaded.</p>
          <Link href="/pi-telemetry" className="text-cyan-300 underline">Open local Pi telemetry</Link>
        </section>
      ) : <Pi2ReadinessPanel />}
    </div>
  );
}
