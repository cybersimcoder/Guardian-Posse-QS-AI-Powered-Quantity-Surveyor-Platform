import React, { useState } from "react";
import {
  Terminal, ShieldAlert, CheckCircle2, Copy, AlertTriangle, Info, ShieldCheck,
  Server, Laptop, Cpu, Network, Lock, Zap, RefreshCw, Key, Play, Activity
} from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

type ScriptInfo = {
  id: string;
  name: string;
  path: string;
  command: string;
  purpose: string;
  timing: string;
  prerequisites: string;
  networking: "none" | "opt-in" | "modifies";
  privileges: "user" | "sudo/admin" | "mixed";
  output: string;
  icon: React.ComponentType<{ className?: string }>;
  color: "emerald" | "amber" | "blue" | "purple" | "cyan" | "rose";
  warning?: string;
};

const SCRIPTS: Record<string, ScriptInfo[]> = {
  "Initialization & Setup": [
    {
      id: "first-time-setup",
      name: "First-Time Connected Setup",
      path: "scripts/offline/install.sh",
      command: "bash scripts/offline/install.sh",
      purpose: "Installs Node.js, pnpm, PostgreSQL, Ollama, and base schema. Generates local .env.offline configuration.",
      timing: "Run exactly once when provisioning a new Hub host with internet access.",
      prerequisites: "Internet connection. Ubuntu/Debian, macOS, or Windows WSL2.",
      networking: "none",
      privileges: "mixed",
      output: "PostgreSQL running, Ollama pulling base model, .env.offline written.",
      icon: Terminal,
      color: "emerald"
    },
    {
      id: "air-gapped-setup",
      name: "Strict Air-Gapped Setup",
      path: "scripts/offline/install-sovereign-package.sh",
       command: "bash scripts/offline/install-sovereign-package.sh --mode offline --component calculator-runtime --component nucleus-codebooks --regulation-pack nist-800-53 --non-interactive",
      purpose: "Provisions the Sovereign Package from verified local media without any outbound connections. Validates delivery integrity.",
      timing: "When deploying into a disconnected/SCIF environment after transferring verified media.",
      prerequisites: "Verified release media unpacked on target. Local Node.js and dependencies pre-populated.",
      networking: "none",
      privileges: "user",
      output: ".guardian-posse/sovereign-package.env.template and a NOT_READY or READY installation receipt.",
      icon: ShieldCheck,
      color: "amber",
      warning: "Never paste secret values directly into arguments. Use vault/KMS reference IDs."
    }
  ],
  "Operations": [
    {
      id: "start-hub",
      name: "Start Hub Services",
      path: "scripts/offline/start.sh",
      command: "bash scripts/offline/start.sh",
      purpose: "Launches the API server, Guardian QS frontend, Nucleus field servers, and database/Ollama checks.",
      timing: "After installation, or after a system reboot to bring the Hub online.",
      prerequisites: "Successful installation (install.sh). .env.offline must exist.",
      networking: "none",
      privileges: "user",
      output: "Processes bind to local ports. A READY installation receipt is written if health checks pass.",
      icon: Play,
      color: "emerald"
    },
    {
      id: "update-checker",
      name: "Update & Repair",
      path: "scripts/offline/install.sh",
      command: "bash scripts/offline/install.sh --update-url",
      purpose: "Re-detects PostgreSQL socket/port and updates .env.offline without reinstalling packages.",
      timing: "If the database connection fails after a PostgreSQL major-version upgrade.",
      prerequisites: "PostgreSQL cluster is running but socket moved.",
      networking: "none",
      privileges: "user",
      output: "Updated DATABASE_URL in .env.offline.",
      icon: RefreshCw,
      color: "blue"
    }
  ],
  "Edge & Telemetry": [
    {
      id: "pi-deployment",
      name: "Pi Edge Agent Deployment",
      path: "gp-pi2-install.sh (Generated)",
      command: 'curl -fsSL "http://<HUB-IP>:8080/api/kojie/pi/script/signed-url?target=pi2" | sudo bash -- --hub-url=http://<HUB-IP>:8080',
      purpose: "Turns a Raspberry Pi into a CRTA-signed field sensor shipping telemetry to the Hub.",
      timing: "When enrolling a new Pi node into the fleet.",
      prerequisites: "Hub is running and reachable from the Pi. Valid signed-url token from the Hub.",
      networking: "opt-in",
      privileges: "sudo/admin",
      output: "systemd 'gp-agent' service enabled and started. CRTA receipts arrive on Hub.",
      icon: Cpu,
      color: "cyan"
    },
    {
      id: "nucleus-kiss",
      name: "Nucleus KISS / GCQ",
      path: "scripts/nucleus-kiss-install.sh",
      command: "NUCLEUS_API_URL=http://<HUB-IP>:8080 bash scripts/nucleus-kiss-install.sh",
      purpose: "Zero-interaction sovereign compression bootstrap for Nucleus codec field servers.",
      timing: "When deploying an inline packet compression bridge or local telemetry aggregator.",
      prerequisites: "Node 20+ present. Target Hub API reachable.",
      networking: "modifies",
      privileges: "sudo/admin",
      output: "systemd units for encoder (7340) and decoder (7341). NKSIB-CR receipt generated.",
      icon: Zap,
      color: "purple",
      warning: "If NUCLEUS_INLINE=true is used, this script will modify iptables/pfctl and enable IP forwarding."
    }
  ],
  "Security & Validation": [
    {
      id: "hardening",
      name: "Regulation & Model Hardening",
      path: "scripts/offline/finetune-regulations.sh",
       command: "bash scripts/offline/finetune-regulations.sh --lora --lora-data=<approved-local-data-dir> --approved-corpus-metadata=<metadata.json> --evaluation-metadata=<passed-evaluation.json>",
      purpose: "Applies offline LoRA fine-tuning based on approved local compliance or custom operational datasets.",
      timing: "After deployment, triggered only by an approved governance gate.",
      prerequisites: "Apple Silicon MLX or appropriate hardware. Verified local training corpus.",
      networking: "none",
      privileges: "user",
      output: "Generates adapter-identity.json with corpus hashes and evaluation metrics.",
      icon: Lock,
      color: "amber"
    },
    {
      id: "verification",
      name: "Verify Installation Receipt",
       path: "scripts/offline/installation-receipt.mjs",
       command: "node scripts/offline/installation-receipt.mjs verify --file .guardian-posse/sovereign-installation-receipt.json --expected-architecture linux/aarch64",
      purpose: "Cryptographically verifies the installation receipt's readiness state and integrity hashes against the deployment mandate.",
      timing: "During auditor review, or automatically during Hub startup to prevent executing compromised artifacts.",
      prerequisites: "A generated installation-readiness.json receipt.",
      networking: "none",
      privileges: "user",
      output: "Exit code 0 if verified and READY. Exit code 1 if tampered, missing, or NOT_READY.",
      icon: Activity,
      color: "emerald"
    }
  ]
};

