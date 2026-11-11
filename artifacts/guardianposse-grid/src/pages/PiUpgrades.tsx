/**
 * Hardware Upgrades — GP PCM^RTOS Pi Catalog
 *
 * Five purpose-built Pi nodes for the GP sovereign ecosystem.
 * Discoverable from PiGovernanceModal and the main hub nav.
 *
 * STRICT-HONESTY: all nodes reference GP patent numbers in the
 * "preparing / submitted" stage. BFS handles procurement & assembly.
 */

import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import {
  Cpu,
  Radio,
  Shield,
  Database,
  Zap,
  Activity,
  Network,
  Server,
  HardDrive,
  Thermometer,
  CircuitBoard,
  ExternalLink,
  ChevronRight,
  Layers,
  Signal,
  Lock,
  Battery,
  Eye,
  Wrench,
  BarChart3,
  Clock,
  AlertTriangle,
  ArrowRight,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { API_BASE } from "@/lib/api";

// ── Helpers ───────────────────────────────────────────────────────────────────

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

type StatusValue = "available" | "preview" | "coming-soon";

function StatusDot({ status }: { status: StatusValue }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider",
        status === "available" && "bg-emerald-400/15 text-emerald-400",
        status === "preview" && "bg-primary/10 text-primary",
        status === "coming-soon" && "bg-muted text-muted-foreground"
      )}
    >
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          status === "available" && "animate-pulse bg-emerald-400",
          status === "preview" && "bg-primary",
          status === "coming-soon" && "bg-muted-foreground"
        )}
      />
      {status === "available"
        ? "Available"
        : status === "preview"
        ? "Preview"
        : "Coming Soon"}
    </span>
  );
}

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
    <div className="group relative flex flex-col gap-3 rounded-lg border border-border bg-card/60 p-4 transition-colors hover:border-primary/30">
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
      <div>
        <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-foreground">
          {name}
        </div>
        <div className="mt-1 text-xs text-muted-foreground leading-relaxed">
          {desc}
        </div>
      </div>
      <div className="mt-auto border-t border-border pt-2 font-mono text-[10px] text-muted-foreground/60">
        {spec}
      </div>
    </div>
  );
}

// ── Five Pi nodes ─────────────────────────────────────────────────────────────

