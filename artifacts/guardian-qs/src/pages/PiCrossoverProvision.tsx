/**
 * PiCrossoverProvision — Direct Crossover-Cable Pi Provisioning Flow
 *
 * Step-by-step guide for connecting a Raspberry Pi directly to the Hub
 * Mac Mini via crossover Ethernet for zero-router provisioning.
 *
 * Regulatory mapping:
 *   NIST SP 800-53 r5:  CM-2  (Baseline Configuration)
 *                        CM-6  (Configuration Settings)
 *                        CM-7  (Least Functionality)
 *                        IA-3  (Device Identification and Authentication)
 *                        SC-8  (Transmission Confidentiality and Integrity)
 *   IEC 62443-2-1:       4.3.3.6 (Network and communications security)
 *   CMMC L2:             CM.L2-3.4.1, CM.L2-3.4.2, IA.L2-3.5.3
 */

import { useState, useCallback } from "react";
import { getApiBase, apiHeaders } from "@/lib/api";
import { ClusterAdminReport } from "@/components/ClusterAdminReport";
import {
  CheckCircle2, Circle, Copy, Check, AlertTriangle, Wifi,
  Cpu, Network, Terminal, ShieldCheck, ArrowRight, ExternalLink,
  RefreshCw, Play
} from "lucide-react";

const API = getApiBase();

interface ControlEntry {
  ref: string;
  framework: string;
  title: string;
  rationale: string;
  status: "active";
}

const SECURITY_CONTROLS: ControlEntry[] = [
  {
    ref: "CM-2", framework: "NIST SP 800-53",
    title: "Baseline Configuration",
    rationale: "Static IP assignment and dhcpcd.conf snapshot establish a documented baseline for every directly-provisioned Pi node.",
    status: "active",
  },
  {
    ref: "CM-6", framework: "NIST SP 800-53",
    title: "Configuration Settings",
    rationale: "Install script enforces approved Ollama version, skill-pack manifest, and ARCS trust anchor before the node joins the fleet.",
    status: "active",
  },
  {
    ref: "CM-7", framework: "NIST SP 800-53",
    title: "Least Functionality",
    rationale: "Crossover LAN is isolated — Pi has no internet path; only the Hub bundle endpoint (port 3001) and ARCS certification (C2EL/C2EI routes) are reachable.",
    status: "active",
  },
  {
    ref: "IA-3", framework: "NIST SP 800-53",
    title: "Device Identification",
    rationale: "Pi registers with a provisioned NODE_ID before any C2 traffic; ARCS receipt binds identity to a CRTA-anchored receipt.",
    status: "active",
  },
  {
    ref: "SC-8", framework: "NIST SP 800-53",
    title: "Transmission Integrity",
    rationale: "Bundle download hash is verified before execution; ARCS receipt is HMAC-sealed (GP-HMAC-SHA256) to prevent replay.",
    status: "active",
  },
  {
    ref: "4.3.3.6", framework: "IEC 62443-2-1",
    title: "Network & Comms Security",
    rationale: "Crossover Ethernet provides a physically isolated provisioning channel with no external exposure during the install window.",
    status: "active",
  },
  {
    ref: "CM.L2-3.4.2", framework: "CMMC L2",
    title: "Security Configuration Enforcement",
    rationale: "Hub enforces configuration baselines on all Pi nodes before accepting fleet registration; non-compliant nodes are held in PENDING state.",
    status: "active",
  },
];

function ExecutionStatusBar({ hub, target, state }: { hub: string, target: string, state: string }) {
  return (
    <div className="flex flex-wrap items-center gap-6 bg-card border rounded-lg p-4 mb-6 text-sm">
      <div className="flex flex-col gap-1">
        <span className="text-xs font-medium text-muted-foreground">Hub</span>
        <span className="text-foreground">{hub || "Not set"}</span>
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-xs font-medium text-muted-foreground">Target</span>
        <span className="text-foreground">{target || "Not set"}</span>
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-xs font-medium text-muted-foreground">Destination</span>
        <span className="text-muted-foreground">No local output folder selected</span>
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-xs font-medium text-muted-foreground">Permission</span>
        <span className="text-foreground">Write</span>
      </div>
      <div className="flex flex-col gap-1 ml-auto text-right">
        <span className="text-xs font-medium text-muted-foreground">State</span>
        <span className="text-foreground font-medium">{state}</span>
      </div>
    </div>
  );
}

