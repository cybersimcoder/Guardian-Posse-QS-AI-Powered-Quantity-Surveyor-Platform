// HomeNetworkSovereignty.tsx — FAM-HNS Home Network Sovereignty Suite
// GP-#1613–#1622 · HNSVB-CR · HNSZN-CR · HNSGM-CR · HNSGF-CR
//
// Designed to be "grandma-friendly": plain-English wizard, big buttons,
// no jargon visible until you need it. Technical receipts are always sealed.

import { useState, useEffect, useId } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useAuth } from "@clerk/react";
import {
  Home, Shield, ShieldCheck, ShieldAlert, Wifi, Lock, Mail,
  ChevronRight, ChevronLeft, Check, AlertTriangle, RefreshCw,
  Smartphone, Router, Globe, Eye, EyeOff, Copy,
  Bell, BellOff, Zap, Info,
  Download, Printer,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { API_BASE } from "@/lib/api";
import { createHomeNetworkReport, requestHomeNetworkPiSnapshot, type HomeNetworkReport } from "./homeNetworkReport";
import OfficeReadiness from "./OfficeReadiness";

// ── Types ────────────────────────────────────────────────────────────────────

interface DeployResult {
  ok: boolean;
  homeId: string;
  hnsvbReceipt: string;
  hnsznReceipt: string;
  hnsgmReceipt: string;
  hnsgfReceipt: string;
  posture: "green" | "amber" | "red";
  error?: string;
}

interface PostureResult {
  ok: boolean;
  posture: {
    home_id: string;
    owner_email: string;
    guardian_email: string;
    posture: string;
    lockdown_active: boolean;
    hnsvb_receipt: string;
    hnszn_receipt: string;
    hnsgm_receipt: string;
    hnsgf_receipt: string;
    deployed_at: string;
  };
  events: Array<{ event_type: string; layer: string; receipt: string; detail: string; created_at: string }>;
}

// ── API helpers ───────────────────────────────────────────────────────────────

async function deployHome(body: {
  homeId: string; guardianEmail: string; grandmaDeviceMac: string;
  vsfSiteHash: string; mintTopologyHash: string; idmzConfig: Record<string, unknown>;
}, getToken: () => Promise<string | null>): Promise<DeployResult> {
  const token = await getToken();
  const r = await fetch(`${API_BASE}hns/deploy`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    credentials: "include",
    body: JSON.stringify(body),
  });
  const data: DeployResult = await r.json();
  if (!data.ok) throw new Error(data.error ?? `Server error ${r.status}`);
  return data;
}

async function triggerLockdown(homeId: string, getToken: () => Promise<string | null>): Promise<{ ok: boolean; lockdownReceipt: string; posture: string }> {
  const token = await getToken();
  const r = await fetch(`${API_BASE}hns/grandma-lockdown`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    credentials: "include",
    body: JSON.stringify({ homeId }),
  });
  const data = await r.json();
  if (!r.ok || !data.ok) throw new Error(data.error ?? `Lockdown request failed (${r.status})`);
  return data;
}

