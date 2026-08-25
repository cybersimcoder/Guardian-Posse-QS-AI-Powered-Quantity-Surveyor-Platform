import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Shield, CheckCircle, Circle, ChevronRight, ExternalLink,
  Cpu, Cloud, Zap, Network, Lock, FileText, Key, Monitor,
  ArrowRight, Terminal, Database, Eye, Copy, Check, Download, Apple,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';

// ── tiny helpers ─────────────────────────────────────────────────────────────
function Tag({ children, color = 'primary' }: { children: React.ReactNode; color?: string }) {
  const map: Record<string, string> = {
    primary: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
    blue:    'bg-blue-500/10  text-blue-400  border-blue-500/20',
    orange:  'bg-orange-500/10 text-orange-400 border-orange-500/20',
    violet:  'bg-violet-500/10 text-violet-400 border-violet-500/20',
    red:     'bg-red-500/10   text-red-400   border-red-500/20',
    yellow:  'bg-yellow-500/10 text-yellow-400 border-yellow-500/20',
  };
  return (
    <span className={`text-xs font-mono px-2 py-0.5 border rounded-sm ${map[color] ?? map.primary}`}>
      {children}
    </span>
  );
}

function CodeLine({ children }: { children: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(children);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };
  return (
    <div className="flex items-center gap-3 bg-black/40 border border-white/10 rounded px-4 py-2.5 font-mono text-sm group">
      <span className="text-emerald-400 select-all flex-1">{children}</span>
      <button onClick={copy} className="opacity-0 group-hover:opacity-100 transition-opacity text-white/40 hover:text-white">
        {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
      </button>
    </div>
  );
}

// ── DownloadCard (needs its own useState for copy feedback) ──────────────────
interface DownloadCardProps {
  icon: React.ReactNode;
  iconBg: string;
  label: string;
  sub: string;
  cmdLabel: string;
  cmd: string;
  dlHref: string;
  dlName: string;
  dlColor: string;
  accent: string;
  dlLabel: string;
  note?: string;
}
function DownloadCard({ icon, iconBg, label, sub, cmdLabel, cmd, dlHref, dlName, dlColor, accent, dlLabel, note }: DownloadCardProps) {
  const [copied, setCopied] = useState(false);
  const doCopy = () => {
    navigator.clipboard.writeText(cmd).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      className={`flex flex-col gap-4 p-5 border border-white/10 bg-white/3 rounded-xl transition-all ${accent}`}
    >
      <div className="flex items-center gap-3">
        <div className={`w-9 h-9 rounded-lg border flex items-center justify-center flex-shrink-0 ${iconBg}`}>
          {icon}
        </div>
        <div>
          <p className="font-semibold text-sm">{label}</p>
          <p className="text-[10px] text-white/35 leading-tight">{sub}</p>
        </div>
      </div>
      <div className="flex-1">
        <p className="text-[10px] font-mono text-white/30 mb-1.5 uppercase tracking-wider">{cmdLabel}</p>
        <div className="bg-black/50 border border-white/8 rounded px-3 py-2 font-mono text-[10px] text-emerald-400 break-all leading-relaxed">
          {cmd}
        </div>
        {note && <p className="text-[10px] text-amber-400/70 mt-2 leading-relaxed">{note}</p>}
      </div>
      <div className="flex gap-2">
        <a
          href={dlHref}
          download={dlName}
          className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs border rounded-lg transition-all font-medium ${dlColor}`}
        >
          <Download className="w-3.5 h-3.5" />
          {dlLabel}
        </a>
        <button
          onClick={doCopy}
          title="Copy install command"
          className="px-3 py-2 border border-white/10 text-white/35 rounded-lg hover:text-white hover:border-white/25 transition-all"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
        </button>
      </div>
    </motion.div>
  );
}

// ── connection data ───────────────────────────────────────────────────────────
const CONNECTIONS = [
  {
    icon: <Cpu className="w-5 h-5" />,
    color: 'primary',
    name: 'Local AI Models',
    what: 'Ollama · LM Studio · GPT4All',
    how: 'Runs models on your own hardware — no data leaves your machine.',
    keyPrompt: 'OLLAMA_BASE_URL',
    keyExample: 'http://localhost:11434',
    optional: false,
  },
  {
    icon: <Cloud className="w-5 h-5" />,
    color: 'blue',
    name: 'Cloud AI (optional)',
    what: 'OpenAI · Anthropic · Gemini',
    how: 'Only used if you turn it on. Add your own key — we never see it.',
    keyPrompt: 'OPENAI_API_KEY',
    keyExample: 'sk-...',
    optional: true,
  },
  {
    icon: <Database className="w-5 h-5" />,
    color: 'blue',
    name: 'Microsoft 365',
    what: 'Outlook · Teams · SharePoint · OneDrive',
    how: 'Connects with your own Microsoft credentials via standard Graph API.',
    keyPrompt: 'M365_CLIENT_ID',
    keyExample: 'your-azure-app-client-id',
    optional: false,
  },
  {
    icon: <Zap className="w-5 h-5" />,
    color: 'orange',
    name: 'Zapier',
    what: '5,000+ apps via natural language',
    how: 'Tell the agent what to automate. It builds and runs the workflow.',
    keyPrompt: 'ZAPIER_API_KEY',
    keyExample: 'zap_...',
    optional: true,
  },
  {
    icon: <Terminal className="w-5 h-5" />,
    color: 'violet',
    name: 'MCP Tools',
    what: 'Any tool on your local network',
    how: 'Auto-discovers MCP servers via mDNS. No manual config.',
    keyPrompt: null,
    keyExample: null,
    optional: false,
  },
  {
    icon: <Network className="w-5 h-5" />,
    color: 'red',
    name: 'Pi Network Scanner',
    what: 'Inside-LAN view of your Pi fleet',
    how: 'Scans ARP presence, open ports, subnet traffic from inside your network.',
    keyPrompt: null,
    keyExample: null,
    optional: false,
  },
  {
    icon: <Eye className="w-5 h-5" />,
    color: 'primary',
    name: 'Guardian Hub',
    what: 'Cloud control center',
    how: 'Syncs your inside-view back to the Hub. You approve this connection.',
    keyPrompt: 'GP_HUB_RELAY_ID',
    keyExample: 'auto-generated on launch',
    optional: true,
  },
];

const EVIDENCE_PATHS = [
  {
    framework: 'CMMC Level 1 & 2',
    location: 'Dashboard → Compliance → CMMC Evidence',
    what: '110 practices mapped. Each one shows: what we found, what controls it, the audit timestamp.',
    color: 'primary',
  },
  {
    framework: 'NIST SP 800-53',
    location: 'Dashboard → Compliance → NIST Controls',
    what: 'AU (audit), AC (access), SC (comms protection). Every agent action maps to a control automatically.',
    color: 'blue',
  },
  {
    framework: 'FedRAMP',
    location: 'Dashboard → Compliance → FedRAMP Bridge',
    what: 'OSCAL-formatted control responses. Exportable as a package.',
    color: 'violet',
  },
  {
    framework: 'Your Audit Log',
    location: 'Dashboard → Evidence → Full Chain',
    what: 'Every action the agent took, SHA-256 sealed. Exportable as PDF or JSON.',
    color: 'orange',
  },
];

const INSTALL_STEPS = [
  {
    n: '1',
    title: 'Download the installer',
    body: 'One file. Windows (.exe), macOS (.dmg), or Linux (.deb). No admin rights needed.',
    cta: 'Download for your OS',
    detail: null,
  },
  {
    n: '2',
    title: 'Run it — takes about 90 seconds',
    body: 'The installer sets up the local agent process, creates your config file, and opens the dashboard in your browser.',
    cta: null,
    detail: 'No Docker. No Node. No Python required.',
  },
  {
    n: '3',
    title: 'Add your connections',
    body: 'The setup wizard walks you through each connection one at a time. Every field has a tooltip. You can skip optional ones.',
    cta: null,
    detail: 'Takes about 5 minutes. You can add more later.',
  },
  {
    n: '4',
    title: 'Launch to the Hub',
    body: 'One click registers your agent with the Guardian Hub. Your relay ID is generated automatically. The Hub can now see your inside view.',
    cta: 'Launch to Hub →',
    detail: 'This is optional and reversible.',
  },
];

const CANONICAL_PRODUCT_PATH = '/sovereign-desktop-agent';
const GUARDIAN_HUB_PATH = '/lsoa-dashboard';
const API_PATH = import.meta.env.PROD ? '/api' : '/api-server/api';

// ── main page ─────────────────────────────────────────────────────────────────
export default function Home() {
  const { toast } = useToast();
  const [form, setForm] = useState({ name: '', email: '', os: 'windows', loading: false, success: false });
  const [activeConn, setActiveConn] = useState(0);
  const [launchEmail, setLaunchEmail] = useState('');
  const [launching, setLaunching] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setForm(p => ({ ...p, loading: true }));
    try {
      const res = await fetch(`${API_PATH}/lsoa/early-access`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: form.name, email: form.email, os: form.os, usesOllama: true }),
      });
      if (res.ok) setForm(p => ({ ...p, success: true, loading: false }));
      else throw new Error();
    } catch {
      setForm(p => ({ ...p, loading: false }));
      toast({ title: 'Submission failed', description: 'Email hello@guardianposse.com directly.', variant: 'destructive' });
    }
  };

  const launchToHub = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!launchEmail.trim() || !launchEmail.includes('@')) return;
    setLaunching(true);
    try {
      const res = await fetch(`${API_PATH}/lsoa/early-access`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ launchEmail: launchEmail.trim() }),
      });
      if (res.ok) {
        toast({
          title: '🚀 Launch request received',
          description: `We will email your Hub relay credentials and installer to ${launchEmail}`,
          className: 'bg-emerald-950 border-emerald-700 text-emerald-200',
        });
        setLaunchEmail('');
      } else {
        toast({ title: 'Submission failed', description: 'Email hello@guardianposse.com directly.', variant: 'destructive' });
      }
    } catch {
      toast({ title: 'Connection error', description: 'Could not reach API — email hello@guardianposse.com.', variant: 'destructive' });
    } finally {
      setLaunching(false);
    }
  };

  const conn = CONNECTIONS[activeConn];

  return (
    <div className="min-h-screen bg-[#070a0d] text-white overflow-x-hidden">

      {/* ── HERO ──────────────────────────────────────────────────────────── */}
      <section className="relative px-6 md:px-12 lg:px-20 pt-20 pb-24 border-b border-white/8 overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_60%_at_50%_-10%,rgba(0,200,140,0.08),transparent)]" />
        <div className="max-w-5xl mx-auto relative">

          {/* acronym badge */}
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mb-8">
            <div className="inline-flex items-center gap-3 px-4 py-2 border border-emerald-500/25 bg-emerald-500/8 rounded-full">
              <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="font-mono text-xs text-emerald-400 tracking-wider">GUARDIAN POSSE — SOVEREIGN DESKTOP AGENT · INSTALL & OPERATIONS</span>
            </div>
          </motion.div>

          {/* headline */}
          <motion.h1
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="text-5xl md:text-6xl lg:text-7xl font-bold tracking-tight mb-6 leading-[1.1]"
          >
            Deploy the Sovereign<br />
            <span className="text-emerald-400">Desktop Agent.</span><br />
            <span className="text-white/50 text-4xl md:text-5xl lg:text-6xl font-normal">Local-first. Governed. Proved.</span>
          </motion.h1>

          {/* LSOA spelled out */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="mb-10 flex flex-wrap gap-3"
          >
            {[
              { letter: 'L', word: 'Local', note: 'runs on your hardware' },
              { letter: 'S', word: 'Sovereign', note: 'your data, your rules' },
              { letter: 'O', word: 'Operator', note: 'takes real actions' },
              { letter: 'A', word: 'Agent', note: 'AI that works for you' },
            ].map(({ letter, word, note }) => (
              <div key={letter} className="flex items-center gap-2 px-4 py-2 border border-white/10 bg-white/4 rounded-lg">
                <span className="text-2xl font-bold text-emerald-400 w-6">{letter}</span>
                <div>
                  <div className="font-semibold text-sm">{word}</div>
                  <div className="text-xs text-white/40">{note}</div>
                </div>
              </div>
            ))}
          </motion.div>

          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="text-lg text-white/60 max-w-2xl mb-10 leading-relaxed"
          >
            LSOA is the Local Sovereign Operator Agent inside the Guardian Posse Sovereign Desktop
            Agent. This public page is the install, connection, evidence, and Hub activation guide.
            The complete product architecture and ten capability modules live in the canonical
            Sovereign Desktop Agent experience.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
            className="flex flex-wrap gap-4"
          >
            <Button
              size="lg"
              className="bg-emerald-500 hover:bg-emerald-400 text-black font-semibold h-12 px-8 text-base"
              onClick={() => document.getElementById('download')?.scrollIntoView({ behavior: 'smooth' })}
            >
              Download & install
              <ArrowRight className="ml-2 w-4 h-4" />
            </Button>
            <a
              href={CANONICAL_PRODUCT_PATH}
              className="inline-flex h-12 items-center justify-center rounded-md border border-white/20 px-8 text-base font-medium text-white/80 transition-colors hover:bg-white/5 hover:text-white"
            >
              Explore the full architecture
              <ExternalLink className="ml-2 w-4 h-4" />
            </a>
            <a
              href={GUARDIAN_HUB_PATH}
              className="inline-flex h-12 items-center justify-center px-2 text-sm font-mono text-emerald-400 transition-colors hover:text-emerald-300"
            >
              Open Guardian Hub →
            </a>
          </motion.div>
        </div>
      </section>

      {/* ── DOWNLOAD PANEL ───────────────────────────────────────────────── */}
      {(() => {
        const apiBase = `${window.location.origin}${API_PATH}`;
        const shUrl   = `${apiBase}/api/lsoa/install.sh`;
        const ps1Url  = `${apiBase}/api/lsoa/install.ps1`;
        const curlMac  = `curl -fsSL ${shUrl} | bash`;
        const curlPi   = `curl -fsSL ${shUrl} | bash`;
        const ps1Cmd   = `Invoke-WebRequest -Uri "${ps1Url}" -OutFile lsoa-install.ps1; .\\lsoa-install.ps1`;

        const cards: (DownloadCardProps & { id: string })[] = [
          {
            id: 'macos',
            icon: <Apple className="w-5 h-5 text-purple-400" />,
            iconBg: 'bg-purple-500/15 border-purple-500/30',
            label: 'macOS',
            sub: 'Apple Silicon · Intel · 10.14+',
            cmdLabel: 'Terminal',
            cmd: curlMac,
            dlHref: shUrl,
            dlName: 'lsoa-install.sh',
            dlLabel: 'Download .sh',
            dlColor: 'bg-purple-500/15 border-purple-500/30 text-purple-400 hover:bg-purple-500/25',
            accent: 'hover:border-purple-500/35',
          },
          {
            id: 'windows',
            icon: <Monitor className="w-5 h-5 text-sky-400" />,
            iconBg: 'bg-sky-500/15 border-sky-500/30',
            label: 'Windows',
            sub: 'PowerShell 5.1+ · Windows 10/11',
            cmdLabel: 'PowerShell (as admin)',
            cmd: ps1Cmd,
            dlHref: ps1Url,
            dlName: 'lsoa-install.ps1',
            dlLabel: 'Download .ps1',
            dlColor: 'bg-sky-500/15 border-sky-500/30 text-sky-400 hover:bg-sky-500/25',
            accent: 'hover:border-sky-500/35',
          },
          {
            id: 'linux',
            icon: <Terminal className="w-5 h-5 text-emerald-400" />,
            iconBg: 'bg-emerald-500/15 border-emerald-500/30',
            label: 'Linux',
            sub: 'Ubuntu · Debian · RHEL · x64 / ARM',
            cmdLabel: 'Terminal',
            cmd: curlMac,
            dlHref: shUrl,
            dlName: 'lsoa-install.sh',
            dlLabel: 'Download .sh',
            dlColor: 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/25',
            accent: 'hover:border-emerald-500/35',
          },
          {
            id: 'pi',
            icon: <Cpu className="w-5 h-5 text-amber-400" />,
            iconBg: 'bg-amber-500/15 border-amber-500/30',
            label: 'Raspberry Pi',
            sub: 'ARM64 · Pi 4 / 5 · Pi OS Bookworm',
            cmdLabel: 'Pi Terminal (SSH)',
            cmd: curlPi,
            dlHref: shUrl,
            dlName: 'lsoa-install.sh',
            dlLabel: 'Download .sh',
            dlColor: 'bg-amber-500/15 border-amber-500/30 text-amber-400 hover:bg-amber-500/25',
            accent: 'hover:border-amber-500/35',
            note: 'Same bash installer — auto-detects ARM64. For the full offline Hub bundle on Pi, open the Guardian Hub → Pi Fleet → Deploy.',
          },
        ];

        return (
          <section id="download" className="px-6 md:px-12 lg:px-20 py-16 border-b border-white/8 bg-black/25">
            <div className="max-w-5xl mx-auto">

              <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-10">
                <div>
                  <p className="text-xs font-mono text-emerald-400 tracking-widest mb-2">DOWNLOAD — PICK YOUR PLATFORM</p>
                  <h2 className="text-3xl md:text-4xl font-bold">Install the agent.</h2>
                </div>
                <a
                  href={GUARDIAN_HUB_PATH}
                  className="inline-flex items-center gap-2 text-sm font-mono text-emerald-400 hover:text-emerald-300 transition-colors"
                >
                  Open Guardian Hub <ChevronRight className="w-4 h-4" />
                </a>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {cards.map(({ id, ...props }) => (
                  <DownloadCard key={id} {...props} />
                ))}
              </div>

              {/* prereq note */}
              <div className="mt-6 flex flex-wrap items-start gap-4 text-xs font-mono text-white/30">
                <span className="flex items-center gap-1.5">
                  <CheckCircle className="w-3.5 h-3.5 text-emerald-500/60" />
                  Ollama recommended for local AI — <a href="https://ollama.ai" target="_blank" rel="noreferrer" className="text-emerald-400/70 hover:text-emerald-400 underline">ollama.ai</a>
                </span>
                <span className="text-white/15">·</span>
                <span>No Docker · No Node · No Python required</span>
                <span className="text-white/15">·</span>
                <span>Config lives at <span className="text-white/50">~/.lsoa/config.env</span></span>
              </div>
            </div>
          </section>
        );
      })()}

      {/* ── CANONICAL PRODUCT BRIDGE ──────────────────────────────────────── */}
      <section className="px-6 md:px-12 lg:px-20 py-20 border-b border-white/8 bg-white/[0.02]">
        <div className="max-w-5xl mx-auto">
          <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6 mb-10">
            <div className="max-w-3xl">
              <p className="text-xs font-mono text-emerald-400 tracking-widest mb-3">ONE PRODUCT · TWO OPERATIONAL VIEWS</p>
              <h2 className="text-3xl md:text-4xl font-bold mb-4">The Hub guards from outside. The Desktop Agent guards from inside.</h2>
              <p className="text-white/55 text-base md:text-lg leading-relaxed">
                The Guardian Hub observes internet-facing posture, relay health, and reported telemetry.
                The Sovereign Desktop Agent sees LAN broadcasts, inside-facing services, and subnet behavior.
                Reconciliation between both views exposes conditions neither can prove alone.
              </p>
            </div>
            <a
              href={CANONICAL_PRODUCT_PATH}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-5 py-3 text-sm font-semibold text-emerald-300 transition-colors hover:bg-emerald-500/15"
            >
              See the complete capability map
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>

          <div className="grid md:grid-cols-3 gap-4">
            {[
              {
                label: 'Guardian Hub · outside view',
                detail: 'Internet exposure, relay identity, reported health, and command-channel status.',
                color: 'border-blue-500/30 bg-blue-500/8 text-blue-300',
              },
              {
                label: 'Desktop Agent · inside view',
                detail: 'ARP and mDNS presence, LAN services, local traffic, tools, and governed actions.',
                color: 'border-emerald-500/30 bg-emerald-500/8 text-emerald-300',
              },
              {
                label: 'Reconciled · complete view',
                detail: 'Inside/outside divergence, rogue devices, silent failures, and sealed evidence.',
                color: 'border-amber-500/30 bg-amber-500/8 text-amber-300',
              },
            ].map(item => (
              <div key={item.label} className={`rounded-xl border p-5 ${item.color}`}>
                <p className="font-mono text-xs uppercase tracking-wider mb-3">{item.label}</p>
                <p className="text-sm leading-relaxed text-white/60">{item.detail}</p>
              </div>
            ))}
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-mono">
            <span className="text-emerald-400">● CORE SERVICES OPERATIONAL</span>
            <span className="text-amber-300">● DESKTOP DISTRIBUTION · CONTROLLED RELEASE</span>
            <span className="text-white/35">No capability claim relies on a mock interface.</span>
          </div>
        </div>
      </section>

      {/* ── INSTALL STEPS ────────────────────────────────────────────────── */}
      <section id="install" className="px-6 md:px-12 lg:px-20 py-24 border-b border-white/8">
        <div className="max-w-5xl mx-auto">

          <div className="mb-14">
            <p className="text-xs font-mono text-emerald-400 tracking-widest mb-3">INSTALLATION</p>
            <h2 className="text-4xl font-bold mb-3">Install and activate it on your machine</h2>
            <p className="text-white/50 text-lg">Four steps from local deployment to the reconciled Guardian Hub view.</p>
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            {INSTALL_STEPS.map((step, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.08 }}
                className="relative p-6 border border-white/10 bg-white/3 rounded-xl hover:border-emerald-500/30 hover:bg-white/5 transition-all group"
              >
                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 rounded-full border border-emerald-500/40 bg-emerald-500/10 text-emerald-400 font-bold text-lg flex items-center justify-center flex-shrink-0">
                    {step.n}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold text-lg mb-2">{step.title}</h3>
                    <p className="text-white/55 text-sm leading-relaxed mb-3">{step.body}</p>
                    {step.detail && (
                      <p className="text-xs text-emerald-400/70 font-mono">{step.detail}</p>
                    )}
                    {step.cta && (
                      <button
                        className="mt-3 inline-flex items-center gap-1.5 text-sm text-emerald-400 hover:text-emerald-300 font-medium"
                        onClick={() => {
                          if (step.cta?.includes('Hub')) {
                            document.getElementById('launch')?.scrollIntoView({ behavior: 'smooth' });
                          } else {
                            document.getElementById('release-access')?.scrollIntoView({ behavior: 'smooth' });
                          }
                        }}
                      >
                        {step.cta} <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                {i < INSTALL_STEPS.length - 1 && (
                  <div className="hidden md:block absolute -right-3 top-1/2 -translate-y-1/2 text-white/20 text-lg">→</div>
                )}
              </motion.div>
            ))}
          </div>

          {/* link to download panel */}
          <div className="mt-8 flex items-center gap-3 p-4 border border-emerald-500/20 bg-emerald-500/6 rounded-xl">
            <Download className="w-4 h-4 text-emerald-400 flex-shrink-0" />
            <p className="text-sm text-white/60 flex-1">
              All platform installers — macOS, Windows, Linux, and Raspberry Pi — are above in the{' '}
              <button
                onClick={() => document.getElementById('download')?.scrollIntoView({ behavior: 'smooth' })}
                className="text-emerald-400 hover:text-emerald-300 underline decoration-emerald-500/40"
              >
                Download section
              </button>.
            </p>
          </div>
        </div>
      </section>

      {/* ── ALL CONNECTIONS ───────────────────────────────────────────────── */}
      <section className="px-6 md:px-12 lg:px-20 py-24 border-b border-white/8 bg-white/[0.02]">
        <div className="max-w-5xl mx-auto">

          <div className="mb-14">
            <p className="text-xs font-mono text-emerald-400 tracking-widest mb-3">ALL CONNECTIONS — MADE VISIBLE</p>
            <h2 className="text-4xl font-bold mb-3">Everything it connects to. Nothing hidden.</h2>
            <p className="text-white/50 text-lg">Click any connection to see exactly how it works and what key it needs.</p>
          </div>

          <div className="grid lg:grid-cols-5 gap-6">
            {/* connection selector */}
            <div className="lg:col-span-2 flex flex-col gap-2">
              {CONNECTIONS.map((c, i) => {
                const colors: Record<string, string> = {
                  primary: 'border-emerald-500/50 bg-emerald-500/10 text-emerald-400',
                  blue:    'border-blue-500/50   bg-blue-500/10   text-blue-400',
                  orange:  'border-orange-500/50 bg-orange-500/10 text-orange-400',
                  violet:  'border-violet-500/50 bg-violet-500/10 text-violet-400',
                  red:     'border-red-500/50    bg-red-500/10    text-red-400',
                  yellow:  'border-yellow-500/50 bg-yellow-500/10 text-yellow-400',
                };
                const inactive = 'border-white/8 bg-white/3 text-white/50';
                const cls = i === activeConn ? colors[c.color] ?? colors.primary : inactive;
                return (
                  <button
                    key={i}
                    onClick={() => setActiveConn(i)}
                    className={`flex items-center gap-3 px-4 py-3 border rounded-lg text-left transition-all hover:bg-white/5 ${cls}`}
                  >
                    <span className="flex-shrink-0">{c.icon}</span>
                    <div>
                      <div className="font-medium text-sm text-white">{c.name}</div>
                      <div className="text-xs text-white/40">{c.what}</div>
                    </div>
                    {c.optional && <span className="ml-auto text-[10px] text-white/30 font-mono">optional</span>}
                  </button>
                );
              })}
            </div>

            {/* connection detail */}
            <motion.div
              key={activeConn}
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.25 }}
              className="lg:col-span-3 p-7 border border-white/10 bg-white/3 rounded-xl flex flex-col gap-5"
            >
              <div className="flex items-center gap-3">
                <span className="text-white/60">{conn.icon}</span>
                <div>
                  <h3 className="font-semibold text-xl">{conn.name}</h3>
                  <p className="text-sm text-white/45">{conn.what}</p>
                </div>
                <div className="ml-auto">
                  {conn.optional
                    ? <Tag color="orange">Optional</Tag>
                    : <Tag color="primary">Built-in</Tag>}
                </div>
              </div>

              <p className="text-white/65 leading-relaxed">{conn.how}</p>

              <div className="border-t border-white/8 pt-4">
                <p className="text-xs font-mono text-white/35 mb-3 uppercase tracking-wider">
                  {conn.keyPrompt ? 'Where you set your key (in config.env after install):' : 'No key required — auto-configured.'}
                </p>
                {conn.keyPrompt ? (
                  <div className="space-y-2">
                    <CodeLine>{`${conn.keyPrompt}=${conn.keyExample}`}</CodeLine>
                    <p className="text-xs text-white/30 font-mono">
                      File lives at: <span className="text-white/50">~/.lsoa/config.env</span> (or the Settings panel in the dashboard)
                    </p>
                  </div>
                ) : (
                  <div className="px-4 py-3 bg-emerald-500/8 border border-emerald-500/15 rounded text-sm text-emerald-400 font-mono">
                    ✓ Auto-discovered. No key needed.
                  </div>
                )}
              </div>

              <div className="mt-auto flex items-center gap-2 text-xs text-white/30 font-mono">
                <CheckCircle className="w-3.5 h-3.5 text-emerald-500/60" />
                Every action through this connection is sealed in your audit chain.
              </div>
            </motion.div>
          </div>

          {/* connection flow diagram */}
          <div className="mt-10 p-6 border border-white/8 rounded-xl bg-black/20">
            <p className="text-xs font-mono text-white/30 mb-5 uppercase tracking-widest">How data flows</p>
            <div className="flex flex-wrap items-center justify-center gap-3 text-sm font-mono text-white/60">
              {['Your machine', '→', 'LSOA Agent', '→', 'Local AI (Ollama)', '→', 'Your action'].map((item, i) => (
                <span key={i} className={item === '→' ? 'text-white/25' : 'px-3 py-1.5 border border-white/10 bg-white/4 rounded text-white/70'}>
                  {item}
                </span>
              ))}
              <span className="w-full text-center text-white/25 text-xs mt-2">↓ sealed with SHA-256 ↓</span>
              {['CRTA Audit Chain', '→', 'CMMC / NIST Evidence', '→', 'Your Dashboard'].map((item, i) => (
                <span key={i} className={item === '→' ? 'text-white/25' : 'px-3 py-1.5 border border-emerald-500/20 bg-emerald-500/8 rounded text-emerald-400/80'}>
                  {item}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── AI KEYS AFTER WHITE-LABEL ─────────────────────────────────────── */}
      <section className="px-6 md:px-12 lg:px-20 py-24 border-b border-white/8">
        <div className="max-w-5xl mx-auto">

          <div className="mb-14">
            <p className="text-xs font-mono text-emerald-400 tracking-widest mb-3">WHITE-LABEL HANDOFF</p>
            <h2 className="text-4xl font-bold mb-3">Your customers add their own AI keys.</h2>
            <p className="text-white/50 text-lg max-w-2xl">
              When you white-label LSOA, your customers get a branded installer.
              On first launch, they see a setup wizard — not your keys, their own.
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-8">
            <div>
              <h3 className="font-semibold text-lg mb-4 flex items-center gap-2">
                <Key className="w-4 h-4 text-emerald-400" /> Keys your customer sets
              </h3>
              <div className="space-y-3">
                {[
                  { key: 'OPENAI_API_KEY', label: 'OpenAI', note: 'For cloud AI fallback', optional: true },
                  { key: 'ANTHROPIC_API_KEY', label: 'Anthropic', note: 'Claude models', optional: true },
                  { key: 'OLLAMA_BASE_URL', label: 'Ollama (local)', note: 'Default: localhost:11434', optional: false },
                  { key: 'M365_CLIENT_ID', label: 'Microsoft 365', note: 'From their Azure portal', optional: false },
                  { key: 'ZAPIER_API_KEY', label: 'Zapier', note: 'Only if they use Zapier', optional: true },
                ].map(({ key, label, note, optional }) => (
                  <div key={key} className="flex items-center gap-3 p-3 border border-white/8 bg-white/3 rounded-lg">
                    <div className="font-mono text-xs text-emerald-400 w-40 flex-shrink-0">{key}</div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium">{label}</div>
                      <div className="text-xs text-white/35">{note}</div>
                    </div>
                    <Tag color={optional ? 'orange' : 'primary'}>{optional ? 'optional' : 'required'}</Tag>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 className="font-semibold text-lg mb-4 flex items-center gap-2">
                <Monitor className="w-4 h-4 text-blue-400" /> Where they enter them
              </h3>
              <div className="p-5 border border-white/10 bg-black/30 rounded-xl space-y-4">
                <div className="flex items-start gap-3">
                  <div className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-400 text-xs flex items-center justify-center flex-shrink-0 mt-0.5">1</div>
                  <p className="text-sm text-white/65">Agent opens in their browser at <span className="font-mono text-white/80">localhost:7340</span></p>
                </div>
                <div className="flex items-start gap-3">
                  <div className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-400 text-xs flex items-center justify-center flex-shrink-0 mt-0.5">2</div>
                  <p className="text-sm text-white/65">Setup wizard asks for each connection — one screen at a time, with tooltips</p>
                </div>
                <div className="flex items-start gap-3">
                  <div className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-400 text-xs flex items-center justify-center flex-shrink-0 mt-0.5">3</div>
                  <p className="text-sm text-white/65">Keys are stored only in <span className="font-mono text-white/80">~/.lsoa/config.env</span> on their machine — never sent to you</p>
                </div>
                <div className="flex items-start gap-3">
                  <div className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-400 text-xs flex items-center justify-center flex-shrink-0 mt-0.5">4</div>
                  <p className="text-sm text-white/65">Settings panel (top-right gear) lets them update keys any time — no reinstall</p>
                </div>
                <div className="border-t border-white/8 pt-4">
                  <p className="text-xs font-mono text-white/30">Your brand. Their keys. Their data never touches your servers.</p>
                </div>
              </div>

              <div className="mt-4 p-4 border border-blue-500/20 bg-blue-500/8 rounded-lg">
                <p className="text-sm text-blue-300 font-medium mb-1">Changing the default AI model</p>
                <CodeLine>LSOA_DEFAULT_MODEL=llama3.1:8b</CodeLine>
                <p className="text-xs text-white/30 mt-2 font-mono">Any Ollama model tag works. Customer can override in Settings.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── WHERE IS MY EVIDENCE ──────────────────────────────────────────── */}
      <section className="px-6 md:px-12 lg:px-20 py-24 border-b border-white/8 bg-white/[0.02]">
        <div className="max-w-5xl mx-auto">

          <div className="mb-14">
            <p className="text-xs font-mono text-emerald-400 tracking-widest mb-3">YOUR COMPLIANCE EVIDENCE</p>
            <h2 className="text-4xl font-bold mb-3">Where is my CMMC / NIST evidence?</h2>
            <p className="text-white/50 text-lg max-w-2xl">
              The agent builds your evidence automatically — no forms to fill. Here is exactly where to find it.
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-5 mb-10">
            {EVIDENCE_PATHS.map((e, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.07 }}
                className="p-6 border border-white/10 bg-white/3 rounded-xl hover:border-emerald-500/25 transition-colors"
              >
                <div className="flex items-center justify-between mb-4">
                  <span className="font-semibold">{e.framework}</span>
                  <Tag color={e.color as 'primary' | 'blue' | 'violet' | 'orange'}>auto-mapped</Tag>
                </div>
                <div className="font-mono text-sm text-emerald-400/80 mb-3 flex items-center gap-2">
                  <FileText className="w-3.5 h-3.5 flex-shrink-0" />
                  {e.location}
                </div>
                <p className="text-sm text-white/50 leading-relaxed">{e.what}</p>
              </motion.div>
            ))}
          </div>

          {/* what's in a piece of evidence */}
          <div className="p-6 border border-white/8 rounded-xl bg-black/20">
            <p className="text-xs font-mono text-white/30 mb-4 uppercase tracking-widest">What one piece of evidence looks like</p>
            <div className="grid sm:grid-cols-3 gap-4 font-mono text-xs">
              {[
                { label: 'What happened', value: 'Agent drafted email in Outlook', color: 'text-white/70' },
                { label: 'Control it maps to', value: 'CMMC AC.1.001 — Authorized access', color: 'text-blue-400' },
                { label: 'When', value: '2026-08-15 14:22:03 UTC', color: 'text-white/50' },
                { label: 'Sealed by', value: 'SHA-256 HMAC (CRTA chain)', color: 'text-emerald-400' },
                { label: 'Approved by', value: 'You (click-to-confirm, logged)', color: 'text-white/70' },
                { label: 'Export format', value: 'PDF · JSON · OSCAL', color: 'text-orange-400' },
              ].map(({ label, value, color }) => (
                <div key={label} className="p-3 border border-white/8 bg-white/3 rounded">
                  <div className="text-white/35 mb-1">{label}</div>
                  <div className={color}>{value}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-6 flex items-center gap-3 p-4 border border-emerald-500/20 bg-emerald-500/8 rounded-lg">
            <CheckCircle className="w-5 h-5 text-emerald-400 flex-shrink-0" />
            <p className="text-sm text-white/70">
              <strong className="text-white">No extra work required.</strong> Every action the agent takes is automatically mapped to your compliance frameworks.
              The dashboard shows you a live scorecard. Export any time.
            </p>
          </div>
        </div>
      </section>

      {/* ── LAUNCH TO HUB ────────────────────────────────────────────────── */}
      <section id="launch" className="px-6 md:px-12 lg:px-20 py-28 border-b border-white/8">
        <div className="max-w-3xl mx-auto text-center">

          <div className="mb-10">
            <div className="w-16 h-16 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mx-auto mb-6">
              <Shield className="w-7 h-7 text-emerald-400" />
            </div>
            <p className="text-xs font-mono text-emerald-400 tracking-widest mb-3">LAUNCH TO HUB</p>
            <h2 className="text-4xl font-bold mb-4">Connect your agent to the Guardian Hub</h2>
            <p className="text-white/50 text-lg max-w-xl mx-auto leading-relaxed">
              One click. Your agent gets a relay ID, your inside-view data syncs to the Hub,
              and your compliance dashboard goes live. You stay in control — revoke any time.
            </p>
          </div>

          {/* what happens when you launch */}
          <div className="grid sm:grid-cols-3 gap-4 mb-10 text-left">
            {[
              { icon: <Terminal className="w-4 h-4" />, title: 'Relay ID generated', body: 'Your agent gets a unique relay ID. No password to manage.' },
              { icon: <Eye className="w-4 h-4" />, title: 'Hub sees inside view', body: 'Your Pi network scan and posture data syncs to your Hub dashboard.' },
              { icon: <Lock className="w-4 h-4" />, title: 'You control everything', body: 'Pause or revoke the connection from Settings → Hub Connection any time.' },
            ].map(({ icon, title, body }, i) => (
              <div key={i} className="p-4 border border-white/8 bg-white/3 rounded-xl">
                <div className="text-emerald-400 mb-2">{icon}</div>
                <div className="font-semibold text-sm mb-1">{title}</div>
                <div className="text-xs text-white/45 leading-relaxed">{body}</div>
              </div>
            ))}
          </div>

          <form onSubmit={launchToHub} className="flex flex-col sm:flex-row gap-3 max-w-lg mx-auto mb-6">
            <Input
              type="email"
              required
              placeholder="your@email.com"
              value={launchEmail}
              onChange={e => setLaunchEmail(e.target.value)}
              className="flex-1 bg-white/5 border-white/15 text-white placeholder:text-white/30 h-12"
            />
            <Button
              type="submit"
              disabled={launching}
              className="bg-emerald-500 hover:bg-emerald-400 text-black font-semibold h-12 px-7 whitespace-nowrap"
            >
              {launching ? 'Launching…' : 'Launch to Hub →'}
            </Button>
          </form>
          <p className="text-xs text-white/30 font-mono">We will email your relay credentials. No credit card. Takes 2 minutes.</p>
        </div>
      </section>

      {/* ── WHO IS THIS FOR ──────────────────────────────────────────────── */}
      <section className="px-6 md:px-12 lg:px-20 py-24 border-b border-white/8 bg-white/[0.02]">
        <div className="max-w-5xl mx-auto">
          <div className="mb-14">
            <p className="text-xs font-mono text-emerald-400 tracking-widest mb-3">WHO IS THIS FOR</p>
            <h2 className="text-4xl font-bold mb-3">You will get value from LSOA if —</h2>
          </div>
          <div className="grid md:grid-cols-3 gap-5">
            {[
              {
                role: 'IT Director or CIO',
                pain: 'You need to show auditors that your AI tools are governed and logged.',
                gain: 'LSOA gives you a full audit trail for every AI action — ready to export on demand.',
                color: 'emerald',
              },
              {
                role: 'CMMC Practitioner',
                pain: 'You spend hours manually documenting access control and audit events.',
                gain: 'Every agent action auto-maps to a CMMC practice. The evidence writes itself.',
                color: 'blue',
              },
              {
                role: 'Compliance Officer',
                pain: 'Cloud AI tools make you nervous because you cannot see what they are doing.',
                gain: 'Every action runs locally and is sealed before it executes. Nothing is hidden.',
                color: 'violet',
              },
              {
                role: 'MSP / White-Label Partner',
                pain: 'Your clients want AI governance but you cannot afford to build it yourself.',
                gain: 'White-label the agent under your brand. Your client adds their own keys.',
                color: 'orange',
              },
              {
                role: 'OT / ICS Security Engineer',
                pain: 'Cloud AI cannot touch your air-gapped network.',
                gain: 'LSOA runs fully offline. Local models only. No internet required.',
                color: 'red',
              },
              {
                role: 'Anyone running a Pi fleet',
                pain: 'The cloud Hub shows you the outside view. You need the inside view too.',
                gain: 'The agent scans your LAN from the inside and cross-references both views.',
                color: 'emerald',
              },
            ].map(({ role, pain, gain, color }) => {
              const cls = {
                emerald: 'border-emerald-500/25 text-emerald-400',
                blue:    'border-blue-500/25    text-blue-400',
                violet:  'border-violet-500/25  text-violet-400',
                orange:  'border-orange-500/25  text-orange-400',
                red:     'border-red-500/25     text-red-400',
              }[color] ?? 'border-emerald-500/25 text-emerald-400';
              return (
                <div key={role} className="p-5 border border-white/8 bg-white/3 rounded-xl hover:bg-white/5 transition-colors">
                  <p className={`text-xs font-mono mb-3 ${cls.split(' ')[1]}`}>{role}</p>
                  <p className="text-sm text-white/45 mb-3 leading-relaxed">
                    <span className="text-white/25 text-xs">Problem: </span>{pain}
                  </p>
                  <p className="text-sm text-white/70 leading-relaxed">
                    <span className={`text-xs font-mono ${cls.split(' ')[1]}`}>→ </span>{gain}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── FAQ ──────────────────────────────────────────────────────────── */}
      <section className="px-6 md:px-12 lg:px-20 py-24 border-b border-white/8">
        <div className="max-w-3xl mx-auto">
          <div className="mb-14">
            <p className="text-xs font-mono text-emerald-400 tracking-widest mb-3">COMMON QUESTIONS</p>
            <h2 className="text-4xl font-bold">Things people ask first</h2>
          </div>
          <div className="space-y-0 divide-y divide-white/8">
            {[
              {
                q: 'Do I need Ollama installed?',
                a: 'No. Ollama is the easiest path for local AI, but LSOA also works with LM Studio, GPT4All, or any server that speaks the OpenAI API format on localhost. If you want to use a cloud model (OpenAI, Claude, Gemini), you can set that as your fallback — it is never the default.',
              },
              {
                q: 'Does my data ever leave my machine?',
                a: 'By default, no. All AI inference runs on your local hardware. The only time data leaves is if you explicitly opt in to a cloud model, or if you activate the Hub relay connection. Both are off by default and clearly labeled when you turn them on.',
              },
              {
                q: 'What does "sealed before execution" actually mean?',
                a: "Before the agent does anything — read a file, send an email, run a script — it creates a cryptographic record of what it's about to do, who asked, and when. That record is locked. If anyone changes it later, the lock breaks and you can prove it. Think of it as a tamper-evident receipt that exists before the action, not after.",
              },
              {
                q: 'How is this different from just using ChatGPT?',
                a: 'ChatGPT runs in a browser tab — your data goes to OpenAI, actions are not logged to your compliance system, and there is no audit trail. LSOA runs on your machine, keeps your data local, maps every action to your CMMC or NIST controls, and gives you a signed evidence log. It is the difference between using a tool and owning the proof that you used it correctly.',
              },
              {
                q: 'Can it run on an air-gapped machine?',
                a: 'Yes. If you run Ollama locally and disable the Hub relay connection, LSOA operates with no internet required. The compliance evidence, audit chain, and dashboard all work offline.',
              },
              {
                q: 'What is white-labeling?',
                a: 'MSPs and integrators can deploy LSOA under their own brand name, logo, and domain. Your customers download your branded installer, go through your setup wizard, and add their own AI keys. None of their data or keys pass through your infrastructure.',
              },
              {
                q: 'Where does CMMC evidence actually live?',
                a: 'On your machine first, then synced to your Guardian Hub dashboard if you connect the relay. In the Hub, the LSOA dashboard shows your full action history, which CMMC 2.0 L2 practices each action satisfies, and a chain-integrity status. You can export as JSONL or JSON any time.',
              },
              {
                q: 'What happens to my data?',
                a: 'Every action is stored in your session\'s audit chain — locked with a tamper-evident seal before it runs. Each record includes what the agent did, what instruction it received, the timestamp, and the compliance controls it satisfies. Nothing is shared outside your session unless you activate the Hub relay. You can export or delete your chain at any time.',
              },
              {
                q: 'Is this production-ready right now?',
                a: 'The operating core is live: session management, model discovery, action sealing, the audit chain, CMMC/NIST control mapping, and compliance evidence export are implemented. Desktop binaries and the Microsoft 365 Graph bridge remain in controlled release validation. This page separates what is operational now from what still requires installer access; it does not present a mock interface as a finished capability.',
              },
            ].map(({ q, a }) => (
              <details key={q} className="group py-5">
                <summary className="cursor-pointer text-white font-medium text-base flex items-center justify-between gap-4 list-none">
                  {q}
                  <ChevronRight className="w-4 h-4 text-white/30 group-open:rotate-90 transition-transform flex-shrink-0" />
                </summary>
                <p className="mt-3 text-white/55 text-sm leading-relaxed">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ── CONTROLLED RELEASE ACCESS ─────────────────────────────────────── */}
      <section id="release-access" className="px-6 md:px-12 lg:px-20 py-24 bg-white/[0.02]">
        <div className="max-w-xl mx-auto">
          <div className="text-center mb-10">
            <p className="text-xs font-mono text-emerald-400 tracking-widest mb-3">CONTROLLED DESKTOP RELEASE</p>
            <h2 className="text-3xl font-bold mb-3">Request installer access</h2>
            <p className="text-white/50">The operating core is live. Desktop binaries are distributed while release validation is completed.</p>
          </div>

          {form.success ? (
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              className="text-center py-12 border border-emerald-500/25 bg-emerald-500/8 rounded-xl"
            >
              <CheckCircle className="w-10 h-10 text-emerald-400 mx-auto mb-3" />
              <h3 className="text-xl font-semibold text-emerald-400 mb-2">Installer request received</h3>
              <p className="text-white/45 text-sm">We will follow up with the appropriate release and activation path.</p>
            </motion.div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <div>
                <Label className="text-white/60 text-xs mb-1.5 block">Your name</Label>
                <Input
                  required
                  placeholder="Alex Kim"
                  value={form.name}
                  onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                  className="bg-white/5 border-white/15 text-white placeholder:text-white/25"
                />
              </div>
              <div>
                <Label className="text-white/60 text-xs mb-1.5 block">Email</Label>
                <Input
                  type="email"
                  required
                  placeholder="alex@yourcompany.com"
                  value={form.email}
                  onChange={e => setForm(p => ({ ...p, email: e.target.value }))}
                  className="bg-white/5 border-white/15 text-white placeholder:text-white/25"
                />
              </div>
              <div>
                <Label className="text-white/60 text-xs mb-1.5 block">Operating system</Label>
                <div className="grid grid-cols-3 gap-2">
                  {['windows', 'macos', 'linux'].map(os => (
                    <button
                      key={os}
                      type="button"
                      onClick={() => setForm(p => ({ ...p, os }))}
                      className={`py-2.5 border rounded-lg text-sm font-medium capitalize transition-all ${
                        form.os === os
                          ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-400'
                          : 'border-white/10 bg-white/3 text-white/50 hover:bg-white/6'
                      }`}
                    >
                      {os === 'macos' ? 'macOS' : os.charAt(0).toUpperCase() + os.slice(1)}
                    </button>
                  ))}
                </div>
              </div>
              <Button
                type="submit"
                disabled={form.loading}
                className="w-full h-11 bg-emerald-500 hover:bg-emerald-400 text-black font-semibold mt-2"
              >
                {form.loading ? 'Sending…' : 'Request installer access'}
              </Button>
            </form>
          )}
        </div>
      </section>

      {/* ── FOOTER ───────────────────────────────────────────────────────── */}
      <footer className="px-6 py-8 border-t border-white/8 flex flex-col sm:flex-row items-center justify-between gap-3">
        <p className="font-mono text-xs text-white/25">Guardian Posse © 2026 — Sovereign Desktop Agent · LSOA</p>
        <div className="flex items-center gap-4 font-mono text-xs text-white/25">
          <a href={CANONICAL_PRODUCT_PATH} className="hover:text-white/50 transition-colors">Product architecture</a>
          <span>•</span>
          <span>GP-NP-134</span>
          <span>•</span>
          <span>GP-#2250–#2259</span>
          <span>•</span>
          <a href="mailto:hello@guardianposse.com" className="hover:text-white/50 transition-colors">
            hello@guardianposse.com
          </a>
        </div>
      </footer>
    </div>
  );
}
