import { useEffect, useRef, useState } from 'react';
import { PageHeader } from '@/components/fpe/shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Cpu,
  Wifi,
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
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useGetPiNodeStatus } from '@/lib/api';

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

function heartbeatAge(lastSeenMs: number): string {
  const ageS = Math.floor((Date.now() - lastSeenMs) / 1000);
  if (ageS < 5)   return 'just now';
  if (ageS < 60)  return `${ageS}s ago`;
  const ageM = Math.floor(ageS / 60);
  if (ageM < 60)  return `${ageM}m ago`;
  return `${Math.floor(ageM / 60)}h ago`;
}
export default function Upgrades() {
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
                  <StatusDot status="preview" />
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

        {/* ══════════════════════════════════════════════════════════════════
            SovereignPi Node Lineup
        ══════════════════════════════════════════════════════════════════ */}
        <section>
          <div className="mb-1 font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
            SovereignPi Node Lineup
          </div>
          <p className="mb-4 text-sm text-muted-foreground">
            Six purpose-built nodes. Each one bridges an existing GP patent family into physical hardware — extending the sovereign proof chain from the cloud all the way to the field.
          </p>

          <div className="grid gap-4 sm:grid-cols-2">

            {/* HUB-Pi Pro */}
            <div className="flex flex-col gap-4 rounded-lg border border-border bg-card p-5 hover-elevate">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-md border border-[hsl(38_95%_56%/0.3)] bg-[hsl(38_95%_56%/0.1)]">
                    <Server className="h-4 w-4 text-primary" />
                  </div>
                  <div>
                    <div className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground">
                      GP-#1848 · GHUB-CR
                    </div>
                    <div className="font-bold text-sm text-foreground">GP-HUB-Pi Pro</div>
                  </div>
                </div>
                <StatusDot status="preview" />
              </div>

              <p className="text-xs text-muted-foreground leading-relaxed">
                The sovereign command node for the entire GP Pi fleet. Hosts Forward Plan Engine,
                SpiderClaw, MINT networking, and PCM^RTOS locally with NVMe persistence. Bridges
                all field nodes via PoE+ and provides 5G uplink for remote-site deployments.
                4-hour UPS runtime survives grid interruptions.
              </p>

              <div className="grid grid-cols-2 gap-2">
                {[
                  { icon: HardDrive, label: '1TB NVMe SSD HAT', color: 'hsl(38 95% 56%)' },
                  { icon: Network,   label: 'Quad-Ethernet HAT', color: 'hsl(191 75% 48%)' },
                  { icon: Signal,    label: '5G Dual-SIM HAT',   color: 'hsl(4 72% 55%)' },
                  { icon: Battery,   label: 'UPS HAT — 4hr',     color: 'hsl(150 52% 45%)' },
                  { icon: Zap,       label: 'PoE+ Out HAT',      color: 'hsl(265 55% 66%)' },
                  { icon: Lock,      label: 'ATECC608 Crypto HAT', color: 'hsl(38 95% 56%)' },
                ].map((h) => (
                  <div key={h.label} className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                    <h.icon className="h-3 w-3 shrink-0" style={{ color: h.color }} />
                    {h.label}
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-1.5 border-t border-border pt-3">
                <CompatTag label="FPE" />
                <CompatTag label="SpiderClaw" />
                <CompatTag label="PCM^RTOS" />
                <CompatTag label="MINT" />
                <CompatTag label="VeriGate" />
                <PatentTag gp="GP-#1848" />
              </div>
            </div>

            {/* MINT-Pi Industrial */}
            <div className="flex flex-col gap-4 rounded-lg border border-border bg-card p-5 hover-elevate">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-md border border-[hsl(191_75%_48%/0.3)] bg-[hsl(191_75%_48%/0.1)]">
                    <Network className="h-4 w-4 text-accent" />
                  </div>
                  <div>
                    <div className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground">
                      GP-#1849 · MNTX-CR · FAM-MNT
                    </div>
                    <div className="font-bold text-sm text-foreground">MINT-Pi Industrial</div>
                  </div>
                </div>
                <StatusDot status="available" />
              </div>

              <p className="text-xs text-muted-foreground leading-relaxed">
                Extends FAM-MNT MINT Networking into the industrial Purdue stack. A Pi 5 adjacent
                to any vendor L3 distribution switch gains RS-485/Modbus for PLC/HMI polling and
                CAN bus for machinery telemetry — no switch firmware changes, no VPN, one GP relay
                credential. DIN-rail enclosure compatible.
              </p>

              <div className="grid grid-cols-2 gap-2">
                {[
                  { icon: Cpu,        label: 'RS-485 / Modbus HAT', color: 'hsl(191 75% 48%)' },
                  { icon: CircuitBoard, label: 'CAN Bus HAT',       color: 'hsl(150 52% 45%)' },
                  { icon: Network,    label: 'Quad-Ethernet HAT',   color: 'hsl(38 95% 56%)' },
                  { icon: Zap,        label: 'PoE HAT — DIN mount', color: 'hsl(265 55% 66%)' },
                  { icon: Lock,       label: 'MNTLS Sovereignty',   color: 'hsl(191 75% 48%)' },
                  { icon: Eye,        label: 'SNMPv3 / RESTCONF',   color: 'hsl(4 72% 55%)' },
                ].map((h) => (
                  <div key={h.label} className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                    <h.icon className="h-3 w-3 shrink-0" style={{ color: h.color }} />
                    {h.label}
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-1.5 border-t border-border pt-3">
                <CompatTag label="MINT Networking" />
                <CompatTag label="Cisco / Arista / HP" />
                <CompatTag label="Modbus RTU" />
                <CompatTag label="CAN ISO-11898" />
                <PatentTag gp="GP-#1849" />
              </div>
            </div>

            {/* PenTest-Pi Elite */}
            <div className="flex flex-col gap-4 rounded-lg border border-border bg-card p-5 hover-elevate">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-md border border-[hsl(4_72%_55%/0.3)] bg-[hsl(4_72%_55%/0.1)]">
                    <Shield className="h-4 w-4 text-destructive" />
                  </div>
                  <div>
                    <div className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground">
                      GP-#1850 · PTEX-CR · FAM-PTP
                    </div>
                    <div className="font-bold text-sm text-foreground">PenTest-Pi Elite</div>
                  </div>
                </div>
                <StatusDot status="preview" />
              </div>

              <p className="text-xs text-muted-foreground leading-relaxed">
                Extends the FAM-PTP Pen Testing family into hardware attack surface assessment.
                Adds RF spectrum capture (50 MHz–2 GHz), logic analysis, JTAG/SWD embedded debug,
                and a 7-port HAK5 ecosystem dock. All captures are PCAP-hashed and CRTA-chained
                back to the GP audit trail.
              </p>

              <div className="grid grid-cols-2 gap-2">
                {[
                  { icon: Radio,        label: 'SDR HAT 50MHz–2GHz',  color: 'hsl(4 72% 55%)' },
                  { icon: CircuitBoard, label: 'Logic Analyzer HAT 8ch', color: 'hsl(38 95% 56%)' },
                  { icon: Wrench,       label: 'JTAG / SWD Debug HAT', color: 'hsl(265 55% 66%)' },
                  { icon: Cpu,          label: 'HAK5 USB Hub Dock',    color: 'hsl(191 75% 48%)' },
                  { icon: Eye,          label: 'PCAP auto-hash chain', color: 'hsl(150 52% 45%)' },
                  { icon: Lock,         label: 'CRTA pentest receipts', color: 'hsl(4 72% 55%)' },
                ].map((h) => (
                  <div key={h.label} className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                    <h.icon className="h-3 w-3 shrink-0" style={{ color: h.color }} />
                    {h.label}
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-1.5 border-t border-border pt-3">
                <CompatTag label="FAM-PTP" />
                <CompatTag label="HAK5 Ecosystem" />
                <CompatTag label="RTL-SDR" />
                <CompatTag label="OpenOCD" />
                <PatentTag gp="GP-#1850" />
              </div>
            </div>

            {/* PCM-SIGNAL-Pi */}
            <div className="flex flex-col gap-4 rounded-lg border border-border bg-card p-5 hover-elevate">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-md border border-[hsl(265_55%_66%/0.3)] bg-[hsl(265_55%_66%/0.1)]">
                    <BarChart3 className="h-4 w-4" style={{ color: 'hsl(265 55% 66%)' }} />
                  </div>
                  <div>
                    <div className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground">
                      GP-#1851 · PCMS-CR · FAM-PCM4
                    </div>
                    <div className="font-bold text-sm text-foreground">PCM-SIGNAL-Pi</div>
                  </div>
                </div>
                <StatusDot status="coming-soon" />
              </div>

              <p className="text-xs text-muted-foreground leading-relaxed">
                A real-time telemetry compression node. Runs PCM^RTOS on-device to deliver 16:1
                compression of analog sensor streams before relay, with sub-millisecond WCET-bounded
                processing. 16-channel 24-bit ADC and CAN bus HATs feed directly into the
                PCM codec pipeline.
              </p>

              <div className="grid grid-cols-2 gap-2">
                {[
                  { icon: Cpu,       label: '16-ch 24-bit ADC HAT', color: 'hsl(265 55% 66%)' },
                  { icon: Signal,    label: 'CAN Bus HAT ISO-11898', color: 'hsl(191 75% 48%)' },
                  { icon: Zap,       label: 'PCM^RTOS codec on-device', color: 'hsl(38 95% 56%)' },
                  { icon: Clock,     label: 'WCET-bounded gates',    color: 'hsl(150 52% 45%)' },
                  { icon: Database,  label: '16:1 compression ratio',color: 'hsl(265 55% 66%)' },
                  { icon: Lock,      label: 'CRTA telemetry chain',  color: 'hsl(4 72% 55%)' },
                ].map((h) => (
                  <div key={h.label} className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                    <h.icon className="h-3 w-3 shrink-0" style={{ color: h.color }} />
                    {h.label}
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-1.5 border-t border-border pt-3">
                <CompatTag label="PCM^RTOS" />
                <CompatTag label="FAM-PCM4" />
                <CompatTag label="Nucleus" />
                <CompatTag label="CRTA" />
                <PatentTag gp="GP-#1851" />
              </div>
            </div>

            {/* PostQuantum-Pi */}
            <div className="flex flex-col gap-4 rounded-lg border border-border bg-card p-5 hover-elevate">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-md border border-[hsl(150_52%_45%/0.3)] bg-[hsl(150_52%_45%/0.1)]">
                    <Lock className="h-4 w-4" style={{ color: 'hsl(150 52% 45%)' }} />
                  </div>
                  <div>
                    <div className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground">
                      GP-#1852 · PQPI-CR · FAM-PQE
                    </div>
                    <div className="font-bold text-sm text-foreground">PostQuantum-Pi</div>
                  </div>
                </div>
                <StatusDot status="coming-soon" />
              </div>

              <p className="text-xs text-muted-foreground leading-relaxed">
                Extends FAM-PQE into dedicated field hardware. Runs an ML-KEM-768 key vault and
                ML-DSA-65 signing engine on a hardened Pi 5 with ATECC608B secure element.
                Enforces post-quantum comms for every node in the SovereignPi fleet — no
                classical-only channels permitted after commissioning. Air-gap bridge mode
                supported via USB sealed asset transfer.
              </p>

              <div className="grid grid-cols-2 gap-2">
                {[
                  { icon: Lock,        label: 'ML-KEM-768 key vault',    color: 'hsl(150 52% 45%)' },
                  { icon: Shield,      label: 'ML-DSA-65 signing engine', color: 'hsl(191 75% 48%)' },
                  { icon: Cpu,         label: 'ATECC608B secure element', color: 'hsl(38 95% 56%)' },
                  { icon: HardDrive,   label: 'Sealed asset USB bridge',  color: 'hsl(265 55% 66%)' },
                  { icon: Eye,         label: 'PQ-only channel gate',     color: 'hsl(150 52% 45%)' },
                  { icon: Activity,    label: 'SIEM bridge + C2 dispatch', color: 'hsl(4 72% 55%)' },
                ].map((h) => (
                  <div key={h.label} className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                    <h.icon className="h-3 w-3 shrink-0" style={{ color: h.color }} />
                    {h.label}
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-1.5 border-t border-border pt-3">
                <CompatTag label="FAM-PQE" />
                <CompatTag label="ML-KEM-768" />
                <CompatTag label="ML-DSA-65" />
                <CompatTag label="CNSA 2.0" />
                <PatentTag gp="GP-#1852" />
              </div>
            </div>

            {/* CMMC-Pi */}
            <div className="flex flex-col gap-4 rounded-lg border border-border bg-card p-5 hover-elevate">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-md border border-[hsl(38_95%_56%/0.3)] bg-[hsl(38_95%_56%/0.1)]">
                    <Eye className="h-4 w-4 text-primary" />
                  </div>
                  <div>
                    <div className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground">
                      GP-#1853 · CCPI-CR · FAM-SCA
                    </div>
                    <div className="font-bold text-sm text-foreground">CMMC-Pi</div>
                  </div>
                </div>
                <StatusDot status="preview" />
              </div>

              <p className="text-xs text-muted-foreground leading-relaxed">
                A dedicated SpiderClaw compliance node that continuously scans the local OT/IT
                network against CMMC L1 and L2 practices — without routing traffic off-premises.
                Each scan cycle generates CRTA-chained evidence receipts that feed directly into
                the SpiderClaw evidence hub. Replaces ad-hoc manual assessments with a
                always-on, provable compliance heartbeat at the edge.
              </p>

              <div className="grid grid-cols-2 gap-2">
                {[
                  { icon: Eye,       label: 'CMMC L1 + L2 practice scan', color: 'hsl(38 95% 56%)' },
                  { icon: Network,   label: 'Local OT/IT network scope',   color: 'hsl(191 75% 48%)' },
                  { icon: Lock,      label: 'CRTA evidence receipts',      color: 'hsl(150 52% 45%)' },
                  { icon: Database,  label: 'SpiderClaw evidence feed',    color: 'hsl(265 55% 66%)' },
                  { icon: Clock,     label: 'Continuous 24/7 heartbeat',   color: 'hsl(38 95% 56%)' },
                  { icon: FileText,  label: 'On-device assessment report', color: 'hsl(4 72% 55%)' },
                ].map((h) => (
                  <div key={h.label} className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                    <h.icon className="h-3 w-3 shrink-0" style={{ color: h.color }} />
                    {h.label}
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-1.5 border-t border-border pt-3">
                <CompatTag label="SpiderClaw" />
                <CompatTag label="CMMC L1/L2" />
                <CompatTag label="110 Practices" />
                <CompatTag label="CRTA" />
                <PatentTag gp="GP-#1853" />
              </div>
            </div>

          </div>
        </section>

        {/* ══════════════════════════════════════════════════════════════════
            Universal GPIO Upgrade Cards
        ══════════════════════════════════════════════════════════════════ */}
        <section>
          <div className="mb-1 font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
            SovereignPi Universal HAT Upgrades
          </div>
          <p className="mb-4 text-sm text-muted-foreground">
            Drop-in HAT upgrades compatible with every SovereignPi node. Stack as needed — each HAT is
            inventoried in the CRTA asset register at commissioning.
          </p>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <GpioUpgradeCard
              icon={Zap}
              name="PoE HAT"
              desc="Power over Ethernet — eliminates separate power supply. Deploy anywhere with a Cat-6 run."
              spec="IEEE 802.3af/at · 5V/4A max"
              color="hsl(38 95% 56%)"
            />
            <GpioUpgradeCard
              icon={HardDrive}
              name="NVMe HAT"
              desc="Replace the microSD with a PCIe Gen 3 NVMe SSD. 100× the IOPS, eliminates wear-out failures."
              spec="PCIe M.2 2230/2242 · up to 2TB"
              color="hsl(191 75% 48%)"
            />
            <GpioUpgradeCard
              icon={Clock}
              name="RTC HAT"
              desc="Hardware real-time clock with battery backup. Maintains CRTA-grade timestamps through power loss."
              spec="DS3231 · ±2ppm accuracy · CR2032"
              color="hsl(265 55% 66%)"
            />
            <GpioUpgradeCard
              icon={Lock}
              name="Crypto HAT"
              desc="ATECC608B secure element for hardware key storage. Private keys never leave silicon."
              spec="ATECC608B · ECC P-256 / SHA-256 · I²C"
              color="hsl(150 52% 45%)"
            />
            <GpioUpgradeCard
              icon={Signal}
              name="5G / LTE HAT"
              desc="Cellular uplink for remote sites and air-gap bridge. Dual SIM, automatic failover."
              spec="SIM7600 / RM520N · 4G/5G · GPS"
              color="hsl(4 72% 55%)"
            />
            <GpioUpgradeCard
              icon={Battery}
              name="UPS HAT"
              desc="Uninterruptible power supply with graceful-shutdown trigger. 4+ hour runtime on Pi 5."
              spec="18650 cells · I²C fuel gauge · 5V/5A"
              color="hsl(38 95% 56%)"
            />
          </div>
        </section>

        {/* ══════════════════════════════════════════════════════════════════
            Architecture — How it connects
        ══════════════════════════════════════════════════════════════════ */}
        <section>
          <div className="mb-1 font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
            SovereignPi Ecosystem Architecture
          </div>
          <p className="mb-4 text-sm text-muted-foreground">
            Every SovereignPi node routes CRTA receipts through the GP sovereign chain. No raw telemetry,
            no unauthenticated uplink — the proof chain starts at the physical sensor.
          </p>

          <div className="relative overflow-hidden rounded-lg border border-border bg-card p-6">
            {/* Flow diagram */}
            <div className="flex flex-col items-center gap-0">

              {/* Top row — field nodes */}
              <div className="flex w-full flex-wrap justify-center gap-3">
                {[
                  { name: 'FPE-HARVEST-Pi',   icon: Activity,  color: 'hsl(38 95% 56%)',  desc: 'EV data · labour · weather' },
                  { name: 'MINT-Pi Indust.',  icon: Network,   color: 'hsl(191 75% 48%)', desc: 'OT segments · Modbus · CAN' },
                  { name: 'PenTest-Pi Elite', icon: Shield,    color: 'hsl(4 72% 55%)',   desc: 'RF · PCAP · JTAG scan' },
                  { name: 'PCM-SIGNAL-Pi',   icon: BarChart3,  color: 'hsl(265 55% 66%)', desc: '16-ch ADC · compressed feed' },
                  { name: 'PostQuantum-Pi',   icon: Lock,      color: 'hsl(150 52% 45%)', desc: 'ML-KEM-768 · PQ key vault' },
                  { name: 'CMMC-Pi',          icon: Eye,       color: 'hsl(38 95% 56%)',  desc: 'L1/L2 scan · CRTA receipts' },
                ].map((node) => (
                  <div
                    key={node.name}
                    className="flex flex-col items-center gap-1.5 rounded-md border px-3 py-2.5 text-center"
                    style={{ borderColor: `${node.color}33`, backgroundColor: `${node.color}0a` }}
                  >
                    <node.icon className="h-4 w-4" style={{ color: node.color }} />
                    <div className="font-mono text-[10px] font-bold" style={{ color: node.color }}>
                      {node.name}
                    </div>
                    <div className="text-[9px] text-muted-foreground">{node.desc}</div>
                  </div>
                ))}
              </div>

              {/* Connector arrows down to hub */}
              <div className="flex h-8 w-full items-center justify-center">
                <div className="h-full w-px border-l border-dashed border-border" />
              </div>

              {/* Hub */}
              <div className="flex w-full max-w-xs flex-col items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/8 px-4 py-3 text-center">
                <Server className="h-5 w-5 text-primary" />
                <div className="font-mono text-[11px] font-bold text-primary">GP-HUB-Pi Pro</div>
                <div className="text-[9px] text-muted-foreground">
                  Local relay · CRTA chain · NVMe persistence · PoE+ fleet power
                </div>
              </div>

              {/* Connector down to cloud */}
              <div className="flex h-8 w-full items-center justify-center">
                <div className="h-full w-px border-l border-dashed border-border" />
              </div>

              {/* Cloud services */}
              <div className="flex w-full flex-wrap justify-center gap-3">
                {[
                  { name: 'Forward Plan Engine', icon: MapPin,   color: 'hsl(38 95% 56%)' },
                  { name: 'VeriGate Audit',       icon: Lock,    color: 'hsl(150 52% 45%)' },
                  { name: 'SpiderClaw CMMC',      icon: Eye,     color: 'hsl(191 75% 48%)' },
                  { name: 'GP Relay / Hub',       icon: Wifi,    color: 'hsl(265 55% 66%)' },
                ].map((svc) => (
                  <div
                    key={svc.name}
                    className="flex items-center gap-1.5 rounded-md border border-border bg-background/60 px-2.5 py-1.5"
                  >
                    <svc.icon className="h-3 w-3" style={{ color: svc.color }} />
                    <span className="font-mono text-[10px] text-muted-foreground">{svc.name}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Annotation */}
            <p className="mt-4 text-center font-mono text-[9px] text-muted-foreground/50">
              All inter-node traffic is CRTA-receipt-chained · No raw telemetry escapes the sovereign boundary
            </p>
          </div>
        </section>

        {/* CTA */}
        <section className="flex flex-col items-center gap-3 rounded-lg border border-border bg-card px-6 py-8 text-center">
          <div className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
            Deploy SovereignPi
          </div>
          <h3 className="text-lg font-bold text-foreground">
            The mission is in hardware now. Let's put it in the field.
          </h3>
          <p className="max-w-lg text-sm text-muted-foreground">
            SovereignPi nodes are procured, assembled, firmware-commissioned, and field-deployed
            by Brown Federal Services. Every node arrives pre-registered in the GP sovereign chain,
            ready to generate provable evidence from the moment it powers on.
          </p>
          <a href="https://www.brownfederalservices.com/contact" target="_blank" rel="noopener noreferrer">
            <Button className="mt-1 gap-2 font-mono">
              <ExternalLink className="h-4 w-4" />
              Contact Brown Federal Services
            </Button>
          </a>
        </section>

      </div>
    </div>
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

export function FleetStatusPanel() {
  const { data, isLoading, isError, dataUpdatedAt, refetch, isFetching } =
    useGetPiNodeStatus();

  // Track last successful poll timestamp for heartbeat display
  const [lastSeen, setLastSeen] = useState<number | null>(null);
  const [tick, setTick] = useState(0);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Update lastSeen whenever we get fresh data
  useEffect(() => {
    if (dataUpdatedAt > 0) setLastSeen(dataUpdatedAt);
  }, [dataUpdatedAt]);

  // Re-render every 5s so the "X ago" label stays live
  useEffect(() => {
    tickRef.current = setInterval(() => setTick((n) => n + 1), 5000);
    return () => { if (tickRef.current) clearInterval(tickRef.current); };
  }, []);

  // Determine if we have a real node registered (hwProfile present)
  const hasNode = data?.dataQuality?.hwProfile === true;
  const isOnline = data?.ok === true && hasNode;
  const boardName = data?.hardware?.boardModel ?? 'Pi Node';
  const tier = tierLabel(data?.hardware?.tier ?? data?.codebook?.tier ?? null);
  const firmwareVersion = data?.patch?.currentVersion ?? null;

  return (
    <section>
      <div className="mb-2 flex items-center justify-between">
        <div className="font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
          Fleet Status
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
          <div className="flex items-center gap-3 px-4 py-3">
            <div className="h-2.5 w-2.5 animate-pulse rounded-full bg-muted" />
            <div className="h-3 w-32 animate-pulse rounded bg-muted" />
            <div className="ml-auto h-3 w-20 animate-pulse rounded bg-muted" />
          </div>
        )}

        {/* Error state */}
        {!isLoading && isError && (
          <div className="flex items-center gap-2.5 px-4 py-3 text-xs text-muted-foreground">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-destructive/70" />
            Unable to reach status endpoint — check API server connectivity.
          </div>
        )}

        {/* No nodes */}
        {!isLoading && !isError && !hasNode && (
          <div className="flex items-center gap-2.5 px-4 py-3 text-xs text-muted-foreground">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full border border-muted-foreground/30 bg-transparent" />
            No nodes registered yet — deploy a Pi node to see fleet status here.
          </div>
        )}

        {/* Node row */}
        {!isLoading && !isError && hasNode && (
          <div className="flex flex-col gap-1 px-4 py-3">
            {/* Row 1 — name + online/offline status */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className={cn(
                    'h-2.5 w-2.5 shrink-0 rounded-full',
                    isOnline
                      ? 'animate-pulse bg-[hsl(150_52%_45%)]'
                      : 'bg-destructive/70',
                  )}
                />
                <span className="truncate font-mono text-xs font-semibold text-foreground">
                  {boardName}
                </span>
              </div>
              {/* Online / offline label — always on first row, right side */}
              <span
                className={cn(
                  'shrink-0 font-mono text-[9px] font-bold uppercase tracking-wider',
                  isOnline ? 'text-[hsl(150_52%_55%)]' : 'text-destructive/70',
                )}
              >
                {isOnline ? 'Online' : 'Offline'}
              </span>
            </div>

            {/* Row 2 — heartbeat age + tier badge + firmware */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {/* Heartbeat age */}
              <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                <Clock className="h-3 w-3 shrink-0" />
                <span>
                  {lastSeen !== null
                    ? `Last heartbeat: ${heartbeatAge(lastSeen)}`
                    : 'Awaiting first poll…'}
                </span>
              </div>

              {/* Hardware tier badge */}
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

              {/* Firmware version */}
              {firmwareVersion && (
                <span className="font-mono text-[10px] text-muted-foreground/70">
                  fw {firmwareVersion}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Poll interval note */}
        {!isLoading && (
          <div className="border-t border-border px-4 py-1.5 font-mono text-[9px] text-muted-foreground/40">
            Auto-refreshes every 30 s · GET /api/pi-node/status
          </div>
        )}
      </div>
    </section>
  );
}