const PI_NODES = [
  {
    id: "harvest",
    gp: "GP-#1847 · FPEH-CR · FAM-FPH",
    name: "GP-HARVEST-Pi™",
    status: "preview" as StatusValue,
    iconColor: "hsl(38 95% 56%)",
    desc: "On-site field intelligence node. Harvests physical-world signals — labor presence (RFID), weather, equipment power draw, vibration — converting them into GP-chained governance receipts. Feeds live earned-value data to any GP hub or Forward Plan Engine instance.",
    hats: [
      { icon: Thermometer, label: "4-ch 16-bit ADC HAT",    color: "hsl(191 75% 48%)" },
      { icon: Clock,       label: "RTC / Secure Clock HAT", color: "hsl(265 55% 66%)" },
      { icon: Radio,       label: "4G LTE Cellular HAT",    color: "hsl(4 72% 55%)" },
      { icon: Battery,     label: "UPS Battery HAT",        color: "hsl(150 52% 45%)" },
      { icon: Cpu,         label: "RFID Reader HAT",        color: "hsl(38 95% 56%)" },
    ],
    compat: ["SpiderClaw", "PCM^RTOS", "CRTA chain", "FPE v1.0"],
  },
  {
    id: "hub",
    gp: "GP-#1848 · GHUB-CR",
    name: "GP-HUB-Pi Pro™",
    status: "preview" as StatusValue,
    iconColor: "hsl(38 95% 56%)",
    desc: "Sovereign command node for an entire Pi fleet. Hosts SpiderClaw™, MINT networking, and PCM^RTOS locally with NVMe persistence. Bridges all field nodes via PoE+ and provides 5G uplink for remote-site or air-gap deployments. 4-hour UPS runtime survives grid interruptions.",
    hats: [
      { icon: HardDrive, label: "1TB NVMe SSD HAT",      color: "hsl(38 95% 56%)" },
      { icon: Network,   label: "Quad-Ethernet HAT",      color: "hsl(191 75% 48%)" },
      { icon: Signal,    label: "5G Dual-SIM HAT",        color: "hsl(4 72% 55%)" },
      { icon: Battery,   label: "UPS HAT — 4 hr",        color: "hsl(150 52% 45%)" },
      { icon: Zap,       label: "PoE+ Out HAT",           color: "hsl(265 55% 66%)" },
      { icon: Lock,      label: "ATECC608 Crypto HAT",    color: "hsl(38 95% 56%)" },
    ],
    compat: ["FPE", "SpiderClaw", "PCM^RTOS", "MINT", "VeriGate"],
  },
  {
    id: "mint",
    gp: "GP-#1849 · MNTX-CR · FAM-MNT",
    name: "MINT-Pi Industrial™",
    status: "available" as StatusValue,
    iconColor: "hsl(191 75% 48%)",
    desc: "Extends FAM-MNT MINT Networking into the industrial Purdue stack. Adjacent to any vendor L3 distribution switch, it polls via RS-485/Modbus and CAN bus for PLC/HMI telemetry — no switch firmware changes, no VPN, one GP relay credential. DIN-rail enclosure compatible.",
    hats: [
      { icon: Cpu,          label: "RS-485 / Modbus HAT",  color: "hsl(191 75% 48%)" },
      { icon: CircuitBoard, label: "CAN Bus HAT",           color: "hsl(150 52% 45%)" },
      { icon: Network,      label: "Quad-Ethernet HAT",     color: "hsl(38 95% 56%)" },
      { icon: Zap,          label: "PoE HAT — DIN mount",  color: "hsl(265 55% 66%)" },
      { icon: Lock,         label: "MNTLS Sovereignty",     color: "hsl(191 75% 48%)" },
      { icon: Eye,          label: "SNMPv3 / RESTCONF",     color: "hsl(4 72% 55%)" },
    ],
    compat: ["MINT Networking", "Cisco / Arista / HP", "Modbus RTU", "CAN ISO-11898"],
  },
  {
    id: "pentest",
    gp: "GP-#1850 · PTEX-CR · FAM-PTP",
    name: "PenTest-Pi Elite™",
    status: "preview" as StatusValue,
    iconColor: "hsl(4 72% 55%)",
    desc: "Hardware attack-surface assessment node. Adds RF spectrum capture (50 MHz–2 GHz), logic analysis, JTAG/SWD embedded debug, and a 7-port HAK5 ecosystem dock. All captures are PCAP-hashed and CRTA-chained back to the GP audit trail.",
    hats: [
      { icon: Radio,        label: "SDR HAT 50 MHz–2 GHz",    color: "hsl(4 72% 55%)" },
      { icon: CircuitBoard, label: "Logic Analyzer HAT 8ch",   color: "hsl(38 95% 56%)" },
      { icon: Wrench,       label: "JTAG / SWD Debug HAT",     color: "hsl(265 55% 66%)" },
      { icon: Cpu,          label: "HAK5 USB Hub Dock",        color: "hsl(191 75% 48%)" },
      { icon: Eye,          label: "PCAP auto-hash chain",     color: "hsl(150 52% 45%)" },
      { icon: Lock,         label: "CRTA pentest receipts",    color: "hsl(4 72% 55%)" },
    ],
    compat: ["FAM-PTP", "HAK5 Ecosystem", "RTL-SDR", "OpenOCD"],
  },
  {
    id: "signal",
    gp: "GP-#1851 · PCMS-CR · FAM-PCM4",
    name: "PCM-SIGNAL-Pi™",
    status: "coming-soon" as StatusValue,
    iconColor: "hsl(265 55% 66%)",
    desc: "Real-time telemetry compression node. Runs PCM^RTOS on-device for 16:1 compression of analog sensor streams before relay — sub-millisecond WCET-bounded processing. 16-channel 24-bit ADC and CAN bus HATs feed directly into the PCM codec pipeline.",
    hats: [
      { icon: Cpu,      label: "16-ch 24-bit ADC HAT",      color: "hsl(265 55% 66%)" },
      { icon: Signal,   label: "CAN Bus HAT ISO-11898",      color: "hsl(191 75% 48%)" },
      { icon: Zap,      label: "PCM^RTOS codec on-device",   color: "hsl(38 95% 56%)" },
      { icon: Clock,    label: "WCET-bounded gates",         color: "hsl(150 52% 45%)" },
      { icon: Database, label: "16:1 compression ratio",     color: "hsl(265 55% 66%)" },
      { icon: Lock,     label: "CRTA telemetry chain",       color: "hsl(4 72% 55%)" },
    ],
    compat: ["PCM^RTOS", "FAM-VCR", "Nucleus", "CRTA"],
  },
];