async function fetchPosture(homeId: string, getToken: () => Promise<string | null>): Promise<PostureResult> {
  const token = await getToken();
  const r = await fetch(`${API_BASE}hns/posture/${encodeURIComponent(homeId)}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    credentials: "include",
  });
  if (!r.ok) throw new Error(`Could not load configuration record (${r.status})`);
  return r.json();
}

// ── Small utility components ──────────────────────────────────────────────────

function ReceiptBadge({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  function copy() {
    navigator.clipboard.writeText(value).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
  }
  return (
    <div className="flex flex-col gap-1 rounded-lg border border-border/30 bg-muted/20 p-3">
      <div className="flex items-center justify-between">
        <span className="font-mono text-[9px] uppercase tracking-widest text-cyan-400">{label}</span>
        <button onClick={copy} className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[9px] text-muted-foreground hover:bg-muted/40 hover:text-foreground transition-colors">
          {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <code className="break-all font-mono text-[10px] text-foreground/60">{value.slice(0, 40)}…</code>
    </div>
  );
}

function PosturePill({ posture, lockdown }: { posture: string; lockdown: boolean }) {
  if (lockdown || posture === "red") return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-red-500/30 bg-red-500/10 px-3 py-1 font-mono text-[11px] font-bold text-red-400">
      <ShieldAlert className="h-3.5 w-3.5" /> LOCKDOWN RECORDED
    </span>
  );
  if (posture === "amber") return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 font-mono text-[11px] font-bold text-amber-400">
      <AlertTriangle className="h-3.5 w-3.5" /> AMBER RECORD — REVIEW
    </span>
  );
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 font-mono text-[11px] font-bold text-emerald-400">
      <ShieldCheck className="h-3.5 w-3.5" /> GREEN CONFIGURATION RECORD
    </span>
  );
}

// ── VLAN diagram ─────────────────────────────────────────────────────────────

const VLANS = [
  { name: "Smart Devices", cidr: "192.168.100.0/24", color: "#F59E0B", icon: Wifi,
    devices: ["Smart TV", "Security cameras", "Thermostat", "Smart speakers"],
    desc: "Proposed lane for smart devices. This plan does not change your router." },
  { name: "Personal Devices", cidr: "192.168.1.0/24", color: "#6366F1", icon: Smartphone,
    devices: ["Your phone", "Kids' tablets", "Laptops"],
    desc: "Proposed lane for day-to-day devices, subject to hardware configuration." },
  { name: "Trusted Devices", cidr: "192.168.10.0/24", color: "#10B981", icon: Lock,
    devices: ["Home computer", "NAS / backup drive", "Work laptop"],
    desc: "Proposed lane for important equipment; access rules are not applied by this page." },
];

function VlanDiagram({ activeZone }: { activeZone: number | null }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-center gap-2 mb-1">
        <Globe className="h-4 w-4 text-muted-foreground/60" />
        <span className="font-mono text-[10px] text-muted-foreground">Internet</span>
      </div>
      <div className="flex items-center justify-center">
        <div className="h-6 w-px bg-border/60" />
      </div>
      {/* Router / IDMZ */}
      <div className="mx-auto flex items-center gap-2 rounded-xl border border-cyan-500/30 bg-cyan-500/5 px-4 py-2.5">
        <Router className="h-5 w-5 text-cyan-400 shrink-0" />
        <div>
          <div className="font-mono text-[10px] font-bold text-cyan-400">Proposed router + IDMZ design</div>
          <div className="font-mono text-[9px] text-muted-foreground">Illustration only · not an active traffic guard</div>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-3 mt-1">
        {VLANS.map((v, i) => {
          const Icon = v.icon;
          const isActive = activeZone === i;
          return (
            <motion.div key={v.name}
              animate={{ scale: isActive ? 1.03 : 1, borderColor: isActive ? v.color + "80" : "transparent" }}
              transition={{ type: "spring", damping: 20 }}
              className={cn(
                "rounded-xl border bg-card/30 p-3 transition-colors",
                isActive ? "" : "border-border/30"
              )}
              style={isActive ? { backgroundColor: v.color + "08" } : {}}
            >
              <div className="mb-2 flex items-center gap-1.5">
                <Icon className="h-3.5 w-3.5 shrink-0" style={{ color: v.color }} />
                <span className="font-mono text-[9px] font-bold text-foreground">{v.name}</span>
              </div>
              <code className="block font-mono text-[8px] text-muted-foreground mb-2">{v.cidr}</code>
              <div className="flex flex-col gap-0.5">
                {v.devices.map(d => (
                  <div key={d} className="flex items-center gap-1">
                    <div className="h-1.5 w-1.5 rounded-full shrink-0" style={{ background: v.color + "99" }} />
                    <span className="font-mono text-[9px] text-muted-foreground/70">{d}</span>
                  </div>
                ))}
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

// ── Step indicators ───────────────────────────────────────────────────────────

const STEPS = [
  { num: 1, label: "Your Home" },
  { num: 2, label: "Protection Plan" },
  { num: 3, label: "Install" },
];

function StepBar({ current }: { current: number }) {
  return (
    <div className="flex items-center gap-0">
      {STEPS.map((s, i) => (
        <div key={s.num} className="flex items-center">
          <div className={cn(
            "flex h-8 w-8 items-center justify-center rounded-full border font-mono text-sm font-bold transition-all duration-300",
            current === s.num ? "border-primary bg-primary text-primary-foreground" :
            current > s.num ? "border-emerald-500 bg-emerald-500/10 text-emerald-400" :
            "border-border/40 bg-muted/20 text-muted-foreground"
          )}>
            {current > s.num ? <Check className="h-4 w-4" /> : s.num}
          </div>
          <span className={cn(
            "ml-1.5 mr-3 font-mono text-[11px] hidden sm:block transition-colors",
            current === s.num ? "text-foreground font-bold" :
            current > s.num ? "text-emerald-400" : "text-muted-foreground"
          )}>{s.label}</span>
          {i < STEPS.length - 1 && (
            <div className={cn(
              "mr-3 h-px w-8 transition-colors",
              current > s.num + 1 ? "bg-emerald-500" :
              current > s.num ? "bg-emerald-500/40" : "bg-border/30"
            )} />
          )}
        </div>
      ))}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export default function HomeNetworkSovereignty() {
  const uid = useId();
  const { getToken } = useAuth();

  // ── Wizard state
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [activeZone, setActiveZone] = useState<number | null>(null);

  // ── Form fields (step 1)
  const [homeName, setHomeName] = useState("");
  const [guardianEmail, setGuardianEmail] = useState("");
  const [grandmaDevice, setGrandmaDevice] = useState("");
  const [grandmaDeviceMac, setGrandmaDeviceMac] = useState("");
  const [showMac, setShowMac] = useState(false);

  // ── Config (step 2) — toggles for each VLAN zone
  const [enableIot, setEnableIot] = useState(true);
  const [enablePersonal, setEnablePersonal] = useState(true);
  const [enableTrusted, setEnableTrusted] = useState(true);

  // ── Deploy result state
  const [deployResult, setDeployResult] = useState<DeployResult | null>(null);
  const [existingHomeId, setExistingHomeId] = useState("");
  const [lockdownDone, setLockdownDone] = useState(false);
  const [evidenceReport, setEvidenceReport] = useState<HomeNetworkReport | null>(null);
  const [reportError, setReportError] = useState("");
  const [reportBusy, setReportBusy] = useState(false);

  // Auto-generate a home ID from the name
  const homeId = homeName.trim()
    ? `HOME-${homeName.trim().toUpperCase().replace(/[^A-Z0-9]/g, "-").slice(0, 20)}`
    : "";

  // ── Deploy mutation
  const deploy = useMutation({
    mutationFn: () => deployHome({
      homeId,
      guardianEmail,
      grandmaDeviceMac,
      vsfSiteHash: window.location.hostname,
      mintTopologyHash: `${enableIot ? "iot" : ""}-${enablePersonal ? "personal" : ""}-${enableTrusted ? "trusted" : ""}`,
      idmzConfig: {
        vlans: [
          enableIot && "iot", enablePersonal && "personal", enableTrusted && "trusted",
        ].filter(Boolean),
        fwCount: 2,
        grandmaMode: true,
        grandmaDevice,
      },
    }, getToken),
    onSuccess: (data) => {
      setDeployResult(data);
      setExistingHomeId(data.homeId);
    },
  });

  // ── Lockdown mutation
  const lockdown = useMutation({
    mutationFn: () => triggerLockdown(deployResult?.homeId ?? existingHomeId, getToken),
    onSuccess: (data) => { if (data.ok) setLockdownDone(true); },
  });

  // ── Posture polling after deploy
  const postureId = deployResult?.homeId ?? existingHomeId;
  const { data: posture, refetch: refetchPosture } = useQuery({
    queryKey: ["hns-posture", postureId],
    queryFn: () => fetchPosture(postureId, getToken),
    enabled: !!postureId && !!deployResult?.ok,
    refetchInterval: 30000,
  });

  // A report is a snapshot of one API response, not a live status display.
  // Never leave a downloadable snapshot on screen after the source refreshes.
  useEffect(() => {
    setEvidenceReport(null);
    setReportError("");
  }, [posture, postureId]);

  async function generateEvidenceReport() {
    if (!posture?.ok || !posture.posture || !postureId) {
      setReportError("Current persisted posture and events are not available yet. Refresh posture and try again.");
      return;
    }
    setReportBusy(true);
    setReportError("");
    try {
      const piSnapshot = await requestHomeNetworkPiSnapshot(postureId, getToken);
      setEvidenceReport(await createHomeNetworkReport(postureId, posture.posture, posture.events ?? [], piSnapshot));
    } catch (error) {
      setReportError(error instanceof Error
        ? error.message
        : "Could not retrieve owner-gated Pi liveness or compute the report. Try again.");
    } finally {
      setReportBusy(false);
    }
  }

  function downloadEvidenceReport() {
    if (!evidenceReport) return;
    const blob = new Blob([JSON.stringify(evidenceReport, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `home-network-${evidenceReport.homeId.replace(/[^a-zA-Z0-9_-]/g, "-")}-evidence-report.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  function printEvidenceReport() {
    if (!evidenceReport) return;
    document.body.classList.add("hns-report-printing");
    const clearPrintMode = () => {
      document.body.classList.remove("hns-report-printing");
    };
    window.addEventListener("afterprint", clearPrintMode, { once: true });
    window.print();
  }

  // step 1 validation
  const step1Valid = homeName.trim().length >= 2 && /^[^@]+@[^@]+\.[^@]+$/.test(guardianEmail);
  // step 2 validation
  const step2Valid = enableIot || enablePersonal || enableTrusted;

  // ── Slide animation
  const slideVariants = {
    enter: (d: number) => ({ x: d > 0 ? 40 : -40, opacity: 0 }),
    center: { x: 0, opacity: 1 },
    exit: (d: number) => ({ x: d > 0 ? -40 : 40, opacity: 0 }),
  };
  const [direction, setDirection] = useState(1);
  function goNext() { setDirection(1); setStep(s => (s < 3 ? (s + 1) as 1|2|3 : s)); }
  function goBack() { setDirection(-1); setStep(s => (s > 1 ? (s - 1) as 1|2|3 : s)); }

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* ── Hero ──────────────────────────────────────────────────────── */}
      <section className="relative border-b border-border/30 bg-gradient-to-b from-muted/20 to-background px-4 pb-10 pt-16">
        <div className="mx-auto max-w-4xl text-center">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-border/30 bg-muted/20 px-3 py-1.5">
            <Home className="h-3.5 w-3.5 text-primary" />
            <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
              FAM-HNS · GP-#1613–#1622
            </span>
          </div>
          <h1 className="mb-3 text-3xl font-black tracking-tight sm:text-4xl">
            Home Network <span className="text-primary">Sovereignty</span>
          </h1>
          <p className="mx-auto max-w-2xl text-base text-muted-foreground">
            Record a network segmentation plan without changing your router.
            For a small office, keep your existing Wi-Fi and plan a passive Sovereign Pi monitor below.
            Configuration receipts are not proof of hardware enforcement.
          </p>

          {/* trust badges */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            {[
              { icon: Shield, label: "Configuration planning" },
              { icon: Lock, label: "No router changes" },
              { icon: ShieldCheck, label: "Recorded receipts" },
              { icon: Bell, label: "Owner-scoped" },
            ].map(({ icon: Icon, label }) => (
              <div key={label} className="flex items-center gap-1.5 rounded-full border border-border/20 bg-muted/20 px-3 py-1">
                <Icon className="h-3 w-3 text-primary" />
                <span className="font-mono text-[10px] text-muted-foreground">{label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Existing deployment banner ──────────────────────────────────── */}
      {deployResult?.ok && (
        <div className="sticky top-0 z-30 border-b border-emerald-500/20 bg-emerald-500/5 px-4 py-2">
          <div className="mx-auto flex max-w-4xl items-center gap-3">
            <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
            <span className="font-mono text-[11px] text-emerald-400 font-bold">
              {deployResult.homeId} — Configuration recorded
            </span>
            <PosturePill
              posture={lockdownDone ? "red" : (posture?.posture?.posture ?? "green")}
              lockdown={lockdownDone || (posture?.posture?.lockdown_active ?? false)}
            />
            <button
              onClick={() => refetchPosture()}
              className="ml-auto flex items-center gap-1 rounded px-2 py-1 text-[10px] text-muted-foreground hover:bg-muted/30 transition-colors font-mono"
            >
              <RefreshCw className="h-3 w-3" /> Refresh posture
            </button>
          </div>
        </div>
      )}

      <div className="mx-auto max-w-4xl px-4 py-10">
        <OfficeReadiness initialHomeId={deployResult?.homeId ?? ""} />

        {/* ── Wizard (only shown pre-deploy) ───────────────────────────── */}
        {!deployResult?.ok && (
          <div className="mx-auto mt-16 max-w-2xl">
            {/* Step bar */}
            <div className="mb-8 flex justify-center">
              <StepBar current={step} />
            </div>

            <AnimatePresence mode="wait" custom={direction}>
              <motion.div
                key={step}
                custom={direction}
                variants={slideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.22, ease: "easeInOut" }}
              >
                {/* ── STEP 1: Tell us about your home ─────────────────── */}
                {step === 1 && (
                  <div className="flex flex-col gap-6">
                    <div>
                      <h2 className="text-xl font-bold">Let's get to know your home</h2>
                      <p className="mt-1 text-sm text-muted-foreground">
                         Three quick questions to prepare a configuration record.
                      </p>
                    </div>

                    {/* Home name */}
                    <div className="flex flex-col gap-2">
                      <label htmlFor={`${uid}-name`} className="font-medium text-sm">
                        What do you want to call your home network?
                      </label>
                      <p className="text-xs text-muted-foreground">
                        Something simple like "Smith House" or "Mom's Place". This is just for you.
                      </p>
                      <div className="relative">
                        <Home className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                        <input
                          id={`${uid}-name`}
                          type="text"
                          value={homeName}
                          onChange={e => setHomeName(e.target.value)}
                          placeholder="e.g. Smith House"
                          maxLength={40}
                          className="w-full rounded-xl border border-border/40 bg-muted/20 py-3 pl-10 pr-4 text-sm outline-none ring-0 focus:border-primary/60 focus:ring-1 focus:ring-primary/30 transition-all placeholder:text-muted-foreground/50"
                        />
                      </div>
                      {homeId && (
                        <div className="flex items-center gap-2 text-[10px] text-muted-foreground font-mono">
                          <span className="text-cyan-400">Your Home ID:</span>
                          <code className="text-cyan-400">{homeId}</code>
                        </div>
                      )}
                    </div>

                    {/* Guardian email */}
                    <div className="flex flex-col gap-2">
                      <label htmlFor={`${uid}-guardian`} className="font-medium text-sm">
                        Who should we alert if something goes wrong?
                      </label>
                      <p className="text-xs text-muted-foreground">
                         This contact is recorded with your plan. Do not rely on this form as an emergency notification service.
                      </p>
                      <div className="relative">
                        <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                        <input
                          id={`${uid}-guardian`}
                          type="email"
                          value={guardianEmail}
                          onChange={e => setGuardianEmail(e.target.value)}
                          placeholder="guardian@example.com"
                          className="w-full rounded-xl border border-border/40 bg-muted/20 py-3 pl-10 pr-4 text-sm outline-none ring-0 focus:border-primary/60 focus:ring-1 focus:ring-primary/30 transition-all placeholder:text-muted-foreground/50"
                        />
                      </div>
                    </div>

                    {/* Grandma's device (optional) */}
                    <div className="flex flex-col gap-2">
                      <label htmlFor={`${uid}-device`} className="font-medium text-sm">
                        Is there one person whose device needs extra protection? <span className="text-muted-foreground font-normal">(optional)</span>
                      </label>
                      <p className="text-xs text-muted-foreground">
                         You can label a device in the plan. This does not enable device monitoring on your router.
                      </p>
                      <div className="relative">
                        <Smartphone className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                        <input
                          id={`${uid}-device`}
                          type="text"
                          value={grandmaDevice}
                          onChange={e => setGrandmaDevice(e.target.value)}
                          placeholder="e.g. Mom's iPad"
                          maxLength={40}
                          className="w-full rounded-xl border border-border/40 bg-muted/20 py-3 pl-10 pr-4 text-sm outline-none ring-0 focus:border-primary/60 focus:ring-1 focus:ring-primary/30 transition-all placeholder:text-muted-foreground/50"
                        />
                      </div>

                      {/* Optional MAC (advanced — hidden by default) */}
                      <button
                        type="button"
                        onClick={() => setShowMac(m => !m)}
                        className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors w-fit"
                      >
                        {showMac ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                        {showMac ? "Hide" : "Advanced: enter device MAC address for tighter tracking"}
                      </button>
                      {showMac && (
                        <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
                          <input
                            type="text"
                            value={grandmaDeviceMac}
                            onChange={e => setGrandmaDeviceMac(e.target.value)}
                            placeholder="AA:BB:CC:DD:EE:FF"
                            maxLength={17}
                            className="w-full rounded-xl border border-border/40 bg-muted/20 py-2.5 px-4 font-mono text-sm outline-none focus:border-primary/60 focus:ring-1 focus:ring-primary/30 transition-all placeholder:text-muted-foreground/50 uppercase"
                          />
                          <p className="mt-1 text-[10px] text-muted-foreground">Found in your router's device list or the device's Settings → About.</p>
                        </motion.div>
                      )}
                    </div>

                    <button
                      onClick={goNext}
                      disabled={!step1Valid}
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-3.5 text-sm font-bold text-primary-foreground transition-all hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                       Next: Review configuration plan
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                )}

                {/* ── STEP 2: Protection plan ───────────────────────────── */}
                {step === 2 && (
                  <div className="flex flex-col gap-6">
                    <div>
                      <h2 className="text-xl font-bold">Here's what we're going to build</h2>
                      <p className="mt-1 text-sm text-muted-foreground">
                         Select the lanes to record in your proposed design. Your existing network will not be split or reconfigured by this action.
                      </p>
                    </div>

                    {/* VLAN toggles */}
                    <div className="flex flex-col gap-3">
                      {VLANS.map((v, i) => {
                        const Icon = v.icon;
                        const enabled = [enableIot, enablePersonal, enableTrusted][i];
                        const setEnabled = [setEnableIot, setEnablePersonal, setEnableTrusted][i];
                        return (
                          <button
                            key={v.name}
                            type="button"
                            onClick={() => { setEnabled(!enabled); setActiveZone(enabled ? null : i); }}
                            onMouseEnter={() => setActiveZone(i)}
                            onMouseLeave={() => setActiveZone(null)}
                            className={cn(
                              "flex items-start gap-4 rounded-xl border p-4 text-left transition-all duration-200",
                              enabled
                                ? "border-2 bg-card/40"
                                : "border border-border/30 bg-muted/10 opacity-60 hover:opacity-80"
                            )}
                            style={enabled ? { borderColor: v.color + "60", backgroundColor: v.color + "06" } : {}}
                          >
                            <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border" style={{ borderColor: v.color + "60", backgroundColor: v.color + "15" }}>
                              <Icon className="h-3.5 w-3.5" style={{ color: v.color }} />
                            </div>
                            <div className="flex-1">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-sm text-foreground">{v.name}</span>
                                <code className="font-mono text-[9px] text-muted-foreground">{v.cidr}</code>
                                <div className="ml-auto flex h-5 w-9 items-center rounded-full border transition-all" style={{ backgroundColor: enabled ? v.color + "40" : "transparent", borderColor: enabled ? v.color + "60" : "#ffffff20" }}>
                                  <div className={cn("h-4 w-4 rounded-full transition-all mx-0.5", enabled ? "translate-x-4" : "translate-x-0")} style={{ backgroundColor: enabled ? v.color : "#666" }} />
                                </div>
                              </div>
                              <p className="mt-1 text-xs text-muted-foreground">{v.desc}</p>
                              <div className="mt-2 flex flex-wrap gap-1">
                                {v.devices.map(d => (
                                  <span key={d} className="rounded bg-muted/30 px-1.5 py-0.5 font-mono text-[9px] text-muted-foreground">{d}</span>
                                ))}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {/* Network diagram */}
                    <div className="rounded-xl border border-border/30 bg-muted/10 p-5">
                      <div className="mb-3 flex items-center gap-2">
                        <Info className="h-4 w-4 text-muted-foreground" />
                        <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground font-bold">How it looks</span>
                      </div>
                      <VlanDiagram activeZone={activeZone} />
                    </div>

                    {/* Grandma mode callout */}
                    {grandmaDevice && (
                      <div className="flex items-start gap-3 rounded-xl border border-primary/20 bg-primary/5 p-4">
                        <Zap className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                        <div>
                           <div className="font-semibold text-sm">Device noted in plan: "{grandmaDevice}"</div>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                             The record includes this device and guardian contact ({guardianEmail}). It does not detect unusual behavior or guarantee an email.
                          </p>
                        </div>
                      </div>
                    )}

                    <div className="flex gap-3">
                      <button onClick={goBack} className="flex items-center gap-2 rounded-xl border border-border/40 px-4 py-3 text-sm font-medium text-muted-foreground hover:bg-muted/30 transition-colors">
                        <ChevronLeft className="h-4 w-4" /> Back
                      </button>
                      <button
                        onClick={goNext}
                        disabled={!step2Valid}
                        className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-primary py-3 text-sm font-bold text-primary-foreground transition-all hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        Looks good — Review record
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                )}

                {/* ── STEP 3: Install ───────────────────────────────────── */}
                {step === 3 && (
                  <div className="flex flex-col gap-6">
                    <div>
                      <h2 className="text-xl font-bold">Ready to record your plan</h2>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Here's exactly what will happen when you click the button below.
                      </p>
                    </div>

                    {/* What happens summary */}
                    <div className="flex flex-col gap-2.5 rounded-xl border border-border/30 bg-muted/10 p-5">
                      {[
                        { icon: Router, color: "#06B6D4", label: "Selected VLANs recorded", detail: "No hardware configuration applied" },
                        { icon: Shield, color: "#8B5CF6", label: "IDMZ design recorded", detail: "Firewall enforcement not verified" },
                        { icon: Lock, color: "#10B981", label: "Configuration receipts issued", detail: "HNSVB-CR · HNSZN-CR · HNSGM-CR" },
                        { icon: Mail, color: "#F59E0B", label: "Guardian contact recorded", detail: guardianEmail },
                      ].map(({ icon: Icon, color, label, detail }) => (
                        <div key={label} className="flex items-center gap-3">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border" style={{ borderColor: color + "40", backgroundColor: color + "15" }}>
                            <Icon className="h-4 w-4" style={{ color }} />
                          </div>
                          <div>
                            <div className="text-sm font-medium text-foreground">{label}</div>
                            <div className="font-mono text-[10px] text-muted-foreground">{detail}</div>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Home ID callout */}
                    <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-4">
                      <div className="font-mono text-[10px] text-cyan-400 mb-1">YOUR HOME ID</div>
                      <div className="font-mono text-lg font-black text-foreground">{homeId}</div>
                      <div className="mt-1 text-xs text-muted-foreground">Keep this ID to reload your owner-scoped office planning record.</div>
                    </div>

                    {deploy.error && (
                      <div className="flex items-start gap-2 rounded-xl border border-red-500/20 bg-red-500/5 p-4 text-sm text-red-400">
                        <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                        <span>{deploy.error instanceof Error ? deploy.error.message : "Something went wrong. Are you signed in?"}</span>
                      </div>
                    )}

                    <div className="flex gap-3">
                      <button onClick={goBack} disabled={deploy.isPending} className="flex items-center gap-2 rounded-xl border border-border/40 px-4 py-3 text-sm font-medium text-muted-foreground hover:bg-muted/30 transition-colors disabled:opacity-40">
                        <ChevronLeft className="h-4 w-4" /> Back
                      </button>
                      <button
                        onClick={() => deploy.mutate()}
                        disabled={deploy.isPending}
                        className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-primary py-4 text-base font-black text-primary-foreground transition-all hover:bg-primary/90 disabled:opacity-60 shadow-lg"
                      >
                        {deploy.isPending ? (
                          <><RefreshCw className="h-4 w-4 animate-spin" /> Recording…</>
                        ) : (
                          <><ShieldCheck className="h-5 w-5" /> Record Configuration</>
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        )}

        {/* ── Post-deploy: Dashboard ───────────────────────────────────── */}
        {deployResult?.ok && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="mx-auto max-w-2xl flex flex-col gap-6"
          >
            {/* Big green success */}
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-6 text-center">
              <div className="mb-3 flex justify-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-emerald-500/40 bg-emerald-500/10">
                  <ShieldCheck className="h-8 w-8 text-emerald-400" />
                </div>
              </div>
              <h2 className="text-2xl font-black text-foreground">Configuration recorded.</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Your selected design and guardian contact ({guardianEmail}) are stored.
                This database record does not establish active VLANs, firewall rules, notifications, or Wi-Fi protection.
              </p>
              <div className="mt-4">
                <PosturePill
                  posture={lockdownDone ? "red" : (posture?.posture?.posture ?? "green")}
                  lockdown={lockdownDone || (posture?.posture?.lockdown_active ?? false)}
                />
              </div>
            </div>

            {/* Receipts */}
            <div className="flex flex-col gap-3">
              <h3 className="font-mono text-[11px] font-bold uppercase tracking-widest text-muted-foreground">Sealed Receipts</h3>
              <ReceiptBadge label="HNSVB-CR — VSF × MNT Bridge" value={deployResult.hnsvbReceipt} />
              <ReceiptBadge label="HNSZN-CR — IDMZ Zone Placement" value={deployResult.hnsznReceipt} />
              <ReceiptBadge label="HNSGM-CR — Grandma Mode" value={deployResult.hnsgmReceipt} />
              <ReceiptBadge label="HNSGF-CR — Governance Fusion (partial)" value={deployResult.hnsgfReceipt} />
            </div>

            {/* Sensor guidance */}
            <div className="rounded-xl border border-border/30 bg-muted/10 p-5">
              <div className="mb-3 font-mono text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
                Passive sensor deployment
              </div>
              <p className="mb-3 text-xs text-muted-foreground">
                Deploy a Sovereign Pi alongside your existing network only after following your signed Pi fleet enrollment instructions. HNS configuration records alone do not enroll a sensor.
              </p>
              <p className="mt-2 text-[10px] text-muted-foreground font-mono">
                For signed Pi telemetry, visit Pi Fleet. Router/AP client measurements require a separate read-only integration.
              </p>
            </div>

            {/* Event log */}
            {posture?.events && posture.events.length > 0 && (
              <div className="flex flex-col gap-3">
                <h3 className="font-mono text-[11px] font-bold uppercase tracking-widest text-muted-foreground">Event Log</h3>
                <div className="flex flex-col gap-1.5">
                  {posture.events.map((ev, i) => (
                    <div key={i} className="flex items-start gap-3 rounded-lg border border-border/20 bg-muted/10 px-3 py-2">
                      <div className={cn("mt-0.5 h-2 w-2 shrink-0 rounded-full",
                        ev.event_type === "lockdown" ? "bg-red-400" :
                        ev.event_type === "deployed" ? "bg-emerald-400" : "bg-amber-400"
                      )} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[10px] font-bold uppercase text-foreground">{ev.event_type}</span>
                          <span className="font-mono text-[9px] text-muted-foreground">{ev.layer}</span>
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5">{ev.detail}</p>
                      </div>
                      <span className="font-mono text-[9px] text-muted-foreground shrink-0">
                        {new Date(ev.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Receipt hashes are client-generated; API receipt text remains the evidence source. */}
            <section className="flex flex-col gap-3 rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-4" aria-labelledby="hns-evidence-report-heading">
              <div>
                <h3 id="hns-evidence-report-heading" className="font-mono text-[11px] font-bold uppercase tracking-widest text-cyan-300">
                  Receipt Integrity Report
                </h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Uses persisted receipts returned by the authenticated posture/events query for <code className="font-mono">{postureId}</code>.
                  SHA-256 values are browser-computed integrity hashes—not signed or verified evidence.
                </p>
              </div>
              {!evidenceReport && (
                <button
                  type="button"
                  data-testid="button-generate-home-network-report"
                  onClick={generateEvidenceReport}
                  disabled={reportBusy || !posture?.ok}
                  className="flex items-center justify-center gap-2 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {reportBusy ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />}
                  {reportBusy ? "Computing report…" : posture?.ok ? "Generate report and hashes" : "Waiting for persisted posture"}
                </button>
              )}
              {reportError && <p role="alert" data-testid="status-home-network-report-error" className="text-xs text-amber-300">{reportError}</p>}
              {evidenceReport && (
                <div id="hns-receipt-report" className="flex flex-col gap-3 rounded-lg border border-border/30 bg-background/80 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h4 className="font-bold text-sm">Home network receipt report</h4>
                      <p className="font-mono text-[10px] text-muted-foreground">{evidenceReport.homeId} · {evidenceReport.generatedAt}</p>
                    </div>
                    <div className="flex gap-2">
                      <button type="button" data-testid="button-download-home-network-report" onClick={downloadEvidenceReport} className="inline-flex items-center gap-1 rounded border border-border/40 px-2 py-1 text-[10px] hover:bg-muted/30">
                        <Download className="h-3 w-3" /> JSON
                      </button>
                      <button type="button" data-testid="button-print-home-network-report" onClick={printEvidenceReport} className="inline-flex items-center gap-1 rounded border border-border/40 px-2 py-1 text-[10px] hover:bg-muted/30">
                        <Printer className="h-3 w-3" /> Print
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-col gap-2">
                    {evidenceReport.receiptRecords.map((record, index) => (
                      <div key={`${record.source}-${index}`} data-testid={`row-home-network-receipt-${index}`} className="rounded border border-border/20 p-2">
                        <div className="font-mono text-[9px] uppercase text-cyan-300">{record.source}{record.eventType ? ` · ${record.eventType} · ${record.layer ?? ""}` : ""}</div>
                        <code className="my-1 block break-all text-[10px] text-foreground/80">{record.receiptText}</code>
                        <div className="font-mono text-[9px] text-muted-foreground">Browser SHA-256: <code className="break-all">{record.sha256}</code></div>
                      </div>
                    ))}
                    {evidenceReport.receiptRecords.length === 0 && (
                      <p data-testid="text-home-network-no-receipts" className="text-xs text-muted-foreground">The API response contains no receipt text to hash.</p>
                    )}
                  </div>
                  <div className="rounded border border-cyan-500/20 bg-cyan-500/5 p-2">
                    <div className="font-mono text-[9px] uppercase text-cyan-300">Deterministic browser-generated report digest · SHA-256</div>
                    <code data-testid="text-home-network-report-digest" className="mt-1 block break-all font-mono text-[10px]">{evidenceReport.reportDigest.value}</code>
                    <p className="mt-1 text-[10px] text-muted-foreground">Digest covers canonical report contents except generation time and the digest itself. It is not a server signature or a signature verification result.</p>
                  </div>
                  <div data-testid="text-home-network-pi-liveness" className="rounded border border-border/30 p-2 text-[10px]">
                    <div className="font-mono uppercase text-cyan-300">Pi liveness · {evidenceReport.piLiveness.status}</div>
                    <p className="mt-1 text-muted-foreground">
                      {evidenceReport.piLiveness.source.assertion} No router/AP measurements are included or inferred.
                    </p>
                    <dl className="mt-2 grid grid-cols-[max-content_1fr] gap-x-2 gap-y-1 font-mono text-muted-foreground">
                      <dt>Source</dt><dd className="break-all">{evidenceReport.piLiveness.source.endpoint}</dd>
                      <dt>Access</dt><dd>{evidenceReport.piLiveness.source.access}</dd>
                      <dt>Node ID</dt><dd className="break-all">{evidenceReport.piLiveness.nodeId ?? "—"}</dd>
                      <dt>Receipt hash</dt><dd className="break-all">{evidenceReport.piLiveness.receiptHash ?? "—"}</dd>
                      <dt>Captured at</dt><dd>{evidenceReport.piLiveness.capturedAt ?? "—"}</dd>
                      <dt>Last verified</dt><dd>{evidenceReport.piLiveness.lastVerifiedAt ?? "—"}</dd>
                      <dt>Freshness (seconds)</dt><dd>{evidenceReport.piLiveness.freshnessSeconds ?? "—"}</dd>
                    </dl>
                  </div>
                </div>
              )}
            </section>

            {evidenceReport && (
              <style>{`
                @media print {
                  body.hns-report-printing * { visibility: hidden !important; }
                  body.hns-report-printing #hns-receipt-report,
                  body.hns-report-printing #hns-receipt-report * { visibility: visible !important; }
                  body.hns-report-printing #hns-receipt-report { position: fixed; inset: 0; overflow: auto; background: white; color: black; padding: 24px; }
                  body.hns-report-printing #hns-receipt-report button { display: none !important; }
                }
              `}</style>
            )}

                    {/* Grandma lockdown request — database action, not a hardware command */}
            {!lockdownDone && (
              <div className="rounded-2xl border-2 border-red-500/40 bg-red-500/5 p-6">
                <div className="mb-2 flex items-center gap-2">
                  <ShieldAlert className="h-5 w-5 text-red-400" />
                  <span className="font-bold text-foreground">Emergency Lockdown</span>
                </div>
                <p className="mb-4 text-sm text-muted-foreground">
                  This sends a lockdown request to the HNS record. It does not block traffic on your router or verify guardian notification. For an actual emergency, use your router's controls or contact your administrator.
                </p>
                <button
                  onClick={() => lockdown.mutate()}
                  disabled={lockdown.isPending}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-red-500/40 bg-red-500/10 py-4 text-base font-black text-red-400 transition-all hover:bg-red-500/20 hover:border-red-500/60 disabled:opacity-60"
                >
                  {lockdown.isPending ? (
                    <><RefreshCw className="h-4 w-4 animate-spin" /> Recording request…</>
                  ) : (
                    <><BellOff className="h-5 w-5" /> Record Lockdown Request</>
                  )}
                </button>
              </div>
            )}

            {lockdownDone && (
              <div className="rounded-2xl border-2 border-red-500/60 bg-red-500/10 p-6 text-center">
                <ShieldAlert className="h-10 w-10 text-red-400 mx-auto mb-3" />
                <div className="text-lg font-black text-red-400">Lockdown request recorded</div>
                <p className="mt-2 text-sm text-muted-foreground">
                  This record does not verify that traffic was blocked or that {guardianEmail} received a notification. Check your network equipment directly.
                </p>
              </div>
            )}

            {/* Redeploy */}
            <button
              onClick={() => { setDeployResult(null); setStep(1); setLockdownDone(false); }}
              className="flex items-center justify-center gap-2 rounded-xl border border-border/30 py-3 text-sm text-muted-foreground hover:bg-muted/20 transition-colors"
            >
              <RefreshCw className="h-4 w-4" /> Update configuration for {deployResult.homeId}
            </button>
          </motion.div>
        )}

        {/* ── "What is this?" explainer ─────────────────────────────────── */}
        <div className="mx-auto mt-16 max-w-3xl">
          <h2 className="mb-6 text-center text-lg font-bold">What would hardware configuration require?</h2>
          <div className="grid gap-5 sm:grid-cols-3">
            {[
              {
                icon: Wifi,
                color: "#F59E0B",
                title: "Segment smart devices",
                body: "A VLAN-capable router and access points would need separately configured and tested rules before devices are isolated."
              },
              {
                icon: Router,
                color: "#06B6D4",
                title: "Verify traffic rules",
                body: "A planned firewall policy is not an active rule. Test enforcement on the actual router before trusting it."
              },
              {
                icon: ShieldCheck,
                color: "#10B981",
                title: "Keep configuration evidence",
                body: "HNS receipts document API actions and configuration records, not each firewall decision or proof of live network protection."
              },
            ].map(({ icon: Icon, color, title, body }) => (
              <div key={title} className="flex flex-col gap-3 rounded-xl border border-border/30 bg-muted/10 p-5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg border" style={{ borderColor: color + "40", backgroundColor: color + "12" }}>
                  <Icon className="h-4 w-4" style={{ color }} />
                </div>
                <div className="font-semibold text-sm text-foreground">{title}</div>
                <p className="text-xs text-muted-foreground leading-relaxed">{body}</p>
              </div>
            ))}
          </div>
        </div>

        {/* ── Technical spec strip ─────────────────────────────────────── */}
        <div className="mx-auto mt-12 max-w-3xl rounded-xl border border-border/20 bg-muted/10 p-6">
          <div className="mb-4 font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Technical Specification</div>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              ["Family", "FAM-HNS — Home Network Sovereignty Suite"],
              ["Inventions", "GP-#1613 · #1614 · #1615 · #1616 · #1617 · #1618 · #1619 · #1620 · #1621 · #1622"],
              ["Patent", "GP-NP-[filed] · crosses FAM-VSF + FAM-MNT"],
              ["VLAN architecture", "HNSVB-CR (L1–L7) · HNSZN-CR (IDMZ) · HNSGM-CR (Grandma Mode)"],
              ["Governance fusion", "HNSGF-CR — seals all 8 IDMZ heads"],
              ["Compatible hardware", "Raspberry Pi 4/5 · Intel NUC · Mini PC (x86_64) · Any Linux 64-bit"],
              ["Frameworks", "NIST SP 800-82 · IEC 62443-4-1 · NERC CIP adapted for residential"],
              ["Receipt chain", "HMAC-SHA256 sealed; verifiable offline; chains to VeriGate CRTA"],
            ].map(([k, v]) => (
              <div key={k} className="flex flex-col gap-0.5">
                <span className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground">{k}</span>
                <span className="font-mono text-[10px] text-foreground/80">{v}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
