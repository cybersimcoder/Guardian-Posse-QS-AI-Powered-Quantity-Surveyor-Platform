import { useEffect, useRef, useState, useCallback } from 'react';
import { PageHeader } from '@/components/fpe/shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Cpu,
  Wifi,
  Home,
  Radio,
  Shield,
  Database,
  Zap,
  Activity,
  Network,
  Server,
  HardDrive,
  Thermometer,
  Antenna,
  CircuitBoard,
  ExternalLink,
  ChevronRight,
  Layers,
  Signal,
  Lock,
  Battery,
  Eye,
  Wrench,
  MapPin,
  Clock,
  BarChart3,
  FileText,
  RefreshCw,
  BookOpen,
  Check,
  Download,
  Trash2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useGetPiNodeFleet, type PiFleetNode } from '@/lib/api';

const _apiBase = () => `${window.location.origin}/api`;

// ── Training Pack types ────────────────────────────────────────────────────────
interface TrainingPack {
  packId: string;
  name: string;
  domain: string;
  description: string | null;
  version: string;
  isInstalled: boolean;
  corpusCount: number;
}

function useTrainingPacks() {
  const [packs, setPacks] = useState<TrainingPack[]>([]);
  const [loading, setLoading] = useState(true);
  const [installingId, setInstallingId] = useState<string | null>(null);

  const fetch_ = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch(`${_apiBase()}/fpe/training-packs`);
      if (res.ok) {
        const data = await res.json() as { packs: TrainingPack[] };
        setPacks(data.packs ?? []);
      }
    } catch { /* no-op */ } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void fetch_(); }, [fetch_]);

  const install = useCallback(async (packId: string) => {
    setInstallingId(packId);
    try {
      const res = await fetch(`${_apiBase()}/fpe/training-packs/${packId}/install`, { method: 'POST' });
      if (res.ok) await fetch_();
    } catch { /* no-op */ } finally {
      setInstallingId(null);
    }
  }, [fetch_]);

  const uninstall = useCallback(async (packId: string) => {
    setInstallingId(packId);
    try {
      const res = await fetch(`${_apiBase()}/fpe/training-packs/${packId}`, { method: 'DELETE' });
      if (res.ok) await fetch_();
    } catch { /* no-op */ } finally {
      setInstallingId(null);
    }
  }, [fetch_]);

  return { packs, loading, installingId, install, uninstall, refresh: fetch_ };
}

/* ─── GPIO Pin Diagram ───────────────────────────────────────────────────────
   Renders a 40-pin Pi header map with colour-coded assigned pins.
   pinMap: array of 40 entries (index 0 = pin 1), each is
   { label, color, used? } — colour is a tailwind-compatible hsl string.
────────────────────────────────────────────────────────────────────────────── */
type PinDef = { label: string; color: string; used?: boolean };