const COLOR_MAP = {
  emerald: { bg: "bg-emerald-950/20", border: "border-emerald-800/50", text: "text-emerald-400", icon: "text-emerald-500", glow: "shadow-[0_0_15px_rgba(16,185,129,0.1)]" },
  amber:   { bg: "bg-amber-950/20",   border: "border-amber-800/50",   text: "text-amber-400",   icon: "text-amber-500",   glow: "shadow-[0_0_15px_rgba(245,158,11,0.1)]" },
  blue:    { bg: "bg-blue-950/20",    border: "border-blue-800/50",    text: "text-blue-400",    icon: "text-blue-500",    glow: "shadow-[0_0_15px_rgba(59,130,246,0.1)]" },
  purple:  { bg: "bg-purple-950/20",  border: "border-purple-800/50",  text: "text-purple-400",  icon: "text-purple-500",  glow: "shadow-[0_0_15px_rgba(168,85,247,0.1)]" },
  cyan:    { bg: "bg-cyan-950/20",    border: "border-cyan-800/50",    text: "text-cyan-400",    icon: "text-cyan-500",    glow: "shadow-[0_0_15px_rgba(6,182,212,0.1)]" },
  rose:    { bg: "bg-rose-950/20",    border: "border-rose-800/50",    text: "text-rose-400",    icon: "text-rose-500",    glow: "shadow-[0_0_15px_rgba(244,63,94,0.1)]" },
};