function SecurityControlsPanel() {
  return (
    <div className="rounded-lg border bg-card p-4 mb-6">
      <div className="flex items-center gap-2 mb-4">
        <ShieldCheck className="w-4 h-4 text-primary" />
        <span className="text-sm font-medium text-foreground">
          Active Security Controls
        </span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
        {SECURITY_CONTROLS.map(c => (
          <div key={c.ref} className="flex gap-3 rounded-md border bg-muted/30 p-3">
            <div className="shrink-0 mt-0.5">
              <CheckCircle2 className="w-4 h-4 text-primary" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-medium text-foreground">{c.ref}</span>
                <span className="text-xs text-muted-foreground">{c.framework}</span>
              </div>
              <div className="text-sm font-medium text-foreground mt-1 truncate">{c.title}</div>
              <div className="text-xs text-muted-foreground mt-1 leading-relaxed">{c.rationale}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Copy button ──────────────────────────────────────────────────────────────

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  function copy() {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }
  return (
    <button
      onClick={copy}
      className="flex items-center gap-1 px-2 py-1 rounded text-xs font-medium border border-border text-foreground hover:bg-muted transition-colors shrink-0"
    >
      {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

function CodeBlock({ code, label }: { code: string; label?: string }) {
  return (
    <div className="mt-2 rounded-lg border bg-muted/20 overflow-hidden">
      {label && (
        <div className="flex items-center justify-between px-3 py-2 border-b bg-muted/30">
          <span className="text-xs font-medium text-muted-foreground">{label}</span>
          <CopyButton text={code} />
        </div>
      )}
      {!label && (
        <div className="flex justify-end px-3 pt-2">
          <CopyButton text={code} />
        </div>
      )}
      <pre className="px-3 py-3 text-xs font-mono text-foreground whitespace-pre-wrap overflow-x-auto leading-relaxed">
        {code}
      </pre>
    </div>
  );
}

// ── Step types & state ───────────────────────────────────────────────────────

type StepStatus = "pending" | "active" | "done" | "error";

interface Step {
  id: number;
  title: string;
  reg: string;
}

const STEPS: Step[] = [
  { id: 1, title: "Physical hardware setup",      reg: "IEC 62443-2-1 §4.3.3.6" },
  { id: 2, title: "Hub network interface",         reg: "NIST CM-2 / CM-6" },
  { id: 3, title: "Pi static IP config",           reg: "NIST CM-6" },
  { id: 4, title: "Verify connectivity",           reg: "NIST CM-7" },
  { id: 5, title: "Download & install bundle",     reg: "NIST CM-2" },
  { id: 6, title: "ARCS certification",            reg: "NIST IA-3" },
  { id: 7, title: "Fleet registration",            reg: "NIST SC-8 / CMMC CM.L2-3.4.2" },
];

// ── Main component ──────────────────────────────────────────────────────────

export default function PiCrossoverProvision() {
  const [activeStep, setActiveStep] = useState(1);
  const [stepStatus, setStepStatus] = useState<Record<number, StepStatus>>(
    Object.fromEntries(STEPS.map(s => [s.id, s.id === 1 ? "active" : "pending"]))
  );

  // Config fields
  const [hubIp,  setHubIp]  = useState(() => {
    // Default to current hostname if LAN, else 10.0.0.1
    if (typeof window !== "undefined") {
      const h = window.location.hostname;
      if (h && h !== "localhost" && !/\.replit\.dev$/.test(h)) return h;
    }
    return "10.0.0.2";
  });
  const [piIp,   setPiIp]   = useState("10.0.0.1");
  const [nodeId, setNodeId] = useState("pi-direct-001");
  const [apiPort, setApiPort] = useState(3001);

  // Detect / ping state
  const [pinging,    setPinging]    = useState(false);
  const [pingResult, setPingResult] = useState<string | null>(null);

  // ARCS state
  const [arcsRunning, setArcsRunning] = useState(false);
  const [arcsResult,  setArcsResult]  = useState<string | null>(null);
  const [registering, setRegistering] = useState(false);
  const [registrationResult, setRegistrationResult] = useState<string | null>(null);

  function advance(step: number) {
    setStepStatus(s => ({ ...s, [step]: "done", [step + 1]: step + 1 <= 7 ? "active" : s[step + 1] }));
    if (step + 1 <= 7) setActiveStep(step + 1);
  }

  const doPing = useCallback(async () => {
    setPinging(true);
    setPingResult(null);
    try {
      const r = await fetch(`${API}/api/c2edge/ping?target=${encodeURIComponent(piIp)}`, {
        headers: apiHeaders(),
        signal: AbortSignal.timeout(8000),
      });
      const d = await r.json() as { reachable?: boolean; latencyMs?: number; error?: string };
      if (!r.ok) throw new Error(d.error ?? `Connectivity check failed (HTTP ${r.status}).`);
      if (d.reachable) {
        setPingResult(`Pass: Pi reachable at ${piIp} — ${d.latencyMs ?? "?"}ms`);
        setStepStatus(s => ({ ...s, 4: "done", 5: "active" }));
        setActiveStep(5);
      } else {
        setPingResult(`Fail: No response from ${piIp}${d.error ? ` — ${d.error}` : ""}`);
        setStepStatus(s => ({ ...s, 4: "error" }));
      }
    } catch (error) {
      setPingResult(`Fail: ${error instanceof Error ? error.message : "Connectivity check unavailable."} Check IP config on both ends.`);
      setStepStatus(s => ({ ...s, 4: "error" }));
    } finally {
      setPinging(false);
    }
  }, [piIp]);

  // The direct-provision flow must finish in the same registry that powers the
  // FPE Live Pi Dashboard. ARCS alone proves identity but does not make the node
  // discoverable to operators.
  const registerFleetNode = useCallback(async (arcsId?: string) => {
    setRegistering(true);
    setRegistrationResult(null);
    try {
      const r = await fetch(`${API}/api/pi/register`, {
        method: "POST",
        headers: apiHeaders(),
        body: JSON.stringify({
          nodeId,
          hostname: nodeId,
          tier: "crossover",
          arcsId,
          installedPackIds: [],
        }),
        signal: AbortSignal.timeout(12_000),
      });
      const d = await r.json().catch(() => ({})) as {
        ok?: boolean; registered?: boolean; message?: string; error?: string;
      };
      if (!r.ok || !d.ok) {
        throw new Error(d.error ?? `Registration endpoint returned HTTP ${r.status}`);
      }
      setRegistrationResult(`Pass: ${d.message ?? "Pi registry entry saved."} Registration is not signed device identity or production readiness.`);
      setStepStatus(s => ({ ...s, 7: "done" }));
      setActiveStep(7);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown registration error";
      setRegistrationResult(`Fail: Pi registration was not confirmed: ${message}`);
      setStepStatus(s => ({ ...s, 7: "error" }));
      setActiveStep(7);
    } finally {
      setRegistering(false);
    }
  }, [nodeId]);

  const doArcs = useCallback(async () => {
    setArcsRunning(true);
    setArcsResult(null);
    try {
      const r = await fetch(`${API}/api/arcs/certify`, {
        method: "POST",
        headers: apiHeaders(),
        body: JSON.stringify({ nodeId, hubIp, piIp, source: "crossover-provision" }),
        signal: AbortSignal.timeout(20_000),
      });
      const d = await r.json() as { ok?: boolean; crtaTag?: string; error?: string };
      if (r.ok && d.ok && d.crtaTag) {
        setArcsResult(`Pass: ARCS metadata receipt returned — ${d.crtaTag}. This does not independently verify the Pi.`);
        setStepStatus(s => ({ ...s, 6: "done", 7: "active" }));
        setActiveStep(7);
        void registerFleetNode(d.crtaTag);
      } else {
        setArcsResult(`Fail: Certification failed${d.error ? `: ${d.error}` : " — check logs"}`);
        setStepStatus(s => ({ ...s, 6: "error" }));
      }
    } catch {
      setArcsResult("Fail: ARCS endpoint unreachable. Start the API server first.");
      setStepStatus(s => ({ ...s, 6: "error" }));
    } finally {
      setArcsRunning(false);
    }
  }, [nodeId, hubIp, piIp, registerFleetNode]);

  // ── Generated commands ──────────────────────────────────────────────────
  const hubIfaceCmd = `# macOS — assign static IP to the USB-C Ethernet adapter
sudo ifconfig en4 ${hubIp} netmask 255.255.255.0 up
# Verify:
ifconfig en4 | grep "inet "`;

  const piDhcpcdConf = `# Append to /etc/dhcpcd.conf on the Pi:
interface eth0
static ip_address=${piIp}/24
static routers=${hubIp}
static domain_name_servers=8.8.8.8 1.1.1.1
# Then restart: sudo systemctl restart dhcpcd`;

  const pingCmd = `# From Pi:
ping -c 4 ${hubIp}
# From Hub:
ping -c 4 ${piIp}`;

  const arcsCertCmd = `# Manual ARCS certification (Hub terminal):
curl -s -X POST http://${hubIp}:${apiPort}/api/arcs/certify \\
  -H "Content-Type: application/json" \\
  -d '{"nodeId":"${nodeId}","hubIp":"${hubIp}","piIp":"${piIp}","source":"crossover-provision"}'`;

  // ── Step card renderer ──────────────────────────────────────────────────
  function StepIcon({ step }: { step: number }) {
    const status = stepStatus[step];
    if (status === "done")  return <CheckCircle2 className="w-5 h-5 text-primary shrink-0" />;
    if (status === "error") return <AlertTriangle className="w-5 h-5 text-destructive shrink-0" />;
    if (status === "active") return <Circle className="w-5 h-5 text-primary shrink-0 animate-pulse" />;
    return <Circle className="w-5 h-5 text-muted-foreground/30 shrink-0" />;
  }

  function stepCard(
    step: number,
    content: React.ReactNode,
    action?: React.ReactNode
  ) {
    const s = STEPS[step - 1];
    const status = stepStatus[step];
    const isOpen = step === activeStep || status === "done";
    return (
      <div
        key={step}
        className={`rounded-lg border transition-colors overflow-hidden ${
          status === "active"
            ? "border-primary bg-primary/5"
            : status === "done"
            ? "border-border bg-card"
            : "border-border/50 bg-card/50"
        }`}
      >
        <button
          onClick={() => setActiveStep(step)}
          className="w-full flex items-center gap-4 px-4 py-3 text-left focus:outline-none"
        >
          <StepIcon step={step} />
          <div className="flex-1 min-w-0">
            <div className={`text-sm font-medium ${status === "active" ? "text-primary" : status === "done" ? "text-foreground" : "text-muted-foreground"}`}>
              Step {step} — {s.title}
            </div>
            <div className="text-xs text-muted-foreground mt-0.5">{s.reg}</div>
          </div>
          {status === "done" && (
            <span className="text-xs font-medium text-primary bg-primary/10 border border-primary/20 px-2 py-0.5 rounded">
              Done
            </span>
          )}
        </button>
        {isOpen && (
          <div className="px-4 pb-4 border-t">
            <div className="pt-4">{content}</div>
            {action && <div className="mt-4">{action}</div>}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground px-4 py-8">
      <ClusterAdminReport
        pageTitle="Pi Direct Provision"
        getData={() => [
          { title: "Pi Crossover Provision Summary", rows: [
            { label: "Active Step", value: activeStep },
            { label: "Hub IP", value: hubIp || "not set" },
            { label: "Pi IP", value: piIp || "not set" },
            { label: "Node ID", value: nodeId || "—" },
            { label: "Pinging", value: pinging },
            { label: "Ping Result", value: pingResult ?? "not run" },
            { label: "ARCS Running", value: arcsRunning },
            { label: "ARCS Result", value: arcsResult ?? "not run" },
            { label: "Fleet Registration", value: registrationResult ?? "not run" },
          ]},
          { title: "Step Status", rows: Object.entries(stepStatus ?? {}).map(([k, v]) => ({ label: k, value: String(v) })) },
        ]}
      />
      <div className="max-w-3xl mx-auto">
        <ExecutionStatusBar hub={hubIp} target={piIp} state="Idle" />

        {/* Header */}
        <div className="mb-8">
          <p className="text-xs font-mono uppercase tracking-widest text-cyan-300 mb-2">Guardian Posse · AI Governance &amp; AI Cybersecurity</p>
          <h1 className="text-2xl font-bold text-foreground mb-2">Add a Pi — Direct Provisioning</h1>
          <p className="text-base text-muted-foreground leading-relaxed">
            Connect a Raspberry Pi directly to the Hub Mac Mini via crossover Ethernet for
            zero-router, air-gap-compatible provisioning. No DHCP server, no internet required.
            Follow the setup steps, request a metadata receipt, and register the node.
            Checklist completion, a reachable address and a registry entry do not establish signed device identity or production acceptance.
          </p>
          <nav aria-label="Pi provisioning tools" className="mt-4 flex flex-wrap gap-4 text-sm text-cyan-300">
            <a href="/kojie">Guardian Posse Hub</a>
            <a href="/pi-telemetry">Pi telemetry</a>
            <a href="/full-hub-install">Full Hub installation</a>
          </nav>
        </div>

        <SecurityControlsPanel />

        {/* Config bar */}
        <div className="rounded-lg border bg-card p-4 mb-6">
          <div className="flex items-center gap-2 mb-4">
            <Terminal className="w-4 h-4 text-primary" />
            <span className="text-sm font-medium text-foreground">
              Network Configuration
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              { label: "Hub IP",    value: hubIp,   set: setHubIp   },
              { label: "Pi IP",     value: piIp,    set: setPiIp    },
              { label: "Node ID",   value: nodeId,  set: setNodeId  },
              { label: "API Port",  value: String(apiPort), set: (v: string) => setApiPort(Number(v)) },
            ].map(({ label, value, set }) => (
              <div key={label}>
                <label htmlFor={`pi-config-${label.replaceAll(" ", "-")}`} className="block text-xs font-medium text-muted-foreground mb-1">{label}</label>
                <input
                  id={`pi-config-${label.replaceAll(" ", "-")}`}
                  value={value}
                  disabled={pinging || arcsRunning || registering}
                  onChange={e => {
                    set(e.target.value);
                    setPingResult(null);
                    setArcsResult(null);
                    setRegistrationResult(null);
                    setStepStatus(s => ({ ...s, 4: "pending", 5: "pending", 6: "pending", 7: "pending" }));
                  }}
                  className="w-full bg-background border border-border rounded px-3 py-2 text-sm text-foreground focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </div>
            ))}
          </div>
          <div className="mt-3 text-xs text-muted-foreground">
            Commands below update automatically. Hub IP defaults to this page's hostname when accessed over LAN.
          </div>
        </div>

        {/* Network topology diagram */}
        <div className="rounded-lg border bg-card p-4 mb-8">
          <div className="text-xs font-medium text-muted-foreground mb-4">Network Topology</div>
          <div className="flex items-center justify-center gap-0 text-sm">
            <div className="flex flex-col items-center gap-1 rounded-md border bg-muted/30 px-6 py-3">
              <Cpu className="w-5 h-5 text-primary" />
              <span className="font-medium text-foreground">Hub Mac Mini</span>
              <span className="text-xs text-muted-foreground">{hubIp}</span>
              <span className="text-xs text-muted-foreground/70">port :{apiPort}</span>
            </div>
            <div className="flex items-center px-4">
              <div className="h-px w-16 bg-border" />
              <div className="text-xs text-muted-foreground -translate-y-3 absolute">
                crossover
              </div>
            </div>
            <div className="flex flex-col items-center gap-1 rounded-md border bg-muted/30 px-6 py-3">
              <Wifi className="w-5 h-5 text-green-500" />
              <span className="font-medium text-foreground">Raspberry Pi</span>
              <span className="text-xs text-muted-foreground">{piIp}</span>
              <span className="text-xs text-muted-foreground/70">eth0 static</span>
            </div>
          </div>
        </div>

        {/* Wizard steps */}
        <div className="space-y-2">

          {stepCard(1,
            <>
              <p className="text-sm text-muted-foreground/80 mb-3 leading-relaxed">
                Connect a crossover Ethernet cable (Cat5e/Cat6) between the Pi's <strong className="text-foreground/90">eth0</strong> port
                and the Hub Mac Mini's Ethernet port. Modern adapters support auto-MDI-X, so a standard patch cable also works.
                If using a USB-C adapter on the Mac Mini, plug it in before proceeding.
              </p>
              <div className="rounded-lg border border-amber-500/20 bg-amber-950/10 px-3 py-2 text-[11px] text-amber-300/80 mb-3">
                <strong>Note:</strong> Mac Mini M-series may assign the USB-C Ethernet adapter as <code className="font-mono">en4</code> or <code className="font-mono">en5</code>.
                Run <code className="font-mono">ifconfig | grep "en[0-9]"</code> to identify the correct interface.
              </div>
              <button
                onClick={() => advance(1)}
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold transition-colors"
              >
                <Check className="w-3.5 h-3.5" /> Cable connected → continue
              </button>
            </>
          )}

          {stepCard(2,
            <>
              <p className="text-sm text-muted-foreground/80 mb-2 leading-relaxed">
                Assign a static IP to the Hub's crossover Ethernet interface (replace <code className="font-mono text-cyan-300">en4</code> if your adapter shows a different name):
              </p>
              <CodeBlock code={hubIfaceCmd} label="Hub terminal (macOS)" />
              <p className="text-[11px] text-muted-foreground/60 mt-2">
                Alternative: System Settings → Network → USB Ethernet → Details → TCP/IP → Configure IPv4: Manually → {hubIp} / 255.255.255.0.
              </p>
            </>,
            <button
              onClick={() => advance(2)}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold transition-colors"
            >
              <Check className="w-3.5 h-3.5" /> Hub IP set → continue
            </button>
          )}

          {stepCard(3,
            <>
              <p className="text-sm text-muted-foreground/80 mb-2 leading-relaxed">
                On the Pi (over HDMI/keyboard, or pre-configure before connecting), set a static IP for <code className="font-mono text-cyan-300">eth0</code>:
              </p>
              <CodeBlock code={piDhcpcdConf} label="/etc/dhcpcd.conf (Pi)" />
              <p className="text-[11px] text-muted-foreground/60 mt-2">
                For Pi OS Bookworm, use <code className="font-mono">/etc/NetworkManager/system-connections/eth0.nmconnection</code> instead.
              </p>
            </>,
            <button
              onClick={() => advance(3)}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold transition-colors"
            >
              <Check className="w-3.5 h-3.5" /> Pi IP configured → continue
            </button>
          )}

          {stepCard(4,
            <>
              <p className="text-sm text-muted-foreground/80 mb-2 leading-relaxed">
                Verify both ends can communicate:
              </p>
              <CodeBlock code={pingCmd} label="Ping test" />
              <div className="mt-3 flex items-center gap-3">
                <button
                  onClick={doPing}
                  disabled={pinging}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white text-xs font-semibold transition-colors"
                >
                  {pinging ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                  {pinging ? "Pinging…" : `Detect Pi at ${piIp}`}
                </button>
                {pingResult && (
                  <span role="status" className={`text-xs font-mono ${pingResult.startsWith("Pass:") ? "text-green-400" : "text-red-400"}`}>
                    {pingResult}
                  </span>
                )}
              </div>
              <p className="text-[10px] text-muted-foreground/40 mt-2">
                The "Detect Pi" button calls <code className="font-mono">GET /api/c2edge/ping?target={piIp}</code> from the server side, bypassing browser CORS.
              </p>
            </>
          )}

          {stepCard(5,
            <>
              <p className="text-sm text-muted-foreground/80 mb-2 leading-relaxed">
                Open the authenticated Pi installer, choose the intended node role and review its
                current release and installation steps. Verify the delivered bytes before execution;
                do not pipe a bundle archive into a shell.
              </p>
              <a href="/kojie?workspace=pi-scripts" className="inline-flex rounded-lg border border-cyan-500/40 px-4 py-2 text-sm text-cyan-300">
                Open Pi Installer &amp; Scripts
              </a>
              <p className="text-[11px] text-muted-foreground/60 mt-2">
                SSH to the Pi first: <code className="font-mono text-cyan-300/80">ssh pi@{piIp}</code> (default password: <code className="font-mono">raspberry</code> — change after first boot per CM-6).
              </p>
            </>,
            <button
              onClick={() => advance(5)}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold transition-colors"
            >
              <Check className="w-3.5 h-3.5" /> Bundle installed → continue
            </button>
          )}

          {stepCard(6,
            <>
              <p className="text-sm text-muted-foreground/80 mb-2 leading-relaxed">
                Request an ARCS metadata receipt for this configuration. This response alone does not
                independently attest the node, authorize C2 traffic or establish NIST IA-3 compliance.
              </p>
              <CodeBlock code={arcsCertCmd} label="Manual ARCS (Hub terminal)" />
              <div className="mt-3 flex items-center gap-3">
                <button
                  onClick={doArcs}
                  disabled={arcsRunning}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white text-xs font-semibold transition-colors"
                >
                  {arcsRunning ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                  {arcsRunning ? "Certifying…" : "Run ARCS Certification"}
                </button>
                {arcsResult && (
                  <span role="status" className={`text-xs font-mono ${arcsResult.startsWith("Pass:") ? "text-green-400" : "text-red-400"}`}>
                    {arcsResult}
                  </span>
                )}
              </div>
            </>
          )}

          {stepCard(7,
            <>
              <p className="text-sm text-muted-foreground/80 mb-3 leading-relaxed">
                Register the configured node for operational discovery. Device presence and signed identity
                require separate evidence; opening this step does not mean setup or certification succeeded.
              </p>
              <div className="rounded-lg border border-green-500/20 bg-green-950/10 px-3 py-2.5 text-[11px] text-green-300/80 mb-3">
                <strong>Operator checklist:</strong> Review cable and network setup, connectivity,
                installed bundle, receipt and registry response. Check actual results before proceeding.
              </div>
              <div className="mb-3 flex flex-wrap items-center gap-3">
                <button
                  onClick={() => void registerFleetNode()}
                  disabled={registering}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white text-xs font-semibold transition-colors"
                >
                  {registering ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Network className="w-3.5 h-3.5" />}
                  {registering ? "Registering…" : "Register Pi with Live Dashboard"}
                </button>
                {registrationResult && (
                  <span role="status" className={`text-xs font-mono ${registrationResult.startsWith("Pass:") ? "text-green-400" : "text-red-400"}`}>
                    {registrationResult}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <a
                  href="/c2edge-hub"
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-cyan-500/30 bg-cyan-950/20 text-xs text-cyan-300 hover:bg-cyan-950/40 transition-colors"
                >
                  <Cpu className="w-3.5 h-3.5" /> C2 Edge Hub
                </a>
                <a
                  href="/kojie"
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-cyan-500/20 bg-[#060d12] text-xs text-cyan-300/70 hover:bg-cyan-950/20 transition-colors"
                >
                  <Network className="w-3.5 h-3.5" /> Guardian Posse Hub
                </a>
                <a
                  href="/pi-telemetry"
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-cyan-500/20 bg-[#060d12] text-xs text-cyan-300/70 hover:bg-cyan-950/20 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Pi Telemetry
                </a>
              </div>
            </>,
            <button
              disabled={!STEPS.every(step => stepStatus[step.id] === "done")}
              onClick={() => {
                setStepStatus(s => ({ ...s, 7: "done" }));
                setActiveStep(7);
              }}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-green-700 hover:bg-green-600 disabled:opacity-50 text-white text-xs font-semibold transition-colors"
            >
              <CheckCircle2 className="w-3.5 h-3.5" /> Mark complete
            </button>
          )}

        </div>

        {/* Footer reg note */}
        <div className="mt-6 rounded-lg border border-white/5 bg-[#060d12] px-4 py-3">
          <div className="flex items-start gap-2">
            <ArrowRight className="w-3 h-3 text-muted-foreground/40 mt-0.5 shrink-0" />
            <p className="text-[10px] text-muted-foreground/50 leading-relaxed">
              The control references describe intended engineering context, not an automatic compliance determination.
              Retain and independently verify installed-bundle, device-identity and audit evidence.
              Change default credentials before operational use.
            </p>
          </div>
        </div>

      </div>
    </div>
  );
}
