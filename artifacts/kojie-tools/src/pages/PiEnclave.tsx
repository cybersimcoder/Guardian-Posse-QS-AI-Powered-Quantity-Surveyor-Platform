/**
 * FAM-PIE — Pi Installer Enclave  GP-#2220–#2229  GP-NP-133
 * "The One Pi to Rule Them All"
 *
 * UI for the dedicated Installer Pi connected to the Hub via crossover cable.
 * The physical wire is the trust anchor — no password required.
 */

import { useState, useEffect, useCallback, useRef } from "react";
import {
  Cable, Shield, Terminal, Zap, CheckCircle2, AlertTriangle,
  Download, RefreshCw, Lock, Layers, Activity, ChevronRight,
  Cpu, Network, Key,
} from "lucide-react";
import { useUser } from "@clerk/react";

// ── Shared micro-components (same pattern as PentestPi.tsx) ──────────────────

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

// ── Types ─────────────────────────────────────────────────────────────────────

interface EnclaveStatus {
  enclaveActive: boolean;
  sourceIp?: string;
  isEnclaveIp?: boolean;
  subnets?: string[];
  session?: Record<string, unknown>;
  recentAudit?: Array<{ action: string; ts: string; actor_ip: string }>;
}

interface ProgressEvent {
  step: string;
  status: string;
  result?: string;
  ts?: string;
}

type StepId =
  | "verify-hub-connectivity" | "configure-networking" | "apply-offline-bundle"
  | "run-db-migrations" | "configure-hub-identity" | "configure-enclave-credentials"
  | "configure-relay" | "apply-security-hardening" | "verify-services" | "full-install";

const INSTALL_STEPS: Array<{ id: StepId; label: string; desc: string; icon: React.ReactNode }> = [
  { id: "verify-hub-connectivity",      label: "Verify Hub",             desc: "Confirm Hub API reachable on enclave subnet",       icon: <Network className="w-3.5 h-3.5" /> },
  { id: "configure-networking",          label: "Network Config",         desc: "Apply enclave subnet 10.11.12.0/30",                icon: <Cable className="w-3.5 h-3.5" /> },
  { id: "apply-offline-bundle",          label: "Apply Bundle",           desc: "Stream and verify offline install bundle",          icon: <Download className="w-3.5 h-3.5" /> },
  { id: "run-db-migrations",             label: "DB Migrations",          desc: "Apply schema migrations to Hub database",           icon: <Layers className="w-3.5 h-3.5" /> },
  { id: "configure-hub-identity",        label: "Hub Identity",           desc: "Set Hub identity, node ID, and signing key",        icon: <Key className="w-3.5 h-3.5" /> },
  { id: "configure-enclave-credentials", label: "Enclave Credentials",   desc: "Rotate and seal enclave session credentials",       icon: <Lock className="w-3.5 h-3.5" /> },
  { id: "configure-relay",               label: "Relay Config",           desc: "Provision Guardian Posse relay credentials",        icon: <Activity className="w-3.5 h-3.5" /> },
  { id: "apply-security-hardening",      label: "Security Hardening",    desc: "Firewall, SSH lockdown, AIDE baseline",             icon: <Shield className="w-3.5 h-3.5" /> },
  { id: "verify-services",               label: "Verify Services",        desc: "Health-check all Hub services",                     icon: <CheckCircle2 className="w-3.5 h-3.5" /> },
];

// ── Main page ─────────────────────────────────────────────────────────────────