function CmdBlock({ cmd, label }: { cmd: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  
  const handleCopy = () => {
    navigator.clipboard.writeText(cmd).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <div className="flex flex-col gap-1.5 mt-3 mb-4">
      {label && <p className="text-slate-500 text-[10px] font-mono uppercase tracking-widest">{label}</p>}
      <div className="flex items-center gap-3 rounded-lg bg-[#050508] border border-[#2a2a3a] px-3 py-2.5 hover:border-slate-600/50 transition-colors">
        <code className="flex-1 text-[13px] text-emerald-300 font-mono break-all leading-relaxed">{cmd}</code>
        <button
          onClick={handleCopy}
          className="p-1.5 rounded bg-[#161620] border border-[#2a2a3a] hover:bg-slate-800 text-slate-400 hover:text-slate-200 flex-shrink-0 transition-colors"
          title="Copy command"
          aria-label="Copy command"
        >
          {copied ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
}

export default function ScriptsDirectory() {
  return (
    <div className="min-h-screen bg-[#0a0a0f] text-slate-100 font-sans pb-20">
      <SiteMeta 
        title="Scripts Directory · Guardian QS" 
        description="Operational field manual and authoritative directory for Guardian Posse deployment scripts."
      />
      
      <div className="max-w-5xl mx-auto px-6 py-10">
        
        {/* Page Header */}
        <header className="mb-12">
          <div className="flex items-center gap-3 mb-3">
            <div className="h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-xs font-sans font-semibold italic text-emerald-500 tracking-widest uppercase">
              Field Manual · Operational Scripts
            </span>
          </div>
          <h1 className="text-3xl md:text-4xl font-display font-bold text-white mb-4">
            Scripts Directory
          </h1>
          <p className="text-slate-400 text-sm max-w-3xl leading-relaxed">
            This directory removes the guesswork from deploying and operating the Guardian Posse stack.
             Every script here serves a specific purpose in the integrity chain. Do not run scripts at random to "see what happens"—consult this manual first.
          </p>

           <section className="mt-8 rounded-xl border border-emerald-800/50 bg-emerald-950/15 p-5">
             <div className="flex items-start gap-3">
               <Terminal className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
               <div className="min-w-0">
                 <h2 className="text-sm font-bold uppercase tracking-widest text-emerald-300">Before you run anything</h2>
                 <p className="mt-2 text-sm leading-relaxed text-slate-400">
                   Yes: for repository-based commands, the customer must first obtain the release repository or verified release bundle and
                   change into its root. The root is the directory containing <code className="font-mono text-slate-300">pnpm-workspace.yaml</code>,
                   <code className="ml-1 font-mono text-slate-300">package.json</code>, and <code className="ml-1 font-mono text-slate-300">scripts/</code>.
                   Running <code className="font-mono text-slate-300">pnpm</code> or a relative script path from a random directory can target the
                   wrong project or fail to find the required files.
                 </p>
                 <CmdBlock label="Connected repository workflow" cmd="git clone <REPOSITORY_URL> guardian-posse && cd guardian-posse && test -f pnpm-workspace.yaml" />
                 <CmdBlock label="Verified release media workflow" cmd="tar -xzf guardian-posse-release.tar.gz && cd guardian-posse-release && test -f pnpm-workspace.yaml" />
                 <div className="mt-2 rounded-lg border border-slate-700/60 bg-[#050508] p-3 text-xs leading-relaxed text-slate-500">
                   <strong className="text-slate-300">Air-gapped distinction:</strong> do not clone from the internet inside the restricted network.
                   Transfer the approved archive or removable media first, verify its supplied digest, then enter the unpacked bundle root.
                 </div>
               </div>
             </div>
           </section>

           <section className="mt-6 rounded-xl border border-blue-800/50 bg-blue-950/15 p-5">
             <div className="flex items-start gap-3">
               <Laptop className="mt-0.5 h-5 w-5 shrink-0 text-blue-400" />
               <div className="min-w-0">
                 <h2 className="text-sm font-bold uppercase tracking-widest text-blue-300">Command order</h2>
                 <ol className="mt-3 space-y-2 text-xs leading-relaxed text-slate-400">
                   <li><span className="mr-2 font-mono text-blue-400">01</span> Obtain the approved repository or release bundle and verify its delivery digest.</li>
                   <li><span className="mr-2 font-mono text-blue-400">02</span> Change into the bundle root; confirm it with <code className="font-mono text-slate-300">pwd</code> and <code className="font-mono text-slate-300">test -f pnpm-workspace.yaml</code>.</li>
                   <li><span className="mr-2 font-mono text-blue-400">03</span> For a connected development checkout, run <code className="font-mono text-slate-300">pnpm install --frozen-lockfile</code> from that root.</li>
                   <li><span className="mr-2 font-mono text-blue-400">04</span> Read the script's help/source and set required environment values before execution; never paste provider keys into commands.</li>
                   <li><span className="mr-2 font-mono text-blue-400">05</span> Run the narrowest applicable script, save its output and receipt, then perform the named readiness probe.</li>
                 </ol>
                 <CmdBlock label="Connected workspace dependency setup" cmd="pnpm install --frozen-lockfile" />
               </div>
             </div>
           </section>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-6">
            <div className="bg-[#161620] border border-[#2a2a3a] p-4 rounded-xl flex items-start gap-3">
              <Terminal className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-slate-200 mb-1">Execution Root</h3>
                <p className="text-xs text-slate-500 leading-snug">
                  Always clone the GitHub repository and <code className="font-mono text-slate-400 bg-black/50 px-1 py-0.5 rounded">cd</code> into the repository root before running any <code className="font-mono text-slate-400 bg-black/50 px-1 py-0.5 rounded">pnpm</code> commands or scripts listed here.
                </p>
              </div>
            </div>
            
            <div className="bg-[#161620] border border-[#2a2a3a] p-4 rounded-xl flex items-start gap-3">
              <Network className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-slate-200 mb-1">Opt-In Networking</h3>
                <p className="text-xs text-slate-500 leading-snug">
                  Base scripts do <strong>not</strong> alter routers, firewalls, or network device configs. 
                  Network-modifying scripts (like inline NFQUEUE interception) require explicit flags.
                </p>
              </div>
            </div>
            
            <div className="bg-[#161620] border border-[#2a2a3a] p-4 rounded-xl flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-amber-500 mb-1">No Random Execution</h3>
                <p className="text-xs text-amber-500/80 leading-snug">
                  Do not run scripts blindly. Follow the documented deployment runbooks.
                  Many scripts are idempotent, but some generate new cryptographic identities or overwrite local configurations.
                </p>
              </div>
            </div>
          </div>
        </header>

        {/* Script Categories */}
        <div className="space-y-12">
          {Object.entries(SCRIPTS).map(([category, scripts]) => (
            <section key={category}>
              <h2 className="text-sm font-sans font-bold text-slate-300 uppercase tracking-widest mb-6 pb-2 border-b border-[#2a2a3a]">
                {category}
              </h2>
              
              <div className="space-y-6">
                {scripts.map((script) => {
                  const style = COLOR_MAP[script.color];
                  const Icon = script.icon;
                  
                  return (
                    <div 
                      key={script.id} 
                      className={`relative bg-[#0d0d12] border border-[#2a2a3a] rounded-xl p-6 overflow-hidden transition-all hover:border-slate-600/50`}
                    >
                      {/* Subdued background tint indicating category */}
                      <div className={`absolute top-0 right-0 w-64 h-64 opacity-5 blur-3xl rounded-full ${style.bg} pointer-events-none`} />
                      
                      <div className="relative z-10">
                        <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
                          <div className="flex items-center gap-3">
                            <div className={`w-10 h-10 rounded-lg flex items-center justify-center border ${style.border} ${style.bg}`}>
                              <Icon className={`w-5 h-5 ${style.icon}`} />
                            </div>
                            <div>
                              <h3 className="text-lg font-bold text-slate-100 font-display">{script.name}</h3>
                              <div className="text-xs font-mono text-slate-500 flex items-center gap-2 mt-1">
                                {script.path}
                              </div>
                            </div>
                          </div>
                          
                          <div className="flex items-center gap-2 text-[10px] font-mono font-bold uppercase tracking-widest">
                            <span className={`px-2 py-1 rounded border ${script.networking === "none" ? "bg-slate-800/50 border-slate-700/50 text-slate-400" : script.networking === "opt-in" ? "bg-amber-900/30 border-amber-800/50 text-amber-400" : "bg-rose-900/30 border-rose-800/50 text-rose-400"}`}>
                              Net: {script.networking}
                            </span>
                            <span className={`px-2 py-1 rounded border ${script.privileges === "user" ? "bg-slate-800/50 border-slate-700/50 text-slate-400" : "bg-purple-900/30 border-purple-800/50 text-purple-400"}`}>
                              Priv: {script.privileges}
                            </span>
                          </div>
                        </div>

                        <div className="mb-2 text-sm text-slate-300 leading-relaxed max-w-4xl">
                          {script.purpose}
                        </div>
                        
                        {script.warning && (
                          <div className="flex items-start gap-2 text-xs text-amber-400 bg-amber-950/20 border border-amber-900/50 p-3 rounded-lg mb-4 mt-3">
                            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                            <p className="leading-snug">{script.warning}</p>
                          </div>
                        )}

                        <CmdBlock cmd={script.command} label="Terminal Command" />

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-6 pt-6 border-t border-[#1a1a24]">
                          <div>
                            <div className="text-[10px] font-mono text-slate-500 uppercase tracking-widest mb-1.5 flex items-center gap-1.5">
                              <Info className="w-3 h-3" /> Best Time To Run
                            </div>
                            <p className="text-xs text-slate-400 leading-relaxed">{script.timing}</p>
                          </div>
                          <div>
                            <div className="text-[10px] font-mono text-slate-500 uppercase tracking-widest mb-1.5 flex items-center gap-1.5">
                              <ShieldCheck className="w-3 h-3" /> Prerequisites
                            </div>
                            <p className="text-xs text-slate-400 leading-relaxed">{script.prerequisites}</p>
                          </div>
                          <div>
                            <div className="text-[10px] font-mono text-slate-500 uppercase tracking-widest mb-1.5 flex items-center gap-1.5">
                              <Terminal className="w-3 h-3" /> Receipt / Output
                            </div>
                            <p className="text-xs text-slate-400 leading-relaxed">{script.output}</p>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
        
      </div>
    </div>
  );
}
