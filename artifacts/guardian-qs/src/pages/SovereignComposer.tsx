// SovereignComposer.tsx — FAM-SCO (GP-#1603–#1612)
// The Sovereign Composer: managing and orchestrating the Change Order process
// and Software Agreement for white-label deployments.

import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Layers, FileText, CheckCircle2, Clock, XCircle, Send,
  Hash, Shield, Key, Activity, Archive, Zap, AlertTriangle,
  ChevronRight, GitMerge, Lock, Eye, PenLine, ArrowRight,
  BadgeCheck, Package, Server, Fingerprint, BookOpen, Users,
  ChevronDown, ChevronUp, RefreshCw, ExternalLink, ListOrdered,
} from "lucide-react";
import { useAuth } from "@/lib/authContext";
import { isSuperAdminEmail } from "@workspace/admin-emails";
import { getApiBase } from "@/lib/api";

// ── Brand palette ────────────────────────────────────────────────────────────
const BG      = "#06060f";
const CARD    = "#0b0c1e";
const BORDER  = "#1a1c38";
const INDIGO  = "#6366f1";
const VIOLET  = "#8b5cf6";
const CYAN    = "#06b6d4";
const GREEN   = "#22c55e";
const AMBER   = "#f59e0b";
const ROSE    = "#f43f5e";

const reveal = {
  initial: { opacity: 0, y: 22 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-60px" },
  transition: { duration: 0.5, ease: "easeOut" },
} as const;

// ── FAM-SCO inventions ───────────────────────────────────────────────────────
const INVENTIONS = [
  { code: "SCOID-CR", gp: "GP-#1603", title: "Sovereign Composer Identity",    color: INDIGO },
  { code: "SCOAG-CR", gp: "GP-#1604", title: "Software Agreement Gate",        color: VIOLET },
  { code: "SCOCO-CR", gp: "GP-#1605", title: "Change Order Orchestration",     color: CYAN },
  { code: "SCOSK-CR", gp: "GP-#1606", title: "Sovereign Signing Key Receipt",  color: "#a5b4fc" },
  { code: "SCOPS-CR", gp: "GP-#1607", title: "Patch Sovereignty Receipt",      color: "#c084fc" },
  { code: "SCOVF-CR", gp: "GP-#1608", title: "Verification Fusion",            color: GREEN },
  { code: "SCOST-CR", gp: "GP-#1609", title: "SLA Telemetry",                  color: AMBER },
  { code: "SCOAR-CR", gp: "GP-#1610", title: "Audit Registry",                 color: "#60a5fa" },
  { code: "SCOGF-CR", gp: "GP-#1611", title: "Governance Fusion",              color: CYAN },
  { code: "SCOSD-CR", gp: "GP-#1612", title: "Sovereign Declaration",          color: INDIGO },
];

// ── CO lifecycle stages ──────────────────────────────────────────────────────
const STAGES = [
  {
    step: "01",
    label: "Draft",
    icon: PenLine,
    color: "#6366f1",
    receipt: "—",
    actor: "Partner",
    description: "Partner initiates a Change Order request. Selects change type, affected components, priority, and submits a plain-language justification. The draft is held locally — no receipt is issued until submission.",
  },
  {
    step: "02",
    label: "Submitted",
    icon: Send,
    color: VIOLET,
    receipt: "SCOCO-CR token",
    actor: "Partner → Composer",
    description: "On submission the Composer locks the CO fields and issues a SCOCO-CR token — a SHA-256 hash over the CO number, partner org, deployment ID, change type, and UTC timestamp. The partner cannot modify the CO after this point.",
  },
  {
    step: "03",
    label: "Under Review",
    icon: Eye,
    color: CYAN,
    receipt: "—",
    actor: "GP Super Admin",
    description: "A GP Super Admin reviews the CO against the signed Software Agreement terms. If the request falls outside agreed scope, the reviewer must either deny or raise an Amendment CO (SCOAG-CR upgrade). No timeout — review happens at GP's discretion.",
  },
  {
    step: "04",
    label: "Approved / Denied",
    icon: CheckCircle2,
    color: GREEN,
    receipt: "SCOSK-CR signed",
    actor: "GP Super Admin",
    description: "Approved: the Composer issues a SCOSK-CR — the GP signing key co-signs the CO, producing a receipt hash that becomes the authorization token for the patch kit. Denied: the CO is archived with reason and a SCOAR-CR is written. Either outcome is immutable.",
  },
  {
    step: "05",
    label: "Patch Issued",
    icon: Package,
    color: AMBER,
    receipt: "SCOPS-CR embedded",
    actor: "Composer → Partner",
    description: "GP bundles the approved diff into a signed patch kit. The kit contains: the diff, the new code-tree Merkle root, the SCOSK-CR receipt hash, and a SCOPS-CR Patch Sovereignty Receipt. The partner's node refuses to apply any kit missing a valid SCOPS-CR.",
  },
  {
    step: "06",
    label: "Verified",
    icon: BadgeCheck,
    color: "#22c55e",
    receipt: "SCOVF-CR issued",
    actor: "Partner node",
    description: "After applying the patch, the node re-derives the code-tree Merkle root and compares it against the expected root in the SCOPS-CR. Match → node issues SCOVF-CR and sends confirmation to the Composer. Mismatch → node rolls back and raises an alert.",
  },
  {
    step: "07",
    label: "Archived",
    icon: Archive,
    color: "#60a5fa",
    receipt: "SCOAR-CR closed",
    actor: "Composer",
    description: "The Composer writes the final SCOAR-CR, sealing the full CO lifecycle into the audit registry. The record is append-only — no deletion, no amendment without a new CO. The SCOGF-CR fuses all receipts into the partner's governance posture.",
  },
];

// ── Agreement sections ───────────────────────────────────────────────────────
const AGREEMENT_SECTIONS = [
  {
    num: "§ 1",
    title: "Scope of License",
    color: INDIGO,
    summary: "Non-exclusive, non-transferable license within declared operational boundary only.",
    body: "Guardian Posse (GP) grants the Partner a non-exclusive, non-transferable, non-sublicensable license to deploy the software stack identified in the Sovereign Composer Identity (SCOID-CR) exclusively within the Partner's declared operational boundary. No portion of the stack may be redistributed, resold, or white-labeled further without a separate GP-approved Amendment CO.",
  },
  {
    num: "§ 2",
    title: "Change Order Obligation",
    color: VIOLET,
    summary: "All stack modifications require a GP-approved SCOCO-CR before application.",
    body: "The Partner acknowledges that all modifications to the deployed stack — including configuration changes, dependency updates, feature additions, and rollbacks — require a GP-approved Change Order (SCOCO-CR) before application. Unauthorized modifications void the Software Agreement and trigger the SCORL-CR rollback lock under FAM-WLG.",
  },
  {
    num: "§ 3",
    title: "Governance Chain Preservation",
    color: CYAN,
    summary: "VeriGate receipts, PCM^RTOS attestations, and WLGID-CR identifiers must remain intact.",
    body: "The Partner must preserve the full GP governance chain on the deployed stack, including VeriGate receipts, PCM^RTOS integrity attestations, and WLGID-CR baseline identifiers. Removing, obscuring, or altering any governance receipt — even in non-user-facing code — constitutes a material breach.",
  },
  {
    num: "§ 4",
    title: "Audit Access",
    color: AMBER,
    summary: "GP may request a WLGBV-CR audit report; Partner must respond within 72 hours.",
    body: "GP retains the right to verify the deployed stack's compliance posture at any time by requesting a WLGBV-CR baseline variance report. The Partner must provide access within 72 hours. Refusal is treated as a variance event triggering a mandatory CO within 14 days.",
  },
  {
    num: "§ 5",
    title: "SLA Commitment",
    color: GREEN,
    summary: "Standard 5d · Priority 2d · Emergency 24h with written escalation.",
    body: "GP commits to reviewing submitted Change Orders within the SLA window specified in the Partner's tier (Standard: 5 business days; Priority: 2 business days; Emergency: 24 hours with written escalation). Emergency COs require GP written confirmation before the 24-hour clock starts.",
  },
  {
    num: "§ 6",
    title: "Agreement Hash Binding",
    color: "#60a5fa",
    summary: "Agreement SHA-256 is embedded in every CO — an outdated hash triggers SCOAG_HASH_MISMATCH.",
    body: "This agreement is hash-anchored at Partner onboarding via SCOAG-CR. Any proposed amendment requires a separate CO of type 'agreement-amendment' signed by both parties. The agreement hash is embedded in every subsequent SCOCO-CR — a CO referencing an outdated agreement hash is automatically rejected by the Composer.",
  },
];

const CURRENT_AGREEMENT_VERSION_DISPLAY = "SCOAG-v1-2026-08-01";
const CO_TYPES = [
  { value: "patch",               label: "Security Patch",      color: ROSE },
  { value: "feature",             label: "Feature Addition",    color: INDIGO },
  { value: "config",              label: "Configuration Change",color: CYAN },
  { value: "rollback",            label: "Rollback",            color: AMBER },
  { value: "hotfix",              label: "Emergency Hotfix",    color: "#f97316" },
  { value: "agreement-amendment", label: "Agreement Amendment", color: VIOLET },
];

const CO_PRIORITIES = [
  { value: "standard",  label: "Standard  (5 business days)",  color: "#94a3b8" },
  { value: "priority",  label: "Priority  (2 business days)",  color: AMBER },
  { value: "emergency", label: "Emergency (24 hours + written escalation)", color: ROSE },
];

// ── CO record types (JSONB stage_events format) ───────────────────────────────
// StageEvent matches the JSONB objects written by appendStageEvent() in wlg.ts
type StageEvent = { stage: string; at: string; actor?: string; hash?: string };

type CoRecord = {
  id: number;
  co_number: string;
  change_type: string;
  change_title: string;
  deployment_id: string;
  status: string;
  stage_events: StageEvent[];
  receipt_hash: string | null;
  reviewer_note: string | null;
  created_at: string;
  reviewed_at: string | null;
};

// Maps a CO's status + stage_events to the 0-based STAGES array index
// Stages: 0=Draft, 1=Submitted, 2=Under Review, 3=Approved/Denied, 4=Patch Issued, 5=Verified, 6=Archived
function resolveCurrentStage(co: CoRecord): number {
  const stages = (co.stage_events ?? []).map(e => e.stage);
  if (stages.includes("archived"))     return 6;
  if (stages.includes("verified"))     return 5;
  if (stages.includes("patch_issued") || co.status === "patch_issued") return 4;
  if (stages.includes("approved") || stages.includes("denied") ||
      co.status === "approved" || co.status === "denied") return 3;
  if (stages.includes("submitted"))    return 2; // Submitted → now under review
  return 1;
}

function getStageEventForName(co: CoRecord, name: string): StageEvent | undefined {
  return (co.stage_events ?? []).find(e => e.stage === name);
}

function fmtTs(iso: string | null | undefined): string {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: "short", day: "numeric", year: "numeric",
      hour: "2-digit", minute: "2-digit",
    });
  } catch { return iso.slice(0, 10); }
}