function GpioMap({ pins, title }: { pins: PinDef[]; title?: string }) {
  // 20 rows × 2 cols (pin 1 top-left, pin 2 top-right)
  const rows = Array.from({ length: 20 }, (_, i) => ({
    left: pins[i * 2],
    right: pins[i * 2 + 1],
    nums: [i * 2 + 1, i * 2 + 2],
  }));

  function Pin({ def, num }: { def: PinDef; num: number }) {
    return (
      <div className="flex items-center gap-1">
        <div
          className={cn(
            'h-3.5 w-3.5 rounded-full border transition-all',
            def.used
              ? 'border-current shadow-[0_0_4px_currentColor]'
              : 'opacity-30',
          )}
          style={{ color: def.color, backgroundColor: def.used ? def.color : 'transparent' }}
          title={`Pin ${num}: ${def.label}`}
        />
        <span
          className={cn(
            'font-mono text-[9px] leading-none',
            def.used ? 'text-foreground' : 'text-muted-foreground/40',
          )}
        >
          {def.label.length > 6 ? def.label.slice(0, 6) : def.label}
        </span>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-0.5">
      {title && (
        <div className="mb-1.5 font-mono text-[9px] uppercase tracking-widest text-muted-foreground">
          {title}
        </div>
      )}
      {rows.map((r, i) => (
        <div key={i} className="flex items-center justify-between gap-2">
          <Pin def={r.left} num={r.nums[0]} />
          <span className="font-mono text-[8px] text-muted-foreground/30">
            {r.nums[0]}·{r.nums[1]}
          </span>
          <Pin def={r.right} num={r.nums[1]} />
        </div>
      ))}
    </div>
  );
}

/* ─── Pin helpers ──────────────────────────────────────────────────────────── */
const P_3V3  = { label: '3.3V',  color: 'hsl(38 95% 56%)' };
const P_5V   = { label: '5V',    color: 'hsl(4 72% 55%)' };
const P_GND  = { label: 'GND',   color: 'hsl(215 14% 40%)' };
const P_FREE = { label: '—',     color: 'hsl(215 14% 30%)' };

function gp(label: string, color: string): PinDef { return { label, color, used: true }; }

/* ─── HARVEST-Pi GPIO map (40 pins) ───────────────────────────────────────── */
const HARVEST_PINS: PinDef[] = [
  { ...P_3V3, used: true }, { ...P_5V, used: true },         // 1–2
  gp('SDA', 'hsl(191 75% 48%)'), { ...P_5V, used: false },   // 3–4  (ADC I²C SDA)
  gp('SCL', 'hsl(191 75% 48%)'), { ...P_GND, used: true },   // 5–6  (ADC I²C SCL)
  gp('RTC', 'hsl(265 55% 66%)'), P_FREE,                     // 7–8  (RTC 1-Hz)
  { ...P_GND, used: true }, P_FREE,                           // 9–10
  P_FREE, P_FREE,                                             // 11–12
  P_FREE, { ...P_GND, used: false },                         // 13–14
  P_FREE, P_FREE,                                             // 15–16
  { ...P_3V3, used: false }, gp('RFID', 'hsl(38 95% 56%)'), // 17–18 (RFID IRQ)
  gp('MOSI', 'hsl(150 52% 45%)'), { ...P_GND, used: false }, // 19–20 (weather SPI)
  gp('MISO', 'hsl(150 52% 45%)'), P_FREE,                   // 21–22
  gp('SCLK', 'hsl(150 52% 45%)'), gp('CE0', 'hsl(150 52% 45%)'), // 23–24
  { ...P_GND, used: false }, P_FREE,                         // 25–26
  P_FREE, P_FREE,                                             // 27–28
  P_FREE, { ...P_GND, used: false },                         // 29–30
  P_FREE, P_FREE,                                             // 31–32
  P_FREE, { ...P_GND, used: false },                         // 33–34
  P_FREE, P_FREE,                                             // 35–36
  P_FREE, gp('TXD0', 'hsl(4 72% 55%)'),                     // 37–38 (4G LTE UART TX)
  { ...P_GND, used: true }, gp('RXD0', 'hsl(4 72% 55%)'),   // 39–40 (4G LTE UART RX)
];

/* ─── HUB-Pi GPIO map ─────────────────────────────────────────────────────── */
const HUB_PINS: PinDef[] = [
  { ...P_3V3, used: true }, { ...P_5V, used: true },
  gp('SDA', 'hsl(191 75% 48%)'), { ...P_5V, used: false },
  gp('SCL', 'hsl(191 75% 48%)'), { ...P_GND, used: true },
  P_FREE, P_FREE,
  { ...P_GND, used: false }, P_FREE,
  P_FREE, P_FREE,
  P_FREE, { ...P_GND, used: false },
  P_FREE, P_FREE,
  { ...P_3V3, used: false }, P_FREE,
  gp('MOSI','hsl(265 55% 66%)'), { ...P_GND, used: false },
  gp('MISO','hsl(265 55% 66%)'), P_FREE,
  gp('SCLK','hsl(265 55% 66%)'), gp('CE0','hsl(265 55% 66%)'),
  { ...P_GND, used: false }, P_FREE,
  P_FREE, P_FREE,
  P_FREE, { ...P_GND, used: false },
  P_FREE, P_FREE,
  P_FREE, { ...P_GND, used: false },
  P_FREE, P_FREE,
  gp('UPS', 'hsl(38 95% 56%)'), gp('TXD0','hsl(4 72% 55%)'),
  { ...P_GND, used: true }, gp('RXD0','hsl(4 72% 55%)'),
];

/* ─── MINT-Pi GPIO map ────────────────────────────────────────────────────── */
const MINT_PINS: PinDef[] = [
  { ...P_3V3, used: true }, { ...P_5V, used: true },
  gp('SDA', 'hsl(191 75% 48%)'), { ...P_5V, used: false },
  gp('SCL', 'hsl(191 75% 48%)'), { ...P_GND, used: true },
  P_FREE, P_FREE,
  { ...P_GND, used: false }, P_FREE,
  P_FREE, P_FREE,
  P_FREE, { ...P_GND, used: false },
  P_FREE, P_FREE,
  { ...P_3V3, used: false }, P_FREE,
  gp('MOSI','hsl(150 52% 45%)'), { ...P_GND, used: false },
  gp('MISO','hsl(150 52% 45%)'), P_FREE,
  gp('SCLK','hsl(150 52% 45%)'), gp('CE0','hsl(150 52% 45%)'),
  { ...P_GND, used: false }, P_FREE,
  P_FREE, P_FREE,
  P_FREE, { ...P_GND, used: false },
  P_FREE, gp('RS485','hsl(38 95% 56%)'),
  P_FREE, { ...P_GND, used: false },
  P_FREE, gp('CAN TX','hsl(265 55% 66%)'),
  gp('CAN RX','hsl(265 55% 66%)'), gp('TXD0','hsl(4 72% 55%)'),
  { ...P_GND, used: true }, gp('RXD0','hsl(4 72% 55%)'),
];

/* ─── Service Pi GPIO maps (software-focused; shared pin profile) ─────────── */
const SVC_PI_COMMON: PinDef[] = [
  { ...P_3V3, used: true }, { ...P_5V, used: true },            // 1–2
  gp('SDA', 'hsl(191 75% 48%)'), { ...P_5V, used: false },      // 3–4  OLED I²C SDA
  gp('SCL', 'hsl(191 75% 48%)'), { ...P_GND, used: true },      // 5–6  OLED I²C SCL
  gp('RTC', 'hsl(265 55% 66%)'), P_FREE,                        // 7–8  RTC DS3231
  { ...P_GND, used: true }, P_FREE,                             // 9–10
  gp('LED1', 'hsl(150 52% 45%)'), gp('HWD', 'hsl(4 72% 55%)'), // 11–12 Status LED / Watchdog
  gp('LED2', 'hsl(38 95% 56%)'), { ...P_GND, used: false },     // 13–14 Chain activity LED
  gp('LED3', 'hsl(199 89% 55%)'), P_FREE,                       // 15–16 Alert LED
  { ...P_3V3, used: false }, P_FREE,                            // 17–18
  P_FREE, { ...P_GND, used: false },                            // 19–20
  P_FREE, P_FREE,                                               // 21–22
  P_FREE, P_FREE,                                               // 23–24
  { ...P_GND, used: false }, P_FREE,                            // 25–26
  P_FREE, P_FREE,                                               // 27–28
  P_FREE, { ...P_GND, used: false },                            // 29–30
  P_FREE, P_FREE,                                               // 31–32
  P_FREE, { ...P_GND, used: false },                            // 33–34
  P_FREE, P_FREE,                                               // 35–36
  P_FREE, gp('TXD0', 'hsl(4 72% 55%)'),                        // 37–38 UART Debug
  { ...P_GND, used: true }, gp('RXD0', 'hsl(4 72% 55%)'),      // 39–40 UART Debug
];

/* ─── Card components ─────────────────────────────────────────────────────── */
function CompatTag({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[9px] text-muted-foreground">
      {label}
    </span>
  );
}

function PatentTag({ gp: gpNum }: { gp: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded border border-primary/20 bg-primary/8 px-1.5 py-0.5 font-mono text-[9px] text-primary">
      <Lock className="h-2.5 w-2.5" />
      {gpNum}
    </span>
  );
}

/* ─── Live Fleet Badge ───────────────────────────────────────────────────── */
function LiveFleetBadge({ node }: { node: PiFleetNode | undefined }) {
  if (!node) return null;
  const hbAge = node.lastHeartbeatTs
    ? heartbeatAge(Date.parse(node.lastHeartbeatTs))
    : null;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider',
        node.online
          ? 'bg-[hsl(150_52%_45%/0.15)] text-[hsl(150_52%_55%)]'
          : 'bg-red-500/10 text-red-400',
      )}
      title={`Node: ${node.name} · tier: ${node.tier}${hbAge ? ` · heartbeat ${hbAge}` : ''}`}
    >
      <span
        className={cn(
          'h-1.5 w-1.5 rounded-full',
          node.online ? 'animate-pulse bg-[hsl(150_52%_45%)]' : 'bg-red-400',
        )}
      />
      {node.online ? `Online · ${hbAge ?? '—'}` : 'Offline'}
    </span>
  );
}

function findFleetNode(nodes: PiFleetNode[], tierFragment: string): PiFleetNode | undefined {
  return nodes.find(n => n.tier?.toLowerCase().includes(tierFragment.toLowerCase()));
}

function StatusDot({ status }: { status: 'available' | 'preview' | 'coming-soon' }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider',
        status === 'available' && 'bg-[hsl(150_52%_45%/0.15)] text-[hsl(150_52%_55%)]',
        status === 'preview' && 'bg-primary/10 text-primary',
        status === 'coming-soon' && 'bg-muted text-muted-foreground',
      )}
    >
      <span
        className={cn(
          'h-1.5 w-1.5 rounded-full',
          status === 'available' && 'animate-pulse bg-[hsl(150_52%_45%)]',
          status === 'preview' && 'bg-primary',
          status === 'coming-soon' && 'bg-muted-foreground',
        )}
      />
      {status === 'available' ? 'Available' : status === 'preview' ? 'Preview' : 'Coming Soon'}
    </span>
  );
}