export default function PiEnclave() {
  const { user } = useUser();
  const [status, setStatus] = useState<EnclaveStatus | null>(null);
  const [token, setToken] = useState<string>("");
  const [sessionId, setSessionId] = useState<string>("");
  const [announcing, setAnnouncing] = useState(false);
  const [progress, setProgress] = useState<ProgressEvent[]>([]);
  const [stepStates, setStepStates] = useState<Record<string, "idle" | "running" | "done" | "error">>({});
  const [sealing, setSealing] = useState(false);
  const [sealed, setSealed] = useState<Record<string, unknown> | null>(null);
  const [pingResult, setPingResult] = useState<Record<string, unknown> | null>(null);
  const [pinging, setPinging] = useState(false);
  const [hubIp, setHubIp] = useState("10.11.12.1");
  const [hubPort, setHubPort] = useState("8080");
  const esRef = useRef<EventSource | null>(null);
  const logRef = useRef<HTMLDivElement>(null);

  const authHeaders = useCallback((): Record<string, string> => ({
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    "x-admin-key": (import.meta.env.VITE_ADMIN_KEY as string) ?? "",
  }), [token]);

  // Poll status
  const pollStatus = useCallback(async () => {
    try {
      const res = await fetch(`${getApiBase()}/api/pi-enclave/status`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) setStatus(await res.json());
    } catch { /* offline */ }
  }, [token]);

  useEffect(() => {
    pollStatus();
    const t = setInterval(pollStatus, 15_000);
    return () => clearInterval(t);
  }, [pollStatus]);

  // SSE progress subscription
  useEffect(() => {
    if (!sessionId) return;
    // Native EventSource cannot send Authorization headers; pass token as ?token= query param.
    const es = new EventSource(`${getApiBase()}/api/pi-enclave/install/progress/${sessionId}?token=${encodeURIComponent(token ?? "")}`);
    esRef.current = es;
    es.addEventListener("pie-progress", (e: MessageEvent) => {
      try {
        const data: ProgressEvent = JSON.parse(e.data);
        setProgress(prev => [...prev.slice(-99), data]);
        if (data.status === "complete") {
          setStepStates(s => ({ ...s, [data.step]: "done" }));
        } else if (data.status === "started") {
          setStepStates(s => ({ ...s, [data.step]: "running" }));
        }
        setTimeout(() => logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: "smooth" }), 50);
      } catch { /* ignore */ }
    });
    return () => { es.close(); };
  }, [sessionId, token]);

  // Ping Hub
  const ping = useCallback(async () => {
    setPinging(true);
    try {
      const res = await fetch(`${getApiBase()}/api/pi-enclave/ping`);
      if (res.ok) setPingResult(await res.json());
    } catch { setPingResult({ ok: false, message: "Hub unreachable" }); }
    finally { setPinging(false); }
  }, []);

  // Announce — full two-step ceremony then JWT (PIEF-CR + PIEB-CR)
  const announce = useCallback(async () => {
    setAnnouncing(true);
    try {
      const hardwareId = user?.id ?? `pie-${Date.now()}`;

      // ── Step A: key ceremony ─────────────────────────────────────────────────
      const ceremonyRes = await fetch(`${getApiBase()}/api/pi-enclave/key-ceremony`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hardwareId }),
      });
      if (!ceremonyRes.ok) {
        const err = await ceremonyRes.json().catch(() => ({})) as { error?: string };
        setProgress(prev => [...prev, {
          step: "key-ceremony", status: "error",
          result: err.error ?? `HTTP ${ceremonyRes.status} — check that Hub IP is on the enclave subnet`,
          ts: new Date().toISOString(),
        }]);
        return;
      }
      const { nonce, serverChallenge } = await ceremonyRes.json() as { nonce: string; serverChallenge: string };

      // ── Step B: compute HMAC-SHA256(key=nonce, data=serverChallenge) ─────────
      // This proves the client received the signed challenge over the crossover
      // wire (PIEF-CR). Uses the Web Crypto API — no third-party library needed.
      const keyMaterial = await crypto.subtle.importKey(
        "raw",
        new TextEncoder().encode(nonce),
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["sign"],
      );
      const sigBuf = await crypto.subtle.sign(
        "HMAC",
        keyMaterial,
        new TextEncoder().encode(serverChallenge),
      );
      const ceremonyResponse = Array.from(new Uint8Array(sigBuf))
        .map(b => b.toString(16).padStart(2, "0"))
        .join("");

      setProgress(prev => [...prev, { step: "key-ceremony", status: "complete", result: "PIEF-CR ceremony signed", ts: new Date().toISOString() }]);

      // ── Step C: announce with ceremony credential ─────────────────────────────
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
      setProgress(prev => [...prev, {
        step: "announce", status: "complete",
        result: `Session: ${data.sessionId} — super-admin JWT issued (PIEB-CR)`,
        ts: new Date().toISOString(),
      }]);
    } finally { setAnnouncing(false); }
  }, [user]);

  // Run a single install step
  const runStep = useCallback(async (stepId: StepId) => {
    if (!token) return;
    setStepStates(s => ({ ...s, [stepId]: "running" }));
    try {
      const res = await fetch(`${getApiBase()}/api/pi-enclave/install/run-step`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ step: stepId }),
      });
      if (!res.ok) { setStepStates(s => ({ ...s, [stepId]: "error" })); return; }
      const data = await res.json();
      setStepStates(s => ({ ...s, [stepId]: "done" }));
      setProgress(prev => [...prev, { step: stepId, status: "complete", result: data.result, ts: new Date().toISOString() }]);
    } catch { setStepStates(s => ({ ...s, [stepId]: "error" })); }
  }, [token, authHeaders]);

  // Run all steps
  const runAll = useCallback(async () => {
    for (const step of INSTALL_STEPS) {
      await runStep(step.id);
      await new Promise(r => setTimeout(r, 300));
    }
  }, [runStep]);

  // Seal
  const sealSession = useCallback(async () => {
    if (!token) return;
    setSealing(true);
    try {
      const res = await fetch(`${getApiBase()}/api/pi-enclave/seal`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({}),
      });
      if (res.ok) {
        const data = await res.json();
        setSealed(data);
        setToken("");
      }
    } finally { setSealing(false); }
  }, [token, authHeaders]);

  const downloadScript = () => {
    window.open(`${getApiBase()}/api/pi-enclave/install-script?hubIp=${hubIp}&hubPort=${hubPort}`, "_blank");
  };

  const isConnected = !!token && !sealed;
  const pingOk = pingResult && (pingResult as { ok?: boolean }).ok;

  return (
    <div className="max-w-4xl mx-auto p-4 md:p-8 space-y-6">

      {/* ── Hero ──────────────────────────────────────────────────────────── */}
      <Card className="bg-gradient-to-br from-emerald-950/70 to-sky-950/50 border-emerald-500/30">
        <div className="flex items-start gap-4">
          <div className="p-3 bg-emerald-500/10 rounded-xl border border-emerald-500/20">
            <Cable className="w-8 h-8 text-emerald-400" />
          </div>
          <div className="flex-1">
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <h1 className="text-xl font-bold">Pi Installer Enclave</h1>
              <Badge color="green">FAM-PIE</Badge>
              <Badge color="sky">GP-#2220–#2229</Badge>
              <Badge color="violet">GP-NP-133</Badge>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              <strong className="text-foreground">"The One Pi to Rule Them All."</strong>{" "}
              Connect a dedicated Raspberry Pi to the Hub via a <strong>crossover Ethernet cable</strong>.
              The physical wire <em>is</em> the trust credential — the Hub grants super-admin because
              only a device plugged into that cable can reach the enclave subnet (10.11.12.0/30).
              No password. No token pre-configuration. Cable in → full install authority.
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

      {/* ── Network setup ─────────────────────────────────────────────────── */}
      <Card>
        <SectionTitle icon={<Cable className="w-4 h-4" />}>
          Step 1 — Crossover Cable Setup (PIEA-CR)
        </SectionTitle>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
          <div className="bg-muted/30 rounded-lg p-3 space-y-1.5">
            <div className="text-xs font-semibold text-emerald-400">Installer Pi</div>
            <code className="text-xs font-mono text-foreground block">sudo ip addr add 10.11.12.2/30 dev eth0</code>
            <code className="text-xs font-mono text-foreground block">sudo ip link set eth0 up</code>
          </div>
          <div className="bg-muted/30 rounded-lg p-3 space-y-1.5">
            <div className="text-xs font-semibold text-sky-400">Hub Mac / Hub Pi</div>
            <code className="text-xs font-mono text-foreground block">sudo ip addr add 10.11.12.1/30 dev eth0</code>
            <code className="text-xs font-mono text-foreground block">sudo ip link set eth0 up</code>
          </div>
        </div>
        <div className="text-[11px] text-muted-foreground bg-amber-950/30 border border-amber-500/20 rounded-lg p-3 mb-4">
          <AlertTriangle className="w-3.5 h-3.5 inline mr-1 text-amber-400" />
          <strong>Crossover cable, not a patch cable.</strong> A standard patch cable will work on modern Gigabit NICs
          (auto-MDIX), but a true crossover guarantees the link. The /30 subnet gives exactly 2 host addresses
          — one for the Pi, one for the Hub. No other device can be on this subnet.
        </div>

        <div className="flex items-end gap-3 flex-wrap">
          <div>
            <label className="text-[11px] text-muted-foreground block mb-1">Hub IP (enclave side)</label>
            <input
              value={hubIp}
              onChange={e => setHubIp(e.target.value)}
              className="bg-muted/40 border border-border/50 rounded px-2 py-1 text-xs font-mono w-36"
            />
          </div>
          <div>
            <label className="text-[11px] text-muted-foreground block mb-1">Hub Port</label>
            <input
              value={hubPort}
              onChange={e => setHubPort(e.target.value)}
              className="bg-muted/40 border border-border/50 rounded px-2 py-1 text-xs font-mono w-20"
            />
          </div>
          <Btn variant="ghost" size="sm" onClick={ping} loading={pinging}>
            <Network className="w-3 h-3" /> Ping Hub
          </Btn>
        </div>

        {pingResult && (
          <div className={`mt-3 rounded-lg p-3 text-xs font-mono ${pingOk ? "bg-emerald-950/40 border border-emerald-500/30" : "bg-red-950/40 border border-red-500/30"}`}>
            {pingOk
              ? <span className="text-emerald-400">✓ Enclave subnet confirmed — crossover cable detected (PIEA-CR) · Source: {(pingResult as {sourceIp?: string}).sourceIp}</span>
              : <span className="text-red-400">✗ {(pingResult as {message?: string}).message}</span>
            }
          </div>
        )}
      </Card>

      {/* ── Session establishment ─────────────────────────────────────────── */}
      <Card>
        <SectionTitle icon={<Key className="w-4 h-4" />}>
          Step 2 — Announce &amp; Get Super-Admin JWT (PIEB-CR)
        </SectionTitle>
        <p className="text-xs text-muted-foreground mb-4 leading-relaxed">
          The Hub checks that this request originates from the enclave subnet (PIEG-CR).
          If the crossover cable is plugged in and the IPs are configured, it issues a
          30-minute super-admin JWT bound to this session. All subsequent install operations
          are authenticated with that token and written to an isolated CRTA audit chain (PIEE-CR).
        </p>

        {!isConnected && !sealed && (
          <Btn onClick={announce} loading={announcing} variant="primary">
            <Zap className="w-3.5 h-3.5" />
            {announcing ? "Establishing enclave session…" : "Announce Pi → Get Super-Admin Token"}
          </Btn>
        )}

        {isConnected && (
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-xs text-emerald-400 font-medium">Enclave session active</span>
              <Badge color="green">PIEB-CR</Badge>
            </div>
            <div className="bg-muted/30 rounded-lg p-2 font-mono text-[10px] text-muted-foreground break-all">
              Session: {sessionId}
            </div>
          </div>
        )}

        {sealed && (
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span className="text-xs text-emerald-400 font-medium">Session sealed — audit chain closed (PIEQ-CR)</span>
          </div>
        )}
      </Card>

      {/* ── Install wizard ────────────────────────────────────────────────── */}
      <Card className={isConnected ? "" : "opacity-60 pointer-events-none"}>
        <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
          <SectionTitle icon={<Terminal className="w-4 h-4" />}>
            Step 3 — Install Wizard (PIEH-CR / PIEI-CR)
          </SectionTitle>
          {isConnected && (
            <div className="flex gap-2">
              <Btn variant="secondary" size="sm" onClick={runAll}>
                <ChevronRight className="w-3 h-3" /> Run All Steps
              </Btn>
            </div>
          )}
        </div>

        <div className="space-y-2">
          {INSTALL_STEPS.map(step => {
            const state = stepStates[step.id] ?? "idle";
            return (
              <div
                key={step.id}
                className={`flex items-center gap-3 p-2.5 rounded-lg border transition-colors ${
                  state === "done"    ? "border-emerald-500/40 bg-emerald-950/20" :
                  state === "running" ? "border-sky-500/40 bg-sky-950/20 animate-pulse" :
                  state === "error"   ? "border-red-500/40 bg-red-950/20" :
                  "border-border/40 bg-muted/20"
                }`}
              >
                <span className={`shrink-0 ${state === "done" ? "text-emerald-400" : state === "running" ? "text-sky-400" : "text-muted-foreground"}`}>
                  {state === "done" ? <CheckCircle2 className="w-4 h-4" /> :
                   state === "running" ? <RefreshCw className="w-4 h-4 animate-spin" /> :
                   state === "error" ? <AlertTriangle className="w-4 h-4 text-red-400" /> :
                   step.icon}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-medium">{step.label}</div>
                  <div className="text-[10px] text-muted-foreground truncate">{step.desc}</div>
                </div>
                {isConnected && state === "idle" && (
                  <Btn variant="ghost" size="sm" onClick={() => runStep(step.id)}>
                    Run
                  </Btn>
                )}
                {state === "done" && <Badge color="green">Done</Badge>}
                {state === "running" && <Badge color="sky">Running…</Badge>}
                {state === "error" && <Badge color="red">Error</Badge>}
              </div>
            );
          })}
        </div>
      </Card>

      {/* ── Progress log ─────────────────────────────────────────────────── */}
      {progress.length > 0 && (
        <Card>
          <SectionTitle icon={<Activity className="w-4 h-4" />}>Install Progress Log</SectionTitle>
          <div
            ref={logRef}
            className="h-40 overflow-y-auto font-mono text-[10px] leading-relaxed p-3 space-y-0.5 bg-black/30 rounded-lg"
          >
            {progress.map((ev, i) => (
              <div key={i} className="flex gap-2">
                <span className="text-muted-foreground shrink-0">{ev.ts ? new Date(ev.ts).toLocaleTimeString() : "--:--:--"}</span>
                <span className={ev.status === "complete" ? "text-emerald-400" : ev.status === "started" ? "text-sky-400" : "text-muted-foreground"}>
                  {ev.status}
                </span>
                <span className="text-foreground/80">{ev.step}</span>
                {ev.result && <span className="text-muted-foreground truncate">— {ev.result}</span>}
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* ── Seal ─────────────────────────────────────────────────────────── */}
      {isConnected && (
        <Card className="border-violet-500/30 bg-violet-950/20">
          <SectionTitle icon={<Shield className="w-4 h-4" />}>
            Step 4 — Seal Session (PIEQ-CR)
          </SectionTitle>
          <p className="text-xs text-muted-foreground mb-4 leading-relaxed">
            Closes the enclave session and generates a <strong>Merkle sovereignty capstone</strong> over
            all install operations. The Merkle root is the single attestable proof that every step
            ran and was recorded in the tamper-evident audit chain. Once sealed, the super-admin
            token is revoked.
          </p>
          <Btn variant="primary" onClick={sealSession} loading={sealing} className="bg-violet-600 hover:bg-violet-700">
            <Lock className="w-3.5 h-3.5" />
            {sealing ? "Sealing…" : "Seal & Close Enclave Session"}
          </Btn>
          {sealed && (
            <pre className="mt-3 text-[10px] font-mono text-violet-300 bg-black/40 rounded p-3 overflow-x-auto whitespace-pre-wrap break-all">
              {JSON.stringify(sealed, null, 2)}
            </pre>
          )}
        </Card>
      )}

      {/* ── One-command Pi script ─────────────────────────────────────────── */}
      <Card>
        <SectionTitle icon={<Download className="w-4 h-4" />}>
          Download Installer Script — Run on the Pi
        </SectionTitle>
        <p className="text-xs text-muted-foreground mb-3 leading-relaxed">
          This shell script handles everything automatically: configures the crossover IP,
          pings the Hub, gets the super-admin JWT, runs all install steps, and seals the session.
          Copy it to the Installer Pi via USB or SSH, then run it as root.
        </p>
        <div className="bg-muted/30 rounded-lg p-3 font-mono text-xs mb-3 space-y-1">
          <div className="text-muted-foreground"># On the Installer Pi:</div>
          <div>curl -sf {getApiBase()}/api/pi-enclave/install-script \</div>
          <div className="pl-4">?hubIp={hubIp}\&amp;hubPort={hubPort} \</div>
          <div className="pl-4">-o gp-pie-installer.sh</div>
          <div>chmod +x gp-pie-installer.sh</div>
          <div>sudo ./gp-pie-installer.sh</div>
        </div>
        <Btn variant="secondary" onClick={downloadScript}>
          <Download className="w-3.5 h-3.5" />
          Download gp-pie-installer.sh
        </Btn>
      </Card>

      {/* ── Invention registry ───────────────────────────────────────────── */}
      <Card>
        <SectionTitle icon={<Cpu className="w-4 h-4" />}>
          FAM-PIE Invention Registry — GP-#2220–#2229 · GP-NP-133
        </SectionTitle>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {[
            { id: "PIEA-CR", label: "Crossover-Cable Trust Anchor",  desc: "Source IP in enclave subnet = physical-wire trust; no pre-shared credential" },
            { id: "PIEB-CR", label: "Enclave Super Admin Bootstrap", desc: "Short-lived JWT (source:enclave-crossover) — 30-min super-admin role" },
            { id: "PIEC-CR", label: "Enclave Bundle Push",           desc: "Pi streams offline bundle over crossover with hash-verified integrity chain" },
            { id: "PIED-CR", label: "Enclave Link-Drop Guard",       desc: "Heartbeat detects cable unplug; session auto-expires on silence" },
            { id: "PIEE-CR", label: "Enclave Audit CRTA Chain",      desc: "All super-admin ops write to isolated HMAC-chained audit log" },
            { id: "PIEF-CR", label: "Enclave Key Ceremony",          desc: "One-time HMAC challenge/response over the physical wire" },
            { id: "PIEG-CR", label: "Enclave IP-Fenced Role Gate",   desc: "Hub enforces subnet check before any super-admin grant" },
            { id: "PIEH-CR", label: "Enclave Install Wizard",        desc: "Guided step-by-step Hub config with real-time SSE progress stream" },
            { id: "PIEI-CR", label: "Enclave Rollback Guard",        desc: "Pre-step checkpoint snapshot; rollback restores Hub state on failure" },
            { id: "PIEQ-CR", label: "Pi Enclave Sovereignty Seal",   desc: "Merkle root over all enclave ops — single attestable proof of the full install" },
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
