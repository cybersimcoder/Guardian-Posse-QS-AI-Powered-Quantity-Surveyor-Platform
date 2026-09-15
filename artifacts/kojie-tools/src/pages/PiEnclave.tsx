/**
 * FAM-PIE — Pi Installer Enclave  GP-#2220–#2229  GP-NP-133
 * FAM-PTP — Pi2 Pen Testing Pi    GP-#1766–#1775
 *
 * Two-tab page:
 *   Pi1 — "The One Pi to Rule Them All" — crossover cable, super-admin Hub installer
 *   Pi2 — Pen Testing + Networking Pi   — LAN-connected, PIE-style ingest provisioner
 *
 * Both tabs share the same PIE-style session protocol:
 *   key-ceremony → announce → SSE progress → steps → seal (Merkle)
 */

import { useState, useEffect, useCallback, useRef } from "react";
import {
  Cable, Shield, Terminal, Zap, CheckCircle2, AlertTriangle,
  Download, RefreshCw, Lock, Layers, Activity, ChevronRight,
  Cpu, Network, Key, Wifi, Bug,
} from "lucide-react";
import { useAuth, useUser } from "@clerk/react";

// ── Shared helpers ────────────────────────────────────────────────────────────

function getApiBase(): string {
  const base = import.meta.env.BASE_URL ?? "/kojie-tools/";
  const origin = window.location.origin;
  const stripped = base.endsWith("/") ? base.slice(0, -1) : base;
  const apiPath = stripped.replace(/\/[^/]+$/, "");
  return `${origin}${apiPath}`;
}