/* ─── Universal GPIO Upgrade Card ────────────────────────────────────────── */
function GpioUpgradeCard({
  icon: Icon,
  name,
  desc,
  spec,
  color,
}: {
  icon: React.ElementType;
  name: string;
  desc: string;
  spec: string;
  color: string;
}) {
  return (
    <div className="group relative flex flex-col gap-3 rounded-lg border border-border bg-card p-4 hover-elevate transition-colors hover:border-primary/30">
      <div className="flex items-start justify-between">
        <div
          className="flex h-9 w-9 items-center justify-center rounded-md border"
          style={{
            borderColor: `${color}33`,
            backgroundColor: `${color}12`,
            color,
          }}
        >
          <Icon className="h-4 w-4" />
        </div>
      </div>
      <div>
        <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-foreground">
          {name}
        </div>
        <div className="mt-1 text-xs text-muted-foreground leading-relaxed">{desc}</div>
      </div>
      <div className="mt-auto font-mono text-[10px] text-muted-foreground/60 border-t border-border pt-2">
        {spec}
      </div>
    </div>
  );
}

/* ─── Service Pi Card — medium-detail card for GP software service nodes ───── */
interface ServicePiCapability { icon: React.ElementType; label: string; desc: string }
interface ServicePiCardProps {
  icon: React.ElementType;
  name: string;
  fam: string;
  gp: string;
  receipt: string;
  status: 'available' | 'preview' | 'coming-soon';
  color: string;
  specs: string[];
  capabilities: ServicePiCapability[];
  telemetry: string;
  scriptId: string;
}
function ServicePiCard({ icon: Icon, name, fam, gp, receipt, status, color, specs, capabilities, telemetry, scriptId }: ServicePiCardProps) {
  return (
    <div className="relative overflow-hidden rounded-xl border bg-card" style={{ borderColor: `${color}33` }}>
      <div className="fpe-sweep pointer-events-none absolute inset-0 opacity-20" />
      <div className="relative flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusDot status={status} />
          <PatentTag gp={`${gp} · ${receipt}`} />
          {specs.map((s) => <CompatTag key={s} label={s} />)}
        </div>
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border"
               style={{ borderColor: `${color}44`, backgroundColor: `${color}12`, color }}>
            <Icon className="h-[18px] w-[18px]" />
          </div>
          <div>
            <div className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground">{fam}</div>
            <h3 className="font-bold tracking-tight text-foreground">{name}</h3>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {capabilities.map((c) => (
            <div key={c.label} className="flex flex-col gap-1 rounded-md border border-border bg-background/40 p-2.5">
              <c.icon className="h-3.5 w-3.5" style={{ color }} />
              <div className="font-mono text-[10px] font-bold text-foreground leading-tight">{c.label}</div>
              <div className="text-[10px] text-muted-foreground leading-tight">{c.desc}</div>
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between rounded-md border px-3 py-2"
             style={{ borderColor: `${color}22`, backgroundColor: `${color}08` }}>
          <span className="font-mono text-[10px] font-bold" style={{ color }}>{receipt}</span>
          <span className="font-mono text-[9px] text-muted-foreground">{telemetry}</span>
        </div>
        <div className="flex items-center justify-between">
          <code className="font-mono text-[9px] text-muted-foreground/40">{scriptId}</code>
          <a href="/kojie-tools"
             className="inline-flex items-center gap-1.5 rounded border border-border px-2 py-1 font-mono text-[10px] text-muted-foreground hover:border-primary/40 hover:text-foreground transition-colors">
            <Download className="h-2.5 w-2.5" />
            KojieHub Script
          </a>
        </div>
      </div>
    </div>
  );
}

const FPE_KEY_STORAGE = 'fpe_kojie_api_key';

/* ─── Authenticated, short-lived Pi installer download ───────────────────── */
function SignedPiDownloadButton({
  target,
  filename,
  label,
}: {
  target: 'fpe-harvest-pi' | 'pentest-pi';
  filename: string;
  label: string;
}) {
  const requiredKeyName = target === 'pentest-pi' ? 'PENTEST_API_KEY' : 'KOJIE_API_KEY';
  const keyStorage = target === 'pentest-pi' ? 'fpe_pentest_api_key' : FPE_KEY_STORAGE;
  const [phase, setPhase]       = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [copied, setCopied]     = useState(false);
  const [err, setErr]           = useState<string | null>(null);
  const [apiKey, setApiKey]     = useState<string>(() =>
    typeof localStorage !== 'undefined' ? (localStorage.getItem(keyStorage) ?? '') : ''
  );
  const [showKey, setShowKey]   = useState(false);
  const [keyInput, setKeyInput] = useState('');

  async function generate() {
    const key = apiKey.trim();
    if (!key) { setShowKey(true); return; }
    setPhase('loading');
    setErr(null);
    try {
      const r = await fetch(
        `${window.location.origin}/api/fpe/pi/script/signed-url?target=${target}`,
        { headers: { Authorization: `Bearer ${key}` } },
      );
      if (!r.ok) {
        const d = await r.json().catch(() => null) as { error?: string } | null;
        // If key was wrong, clear it so user can re-enter
        if (r.status === 401) {
          localStorage.removeItem(keyStorage);
          setApiKey('');
          setShowKey(true);
        }
        throw new Error(d?.error ?? 'Failed to generate install token');
      }
      const d = await r.json() as { scriptUrl: string };
      setSignedUrl(d.scriptUrl);
      setPhase('ready');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Error');
      setPhase('error');
    }
  }

  function saveKey() {
    const k = keyInput.trim();
    if (!k) return;
    localStorage.setItem(keyStorage, k);
    setApiKey(k);
    setKeyInput('');
    setShowKey(false);
  }

  // Key-entry overlay
  if (showKey) {
    return (
      <div className="flex flex-col gap-2 rounded-md border border-border bg-muted/30 p-3">
        <p className="font-mono text-[10px] text-muted-foreground leading-relaxed">
          Enter your <span className="text-foreground">{requiredKeyName}</span> to generate a signed Pi install URL.
          <br />Find it in the Replit Secrets panel — it's stored locally and never sent to any third party.
        </p>
        <div className="flex gap-2">
          <input
            type="password"
            placeholder={`Paste ${requiredKeyName}…`}
            value={keyInput}
            onChange={e => setKeyInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && saveKey()}
            className="flex-1 rounded border border-border bg-background px-2 py-1.5 font-mono text-xs text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-primary/40"
          />
          <Button size="sm" className="font-mono text-xs" onClick={saveKey} disabled={!keyInput.trim()}>
            Save
          </Button>
        </div>
        {err && <p className="font-mono text-[10px] text-destructive">{err}</p>}
      </div>
    );
  }

  if (phase !== 'ready') {
    return (
      <div className="flex flex-col gap-1.5">
        <Button
          size="sm"
          className="gap-1.5 font-mono text-xs bg-primary/90 hover:bg-primary"
          onClick={generate}
          disabled={phase === 'loading'}
        >
          <Download className="h-3.5 w-3.5" />
          {phase === 'loading' ? 'Generating…' : label}
        </Button>
        {phase === 'error' && (
          <p className="font-mono text-[10px] text-destructive leading-tight">{err}</p>
        )}
      </div>
    );
  }

  const curlCmd = `curl -fsSL "${signedUrl}" | bash`;
  return (
    <div className="flex flex-col gap-2 w-full">
      {/* Signed curl one-liner */}
      <div className="rounded-md border border-primary/30 bg-primary/5 p-2.5">
        <div className="font-mono text-[9px] uppercase tracking-wider text-primary mb-1.5 flex items-center gap-1">
          <Check className="h-2.5 w-2.5" />
          Signed · expires 30 min — run on your Pi:
        </div>
        <div className="flex items-start gap-2">
          <code className="font-mono text-[10px] text-foreground/80 break-all flex-1 leading-relaxed">
            {curlCmd}
          </code>
          <button
            onClick={() => {
              void navigator.clipboard.writeText(curlCmd).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              });
            }}
            className="shrink-0 rounded px-2 py-1 font-mono text-[9px] border border-border hover:border-primary/40 text-muted-foreground hover:text-foreground transition-colors"
          >
            {copied ? '✓' : 'Copy'}
          </button>
        </div>
      </div>
      {/* Direct .sh download */}
      <a
        href={signedUrl!}
        download={filename}
        className="inline-flex items-center justify-center gap-1.5 rounded border border-border px-3 py-1.5 font-mono text-[11px] text-foreground hover:border-primary/40 hover:text-primary transition-colors"
      >
        <Download className="h-3 w-3" />
        {filename}
      </a>
      <button
        onClick={() => { setPhase('idle'); setSignedUrl(null); }}
        className="font-mono text-[9px] text-muted-foreground hover:text-foreground transition-colors text-left"
      >
        Regenerate link
      </button>
    </div>
  );
}

function heartbeatAge(lastSeenMs: number): string {
  const ageS = Math.floor((Date.now() - lastSeenMs) / 1000);
  if (ageS < 5)   return 'just now';
  if (ageS < 60)  return `${ageS}s ago`;
  const ageM = Math.floor(ageS / 60);
  if (ageM < 60)  return `${ageM}m ago`;
  return `${Math.floor(ageM / 60)}h ago`;
}
export default function Upgrades() {
  const { data: fleetData } = useGetPiNodeFleet();
  const fleetNodes = fleetData?.nodes ?? [];
  return (
    <div className="flex-1 overflow-y-auto pb-16">
      <PageHeader
        eyebrow="GP Hardware Intelligence Series"
        title="SovereignPi"
        description="The physical intelligence layer for sovereign operations. Each SovereignPi node converts field reality into CRTA-chained evidence — labor presence, network posture, RF spectrum, telemetry streams — feeding directly into the GP audit, compliance, and forward plan record. Field to proof, in hardware."
        actions={
          <a href="https://www.brownfederalservices.com/contact" target="_blank" rel="noopener noreferrer">
            <Button variant="outline" size="sm" className="gap-1.5 font-mono text-xs">
              <ExternalLink className="h-3.5 w-3.5" />
              Inquire via BFS
            </Button>
          </a>
        }
      />

      <div className="space-y-10 px-4 py-6 md:px-8">

        {/* ── Fleet Status ──────────────────────────────────────────────── */}
        <FleetStatusPanel />

        {/* ── Disclosure notice ─────────────────────────────────────────── */}
        <div className="flex items-start gap-3 rounded-lg border border-primary/20 bg-primary/5 px-4 py-3">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <p className="text-xs text-muted-foreground leading-relaxed">
            <span className="font-semibold text-foreground">SovereignPi</span> is a Guardian Posse invented hardware series with assigned GP patent numbers.
            Every node is purpose-engineered to interoperate with the full GP Sovereign Ecosystem —
            CRTA receipt chains, PCM^RTOS codec, VeriGate audit, SpiderClaw CMMC evidence, and Forward Plan Engine
            data feeds. No raw telemetry leaves the sovereign boundary. BFS handles procurement, assembly, and field commissioning.
          </p>
        </div>

        {/* ══════════════════════════════════════════════════════════════════
            HERO — FPE-HARVEST-Pi
        ══════════════════════════════════════════════════════════════════ */}
        <section>
          <div className="mb-3 font-mono text-[10px] font-bold uppercase tracking-widest text-primary">
            ★ SovereignPi Hero Node — Forward Plan Engine
          </div>

          <div className="relative overflow-hidden rounded-xl border border-primary/30 bg-card">
            {/* Sweep animation */}
            <div className="fpe-sweep pointer-events-none absolute inset-0" />

            <div className="grid gap-0 md:grid-cols-[1fr_320px]">
              {/* Left */}
              <div className="flex flex-col gap-5 p-6 md:p-8">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusDot status="available" />
                  <PatentTag gp="GP-#1847 · FPEH-CR" />
                  <CompatTag label="FPE v1.0" />
                  <CompatTag label="Pi 5 · 8GB" />
                  <CompatTag label="SpiderClaw" />
                </div>

                <div>
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-primary/30 bg-primary/10">
                      <Radar className="h-5 w-5 text-primary" />
                    </div>
                    <div>
                      <div className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                        GP — FAM-FPH
                      </div>
                      <h2 className="text-xl font-bold tracking-tight text-foreground">
                        FPE-HARVEST-Pi
                      </h2>
                    </div>
                  </div>
                  <p className="mt-3 max-w-xl text-sm text-muted-foreground leading-relaxed">
                    The field intelligence node for the Forward Plan Engine. Mounts on-site at any construction,
                    decommissioning, or infrastructure project and autonomously harvests physical-world signals —
                    labor presence, equipment utilization, environmental conditions — converting them directly into
                    Earned Value updates pushed to your FPE activity register. Schedule variance is detected in
                    the physical world, not the spreadsheet.
                  </p>
                </div>

                {/* Sensor inputs */}
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {[
                    { icon: Activity,    label: 'Labor Presence',   desc: 'RFID badge scan → activity labor confirmation', color: 'hsl(38 95% 56%)' },
                    { icon: Thermometer, label: 'Weather Station',  desc: 'Temp/humidity/rain → delay risk flags on critical path', color: 'hsl(191 75% 48%)' },
                    { icon: Zap,         label: 'Current Clamp',    desc: 'Equipment power draw → actual utilization vs plan', color: 'hsl(150 52% 45%)' },
                    { icon: Radio,       label: 'Vibration / Acoustic', desc: 'Cure stage gates, compaction confirmation, pour events', color: 'hsl(265 55% 66%)' },
                  ].map((s) => (
                    <div
                      key={s.label}
                      className="flex flex-col gap-1.5 rounded-md border border-border bg-background/50 p-3"
                    >
                      <s.icon className="h-4 w-4" style={{ color: s.color }} />
                      <div className="font-mono text-[10px] font-bold text-foreground leading-tight">
                        {s.label}
                      </div>
                      <div className="text-[10px] text-muted-foreground leading-tight">
                        {s.desc}
                      </div>
                    </div>
                  ))}
                </div>

                {/* HAT stack */}
                <div>
                  <div className="mb-2 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                    HAT Stack
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { label: '4-ch 16-bit ADC HAT',   color: 'hsl(191 75% 48%)' },
                      { label: 'RTC / Secure Clock HAT', color: 'hsl(265 55% 66%)' },
                      { label: '4G LTE Cellular HAT',    color: 'hsl(4 72% 55%)' },
                      { label: 'UPS Battery HAT',        color: 'hsl(150 52% 45%)' },
                      { label: 'RFID Reader HAT',        color: 'hsl(38 95% 56%)' },
                    ].map((h) => (
                      <span
                        key={h.label}
                        className="flex items-center gap-1.5 rounded border px-2 py-1 font-mono text-[10px]"
                        style={{ borderColor: `${h.color}33`, color: h.color, backgroundColor: `${h.color}0d` }}
                      >
                        <Layers className="h-2.5 w-2.5" />
                        {h.label}
                      </span>
                    ))}
                  </div>
                </div>

                {/* FPE data feed */}
                <div className="rounded-md border border-[hsl(150_52%_45%/0.25)] bg-[hsl(150_52%_45%/0.06)] p-3">
                  <div className="mb-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[hsl(150_52%_55%)]">
                    FPE Live Data Feed
                  </div>
                  <div className="grid grid-cols-2 gap-x-6 gap-y-1 sm:grid-cols-3">
                    {[
                      'Activity labour hours → Actual Cost',
                      'Badge presence → % complete',
                      'Equipment uptime → Earned Value',
                      'Rain hours → Float adjustment',
                      'Cure confirmation → Milestone gate',
                      'Power anomaly → Risk register flag',
                    ].map((f) => (
                      <div key={f} className="flex items-start gap-1.5 text-[10px] text-muted-foreground">
                        <ChevronRight className="mt-0.5 h-3 w-3 shrink-0 text-[hsl(150_52%_45%)]" />
                        {f}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap gap-2">
                    <a href="https://www.brownfederalservices.com/contact" target="_blank" rel="noopener noreferrer">
                      <Button size="sm" className="gap-1.5 font-mono text-xs">
                        <ExternalLink className="h-3.5 w-3.5" />
                        Order via BFS
                      </Button>
                    </a>
                    <Button variant="outline" size="sm" className="gap-1.5 font-mono text-xs">
                      <FileText className="h-3.5 w-3.5" />
                      Spec Sheet
                    </Button>
                  </div>
                  <SignedPiDownloadButton
                    target="fpe-harvest-pi"
                    filename="gp-fpe-harvest-pi-install.sh"
                    label="Download Install Script"
                  />
                </div>
              </div>

              {/* Right — GPIO diagram */}
              <div className="hidden border-l border-border bg-background/30 p-6 md:flex md:flex-col md:gap-4">
                <div className="font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  GPIO Map — 40-Pin Header
                </div>
                <GpioMap pins={HARVEST_PINS} />
                <div className="mt-auto space-y-1.5">
                  {[
                    { color: 'hsl(191 75% 48%)', label: 'I²C · ADC HAT' },
                    { color: 'hsl(150 52% 45%)', label: 'SPI · Weather BME688' },
                    { color: 'hsl(265 55% 66%)', label: 'GPIO4 · RTC DS3231' },
                    { color: 'hsl(38 95% 56%)',  label: 'GPIO18 · RFID IRQ' },
                    { color: 'hsl(4 72% 55%)',   label: 'UART · 4G LTE SIM7600' },
                  ].map((l) => (
                    <div key={l.label} className="flex items-center gap-2 font-mono text-[9px] text-muted-foreground">
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: l.color }} />
                      {l.label}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="mb-8 rounded-xl border border-destructive/30 bg-destructive/5 p-5 md:p-6">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-3xl">
              <div className="mb-2 font-mono text-[10px] font-bold uppercase tracking-widest text-destructive">
                Security Operations Package
              </div>
              <h2 className="text-2xl font-bold tracking-tight">Pen Testing Pi</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Deploy the governed Raspberry Pi penetration-testing node with the existing HAK5 device
                integrations, passive and active tool tiers, offline command-and-control, integrity manifest,
                and signed receipt workflow.
              </p>
              <p className="mt-2 font-mono text-[10px] text-muted-foreground">
                Short-lived signed URL · PENTEST_API_KEY authorization required
              </p>
            </div>
            <div className="w-full lg:w-80">
              <SignedPiDownloadButton
                target="pentest-pi"
                filename="gp-pentest-pi-install.sh"
                label="Download Pen Testing Pi"
              />
            </div>
          </div>
        </section>

        {/* ══ Active Intelligence Node ════════════════════════════════════ */}
        <section>
          <div className="mb-1 font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
            Active Intelligence Node
          </div>
          <p className="mb-4 text-sm text-muted-foreground max-w-3xl">
            One sovereign node, fully operational. The Sovereign Pi1 compliance Pi feeds
            real-time CRTA-anchored telemetry into the SACL Agentic Command Loop, driving
            intelligent forward-plan decisions from live field evidence — every epoch sealed
            and dispatched automatically.
          </p>

          <div className="relative overflow-hidden rounded-xl border border-[hsl(150_52%_45%/0.3)] bg-card">
            <div className="fpe-sweep pointer-events-none absolute inset-0" />
            <div className="flex flex-col gap-6 p-6 md:p-8">

              <div className="flex flex-wrap items-center gap-2">
                <StatusDot status="available" />
                <PatentTag gp="GP-#2120 · PIAA-CR" />
                <CompatTag label="Pi 5 · 8GB" />
                <CompatTag label="SpiderClaw" />
                <CompatTag label="SACL LIVE" />
                <LiveFleetBadge node={findFleetNode(fleetNodes, 'pi1')} />
              </div>

              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[hsl(150_52%_45%/0.4)] bg-[hsl(150_52%_45%/0.1)]">
                  <Radio className="h-5 w-5" style={{ color: 'hsl(150 52% 45%)' }} />
                </div>
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                    GP — FAM-PIA · Pi1 Sovereign Compliance
                  </div>
                  <h2 className="text-xl font-bold tracking-tight text-foreground">
                    Sovereign Pi1
                  </h2>
                </div>
              </div>

              <p className="max-w-2xl text-sm text-muted-foreground leading-relaxed">
                The fully deployed compliance and attestation node. Runs the full Guardian Posse
                offline installer stack, streams CRTA-chained posture ticks, WireGuard VPN status,
                and harvest events directly into the Forward Plan Engine via the SACL Agentic
                Command Loop. Past telemetry is analyzed by GPT-4o (SACLG-CR) and pushed as
                actionable forward-plan recommendations into the Action Queue automatically.
              </p>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {([
                  { icon: Shield,    label: 'CRTA-Anchored',  desc: 'Every posture tick sealed and epoch-chained',      color: 'hsl(150 52% 45%)' },
                  { icon: Wifi,      label: 'WireGuard VPN',  desc: 'GP Relay tunnel — ML-KEM-768 PQ protected',        color: 'hsl(191 75% 48%)' },
                  { icon: Activity,  label: 'SACL Live Feed', desc: 'Real-time SSE telemetry → FPE Action Queue',       color: 'hsl(265 55% 66%)' },
                  { icon: Database,  label: 'SpiderClaw',     desc: 'CMMC L1 evidence collected on-device',             color: 'hsl(38 95% 56%)' },
                  { icon: Network,   label: 'VLAN Policy',    desc: 'Subnet segmentation + dnsmasq DNS/DHCP',           color: 'hsl(4 72% 55%)' },
                  { icon: BarChart3, label: 'FPE Data Feed',  desc: 'Harvest events → activity register updates',      color: 'hsl(199 89% 55%)' },
                ] as Array<{ icon: typeof Radio; label: string; desc: string; color: string }>).map((s) => (
                  <div key={s.label} className="flex flex-col gap-1.5 rounded-md border border-border bg-background/50 p-3">
                    <s.icon className="h-4 w-4" style={{ color: s.color }} />
                    <div className="font-mono text-[10px] font-bold text-foreground leading-tight">{s.label}</div>
                    <div className="text-[10px] text-muted-foreground leading-tight">{s.desc}</div>
                  </div>
                ))}
              </div>

              {/* SACL integration panel */}
              <div className="rounded-md border border-[hsl(150_52%_45%/0.25)] bg-[hsl(150_52%_45%/0.06)] p-4">
                <div className="mb-3 font-mono text-[10px] font-bold uppercase tracking-wider text-[hsl(150_52%_55%)]">
                  FAM-SACL Agentic Loop Integration · GP-#2240–#2249
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {[
                    { label: 'Ingest endpoint',  value: 'POST /api/agentic/report' },
                    { label: 'Live SSE feed',     value: 'GET /api/agentic/stream' },
                    { label: 'Command channel',   value: 'GP Relay JWT + HMAC-SHA256' },
                    { label: 'Synthesis model',   value: 'GPT-4o (SACLG-CR)' },
                    { label: 'Seal method',       value: 'SHA-256 CRTA epoch chain' },
                    { label: 'Dispatch receipt',  value: 'SACLQ-CR audit log' },
                  ].map((item) => (
                    <div key={item.label} className="flex items-center gap-2 text-[10px]">
                      <ChevronRight className="h-3 w-3 shrink-0 text-[hsl(150_52%_45%)]" />
                      <span className="text-muted-foreground">{item.label}:</span>
                      <span className="ml-1 font-mono font-bold text-foreground">{item.value}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  className="gap-1.5 font-mono text-xs"
                  onClick={() => { window.location.href = window.location.origin + import.meta.env.BASE_URL.replace(/\/$/, '') + '/agentic'; }}
                >
                  <Activity className="h-3.5 w-3.5" />
                  Agentic Intelligence
                </Button>
                <a href="https://www.brownfederalservices.com/contact" target="_blank" rel="noopener noreferrer">
                  <Button variant="outline" size="sm" className="gap-1.5 font-mono text-xs">
                    <ExternalLink className="h-3.5 w-3.5" />
                    Procure via BFS
                  </Button>
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* ══ GP Service Intelligence Pi Nodes ═══════════════════════════ */}
        <section>
          <div className="mb-1 font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
            GP Service Intelligence Pi Nodes
          </div>
          <p className="mb-4 text-sm text-muted-foreground max-w-3xl leading-relaxed">
            Purpose-engineered Pi nodes for each Guardian Posse software service — running sovereign software stacks at the edge.
            Every node CRTA-seals its own evidence chain, reports live telemetry to the GP Hub, and self-certifies via ARCS™.
            Download the installer script from KojieHub.
          </p>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {([
              {
                icon: Shield,
                name: 'Guardian QS Pi',
                fam: 'FAM-GQS · Guardian QS Service Node',
                gp: 'GP-#2320',
                receipt: 'GQSP-CR',
                status: 'available' as const,
                color: 'hsl(150 52% 45%)',
                specs: ['Pi 5 · 8GB', 'SpiderClaw', 'CRTA'],
                capabilities: [
                  { icon: Shield,   label: 'SpiderClaw CMMC',  desc: 'Local 110-practice evidence collection, sealed on-device' },
                  { icon: Database, label: 'QS Compliance',    desc: 'Project controls, cost tracking, posture reporting' },
                  { icon: Lock,     label: 'CRTA Chain',       desc: 'Every compliance event sealed in tamper-evident epoch chain' },
                  { icon: Eye,      label: 'VeriGate Audit',   desc: 'Document verification + governance receipts at the edge' },
                ],
                telemetry: '/api/pi-telemetry/heartbeat',
                scriptId: 'guardian-qs-pi',
              },
              {
                icon: Activity,
                name: 'SACL Intelligence Pi',
                fam: 'FAM-SACL · Sovereign Agentic Node · GP-#2240',
                gp: 'GP-#2321',
                receipt: 'SACLI-CR',
                status: 'available' as const,
                color: 'hsl(265 55% 66%)',
                specs: ['Pi 5 · 8GB', 'GPT-4o', 'GP Relay'],
                capabilities: [
                  { icon: Activity,  label: 'SACL Loop',       desc: 'Agentic SSE telemetry stream → FPE Action Queue synthesis' },
                  { icon: Zap,       label: 'GPT-4o Analysis', desc: 'Forward-plan recommendations from live field evidence' },
                  { icon: Wifi,      label: 'GP Relay',        desc: 'JWT + HMAC-SHA256 command channel, ML-KEM-768 PQ tunnel' },
                  { icon: Lock,      label: 'SACLQ-CR',        desc: 'Every synthesis cycle cryptographically sealed on-device' },
                ],
                telemetry: '/api/agentic/report',
                scriptId: 'sacl-intelligence-pi',
              },
              {
                icon: Layers,
                name: 'White Label Platform Pi',
                fam: 'FAM-WLP · White Label Governance Node',
                gp: 'GP-#2322',
                receipt: 'WLPP-CR',
                status: 'preview' as const,
                color: 'hsl(199 89% 55%)',
                specs: ['Pi 5 · 8GB', 'VeriGate', 'CRTA'],
                capabilities: [
                  { icon: Layers,    label: 'WLP Governance',  desc: 'Client-facing governance receipts generated on-device' },
                  { icon: Lock,      label: 'CRTA Chain',      desc: 'Chain root for every client delivery, sovereign boundary' },
                  { icon: Shield,    label: 'VeriGate Bridge', desc: 'Document seal + evidence packaging at the edge' },
                  { icon: Wifi,      label: 'Relay Sync',      desc: 'Governance state pushed to GP Hub via GP Relay' },
                ],
                telemetry: '/api/pi-telemetry/heartbeat',
                scriptId: 'white-label-pi',
              },
              {
                icon: Thermometer,
                name: 'HIPAA Wellness Pi',
                fam: 'FAM-HWB · HIPAA Wellness Governance Node',
                gp: 'GP-#2323',
                receipt: 'HWPI-CR',
                status: 'available' as const,
                color: 'hsl(191 75% 48%)',
                specs: ['Pi 5 · 4GB', 'SpiderClaw V2', '45 CFR 164'],
                capabilities: [
                  { icon: Shield,    label: 'HIPAA Posture',   desc: '17 safeguards (§164.308/310/312) assessed continuously on-device' },
                  { icon: Lock,      label: 'SC2PX-CR Events', desc: 'Every PHI access event receipted without touching PHI data' },
                  { icon: Database,  label: '45 CFR Audit',    desc: 'Admin + Physical + Technical safeguard chain sealed locally' },
                  { icon: FileText,  label: 'Edge Contracts',  desc: 'HIPAA auth forms + BAAs generated and CRTA-sealed on-device' },
                ],
                telemetry: '/api/hipaa/event',
                scriptId: 'hipaa-wellness-pi',
              },
              {
                icon: BookOpen,
                name: 'Verified Legal AI Pi',
                fam: 'FAM-VLA · Legal Governance Edge Node',
                gp: 'GP-#2324',
                receipt: 'VLAP-CR',
                status: 'preview' as const,
                color: 'hsl(38 95% 56%)',
                specs: ['Pi 5 · 8GB', 'CIB-CR', 'CRTA Seal'],
                capabilities: [
                  { icon: FileText,  label: 'Legal Review',    desc: 'AI contract review + CIB-CR receipt generated at the edge' },
                  { icon: Lock,      label: 'CRTA Sealing',    desc: 'Every legal output cryptographically sealed on-device' },
                  { icon: Eye,       label: 'Consensus Forge', desc: 'GPT-4o + Claude + Gemini 3-way verdict on key clauses' },
                  { icon: Database,  label: 'Doc Chain',       desc: 'Merkle-rooted evidence package, audit-ready on extraction' },
                ],
                telemetry: '/api/pi-telemetry/heartbeat',
                scriptId: 'verified-legal-pi',
              },
            ] satisfies ServicePiCardProps[]).map((node) => (
              <ServicePiCard key={node.scriptId} {...node} />
            ))}
          </div>
        </section>

        {/* ── Regulation Training Packs ───────────────────────────────────── */}
        <RegulationTrainingPacksSection />
      </div>
    </div>
  );
}

// ── Regulation Training Packs Section ─────────────────────────────────────────
function RegulationTrainingPacksSection() {
  const { packs, loading, installingId, install, uninstall, refresh } = useTrainingPacks();

  const DOMAIN_COLORS: Record<string, string> = {
    'doe':       'border-amber-500/30 bg-amber-500/5 text-amber-400',
    'nrc':       'border-red-500/30 bg-red-500/5 text-red-400',
    'nuclear-dd':'border-orange-500/30 bg-orange-500/5 text-orange-400',
    'ot':        'border-cyan-500/30 bg-cyan-500/5 text-cyan-400',
  };

  return (
    <section>
      <div className="mb-3 font-mono text-[10px] font-bold uppercase tracking-widest text-primary">
        Regulation Training Packs · AI Governer Corpus
      </div>
      <div className="relative overflow-hidden rounded-xl border border-primary/25 bg-card">
        <div className="fpe-sweep pointer-events-none absolute inset-0 opacity-40" />
        <div className="relative p-6 md:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-primary/30 bg-primary/10">
                <BookOpen className="h-6 w-6 text-primary" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-foreground">Regulation Corpus Packs</h3>
                <p className="mt-1 max-w-2xl text-sm text-muted-foreground leading-relaxed">
                  Install domain-specific regulation bundles to activate corpus-aware governance
                  scanning in the AI Governer. Each pack injects exact regulation text — DOE EVMS
                  criteria, NRC inspection procedure excerpts, MARSSIM survey requirements, and
                  OT/CMMC controls — directly into the AI prompt so citations are precise, not inferred.
                </p>
              </div>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="gap-1.5 font-mono text-[10px] shrink-0"
              onClick={() => void refresh()}
            >
              <RefreshCw className="h-3 w-3" />
              Refresh
            </Button>
          </div>

          {loading ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground py-4">
              <RefreshCw className="h-4 w-4 animate-spin" />
              Loading packs…
            </div>
          ) : packs.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border/50 p-6 text-center">
              <Database className="h-8 w-8 text-muted-foreground/40 mx-auto mb-2" />
              <p className="text-sm text-muted-foreground">
                No packs found. Run <code className="text-cyan-400 font-mono text-[11px]">pnpm exec tsx scripts/offline/seed-regulations.ts</code> to seed the corpus.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {packs.map((pack) => {
                const domainCls = DOMAIN_COLORS[pack.domain] ?? 'border-border/40 bg-card/40 text-muted-foreground';
                const isBusy = installingId === pack.packId;
                return (
                  <div
                    key={pack.packId}
                    className={cn(
                      'rounded-xl border p-4 flex flex-col gap-3 transition-all',
                      pack.isInstalled ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-border/40 bg-card/40'
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap mb-1">
                          <span className={cn('rounded-full px-2 py-0.5 font-mono text-[9px] font-bold border', domainCls)}>
                            {pack.domain.toUpperCase()}
                          </span>
                          <span className="font-mono text-[9px] text-muted-foreground">v{pack.version}</span>
                          {pack.isInstalled && (
                            <span className="flex items-center gap-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 font-mono text-[9px] font-bold text-emerald-400">
                              <Check className="h-2.5 w-2.5" /> Installed
                            </span>
                          )}
                        </div>
                        <div className="font-semibold text-sm text-foreground truncate">{pack.name}</div>
                        {pack.description && (
                          <p className="text-[11px] text-muted-foreground mt-1 leading-relaxed line-clamp-2">
                            {pack.description}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-auto">
                      <span className="flex items-center gap-1 font-mono text-[10px] text-muted-foreground">
                        <FileText className="h-3 w-3" />
                        {pack.corpusCount} regulation{pack.corpusCount !== 1 ? 's' : ''} in corpus
                      </span>
                      {pack.isInstalled ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="gap-1.5 font-mono text-[10px] text-destructive hover:text-destructive h-7 px-2.5"
                          disabled={isBusy}
                          onClick={() => void uninstall(pack.packId)}
                        >
                          {isBusy ? <RefreshCw className="h-3 w-3 animate-spin" /> : <Trash2 className="h-3 w-3" />}
                          Uninstall
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          className="gap-1.5 font-mono text-[10px] h-7 px-2.5"
                          disabled={isBusy}
                          onClick={() => void install(pack.packId)}
                        >
                          {isBusy ? <RefreshCw className="h-3 w-3 animate-spin" /> : <Download className="h-3 w-3" />}
                          Install
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="mt-5 rounded-lg border border-border/30 bg-black/20 px-4 py-3 flex items-start gap-2.5">
            <Shield className="h-3.5 w-3.5 text-primary mt-0.5 shrink-0" />
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              Corpus text is stored locally in PostgreSQL and never sent to external AI services unless you use
              cloud-AI mode. In offline mode, regulation excerpts are injected directly into the Ollama prompt on
              your SovereignPi node — no internet required.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ─── Radar icon (re-export for use in this file) ──────────────────────────── */
function Radar({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M19.07 4.93A10 10 0 0 0 6.99 3.34" />
      <path d="M4 6h.01" />
      <path d="M2.29 9.62A10 10 0 1 0 21.31 8.35" />
      <path d="M16.24 7.76A6 6 0 1 0 8.23 16.67" />
      <path d="M12 18h.01" />
      <path d="M17.99 11.66A6 6 0 0 1 15.77 16.67" />
      <circle cx="12" cy="12" r="2" />
      <path d="m13.41 10.59 5.66-5.66" />
    </svg>
  );
}

function tierLabel(tier: string | null): string {
  if (!tier) return 'unknown';
  const t = tier.toLowerCase();
  if (t.includes('turbo'))    return 'turbo';
  if (t.includes('standard')) return 'standard';
  if (t.includes('lite'))     return 'lite';
  return tier;
}

function NodeRow({ node }: { node: PiFleetNode }) {
  const [tick, setTick] = useState(0);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => {
    tickRef.current = setInterval(() => setTick((n) => n + 1), 5000);
    return () => { if (tickRef.current) clearInterval(tickRef.current); };
  }, []);
  void tick; // used to trigger re-render

  const tier = tierLabel(node.tier);
  const heartbeat = node.lastHeartbeatTs
    ? heartbeatAge(new Date(node.lastHeartbeatTs).getTime())
    : null;

  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 border-b border-border/60 px-4 py-2.5 last:border-b-0">
      {/* Status dot + name */}
      <div className="flex items-center gap-2 min-w-[160px]">
        <span
          className={cn(
            'h-2 w-2 shrink-0 rounded-full',
            node.online
              ? 'animate-pulse bg-[hsl(150_52%_45%)]'
              : node.lastHeartbeatTs !== null
                ? 'bg-destructive/70'
                : 'border border-muted-foreground/30 bg-transparent',
          )}
        />
        <span className="font-mono text-xs font-semibold text-foreground">
          {node.name}
        </span>
      </div>

      {/* Tier badge */}
      <span
        className={cn(
          'inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider',
          tier === 'turbo'
            ? 'border-[hsl(265_55%_66%/0.3)] bg-[hsl(265_55%_66%/0.1)] text-[hsl(265_55%_66%)]'
            : tier === 'standard'
              ? 'border-[hsl(191_75%_48%/0.3)] bg-[hsl(191_75%_48%/0.1)] text-[hsl(191_75%_48%)]'
              : 'border-border bg-muted text-muted-foreground',
        )}
      >
        <Cpu className="h-2.5 w-2.5" />
        {tier}
      </span>

      {/* Heartbeat */}
      <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
        <Clock className="h-3 w-3 shrink-0" />
        {heartbeat !== null ? `${heartbeat}` : 'never'}
      </div>

      {/* Firmware */}
      {node.firmwareVersion && (
        <div className="font-mono text-[10px] text-muted-foreground/60">
          fw {node.firmwareVersion}
        </div>
      )}

      {/* Online / offline label */}
      <div className="ml-auto font-mono text-[9px] font-bold uppercase tracking-wider">
        <span
          className={cn(
            node.online
              ? 'text-[hsl(150_52%_55%)]'
              : node.lastHeartbeatTs !== null
                ? 'text-destructive/70'
                : 'text-muted-foreground/50',
          )}
        >
          {node.online ? 'Online' : node.lastHeartbeatTs !== null ? 'Offline' : 'Undeployed'}
        </span>
      </div>
    </div>
  );
}
export function FleetStatusPanel() {
  const { data, isLoading, isError, refetch, isFetching } = useGetPiNodeFleet();

  const nodes = data?.nodes ?? [];
  const onlineCount = nodes.filter((n) => n.online).length;

  return (
    <section>
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
            Fleet Status
          </div>
          {!isLoading && !isError && nodes.length > 0 && (
            <span className="font-mono text-[9px] text-muted-foreground/60">
              {onlineCount}/{nodes.length} online
            </span>
          )}
        </div>
        <button
          onClick={() => void refetch()}
          disabled={isFetching}
          className="flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[9px] text-muted-foreground hover:text-foreground transition-colors disabled:opacity-40"
        >
          <RefreshCw className={cn('h-2.5 w-2.5', isFetching && 'animate-spin')} />
          {isFetching ? 'Polling…' : 'Refresh'}
        </button>
      </div>

      <div className="rounded-lg border border-border bg-card">
        {/* Loading skeleton */}
        {isLoading && (
          <div className="space-y-0">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3 border-b border-border/60 px-4 py-2.5 last:border-b-0">
                <div className="h-2 w-2 animate-pulse rounded-full bg-muted" />
                <div className="h-3 w-36 animate-pulse rounded bg-muted" />
                <div className="ml-auto h-3 w-16 animate-pulse rounded bg-muted" />
              </div>
            ))}
          </div>
        )}

        {/* Error state */}
        {!isLoading && isError && (
          <div className="flex items-center gap-2.5 px-4 py-3 text-xs text-muted-foreground">
            <span className="h-2 w-2 shrink-0 rounded-full bg-destructive/70" />
            No nodes registered — API server unreachable.
          </div>
        )}

        {/* Empty (no nodes in registry — shouldn't happen with seed data) */}
        {!isLoading && !isError && nodes.length === 0 && (
          <div className="flex items-center gap-2.5 px-4 py-3 text-xs text-muted-foreground">
            <span className="h-2 w-2 shrink-0 rounded-full border border-muted-foreground/30 bg-transparent" />
            No nodes registered yet — deploy a Pi node to see fleet status here.
          </div>
        )}

        {/* Node rows */}
        {!isLoading && !isError && nodes.length > 0 && (
          <div>
            {nodes.map((node) => (
              <NodeRow key={node.id} node={node} />
            ))}
          </div>
        )}

        {/* Poll interval note */}
        {!isLoading && (
          <div className="border-t border-border px-4 py-1.5 font-mono text-[9px] text-muted-foreground/40">
            Auto-refreshes every 30 s · GET /api/pi-node/fleet
          </div>
        )}
      </div>
    </section>
  );
}