const NODE_ICON: Record<string, React.ElementType> = {
  harvest: Activity,
  hub:     Server,
  mint:    Network,
  pentest: Shield,
  signal:  BarChart3,
};

// ── Live status fetch ─────────────────────────────────────────────────────────

function useLiveNodeStatuses(): Record<string, StatusValue> {
  const [overrides, setOverrides] = useState<Record<string, StatusValue>>({});

  useEffect(() => {
    const apiBase = API_BASE.endsWith("/") ? API_BASE : API_BASE + "/";
    fetch(`${apiBase}pi-upgrades/node-status`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { ok: boolean; statuses?: Record<string, string> } | null) => {
        if (!data?.ok || !data.statuses) return;
        const valid: Record<string, StatusValue> = {};
        const allowed: StatusValue[] = ["available", "preview", "coming-soon"];
        for (const [id, val] of Object.entries(data.statuses)) {
          if (allowed.includes(val as StatusValue)) valid[id] = val as StatusValue;
        }
        setOverrides(valid);
      })
      .catch(() => {/* silently keep hardcoded fallback */});
  }, []);

  return overrides;
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function PiUpgrades() {
  const liveStatuses = useLiveNodeStatuses();

  // Merge live statuses over the hardcoded PI_NODES values
  const nodes = PI_NODES.map((n) =>
    liveStatuses[n.id] !== undefined ? { ...n, status: liveStatuses[n.id] } : n
  );

  return (
    <div className="min-h-screen pb-20">
      {/* ── Hero ── */}
      <div className="relative overflow-hidden border-b border-border/50 bg-[#07090b] px-6 py-12 md:px-10">
        <div className="absolute inset-0 -z-10 overflow-hidden pointer-events-none" aria-hidden="true">
          <div className="absolute top-0 left-1/4 w-[600px] h-[300px] rounded-full blur-[120px]" style={{ background: "rgba(0,229,255,0.06)" }} />
          <div className="absolute top-0 right-0 w-[400px] h-[280px] rounded-full blur-[100px]" style={{ background: "rgba(124,58,237,0.06)" }} />
        </div>

        <div className="mx-auto max-w-5xl">
          <div className="mb-2 font-mono text-[10px] font-bold uppercase tracking-widest text-primary">
            Hardware Intelligence Layer · GP PCM^RTOS Ecosystem
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-white md:text-4xl">
            Next Level Upgrades
          </h1>
          <p className="mt-3 max-w-2xl text-sm text-muted-foreground leading-relaxed">
            GPIO-enabled Raspberry Pi nodes purpose-built for the Guardian Posse sovereign ecosystem —
            from OT field governance and MINT networking to air-gap pen testing and PCM^RTOS telemetry compression.
            Every node chains CRTA receipts back to Nucleus Hub. No raw telemetry escapes the sovereign boundary.
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            <a
              href="https://www.brownfederalservices.com/contact"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg bg-primary/15 border border-primary/35 px-4 py-2.5 font-mono text-xs font-bold uppercase tracking-widest text-primary hover:bg-primary/25 transition-all"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Inquire via BFS
            </a>
            <a
              href="/pi-telemetry"
              className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2.5 font-mono text-xs text-muted-foreground hover:border-primary/30 hover:text-foreground transition-all"
            >
              <Activity className="h-3.5 w-3.5" />
              Pi Cubed™ Telemetry
            </a>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-5xl space-y-10 px-6 py-8 md:px-10">

        {/* ── Disclosure ── */}
        <div className="flex items-start gap-3 rounded-lg border border-primary/20 bg-primary/5 px-4 py-3">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <p className="text-xs text-muted-foreground leading-relaxed">
            All hardware configurations below are{" "}
            <span className="font-semibold text-foreground">Guardian Posse invented architectures</span>{" "}
            with assigned GP patent numbers. Each Pi node is purpose-engineered to interoperate
            with the GP Sovereign Ecosystem — CRTA receipt chains, PCM^RTOS codec, VeriGate audit,
            and Nucleus Hub aggregation. BFS handles procurement, assembly, and field commissioning.
          </p>
        </div>

        {/* ── Pi Node Cards ── */}
        <section>
          <div className="mb-1 font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
            GP Pi Node Lineup
          </div>
          <p className="mb-6 text-sm text-muted-foreground">
            Plug-and-play nodes that extend sovereignty into the field, the OT floor, the data center, and beyond.
          </p>

          <div className="grid gap-5 sm:grid-cols-2">
            {nodes.map((node, i) => {
              const Icon = NODE_ICON[node.id];
              return (
                <motion.div
                  key={node.id}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.07, duration: 0.35 }}
                  className="flex flex-col gap-4 rounded-xl border border-border bg-card/70 p-5 hover:border-primary/25 transition-colors"
                >
                  {/* Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div
                        className="flex h-9 w-9 items-center justify-center rounded-md border"
                        style={{
                          borderColor: `${node.iconColor}33`,
                          backgroundColor: `${node.iconColor}12`,
                        }}
                      >
                        <Icon className="h-4 w-4" style={{ color: node.iconColor }} />
                      </div>
                      <div>
                        <div className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground">
                          {node.gp}
                        </div>
                        <div className="font-bold text-sm text-foreground">{node.name}</div>
                      </div>
                    </div>
                    <StatusDot status={node.status} />
                  </div>

                  {/* Body */}
                  <p className="text-xs text-muted-foreground leading-relaxed">{node.desc}</p>

                  {/* HAT grid */}
                  <div className="grid grid-cols-2 gap-2">
                    {node.hats.map((h) => (
                      <div key={h.label} className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                        <h.icon className="h-3 w-3 shrink-0" style={{ color: h.color }} />
                        {h.label}
                      </div>
                    ))}
                  </div>

                  {/* Compat tags */}
                  <div className="flex flex-wrap gap-1.5 border-t border-border pt-3">
                    {node.compat.map((c) => (
                      <CompatTag key={c} label={c} />
                    ))}
                    <PatentTag gp={node.gp.split(" · ")[0]} />
                  </div>
                </motion.div>
              );
            })}
          </div>
        </section>

        {/* ── Universal GPIO Upgrades ── */}
        <section>
          <div className="mb-1 font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
            Universal GPIO Upgrades
          </div>
          <p className="mb-4 text-sm text-muted-foreground">
            Drop-in HAT upgrades compatible with any Pi node in the ecosystem. Mix and stack as needed.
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

        {/* ── Ecosystem Architecture ── */}
        <section>
          <div className="mb-1 font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
            Ecosystem Architecture
          </div>
          <p className="mb-4 text-sm text-muted-foreground">
            Every Pi node routes CRTA receipts through the GP sovereign chain — no raw telemetry upstream.
          </p>

          <div className="relative overflow-hidden rounded-xl border border-border bg-card/60 p-6">
            {/* Field nodes row */}
            <div className="flex w-full flex-wrap justify-center gap-3">
              {[
                { name: "GP-HARVEST-Pi",   icon: Activity,  color: "hsl(38 95% 56%)",  desc: "EV data · labor · weather" },
                { name: "MINT-Pi Indust.", icon: Network,   color: "hsl(191 75% 48%)", desc: "OT segments · Modbus · CAN" },
                { name: "PenTest-Pi Elite",icon: Shield,    color: "hsl(4 72% 55%)",   desc: "RF · PCAP · JTAG scan" },
                { name: "PCM-SIGNAL-Pi",  icon: BarChart3,  color: "hsl(265 55% 66%)", desc: "16-ch ADC · compressed feed" },
              ].map((node) => (
                <div
                  key={node.name}
                  className="flex flex-col items-center gap-1.5 rounded-md border px-3 py-2.5 text-center min-w-[110px]"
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

            {/* Down arrow */}
            <div className="flex h-8 w-full items-center justify-center">
              <div className="h-full w-px border-l border-dashed border-border" />
            </div>

            {/* Hub node */}
            <div className="flex w-full justify-center">
              <div className="flex max-w-xs w-full flex-col items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/8 px-4 py-3 text-center">
                <Server className="h-5 w-5 text-primary" />
                <div className="font-mono text-[11px] font-bold text-primary">GP-HUB-Pi Pro™</div>
                <div className="text-[9px] text-muted-foreground">
                  Local relay · CRTA chain · NVMe persistence · PoE+ fleet power
                </div>
              </div>
            </div>

            {/* Down arrow */}
            <div className="flex h-8 w-full items-center justify-center">
              <div className="h-full w-px border-l border-dashed border-border" />
            </div>

            {/* Upstream services */}
            <div className="flex w-full flex-wrap justify-center gap-3">
              {[
                { name: "Nucleus Hub",     icon: Database, color: "hsl(265 55% 66%)" },
                { name: "VeriGate Audit",  icon: Lock,     color: "hsl(150 52% 45%)" },
                { name: "SpiderClaw CMMC", icon: Eye,      color: "hsl(191 75% 48%)" },
                { name: "GP Relay",        icon: Radio,    color: "hsl(38 95% 56%)" },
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

            <p className="mt-4 text-center font-mono text-[9px] text-muted-foreground/50">
              All inter-node traffic is CRTA-receipt-chained · No raw telemetry escapes the sovereign boundary
            </p>
          </div>
        </section>

        {/* ── Honest posture note ── */}
        <div className="flex items-start gap-3 rounded-lg border border-amber-400/20 bg-amber-400/5 px-4 py-3">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <p className="text-[10px] text-foreground/60 font-mono leading-relaxed">
            <span className="text-amber-400 font-bold">HONEST POSTURE:</span>{" "}
            GP-RTOS portability precondition proven on host (FreeRTOS POSIX simulator, 5/5 PASS, CRTA chain verified).
            On-target build, WCET/timing, MC/DC coverage, and independent certification are the partner-owned deployment step.
            Patent numbers shown are in preparation / submitted stage — not yet granted.
            BFS assembles and commissions all Pi nodes.
          </p>
        </div>

        {/* ── Quick links ── */}
        <section>
          <div className="mb-3 font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
            Related GP Capabilities
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              { href: "/pi-telemetry",     label: "Pi Cubed™ Telemetry",  color: "text-primary  border-primary/30  bg-primary/10  hover:bg-primary/20" },
              { href: "/guardian-qs/mint-networking", label: "MINT™ Networking",     color: "text-teal-400 border-teal-400/30 bg-teal-400/10 hover:bg-teal-400/20" },
              { href: "/ai-governer",      label: "GP-RTOS · AI Governer™",color: "text-indigo-400 border-indigo-400/30 bg-indigo-400/10 hover:bg-indigo-400/20" },
              { href: "/spiderclaw",       label: "SpiderClaw™ V2",        color: "text-sky-400  border-sky-400/30  bg-sky-400/10  hover:bg-sky-400/20" },
              { href: "/nucleus-testbed",  label: "Nucleus Testbed",       color: "text-violet-400 border-violet-400/30 bg-violet-400/10 hover:bg-violet-400/20" },
              { href: "/rtospcm",          label: "PCM^RTOS",              color: "text-amber-400 border-amber-400/30 bg-amber-400/10 hover:bg-amber-400/20" },
            ].map((l) => (
              <a
                key={l.href}
                href={l.href}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 font-mono text-xs font-bold uppercase tracking-widest transition-all",
                  l.color
                )}
              >
                <ChevronRight className="h-3 w-3" />
                {l.label}
              </a>
            ))}
          </div>
        </section>

        {/* ── BFS CTA ── */}
        <section className="flex flex-col items-center gap-3 rounded-xl border border-border bg-card/60 px-6 py-10 text-center">
          <div className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
            Ready to deploy
          </div>
          <h2 className="text-xl font-bold text-foreground">
            Build your GP Pi fleet with Brown Federal Services
          </h2>
          <p className="max-w-lg text-sm text-muted-foreground leading-relaxed">
            BFS handles procurement, assembly, firmware commissioning, and field deployment
            of all GP Pi nodes. Contact the team to scope your project.
          </p>
          <div className="mt-1 flex flex-wrap justify-center gap-3">
            <a
              href="https://www.brownfederalservices.com/contact"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 font-mono text-sm font-bold text-black hover:bg-primary/90 transition-all"
            >
              <ExternalLink className="h-4 w-4" />
              Contact Brown Federal Services
            </a>
            <a
              href="/pi-telemetry"
              className="inline-flex items-center gap-2 rounded-lg border border-border px-5 py-2.5 font-mono text-sm text-muted-foreground hover:border-primary/30 hover:text-foreground transition-all"
            >
              <ArrowRight className="h-4 w-4" />
              View Pi Telemetry
            </a>
          </div>
        </section>

      </div>
    </div>
  );
}