function Badge({ children, color = "primary" }: { children: React.ReactNode; color?: string }) {
  const colors: Record<string, string> = {
    primary: "bg-primary/15 text-primary border border-primary/30",
    green:   "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30",
    amber:   "bg-amber-500/15 text-amber-400 border border-amber-500/30",
    red:     "bg-red-500/15 text-red-400 border border-red-500/30",
    sky:     "bg-sky-500/15 text-sky-400 border border-sky-500/30",
    violet:  "bg-violet-500/15 text-violet-400 border border-violet-500/30",
    orange:  "bg-orange-500/15 text-orange-400 border border-orange-500/30",
  };
  return (
    <span className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-medium ${colors[color] ?? colors.primary}`}>
      {children}
    </span>
  );
}

function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`rounded-xl border border-border/50 bg-card p-4 ${className}`}>{children}</div>;
}

function SectionTitle({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 mb-3">
      <span className="text-muted-foreground">{icon}</span>
      <h3 className="text-sm font-semibold tracking-tight">{children}</h3>
    </div>
  );
}

function Btn({
  children, onClick, variant = "primary", disabled = false, loading = false, size = "md", className = "",
}: {
  children: React.ReactNode;
  onClick?: () => void;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  disabled?: boolean;
  loading?: boolean;
  size?: "sm" | "md";
  className?: string;
}) {
  const v = {
    primary:   "bg-primary text-primary-foreground hover:bg-primary/90",
    secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80",
    ghost:     "bg-transparent text-muted-foreground hover:bg-muted/50",
    danger:    "bg-red-600 text-white hover:bg-red-700",
  }[variant];
  const s = size === "sm" ? "px-2.5 py-1 text-xs gap-1" : "px-3 py-1.5 text-sm gap-1.5";
  return (
    <button
      onClick={onClick}
      disabled={disabled || loading}
      className={`inline-flex items-center rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${v} ${s} ${className}`}
    >
      {loading && <RefreshCw className="w-3 h-3 animate-spin" />}
      {children}
    </button>
  );
}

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

// ── Pi2 tab data ──────────────────────────────────────────────────────────────

const PI2_STEPS = [
  { id: "connectivity",   label: "Connectivity Check",          desc: "Verify Pi2 can reach Hub API",            icon: <Network className="w-3.5 h-3.5" /> },
  { id: "hardware-gate",  label: "Hardware Gate (≥4 GB RAM)",   desc: "Confirm Raspberry Pi 4/5 + ≥4 GB RAM",    icon: <Cpu className="w-3.5 h-3.5" /> },
  { id: "bundle-pull",    label: "Pull Pi2 Bundle from Hub",    desc: "Stream pentest-bundle.tar.gz from Hub",   icon: <Download className="w-3.5 h-3.5" /> },
  { id: "bundle-verify",  label: "Verify SHA-256 Integrity",    desc: "Reject bundle if hash doesn't match",     icon: <Shield className="w-3.5 h-3.5" /> },
  { id: "pentest-tools",  label: "Install Pen Test Tools",      desc: "nmap, masscan, tshark, kismet, hashcat…", icon: <Bug className="w-3.5 h-3.5" /> },
  { id: "hak5-udev",      label: "HAK5 udev Rules",             desc: "WiFi Pineapple, Bash Bunny, Shark Jack…", icon: <Wifi className="w-3.5 h-3.5" /> },
  { id: "pcap-watcher",   label: "PCAP Watcher Service",        desc: "Auto RPCA-CR receipt on every .pcap",     icon: <Activity className="w-3.5 h-3.5" /> },
  { id: "c2-nginx",       label: "Offline C2 nginx (8090)",     desc: "Local C2 dashboard + API proxy",          icon: <Layers className="w-3.5 h-3.5" /> },
  { id: "api-config",     label: "GP API — PENTEST_PI_MODE=1",  desc: "Configure GP API for pen testing",         icon: <Terminal className="w-3.5 h-3.5" /> },
  { id: "ptpi-receipt",   label: "Emit PTPI-CR Install Receipt",desc: "Signed install provenance receipt",        icon: <CheckCircle2 className="w-3.5 h-3.5" /> },
  { id: "service-verify", label: "Service Verification",        desc: "Health-check all Pi2 services",            icon: <Zap className="w-3.5 h-3.5" /> },
];

interface ProgressEvent {
  step: string;
  status: string;
  result?: string;
  ts?: string;
}

// ── Pi1 Panel ─────────────────────────────────────────────────────────────────

function Pi1Panel() {
  const { user } = useUser();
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
      const hardwareId = user?.id ?? `pie-${Date.now()}`;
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
  }, [user]);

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

// ── Pi2 Panel ─────────────────────────────────────────────────────────────────

function Pi2Panel() {
  const { getToken, isLoaded: authLoaded, isSignedIn } = useAuth();
  const [apiJwt, setApiJwt] = useState("");
  const [token, setToken]       = useState("");
  const [sessionId, setSessionId] = useState("");
  const [nonce, setNonce]       = useState("");
  const [connecting, setConnecting] = useState(false);
  const [progress, setProgress] = useState<ProgressEvent[]>([]);
  const [stepStates, setStepStates] = useState<Record<string, "idle" | "running" | "done" | "error">>({});
  const [sealing, setSealing]   = useState(false);
  const [sealed, setSealed]     = useState<Record<string, unknown> | null>(null);
  const [hubIp, setHubIp]       = useState("192.168.1.1");
  const [hubPort, setHubPort]   = useState("8080");
  const [piTier, setPiTier]     = useState("enterprise");
  const [withMsf, setWithMsf]   = useState(false);
  const [status, setStatus]     = useState<Record<string, unknown> | null>(null);
  const [installerUrl, setInstallerUrl] = useState("");
  const esRef = useRef<EventSource | null>(null);
  const logRef = useRef<HTMLDivElement>(null);

  const sessionHeaders = useCallback((): Record<string, string> => ({
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  }), [token]);

  const ensureApiJwt = useCallback(async (): Promise<string> => {
    if (apiJwt) return apiJwt;
    const clerkToken = await getToken();
    if (!clerkToken) throw new Error("Sign in with the super-admin account to continue.");
    const response = await fetch(`${getApiBase()}/api/auth/clerk-exchange`, {
      method: "POST",
      headers: { Authorization: `Bearer ${clerkToken}` },
    });
    const data = await response.json().catch(() => ({})) as { token?: string; error?: string };
    if (!response.ok || !data.token) throw new Error(data.error ?? "Could not verify the signed-in session.");
    setApiJwt(data.token);
    return data.token;
  }, [apiJwt, getToken]);

  const addLog = (step: string, status: string, result?: string) =>
    setProgress(prev => [...prev.slice(-99), { step, status, result, ts: new Date().toISOString() }]);

  // Poll status
  useEffect(() => {
    const poll = async () => {
      try {
        if (!authLoaded || !isSignedIn) return;
        const operatorToken = await ensureApiJwt();
        const res = await fetch(`${getApiBase()}/api/pi2-enclave/status`, {
          headers: { Authorization: `Bearer ${operatorToken}` },
        });
        if (res.ok) setStatus(await res.json());
      } catch { /* offline */ }
    };
    poll();
    const t = setInterval(poll, 20_000);
    return () => clearInterval(t);
  }, [authLoaded, isSignedIn, ensureApiJwt]);

  // SSE
  useEffect(() => {
    if (!sessionId || !token) return;
    const es = new EventSource(`${getApiBase()}/api/pi2-enclave/progress/${sessionId}?token=${encodeURIComponent(token)}`);
    esRef.current = es;
    const handler = (e: MessageEvent) => {
      try {
        const d = JSON.parse(e.data);
        addLog(d.stepId ?? d.event ?? "event", d.status ?? "info", JSON.stringify(d));
        setTimeout(() => logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: "smooth" }), 50);
      } catch { /* ignore */ }
    };
    es.addEventListener("step-started", handler);
    es.addEventListener("step-completed", handler);
    es.addEventListener("bundle-declared", handler);
    es.addEventListener("sealed", handler);
    return () => { es.close(); };
  }, [sessionId, token]);

  // Key ceremony + announce
  const connect = useCallback(async () => {
    setConnecting(true);
    try {
      addLog("key-ceremony", "started", `Contacting Hub at ${hubIp}:${hubPort}`);
      const operatorToken = await ensureApiJwt();
      const hostname = `pi2-${Date.now()}`;
      const piSerial = "browser-initiated";

      const cer = await fetch(`${getApiBase()}/api/pi2-enclave/key-ceremony`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${operatorToken}` },
        body: JSON.stringify({ hostname, piSerial }),
      });
      if (!cer.ok) {
        const err = await cer.json().catch(() => ({})) as { error?: string };
        addLog("key-ceremony", "error", err.error ?? `HTTP ${cer.status}`);
        return;
      }
      const { nonce: n, challenge } = await cer.json() as { nonce: string; challenge: string };
      setNonce(n);
      addLog("key-ceremony", "complete", `PT2K-CR — nonce ${n.slice(0, 16)}…`);

      // Compute HMAC response using Web Crypto
      const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(challenge), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
      const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${n}:${hostname}:${piSerial}`));
      const hmacResponse = Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, "0")).join("");

      addLog("announce", "started", "Submitting HMAC response to Hub");
      const ann = await fetch(`${getApiBase()}/api/pi2-enclave/announce`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nonce: n, hmacResponse, hostname, piSerial, piTier }),
      });
      if (!ann.ok) {
        const err = await ann.json().catch(() => ({})) as { error?: string };
        addLog("announce", "error", err.error ?? `HTTP ${ann.status}`);
        return;
      }
      const { token: t, sessionId: sid } = await ann.json() as { token: string; sessionId: string };
      setToken(t);
      setSessionId(sid);
      addLog("announce", "complete", `PT2A-CR — session ${sid}`);
    } catch (error) {
      addLog("operator-auth", "error", error instanceof Error ? error.message : "Unable to verify operator");
    } finally { setConnecting(false); }
  }, [hubIp, hubPort, piTier, ensureApiJwt]);

  const runStep = useCallback(async (stepId: string) => {
    if (!token) return;
    setStepStates(s => ({ ...s, [stepId]: "running" }));
    addLog(stepId, "started");
    try {
      const res = await fetch(`${getApiBase()}/api/pi2-enclave/run-step`, {
        method: "POST", headers: sessionHeaders(),
        body: JSON.stringify({ sessionId, stepId }),
      });
      if (!res.ok) { setStepStates(s => ({ ...s, [stepId]: "error" })); addLog(stepId, "error"); return; }
      const data = await res.json();
      setStepStates(s => ({ ...s, [stepId]: "done" }));
      addLog(stepId, "complete", data.label);
    } catch { setStepStates(s => ({ ...s, [stepId]: "error" })); addLog(stepId, "error"); }
  }, [token, sessionId, sessionHeaders]);

  const runAll = useCallback(async () => {
    for (const step of PI2_STEPS) {
      await runStep(step.id);
      await new Promise(r => setTimeout(r, 400));
    }
  }, [runStep]);

  const sealSession = useCallback(async () => {
    if (!token) return;
    setSealing(true);
    try {
      const res = await fetch(`${getApiBase()}/api/pi2-enclave/seal`, {
        method: "POST", headers: sessionHeaders(),
        body: JSON.stringify({ sessionId }),
      });
      if (res.ok) { setSealed(await res.json()); setToken(""); }
    } finally { setSealing(false); }
  }, [token, sessionId, sessionHeaders]);

  const issueInstaller = useCallback(async () => {
    try {
      const operatorToken = await ensureApiJwt();
      const response = await fetch(`${getApiBase()}/api/kojie/pi/script/signed-url?target=pentest-pi`, {
        headers: { Authorization: `Bearer ${operatorToken}` },
      });
      const data = await response.json().catch(() => ({})) as { scriptUrl?: string; error?: string };
      if (!response.ok || !data.scriptUrl) throw new Error(data.error ?? "Installer issuance failed.");
      setInstallerUrl(data.scriptUrl);
      window.open(data.scriptUrl, "_blank", "noopener,noreferrer");
      addLog("installer", "complete", "Separate Pen Testing Pi signed installer issued");
    } catch (error) {
      addLog("installer", "error", error instanceof Error ? error.message : "Installer issuance failed");
    }
  }, [ensureApiJwt]);

  const isConnected = !!token && !sealed;
  const activeSessions = (status as { activeSessions?: number })?.activeSessions ?? 0;

  return (
    <div className="space-y-6">
      {/* Hero */}
      <Card className="bg-gradient-to-br from-orange-950/70 to-red-950/50 border-orange-500/30">
        <div className="flex items-start gap-4">
          <div className="p-3 bg-orange-500/10 rounded-xl border border-orange-500/20">
            <Bug className="w-8 h-8 text-orange-400" />
          </div>
          <div className="flex-1">
            <div className="flex items-center gap-2 flex-wrap mb-1">
               <h2 className="text-xl font-bold">Pi 2 — Pen Testing Pi</h2>
              <Badge color="orange">FAM-PTP</Badge>
              <Badge color="amber">GP-#1766–#1775</Badge>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Pi2 uses the <strong>PIE-style ingest pattern</strong> — when Pi2 connects to the network,
              it performs a key ceremony with the Hub, receives a source-IP-bound JWT, and ingests everything
              it needs to build: pen test tools, HAK5 udev rules, PCAP watcher, offline C2, and GP API config.
               This is the separate Pen Testing Pi target. Sovereign Pi remains Pi 1. Use the
               <strong className="text-orange-300"> signed installer</strong> below on the Pen Testing Pi over SSH or from a USB drive.
            </p>
            <div className="flex gap-2 mt-3 flex-wrap">
              <Badge color="orange">PTPI-CR Install Receipt</Badge>
              <Badge color="amber">HKAT-CR HAK5 Attach</Badge>
              <Badge color="amber">RPCA-CR PCAP Auto-Receipt</Badge>
              <Badge color="orange">PT2Q-CR Merkle Seal</Badge>
            </div>
          </div>
        </div>
      </Card>

      {/* Status strip */}
      <Card className="py-3">
        <div className="flex items-center gap-4 flex-wrap">
          <Badge color={isSignedIn ? "green" : "red"}>
            {authLoaded ? (isSignedIn ? "Super-admin session available" : "Not signed in") : "Checking operator session…"}
          </Badge>
          <div className="flex items-center gap-2">
            <div className={`w-2 h-2 rounded-full ${activeSessions > 0 ? "bg-orange-400 animate-pulse" : "bg-muted-foreground"}`} />
            <span className="text-xs text-muted-foreground">{activeSessions} active Pi2 session{activeSessions !== 1 ? "s" : ""}</span>
          </div>
          {isConnected && <Badge color="orange">Session active — {sessionId.slice(0, 12)}…</Badge>}
          {sealed && <Badge color="green">Sealed — PT2Q-CR</Badge>}
        </div>
      </Card>

      {/* Network config */}
      <Card>
        <SectionTitle icon={<Wifi className="w-4 h-4" />}>Step 1 — Network &amp; Tier Config</SectionTitle>
        <div className="text-[11px] text-muted-foreground bg-sky-950/30 border border-sky-500/20 rounded-lg p-3 mb-4">
          <Network className="w-3.5 h-3.5 inline mr-1 text-sky-400" />
          <strong>Pi2 connects over the LAN</strong>, not a crossover cable. Trust is via key ceremony + source-IP-bound JWT.
          Pi2 can be on Wi-Fi or Ethernet — it just needs to reach the Hub port.
        </div>
        <div className="flex items-end gap-3 flex-wrap">
          <div>
            <label className="text-[11px] text-muted-foreground block mb-1">Hub IP (LAN)</label>
            <input value={hubIp} onChange={e => setHubIp(e.target.value)} className="bg-muted/40 border border-border/50 rounded px-2 py-1 text-xs font-mono w-36" />
          </div>
          <div>
            <label className="text-[11px] text-muted-foreground block mb-1">Hub Port</label>
            <input value={hubPort} onChange={e => setHubPort(e.target.value)} className="bg-muted/40 border border-border/50 rounded px-2 py-1 text-xs font-mono w-20" />
          </div>
          <div>
            <label className="text-[11px] text-muted-foreground block mb-1">Pi Tier</label>
            <select value={piTier} onChange={e => setPiTier(e.target.value)} className="bg-muted/40 border border-border/50 rounded px-2 py-1 text-xs w-32">
              <option value="home">Home</option>
              <option value="enterprise">Enterprise</option>
              <option value="ot">OT</option>
              <option value="nuclear">Nuclear</option>
            </select>
          </div>
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
            <input type="checkbox" checked={withMsf} onChange={e => setWithMsf(e.target.checked)} className="rounded" />
            Include Metasploit
          </label>
        </div>
      </Card>

      {/* Session */}
      <Card>
        <SectionTitle icon={<Key className="w-4 h-4" />}>Step 2 — Key Ceremony &amp; Session Announce (PT2K-CR)</SectionTitle>
        <p className="text-xs text-muted-foreground mb-4 leading-relaxed">
          Hub issues a one-time nonce + HMAC challenge (10-minute window). Pi2 computes the HMAC response using
          its hostname + serial, then announces. Hub binds the JWT to Pi2's source IP — tokens cannot be reused from other IPs.
        </p>
        {!isConnected && !sealed && (
          <Btn onClick={connect} loading={connecting}>
            <Zap className="w-3.5 h-3.5" />{connecting ? "Performing key ceremony…" : "Connect Pi2 — Key Ceremony + JWT"}
          </Btn>
        )}
        {isConnected && (
          <div className="flex items-center gap-2"><div className="w-2 h-2 rounded-full bg-orange-400 animate-pulse" /><span className="text-xs text-orange-400 font-medium">Pi2 session active</span><Badge color="orange">PT2A-CR</Badge></div>
        )}
        {sealed && <div className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-400" /><span className="text-xs text-emerald-400">Session sealed — PT2Q-CR</span></div>}
      </Card>

      {/* Install wizard */}
      <Card className={isConnected ? "" : "opacity-60 pointer-events-none"}>
        <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
          <SectionTitle icon={<Terminal className="w-4 h-4" />}>Step 3 — Pi2 Install Wizard (11 Steps)</SectionTitle>
          {isConnected && <Btn variant="secondary" size="sm" onClick={runAll}><ChevronRight className="w-3 h-3" /> Run All 11 Steps</Btn>}
        </div>
        <div className="text-[11px] text-muted-foreground bg-muted/20 rounded-lg p-3 mb-3">
          Each step checkpoints before execution. Hub issues a PT2S-CR receipt per step. Running from this UI triggers the
          Hub-side audit chain — the actual apt/udev/nginx work runs on Pi2 via the installer script.
        </div>
        <div className="space-y-2">
          {PI2_STEPS.map(step => {
            const state = stepStates[step.id] ?? "idle";
            return (
              <div key={step.id} className={`flex items-center gap-3 p-2.5 rounded-lg border transition-colors ${state === "done" ? "border-orange-500/40 bg-orange-950/20" : state === "running" ? "border-amber-500/40 bg-amber-950/20 animate-pulse" : state === "error" ? "border-red-500/40 bg-red-950/20" : "border-border/40 bg-muted/20"}`}>
                <span className={`shrink-0 ${state === "done" ? "text-orange-400" : state === "running" ? "text-amber-400" : "text-muted-foreground"}`}>
                  {state === "done" ? <CheckCircle2 className="w-4 h-4" /> : state === "running" ? <RefreshCw className="w-4 h-4 animate-spin" /> : state === "error" ? <AlertTriangle className="w-4 h-4 text-red-400" /> : step.icon}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-medium">{step.label}</div>
                  <div className="text-[10px] text-muted-foreground truncate">{step.desc}</div>
                </div>
                {isConnected && state === "idle" && <Btn variant="ghost" size="sm" onClick={() => runStep(step.id)}>Run</Btn>}
                {state === "done" && <Badge color="orange">Done</Badge>}
                {state === "running" && <Badge color="amber">Running…</Badge>}
                {state === "error" && <Badge color="red">Error</Badge>}
              </div>
            );
          })}
        </div>
      </Card>

      {/* Progress log */}
      {progress.length > 0 && (
        <Card>
          <SectionTitle icon={<Activity className="w-4 h-4" />}>Pi2 Progress Log</SectionTitle>
          <div ref={logRef} className="h-40 overflow-y-auto font-mono text-[10px] leading-relaxed p-3 space-y-0.5 bg-black/30 rounded-lg">
            {progress.map((ev, i) => (
              <div key={i} className="flex gap-2">
                <span className="text-muted-foreground shrink-0">{ev.ts ? new Date(ev.ts).toLocaleTimeString() : "--:--:--"}</span>
                <span className={ev.status === "complete" ? "text-orange-400" : ev.status === "error" ? "text-red-400" : "text-sky-400"}>{ev.status}</span>
                <span className="text-foreground/80">{ev.step}</span>
                {ev.result && <span className="text-muted-foreground truncate">— {ev.result}</span>}
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Seal */}
      {isConnected && (
        <Card className="border-violet-500/30 bg-violet-950/20">
          <SectionTitle icon={<Shield className="w-4 h-4" />}>Step 4 — Seal Session (PT2Q-CR)</SectionTitle>
          <p className="text-xs text-muted-foreground mb-4 leading-relaxed">
            Folds all audit events into a SHA-256 Merkle root — the single attestable proof that every step ran and was recorded. Token revoked on seal.
          </p>
          <Btn variant="primary" onClick={sealSession} loading={sealing} className="bg-violet-600 hover:bg-violet-700">
            <Lock className="w-3.5 h-3.5" />{sealing ? "Sealing…" : "Seal Pi2 Session"}
          </Btn>
          {sealed && <pre className="mt-3 text-[10px] font-mono text-violet-300 bg-black/40 rounded p-3 overflow-x-auto whitespace-pre-wrap break-all">{JSON.stringify(sealed, null, 2)}</pre>}
        </Card>
      )}

      {/* Download script */}
      <Card>
        <SectionTitle icon={<Download className="w-4 h-4" />}>Pi2 Bootstrap Scripts</SectionTitle>
        <p className="text-xs text-muted-foreground mb-4 leading-relaxed">
          Three ways to reach the same result. All methods install the full pen testing suite and emit PTPI-CR.
        </p>

        <div className="space-y-4">
          {/* Method A */}
          <div className="bg-muted/20 rounded-lg p-3 border border-border/40">
            <div className="text-xs font-semibold text-orange-400 mb-2">Method A — Hub Ingestion (PIE pattern, recommended)</div>
            <div className="bg-black/30 rounded p-2 font-mono text-[10px] space-y-0.5 mb-2">
               <div className="text-muted-foreground"># Signed URL is bound to the Pen Testing Pi target and expires after 30 minutes:</div>
               <div className="break-all">{installerUrl ? `curl -fsSL "${installerUrl}" | sudo bash` : "Issue the signed installer to generate the command."}</div>
            </div>
             <Btn variant="secondary" size="sm" onClick={issueInstaller}>
               <Download className="w-3 h-3" /> Issue Pen Testing Pi installer
            </Btn>
          </div>

          {/* Method B */}
          <div className="bg-muted/20 rounded-lg p-3 border border-border/40">
            <div className="text-xs font-semibold text-amber-400 mb-2">Method B — Direct Install (SD card / USB)</div>
            <div className="bg-black/30 rounded p-2 font-mono text-[10px] space-y-0.5 mb-2">
              <div className="text-muted-foreground"># Copy install-pentest-pi.sh to Pi2, then run:</div>
              <div>sudo bash install-pentest-pi.sh{withMsf ? " --with-msf" : ""} --pi-tier={piTier}</div>
              <div className="text-muted-foreground mt-1"># Build the pentest bundle on the Hub first:</div>
              <div>bash scripts/spiderclaw-pi/build-pentest-bundle.sh</div>
            </div>
          </div>

          {/* Method C */}
          <div className="bg-muted/20 rounded-lg p-3 border border-border/40">
            <div className="text-xs font-semibold text-sky-400 mb-2">Method C — This Page (Pi Enclave UI → Pi2 tab)</div>
            <div className="text-[11px] text-muted-foreground">
              Use the wizard above: Connect Pi2 (key ceremony) → Run all 11 install steps → Seal session. The Hub tracks every step with PT2S-CR receipts and closes with a Merkle PT2Q-CR.
            </div>
          </div>
        </div>
      </Card>

      {/* HAK5 device table */}
      <Card>
        <SectionTitle icon={<Wifi className="w-4 h-4" />}>HAK5 Device Suite — udev Auto-Receipt</SectionTitle>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-border/50">
                <th className="text-left py-2 pr-4 text-muted-foreground font-medium">Device</th>
                <th className="text-left py-2 pr-4 text-muted-foreground font-medium">VID:PID</th>
                <th className="text-left py-2 text-muted-foreground font-medium">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/30">
              {[
                ["WiFi Pineapple", "7331:0001", "PTWF-CR"],
                ["Bash Bunny",     "F000:0232", "PTBB-CR"],
                ["USB Rubber Ducky","03EB:2401", "PTBB-CR"],
                ["Shark Jack",     "0A5C:7523", "PCAP-CR"],
                ["Packet Squirrel","0A5C:7524", "PCAP-CR"],
                ["LAN Turtle",     "0A5C:7521", "HKAT-CR"],
                ["Alfa AWUS036",   "0CF3:9271", "HKAT-CR"],
              ].map(([device, vid, receipt]) => (
                <tr key={device}>
                  <td className="py-1.5 pr-4 font-medium">{device}</td>
                  <td className="py-1.5 pr-4 font-mono text-muted-foreground">{vid}</td>
                  <td className="py-1.5"><Badge color="amber">{receipt}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-3 text-[11px] text-muted-foreground bg-muted/20 rounded p-2.5">
          Plug in any HAK5 device → udev fires <code>gp-hak5-attach.sh</code> → HKAT-CR receipt POSTed to <code>/api/pentest-pi/hkat</code> automatically.
          All captures in <code>/var/gp/captures/</code> trigger RPCA-CR via <code>gp-pcap-watcher.service</code>.
        </div>
      </Card>

      {/* Invention registry */}
      <Card>
        <SectionTitle icon={<Cpu className="w-4 h-4" />}>FAM-PTP Invention Registry — GP-#1766–#1775</SectionTitle>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {[
            { id: "PTPI-CR", label: "Pi2 Install Receipt",          desc: "Signed provenance receipt confirming full pen testing Pi install" },
            { id: "HKAT-CR", label: "HAK5 Device Attach Receipt",   desc: "Auto-receipt on every HAK5 USB attach via udev hook" },
            { id: "PCAP-CR", label: "Capture File Receipt",         desc: "SHA-256 + metadata receipt on each .pcap archive" },
            { id: "RPCA-CR", label: "PCAP Watcher Auto-Receipt",    desc: "inotifywait watches capture dir; auto-POST on file close" },
            { id: "PTWF-CR", label: "WiFi Pineapple Scope Receipt", desc: "Issued when WiFi Pineapple attaches (passive scan only)" },
            { id: "PTBB-CR", label: "Bash Bunny Scope Receipt",     desc: "Issued on Bash Bunny / Rubber Ducky attach" },
            { id: "PTSC2-CR","label": "Offline C2 Server Receipt",  "desc": "nginx C2 block on port 8090 — no external connectivity" },
            { id: "PT2A-CR", label: "Pi2 Session Announce",         desc: "IP-bound JWT issued after successful key ceremony" },
            { id: "PT2B-CR", label: "Pi2 Bundle Integrity",         desc: "SHA-256 bundle hash declared before pull + verified after" },
            { id: "PT2Q-CR", label: "Pi2 Session Seal",             desc: "Merkle capstone over all Pi2 session audit events" },
          ].map(inv => (
            <div key={inv.id} className="flex items-start gap-2 p-2.5 rounded-lg border border-border/40 bg-muted/10">
              <Badge color="orange">{inv.id}</Badge>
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

export default function PiEnclave() {
  const [tab, setTab] = useState<Tab>("pi1");

  return (
    <div className="max-w-4xl mx-auto p-4 md:p-8">
      {/* Tab bar */}
      <div className="flex gap-1 mb-6 bg-muted/30 rounded-xl p-1 w-fit border border-border/50">
        <button
          onClick={() => setTab("pi1")}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${tab === "pi1" ? "bg-card text-foreground shadow-sm border border-border/50" : "text-muted-foreground hover:text-foreground"}`}
        >
          <Cable className="w-4 h-4 text-emerald-400" />
          <span>Pi1</span>
          <span className="text-[10px] text-muted-foreground hidden sm:inline">— Pi Installer Enclave</span>
        </button>
        <button
          onClick={() => setTab("pi2")}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${tab === "pi2" ? "bg-card text-foreground shadow-sm border border-border/50" : "text-muted-foreground hover:text-foreground"}`}
        >
          <Bug className="w-4 h-4 text-orange-400" />
          <span>Pi2</span>
          <span className="text-[10px] text-muted-foreground hidden sm:inline">— Pen Testing Pi</span>
        </button>
      </div>

      {tab === "pi1" ? <Pi1Panel /> : <Pi2Panel />}
    </div>
  );
}