// ─────────────────────────────────────────────────────────────────────────────

// hint: Structural and logic conflict. Both design and behavior differ.
export default function SovereignComposer() {
  const { userEmail, isSignedIn } = useAuth();
  const isSuperAdmin = isSuperAdminEmail(userEmail);

  const [activeStage, setActiveStage] = useState<number | null>(null);
  const [expandedSection, setExpandedSection] = useState<number | null>(null);
  const [submitOpen, setSubmitOpen] = useState(false);
  const [form, setForm] = useState({
    partnerOrg: "", deploymentId: "", changeType: "patch",
    changeTitle: "", description: "", affectedComponents: "", priority: "standard",
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState<{ coNumber: string; receiptHash: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  // My Change Orders state
  const [myOrders, setMyOrders]             = useState<CoRecord[]>([]);
  const [ordersLoading, setOrdersLoading]   = useState(false);
  const [ordersError, setOrdersError]       = useState<string | null>(null);
  const [ordersSessionExpired, setOrdersSessionExpired] = useState(false);
  const [expandedCo, setExpandedCo]         = useState<number | null>(null);

  // Agreement ack state (SCOAG-CR gate)
  const [hasAck, setHasAck]               = useState<boolean | null>(null);
  const [ackSubmitting, setAckSubmitting]   = useState(false);
  const [ackSessionExpired, setAckSessionExpired] = useState(false);

  // Check agreement ack status on mount / when email changes
  useEffect(() => {
    if (!userEmail) { setHasAck(false); return; }
    setAckSessionExpired(false);
    fetch(`${getApiBase()}/api/sco/agreement-ack`, { credentials: "include" })
      .then(r => {
        if (r.status === 401) { setAckSessionExpired(true); setHasAck(null); return null; }
        return r.json();
      })
      .then((d: { ok: boolean; hasAck: boolean } | null) => {
        if (d !== null) setHasAck(d.hasAck ?? false);
      })
      .catch(() => setHasAck(false));
  }, [userEmail]);

  const fetchMyOrders = useCallback(async () => {
    if (!isSignedIn) return;
    setOrdersLoading(true);
    setOrdersError(null);
    setOrdersSessionExpired(false);
    try {
      const res = await fetch(`${getApiBase()}/api/wlg/change-order-status`, {
        credentials: "include",
      });
      if (res.status === 401) {
        setOrdersSessionExpired(true);
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load orders");
      setMyOrders(data.orders ?? []);
    } catch (e: unknown) {
      setOrdersError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setOrdersLoading(false);
    }
  }, [isSignedIn]);

  useEffect(() => { fetchMyOrders(); }, [fetchMyOrders]);

  async function handleAckAgreement() {
    setAckSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`${getApiBase()}/api/sco/agreement-ack`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
      });
      const d = await res.json();
      if (d.ok) setHasAck(true);
      else setError(d.error ?? "Could not acknowledge agreement");
    } catch {
      setError("Could not acknowledge agreement");
    } finally {
      setAckSubmitting(false);
    }
  }

  async function handleSubmitCo() {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`${getApiBase()}/api/wlg/change-order`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          partnerOrg: form.partnerOrg,
          deploymentId: form.deploymentId,
          changeType: form.changeType,
          changeTitle: form.changeTitle,
          description: form.description,
          affectedComponents: form.affectedComponents,
          priority: form.priority,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Submission failed");
      setSubmitted({ coNumber: data.coNumber, receiptHash: data.scocoCrHash ?? data.receiptHash ?? "—" });
      // Refresh the "My Change Orders" list
      fetchMyOrders();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div style={{ background: BG, minHeight: "100vh", color: "#e2e8f0" }}>

      {/* ── Hero ───────────────────────────────────────────────────────────── */}
      <section
        className="relative overflow-hidden border-b"
        style={{ borderColor: BORDER }}
      >
        {/* Ambient glows */}
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute top-0 left-1/4 w-[600px] h-[320px] rounded-full opacity-15 blur-3xl"
               style={{ background: `radial-gradient(ellipse, ${INDIGO}, transparent)` }} />
          <div className="absolute top-0 right-1/4 w-[400px] h-[240px] rounded-full opacity-10 blur-3xl"
               style={{ background: `radial-gradient(ellipse, ${VIOLET}, transparent)` }} />
        </div>

        <div className="relative mx-auto max-w-5xl px-4 pt-14 pb-16 text-center">
          {/* Badge row */}
          <motion.div {...reveal} className="flex flex-wrap justify-center gap-2 mb-8">
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[11px] font-mono font-bold uppercase tracking-widest"
                  style={{ background: `${INDIGO}18`, border: `1px solid ${INDIGO}50`, color: INDIGO }}>
              <Layers className="w-3.5 h-3.5" /> Sovereign Composer
            </span>
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[11px] font-mono uppercase tracking-widest"
                  style={{ background: `${VIOLET}15`, border: `1px solid ${VIOLET}40`, color: VIOLET }}>
              FAM-SCO · GP-#1603–#1612
            </span>
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[11px] font-mono uppercase tracking-widest"
                  style={{ background: `${GREEN}15`, border: `1px solid ${GREEN}40`, color: GREEN }}>
              <Activity className="w-3 h-3" /> 10 inventions · submitted
            </span>
          </motion.div>

          <motion.h1
            {...reveal}
            className="text-4xl sm:text-6xl font-display font-bold leading-tight mb-5"
          >
            Sovereign{" "}
            <span style={{ color: INDIGO }}>Composer</span>
          </motion.h1>

          <motion.p
            {...reveal}
            className="text-lg sm:text-xl text-slate-300/80 max-w-3xl mx-auto leading-relaxed mb-3"
          >
            The orchestrating authority for every white-label Change Order and Software Agreement.
            No patch applies. No configuration changes. No rollbacks. Without a GP-approved receipt.
          </motion.p>

          <motion.p
            {...reveal}
            className="text-sm font-mono mb-10"
            style={{ color: `${INDIGO}bb` }}
          >
            SCOID-CR · SCOAG-CR · SCOCO-CR · SCOSK-CR · SCOPS-CR · SCOVF-CR · SCOST-CR · SCOAR-CR · SCOGF-CR · SCOSD-CR
          </motion.p>

          <motion.div {...reveal} className="flex flex-wrap justify-center gap-4">
            <button
              onClick={() => setSubmitOpen(true)}
              className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-xl font-bold text-base transition-all hover:scale-105"
              style={{
                background: `linear-gradient(135deg, ${INDIGO}, ${VIOLET})`,
                color: "white",
                boxShadow: `0 0 36px ${INDIGO}40`,
              }}
            >
              <Send className="w-5 h-5" />
              Submit a Change Order
            </button>
            <a
              href="/white-label-governance"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl font-semibold text-sm border transition-all hover:scale-105"
              style={{ borderColor: `${VIOLET}50`, color: VIOLET, background: `${VIOLET}10` }}
            >
              <GitMerge className="w-4 h-4" />
              WL Governance Inbox
            </a>
          </motion.div>
        </div>
      </section>

      {/* ── What is the Sovereign Composer? ─────────────────────────────────── */}
      <section className="mx-auto max-w-5xl px-4 py-14">
        <motion.div {...reveal} className="mb-10">
          <h2 className="text-2xl sm:text-3xl font-display font-bold mb-4">
            What is the{" "}
            <span style={{ color: INDIGO }}>Sovereign Composer</span>?
          </h2>
          <div className="grid sm:grid-cols-2 gap-6">
            {[
              {
                icon: Layers,
                color: INDIGO,
                title: "An orchestrating identity, not a product name",
                body: "The Sovereign Composer is the entity that manages the full white-label lifecycle — from agreement signing to Change Order submission to patch delivery to archive. It does not refer to any trademarked product. It is the process authority.",
              },
              {
                icon: Hash,
                color: VIOLET,
                title: "Every decision leaves a cryptographic trace",
                body: "The Composer issues a distinct receipt code for every state transition in the CO lifecycle. SCOCO-CR at submission. SCOSK-CR at approval. SCOPS-CR in the patch kit. SCOVF-CR after the node verifies. SCOAR-CR at archive. No state can be faked or skipped.",
              },
              {
                icon: FileText,
                color: CYAN,
                title: "The Software Agreement is hash-anchored",
                body: "At Partner onboarding, the agreed Software Agreement is SHA-256 hashed (SCOAG-CR). Every subsequent CO embeds that hash. If a CO references an outdated agreement hash, the Composer rejects it automatically — protecting both GP and the Partner from undeclared scope creep.",
              },
              {
                icon: Shield,
                color: GREEN,
                title: "Partners cannot self-serve around it",
                body: "This is by design. The governance chain integrity depends on GP being the sole signing authority. Partners who need urgent changes have the Emergency CO track (24-hour SLA). There is no back-door, no override flag, no admin bypass for non-GP actors.",
              },
            ].map(({ icon: Icon, color, title, body }, i) => (
              <motion.div
                key={i}
                {...reveal}
                transition={{ delay: i * 0.07 }}
                className="rounded-xl border p-5"
                style={{ background: CARD, borderColor: BORDER }}
              >
                <div className="flex items-start gap-4">
                  <div className="mt-0.5 shrink-0 w-9 h-9 rounded-lg flex items-center justify-center"
                       style={{ background: `${color}18`, border: `1px solid ${color}40` }}>
                    <Icon className="w-4.5 h-4.5" style={{ color }} />
                  </div>
                  <div>
                    <div className="font-semibold text-sm mb-1.5">{title}</div>
                    <div className="text-xs text-slate-400/80 leading-relaxed">{body}</div>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </motion.div>
      </section>

      {/* ── Change Order Process ─────────────────────────────────────────────── */}
      <section
        className="border-y py-14"
        style={{ borderColor: BORDER, background: "#08091a" }}
      >
        <div className="mx-auto max-w-5xl px-4">
          <motion.div {...reveal} className="text-center mb-10">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[11px] font-mono uppercase tracking-widest mb-4"
                 style={{ background: `${INDIGO}15`, border: `1px solid ${INDIGO}40`, color: INDIGO }}>
              SCOCO-CR · Change Order Orchestration
            </div>
            <h2 className="text-2xl sm:text-3xl font-display font-bold">
              The Change Order Process
            </h2>
            <p className="mt-3 text-sm text-slate-400/80 max-w-2xl mx-auto">
              Seven stages. Seven receipts. Every transition is cryptographically sealed
              — no stage can be skipped, backdated, or forged.
            </p>
          </motion.div>

          {/* Stage timeline */}
          <div className="space-y-3">
            {STAGES.map((stage, i) => {
              const Icon = stage.icon;
              const open = activeStage === i;
              return (
                <motion.div
                  key={i}
                  {...reveal}
                  transition={{ delay: i * 0.05 }}
                  className="rounded-xl border overflow-hidden"
                  style={{ borderColor: open ? stage.color + "60" : BORDER, background: CARD }}
                >
                  <button
                    className="w-full flex items-center gap-4 px-5 py-4 text-left"
                    onClick={() => setActiveStage(open ? null : i)}
                  >
                    <div className="shrink-0 w-9 h-9 rounded-full flex items-center justify-center font-mono text-xs font-bold"
                         style={{ background: open ? stage.color : `${stage.color}20`,
                                  color: open ? "#fff" : stage.color,
                                  border: `1px solid ${stage.color}50` }}>
                      {stage.step}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-3 flex-wrap">
                        <span className="font-semibold text-sm">{stage.label}</span>
                        <span className="text-[11px] font-mono px-2 py-0.5 rounded-md"
                              style={{ background: `${stage.color}15`, color: stage.color }}>
                          Actor: {stage.actor}
                        </span>
                        {stage.receipt !== "—" && (
                          <span className="text-[11px] font-mono px-2 py-0.5 rounded-md"
                                style={{ background: "#22c55e15", color: "#22c55e" }}>
                            ↳ {stage.receipt}
                          </span>
                        )}
                      </div>
                    </div>

                    <Icon className="w-4 h-4 shrink-0" style={{ color: stage.color }} />
                    {open
                      ? <ChevronUp className="w-4 h-4 shrink-0 text-slate-500" />
                      : <ChevronDown className="w-4 h-4 shrink-0 text-slate-500" />
                    }
                  </button>

                  <AnimatePresence>
                    {open && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.25 }}
                        className="overflow-hidden"
                      >
                        <div className="px-5 pb-5 pt-1 border-t text-sm text-slate-400 leading-relaxed"
                             style={{ borderColor: `${stage.color}30` }}>
                          {stage.description}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              );
            })}
          </div>

          {/* Chain summary */}
          <motion.div {...reveal} className="mt-8 rounded-xl border p-5"
                      style={{ background: `${INDIGO}0a`, borderColor: `${INDIGO}30` }}>
            <div className="text-xs font-mono text-slate-400 mb-2 uppercase tracking-widest">
              Full receipt chain
            </div>
            <div className="flex flex-wrap gap-2">
              {["SCOCO-CR", "SCOSK-CR", "SCOPS-CR", "SCOVF-CR", "SCOAR-CR", "→", "SCOGF-CR"].map((t, i) => (
                <span key={i}
                      className={`text-xs font-mono px-2.5 py-1 rounded-md ${t === "→" ? "text-slate-500" : ""}`}
                      style={t !== "→" ? { background: `${INDIGO}18`, color: INDIGO, border: `1px solid ${INDIGO}40` } : {}}>
                  {t}
                </span>
              ))}
            </div>
            <p className="text-xs text-slate-500 mt-3">
              SCOGF-CR fuses all seven CO lifecycle receipts + SCOID-CR + SCOAG-CR into one governance posture
              hash, keyed to the Partner's deployment identity. This is the token that carries full CO compliance
              evidence into audit packages, ATO reports, and third-party verifications.
            </p>
          </motion.div>
        </div>
      </section>

      {/* ── Software Agreement ───────────────────────────────────────────────── */}
      <section className="mx-auto max-w-5xl px-4 py-14">
        <motion.div {...reveal} className="text-center mb-10">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[11px] font-mono uppercase tracking-widest mb-4"
               style={{ background: `${VIOLET}15`, border: `1px solid ${VIOLET}40`, color: VIOLET }}>
            SCOAG-CR · Software Agreement Gate
          </div>
          <h2 className="text-2xl sm:text-3xl font-display font-bold">
            Software Agreement
          </h2>
          <p className="mt-3 text-sm text-slate-400/80 max-w-2xl mx-auto">
            These terms bind every white-label Partner at onboarding. The Agreement is
            SHA-256 hashed (SCOAG-CR) and embedded in every subsequent Change Order receipt.
            It cannot be waived or modified without a GP-approved Amendment CO.
          </p>
        </motion.div>

        <div className="space-y-3">
          {AGREEMENT_SECTIONS.map((sec, i) => {
            const open = expandedSection === i;
            return (
              <motion.div
                key={i}
                {...reveal}
                transition={{ delay: i * 0.05 }}
                className="rounded-xl border overflow-hidden"
                style={{ borderColor: open ? sec.color + "60" : BORDER, background: CARD }}
              >
                <button
                  className="w-full flex items-center gap-4 px-5 py-4 text-left"
                  onClick={() => setExpandedSection(open ? null : i)}
                >
                  <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-md shrink-0"
                        style={{ background: `${sec.color}18`, color: sec.color, border: `1px solid ${sec.color}40` }}>
                    {sec.num}
                  </span>
                  <span className="flex-1 font-semibold text-sm">{sec.title}</span>
                  {open
                    ? <ChevronUp className="w-4 h-4 shrink-0 text-slate-500" />
                    : <ChevronDown className="w-4 h-4 shrink-0 text-slate-500" />
                  }
                </button>
                <AnimatePresence>
                  {open && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.22 }}
                      className="overflow-hidden"
                    >
                      <div className="px-5 pb-5 pt-1 border-t text-sm text-slate-400 leading-relaxed"
                           style={{ borderColor: `${sec.color}30` }}>
                        {sec.body}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            );
          })}
        </div>

        {/* Agreement hash note */}
        <motion.div {...reveal} className="mt-6 rounded-xl border p-4 flex items-start gap-3"
                    style={{ background: `${AMBER}08`, borderColor: `${AMBER}30` }}>
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" style={{ color: AMBER }} />
          <div className="text-xs text-slate-400 leading-relaxed">
            <span className="font-semibold" style={{ color: AMBER }}>Agreement hash binding: </span>
            The SCOAG-CR is issued at the moment both parties acknowledge these terms during onboarding.
            Any attempt to submit a CO while referencing an amended agreement without a valid Amendment CO
            (§ 6) will be automatically rejected by the Composer with a <code className="font-mono text-xs">SCOAG_HASH_MISMATCH</code> error code.
            The amendment process itself requires a full CO cycle, so plan ahead for routine agreement reviews.
          </div>
        </motion.div>
      </section>

      {/* ── 10 Inventions ────────────────────────────────────────────────────── */}
      <section
        className="border-y py-14"
        style={{ borderColor: BORDER, background: "#08091a" }}
      >
        <div className="mx-auto max-w-5xl px-4">
          <motion.div {...reveal} className="text-center mb-10">
            <h2 className="text-2xl sm:text-3xl font-display font-bold mb-2">
              10 GP Inventions
            </h2>
            <p className="text-sm text-slate-400/80">
              FAM-SCO · GP-#1603–#1612 · Patent applications submitted 2026-08-01
            </p>
          </motion.div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {INVENTIONS.map((inv, i) => (
              <motion.div
                key={i}
                {...reveal}
                transition={{ delay: i * 0.04 }}
                className="rounded-xl border p-4"
                style={{ background: CARD, borderColor: BORDER }}
              >
                <div className="text-xs font-mono font-bold mb-1.5" style={{ color: inv.color }}>
                  {inv.code}
                </div>
                <div className="text-[10px] text-slate-400/80 leading-snug mb-2">
                  {inv.title}
                </div>
                <div className="text-[10px] font-mono text-slate-600">{inv.gp}</div>
                <div className="flex items-center gap-1.5 mt-2.5">
                  <div className="w-1.5 h-1.5 rounded-full" style={{ background: GREEN }} />
                  <span className="text-[10px] font-mono" style={{ color: GREEN }}>submitted</span>
                </div>
              </motion.div>
            ))}
          </div>

          {/* SCOGF-CR fusion formula */}
          <motion.div {...reveal} className="mt-8 rounded-xl border p-5"
                      style={{ background: `${CYAN}08`, borderColor: `${CYAN}30` }}>
            <div className="text-xs font-mono uppercase tracking-widest mb-3" style={{ color: CYAN }}>
              SCOGF-CR — Governance Fusion Formula
            </div>
            <code className="text-xs font-mono text-slate-300 leading-loose block">
              SCOGF-CR = HMAC-SHA256(K_partner,<br />
              &nbsp;&nbsp;SCOID-CR ‖ SCOAG-CR ‖ SCOCO-CR ‖ SCOSK-CR<br />
              &nbsp;&nbsp;‖ SCOPS-CR ‖ SCOVF-CR ‖ SCOST-CR ‖ SCOAR-CR)
            </code>
            <p className="text-xs text-slate-500 mt-3">
              K_partner = Partner deployment key issued at SCOSK-CR signing time.
              SCOGF-CR is the authoritative posture token for this Partner's deployment
              — it is what gets embedded into ATO packages, audit reports, and compliance briefs.
            </p>
          </motion.div>
        </div>
      </section>

      {/* ── CO Types reference ────────────────────────────────────────────────── */}
      <section className="mx-auto max-w-5xl px-4 py-14">
        <motion.div {...reveal}>
          <h2 className="text-xl font-display font-bold mb-6">
            Change Order Types &amp; SLA Windows
          </h2>
          <div className="grid sm:grid-cols-3 gap-3">
            {CO_TYPES.map(({ value, label, color }, i) => (
              <div key={i} className="rounded-xl border p-4"
                   style={{ background: CARD, borderColor: BORDER }}>
                <div className="text-xs font-mono font-bold mb-1" style={{ color }}>
                  {value.toUpperCase()}
                </div>
                <div className="text-sm font-semibold">{label}</div>
              </div>
            ))}
          </div>

          <div className="mt-6 grid sm:grid-cols-3 gap-3">
            {CO_PRIORITIES.map(({ label, color }, i) => (
              <div key={i} className="rounded-xl border p-4"
                   style={{ background: CARD, borderColor: BORDER }}>
                <div className="flex items-center gap-2">
                  <Clock className="w-3.5 h-3.5" style={{ color }} />
                  <div className="text-xs font-semibold" style={{ color }}>{label}</div>
                </div>
              </div>
            ))}
          </div>
        </motion.div>
      </section>

      {/* ── My Change Orders — Live Timeline ─────────────────────────────────── */}
      {isSignedIn && (
        <section className="mx-auto max-w-5xl px-4 py-14">
          <motion.div {...reveal} className="flex items-center justify-between mb-8 flex-wrap gap-3">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[11px] font-mono uppercase tracking-widest mb-3"
                   style={{ background: `${INDIGO}15`, border: `1px solid ${INDIGO}40`, color: INDIGO }}>
                <ListOrdered className="w-3 h-3" /> My Change Orders
              </div>
              <h2 className="text-2xl sm:text-3xl font-display font-bold">
                Change Order <span style={{ color: INDIGO }}>Live Timeline</span>
              </h2>
              <p className="mt-2 text-sm text-slate-400/80">
                Track each CO through the 7 SCOCO-CR stages in real time.
              </p>
            </div>
            <button
              onClick={fetchMyOrders}
              disabled={ordersLoading}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border text-xs font-mono transition-all hover:scale-105 disabled:opacity-50"
              style={{ borderColor: `${INDIGO}40`, color: INDIGO, background: `${INDIGO}10` }}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${ordersLoading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </motion.div>

          {ordersSessionExpired && (
            <motion.div {...reveal}
              className="rounded-xl border p-8 text-center mb-6"
              style={{ background: CARD, borderColor: `${ROSE}40` }}
            >
              <Lock className="w-10 h-10 mx-auto mb-3 opacity-60" style={{ color: ROSE }} />
              <div className="text-sm font-semibold mb-1" style={{ color: ROSE }}>
                Session expired
              </div>
              <div className="text-xs text-slate-400 mb-5">
                Your session has expired. Sign in again to view your Change Orders.
              </div>
              <a
                href="/sign-in"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-sm transition-all hover:scale-105"
                style={{ background: `linear-gradient(135deg, ${INDIGO}, ${VIOLET})`, color: "white" }}
              >
                <Key className="w-4 h-4" />
                Sign in to view your Change Orders
              </a>
            </motion.div>
          )}

          {ordersError && !ordersSessionExpired && (
            <div className="rounded-lg border px-4 py-3 mb-6 text-sm"
                 style={{ borderColor: `${ROSE}40`, background: `${ROSE}10`, color: ROSE }}>
              {ordersError}
            </div>
          )}

          {!ordersLoading && myOrders.length === 0 && !ordersError && (
            <motion.div {...reveal}
              className="rounded-xl border p-10 text-center"
              style={{ background: CARD, borderColor: BORDER }}
            >
              <Send className="w-10 h-10 mx-auto mb-3 opacity-30" style={{ color: INDIGO }} />
              <div className="text-sm text-slate-500">No Change Orders submitted yet.</div>
              <button
                onClick={() => setSubmitOpen(true)}
                className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-sm transition-all hover:scale-105"
                style={{ background: `linear-gradient(135deg, ${INDIGO}, ${VIOLET})`, color: "white" }}
              >
                <Send className="w-4 h-4" /> Submit your first CO
              </button>
            </motion.div>
          )}

          <div className="space-y-4">
            {myOrders.map((co, idx) => {
              const currentStageIdx = resolveCurrentStage(co);
              const open = expandedCo === idx;
              const submittedEvent = getStageEventForName(co, "submitted");
              const approvedEvent  = getStageEventForName(co, "approved");
              const deniedEvent    = getStageEventForName(co, "denied");
              const patchEvent     = getStageEventForName(co, "patch_issued");
              const verifiedEvent  = getStageEventForName(co, "verified");
              const archivedEvent  = getStageEventForName(co, "archived");

              // Per-stage timestamps (JSONB uses .at, not .occurred_at)
              const stageTimestamps: (string | null)[] = [
                null,
                co.created_at,
                submittedEvent?.at ?? null,
                (approvedEvent ?? deniedEvent)?.at ?? co.reviewed_at ?? null,
                patchEvent?.at ?? null,
                verifiedEvent?.at ?? null,
                archivedEvent?.at ?? null,
              ];

              const isDenied = co.status === "denied";

              return (
                <motion.div
                  key={co.id}
                  {...reveal}
                  transition={{ delay: idx * 0.04 }}
                  className="rounded-xl border overflow-hidden"
                  style={{
                    background: CARD,
                    borderColor: open ? `${INDIGO}60` : BORDER,
                  }}
                >
                  {/* Header row */}
                  <button
                    className="w-full flex items-start gap-4 px-5 py-4 text-left"
                    onClick={() => setExpandedCo(open ? null : idx)}
                  >
                    {/* Status dot */}
                    <div className="shrink-0 mt-0.5 w-8 h-8 rounded-full flex items-center justify-center"
                         style={{
                           background: isDenied ? `${ROSE}20`
                             : co.status === "approved" ? `${GREEN}20`
                             : `${INDIGO}20`,
                           border: `1px solid ${isDenied ? ROSE : co.status === "approved" ? GREEN : INDIGO}50`,
                         }}>
                      {isDenied
                        ? <XCircle className="w-4 h-4" style={{ color: ROSE }} />
                        : co.status === "approved"
                          ? <CheckCircle2 className="w-4 h-4" style={{ color: GREEN }} />
                          : <Clock className="w-4 h-4" style={{ color: INDIGO }} />
                      }
                    </div>

                    <div className="flex-1 min-w-0">
                      {/* CO number + type + title */}
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className="font-mono font-bold text-sm" style={{ color: INDIGO }}>
                          {co.co_number}
                        </span>
                        <span className="text-[11px] font-mono px-2 py-0.5 rounded-md"
                              style={{ background: `${VIOLET}15`, color: VIOLET }}>
                          {co.change_type.toUpperCase()}
                        </span>
                        <span className="text-[11px] font-mono px-2 py-0.5 rounded-md"
                              style={{
                                background: isDenied ? `${ROSE}15`
                                  : co.status === "approved" ? `${GREEN}15`
                                  : `${AMBER}15`,
                                color: isDenied ? ROSE
                                  : co.status === "approved" ? GREEN
                                  : AMBER,
                              }}>
                          {co.status.replace(/_/g, " ").toUpperCase()}
                        </span>
                      </div>
                      <div className="text-sm text-slate-300 truncate">{co.change_title || "(untitled)"}</div>

                      {/* 7-stage mini progress bar */}
                      <div className="mt-3 flex items-center gap-0.5">
                        {STAGES.map((stage, si) => {
                          const complete = si <= currentStageIdx;
                          const current  = si === currentStageIdx;
                          const isDeniedStage = si === 3 && isDenied;
                          const barColor = isDeniedStage ? ROSE
                            : complete ? stage.color
                            : "#1e2035";
                          return (
                            <div key={si} className="relative flex-1 flex flex-col items-center gap-1">
                              <div
                                className="h-1.5 w-full rounded-full transition-all"
                                style={{
                                  background: barColor,
                                  opacity: complete ? 1 : 0.3,
                                }}
                              />
                              {current && (
                                <div className="absolute -top-0.5 left-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full border-2 border-[#0b0c1e]"
                                     style={{ background: isDeniedStage ? ROSE : stage.color }} />
                              )}
                            </div>
                          );
                        })}
                      </div>
                      {/* Step labels */}
                      <div className="mt-1.5 flex items-center gap-0.5">
                        {STAGES.map((stage, si) => (
                          <div key={si} className="flex-1 text-center">
                            <span
                              className="text-[9px] font-mono"
                              style={{
                                color: si <= currentStageIdx
                                  ? (si === 3 && isDenied ? ROSE : stage.color)
                                  : "#374151",
                              }}
                            >
                              {stage.step}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {open
                      ? <ChevronUp className="w-4 h-4 shrink-0 text-slate-500 mt-1" />
                      : <ChevronDown className="w-4 h-4 shrink-0 text-slate-500 mt-1" />
                    }
                  </button>

                  {/* Expanded stage detail */}
                  <AnimatePresence>
                    {open && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.25 }}
                        className="overflow-hidden"
                      >
                        <div className="px-5 pb-5 pt-2 border-t space-y-5"
                             style={{ borderColor: `${INDIGO}20` }}>

                          {/* Stage-by-stage timeline */}
                          <div className="relative">
                            <div className="absolute left-[15px] top-4 bottom-4 w-px"
                                 style={{ background: BORDER }} />

                            <div className="space-y-3">
                              {STAGES.map((stage, si) => {
                                const Icon = stage.icon;
                                const complete = si <= currentStageIdx;
                                const current  = si === currentStageIdx;
                                const isDeniedStage = si === 3 && isDenied;
                                const stageColor = isDeniedStage ? ROSE : stage.color;
                                const ts = stageTimestamps[si];

                                return (
                                  <div key={si} className="flex items-start gap-3 relative">
                                    <div
                                      className="shrink-0 w-8 h-8 rounded-full flex items-center justify-center z-10"
                                      style={{
                                        background: complete ? `${stageColor}20` : "#0d0e20",
                                        border: `1.5px solid ${complete ? stageColor : "#1e2035"}`,
                                      }}
                                    >
                                      <Icon
                                        className="w-3.5 h-3.5"
                                        style={{ color: complete ? stageColor : "#374151" }}
                                      />
                                    </div>

                                    <div className="flex-1 min-w-0 pt-0.5">
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span
                                          className="text-xs font-semibold"
                                          style={{ color: complete ? stageColor : "#4b5563" }}
                                        >
                                          {stage.step}. {isDeniedStage ? "Denied" : stage.label}
                                        </span>
                                        {current && (
                                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded"
                                                style={{ background: `${stageColor}20`, color: stageColor }}>
                                            CURRENT
                                          </span>
                                        )}
                                        {ts && (
                                          <span className="text-[10px] font-mono text-slate-500">
                                            {fmtTs(ts)}
                                          </span>
                                        )}
                                      </div>

                                      {/* SCOCO-CR hash at submitted stage */}
                                      {si === 1 && submittedEvent?.hash && (
                                        <div className="mt-1.5 rounded-lg border px-3 py-2"
                                             style={{ background: `${VIOLET}08`, borderColor: `${VIOLET}25` }}>
                                          <div className="text-[10px] font-mono text-slate-500 mb-0.5">SCOCO-CR Receipt</div>
                                          <div className="font-mono text-[10px] text-slate-400 break-all">
                                            {submittedEvent.hash}
                                          </div>
                                        </div>
                                      )}

                                      {/* SCOSK-CR hash at approved stage */}
                                      {si === 3 && approvedEvent?.hash && (
                                        <div className="mt-1.5 rounded-lg border px-3 py-2"
                                             style={{ background: `${GREEN}08`, borderColor: `${GREEN}25` }}>
                                          <div className="text-[10px] font-mono text-slate-500 mb-0.5">SCOSK-CR Receipt</div>
                                          <div className="font-mono text-[10px] text-slate-400 break-all">
                                            {approvedEvent.hash}
                                          </div>
                                        </div>
                                      )}

                                      {si === 3 && co.reviewer_note && (
                                        <div className="mt-1.5 text-[11px] text-slate-500 italic">
                                          Note: {co.reviewer_note}
                                        </div>
                                      )}
                                      {!complete && (
                                        <div className="text-[10px] text-slate-600 mt-0.5">Pending</div>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          {/* Submitted on footer */}
                          <div className="flex items-center gap-2 text-[11px] font-mono text-slate-600">
                            <Clock className="w-3 h-3" />
                            Submitted {fmtTs(co.created_at)}
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              );
            })}
          </div>
        </section>
      )}

      {/* ── Links to related pages ───────────────────────────────────────────── */}
      <section
        className="border-t py-10"
        style={{ borderColor: BORDER, background: "#07080f" }}
      >
        <div className="mx-auto max-w-5xl px-4">
          <div className="flex flex-wrap gap-4 justify-center">
            <a href="/white-label-governance"
               className="inline-flex items-center gap-2 px-6 py-3 rounded-xl font-semibold text-sm border transition-all hover:scale-105"
               style={{ borderColor: `${VIOLET}50`, color: VIOLET, background: `${VIOLET}10` }}>
              <GitMerge className="w-4 h-4" />
              WL Governance Admin Inbox
            </a>
            <a href="/sovereign-site-composer"
               className="inline-flex items-center gap-2 px-6 py-3 rounded-xl font-semibold text-sm border transition-all hover:scale-105"
               style={{ borderColor: `${CYAN}50`, color: CYAN, background: `${CYAN}10` }}>
              <Layers className="w-4 h-4" />
              Sovereign Site Composer (VSF)
            </a>
            <a href="/gp-friends"
               className="inline-flex items-center gap-2 px-6 py-3 rounded-xl font-semibold text-sm border transition-all hover:scale-105"
               style={{ borderColor: "#f43f5e50", color: "#f43f5e", background: "#f43f5e10" }}>
              <Users className="w-4 h-4" />
              GP Friends Onboarding
            </a>
          </div>
        </div>
      </section>

      {/* ── CO Submission Modal ──────────────────────────────────────────────── */}
      <AnimatePresence>
        {submitOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            style={{ background: "rgba(0,0,0,0.75)" }}
            onClick={(e) => { if (e.target === e.currentTarget) { setSubmitOpen(false); setSubmitted(null); setError(null); } }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-lg rounded-2xl border p-6 relative max-h-[90vh] overflow-y-auto"
              style={{ background: CARD, borderColor: `${INDIGO}50` }}
            >
              <button
                onClick={() => { setSubmitOpen(false); setSubmitted(null); setError(null); }}
                className="absolute top-4 right-4 text-slate-500 hover:text-slate-300"
              >✕</button>

              {ackSessionExpired ? (
                /* ── Session expired — agreement ack section ─── */
                <div className="flex flex-col items-center justify-center py-14 gap-4 text-center px-2">
                  <div className="w-12 h-12 rounded-xl flex items-center justify-center"
                       style={{ background: `${AMBER}18`, border: `1px solid ${AMBER}40` }}>
                    <AlertTriangle className="w-6 h-6" style={{ color: AMBER }} />
                  </div>
                  <div>
                    <p className="font-semibold text-base mb-1">Session expired</p>
                    <p className="text-sm text-slate-400 mb-4">
                      Sign in to acknowledge the Software Agreement (SCOAG-CR).
                    </p>
                    <a
                      href="/sign-in"
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm transition-all hover:scale-105"
                      style={{
                        background: `linear-gradient(135deg, ${VIOLET}, ${INDIGO})`,
                        color: "white",
                      }}
                    >
                      <Key className="w-4 h-4" />
                      Sign in to continue
                    </a>
                  </div>
                </div>

              ) : hasAck === null ? (
                /* ── Loading ack status ─── */
                <div className="flex flex-col items-center justify-center py-14 gap-3">
                  <RefreshCw className="w-7 h-7 animate-spin" style={{ color: INDIGO }} />
                  <span className="text-sm text-slate-500">Checking agreement status…</span>
                </div>

              ) : hasAck === false ? (
                /* ── Step 0: Acknowledge Software Agreement (SCOAG-CR) ── */
                <div className="py-4">
                  <div className="flex items-center gap-3 mb-6">
                    <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
                         style={{ background: `${VIOLET}20`, border: `1px solid ${VIOLET}50` }}>
                      <Shield className="w-4 h-4" style={{ color: VIOLET }} />
                    </div>
                    <div>
                      <h3 className="font-bold text-lg">Acknowledge Software Agreement</h3>
                      <p className="text-xs text-slate-500 font-mono">SCOAG-CR · Required before CO submission</p>
                    </div>
                  </div>

                  {error && (
                    <div className="rounded-lg border px-4 py-3 mb-4 text-sm"
                         style={{ borderColor: `${ROSE}40`, background: `${ROSE}10`, color: ROSE }}>
                      {error}
                    </div>
                  )}

                  <div className="rounded-xl border p-4 mb-5 text-sm text-slate-300 space-y-2 leading-relaxed"
                       style={{ borderColor: `${VIOLET}30`, background: `${VIOLET}08` }}>
                    <p>
                      Before submitting a Change Order, you must acknowledge the GP Sovereign Composer
                      Software Agreement (§§ 1–6, SCOAG-CR). This agreement binds your deployment to the
                      GP-approved change governance chain.
                    </p>
                    <p className="text-xs text-slate-500">
                      By acknowledging below, you confirm you have read and agree to be bound by all six
                      sections below for all Change Orders submitted under your partner email.
                    </p>
                  </div>

                  <div className="space-y-2 mb-6">
                    {AGREEMENT_SECTIONS.map((s, i) => (
                      <div key={i} className="flex items-center gap-2.5 text-xs text-slate-400">
                        <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" style={{ color: `${VIOLET}80` }} />
                        <span><strong style={{ color: VIOLET }}>{s.num} {s.title}</strong> — {s.summary}</span>
                      </div>
                    ))}
                  </div>

                  <div className="flex gap-3">
                    <button
                      onClick={handleAckAgreement}
                      disabled={ackSubmitting}
                      className="flex-1 inline-flex items-center justify-center gap-2 py-3 rounded-xl font-bold text-sm transition-all hover:scale-105 disabled:opacity-60"
                      style={{
                        background: `linear-gradient(135deg, ${VIOLET}, ${INDIGO})`,
                        color: "white",
                        boxShadow: `0 0 24px ${VIOLET}30`,
                      }}
                    >
                      {ackSubmitting
                        ? <><RefreshCw className="w-4 h-4 animate-spin" /> Acknowledging…</>
                        : <><BadgeCheck className="w-4 h-4" /> I Acknowledge the Agreement</>}
                    </button>
                    <button
                      onClick={() => { setSubmitOpen(false); setError(null); }}
                      className="px-4 py-3 rounded-xl text-sm text-slate-400 border transition-all hover:text-slate-200"
                      style={{ borderColor: BORDER }}
                    >
                      Cancel
                    </button>
                  </div>
                </div>

              ) : submitted ? (
                /* ── Step 3: Success ── */
                <div className="text-center py-6">
                  <CheckCircle2 className="w-14 h-14 mx-auto mb-4" style={{ color: GREEN }} />
                  <h3 className="text-xl font-bold mb-2">Change Order Submitted</h3>
                  <p className="text-sm text-slate-400 mb-5">
                    Your CO has been received and locked. A GP reviewer will respond within your selected SLA window.
                  </p>
                  <div className="rounded-xl border p-4 text-left mb-4"
                       style={{ borderColor: `${GREEN}40`, background: `${GREEN}08` }}>
                    <div className="text-xs font-mono text-slate-400 mb-1">CO Number</div>
                    <div className="font-mono font-bold" style={{ color: GREEN }}>{submitted.coNumber}</div>
                    <div className="text-xs font-mono text-slate-400 mt-3 mb-1">SCOCO-CR Receipt Hash</div>
                    <div className="font-mono text-xs text-slate-300 break-all">{submitted.receiptHash}</div>
                  </div>
                  <p className="text-xs text-slate-500">
                    Track your CO status in the{" "}
                    <button
                      onClick={() => { setSubmitOpen(false); setSubmitted(null); }}
                      className="underline"
                      style={{ color: INDIGO }}
                    >
                      Live Timeline
                    </button>
                    {" "}below.
                  </p>
                </div>

              ) : (
                /* ── Step 2: Submit CO form ── */
                <>
                  <div className="flex items-center gap-3 mb-6">
                    <div className="w-9 h-9 rounded-xl flex items-center justify-center"
                         style={{ background: `${INDIGO}20`, border: `1px solid ${INDIGO}50` }}>
                      <Send className="w-4.5 h-4.5" style={{ color: INDIGO }} />
                    </div>
                    <div>
                      <h3 className="font-bold text-lg">Submit Change Order</h3>
                      <p className="text-xs text-slate-500 font-mono">Composer → SCOCO-CR</p>
                    </div>
                  </div>

                  {error && (
                    <div className="rounded-lg border px-4 py-3 mb-4 text-sm"
                         style={{ borderColor: `${ROSE}40`, background: `${ROSE}10`, color: ROSE }}>
                      {error}
                    </div>
                  )}

                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                      <label className="block">
                        <span className="text-xs text-slate-400 mb-1 block">Partner Org *</span>
                        <input
                          className="w-full rounded-lg border px-3 py-2 text-sm bg-transparent text-slate-200 focus:outline-none focus:ring-1"
                          style={{ borderColor: BORDER }}
                          value={form.partnerOrg}
                          onChange={e => setForm(f => ({ ...f, partnerOrg: e.target.value }))}
                          placeholder="Acme Corp"
                        />
                      </label>
                      <label className="block">
                        <span className="text-xs text-slate-400 mb-1 block">Deployment ID *</span>
                        <input
                          className="w-full rounded-lg border px-3 py-2 text-sm bg-transparent text-slate-200 focus:outline-none"
                          style={{ borderColor: BORDER }}
                          value={form.deploymentId}
                          onChange={e => setForm(f => ({ ...f, deploymentId: e.target.value }))}
                          placeholder="DEPLOY-001"
                        />
                      </label>
                    </div>

                    <label className="block">
                      <span className="text-xs text-slate-400 mb-1 block">Change Type</span>
                      <select
                        className="w-full rounded-lg border px-3 py-2 text-sm bg-transparent text-slate-200 focus:outline-none"
                        style={{ borderColor: BORDER, background: CARD }}
                        value={form.changeType}
                        onChange={e => setForm(f => ({ ...f, changeType: e.target.value }))}
                      >
                        {CO_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                      </select>
                    </label>

                    <label className="block">
                      <span className="text-xs text-slate-400 mb-1 block">Change Title *</span>
                      <input
                        className="w-full rounded-lg border px-3 py-2 text-sm bg-transparent text-slate-200 focus:outline-none"
                        style={{ borderColor: BORDER }}
                        value={form.changeTitle}
                        onChange={e => setForm(f => ({ ...f, changeTitle: e.target.value }))}
                        placeholder="Brief title of the change"
                      />
                    </label>

                    <label className="block">
                      <span className="text-xs text-slate-400 mb-1 block">Justification *</span>
                      <textarea
                        className="w-full rounded-lg border px-3 py-2 text-sm bg-transparent text-slate-200 focus:outline-none resize-none"
                        style={{ borderColor: BORDER }}
                        rows={3}
                        value={form.description}
                        onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                        placeholder="Why is this change needed? What problem does it solve?"
                      />
                    </label>

                    <label className="block">
                      <span className="text-xs text-slate-400 mb-1 block">Affected Components</span>
                      <input
                        className="w-full rounded-lg border px-3 py-2 text-sm bg-transparent text-slate-200 focus:outline-none"
                        style={{ borderColor: BORDER }}
                        value={form.affectedComponents}
                        onChange={e => setForm(f => ({ ...f, affectedComponents: e.target.value }))}
                        placeholder="e.g. Pi node firmware, API auth layer"
                      />
                    </label>

                    <label className="block">
                      <span className="text-xs text-slate-400 mb-1 block">Priority / SLA</span>
                      <select
                        className="w-full rounded-lg border px-3 py-2 text-sm bg-transparent text-slate-200 focus:outline-none"
                        style={{ borderColor: BORDER, background: CARD }}
                        value={form.priority}
                        onChange={e => setForm(f => ({ ...f, priority: e.target.value }))}
                      >
                        {CO_PRIORITIES.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
                      </select>
                    </label>
                  </div>

                  <button
                    onClick={handleSubmitCo}
                    disabled={submitting || !form.partnerOrg || !form.deploymentId || !form.changeTitle || !form.description}
                    className="mt-6 w-full flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl font-bold text-sm transition-all disabled:opacity-50"
                    style={{
                      background: `linear-gradient(135deg, ${INDIGO}, ${VIOLET})`,
                      color: "white",
                    }}
                  >
                    {submitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    {submitting ? "Issuing SCOCO-CR…" : "Submit Change Order"}
                  </button>

                  <p className="text-[11px] text-slate-600 text-center mt-3">
                    By submitting, you acknowledge the Software Agreement (SCOAG-CR) is binding and this CO will be locked on receipt.
                  </p>
                </>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
