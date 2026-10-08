// WhiteLabelGovernance.tsx — FAM-WLG (GP-#1593–#1602)
// White Label Governance Chain: cryptographic baseline protection + CO patch process

import { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import {
  GitMerge, Shield, Lock, Hash, CheckCircle2, XCircle, Clock,
  Send, RefreshCw, AlertTriangle, Package, FileText, Layers,
  ChevronDown, ChevronUp, BadgeCheck, KeyRound, Inbox, X,
  Zap, Eye, GitBranch, Server, ArrowRight,
} from "lucide-react";
import { useAuth } from "@/lib/authContext";
import { isSuperAdminEmail } from "@workspace/admin-emails";
import { getApiBase } from "@/lib/api";
import { ReceiptDestinationsPanel } from "@/components/ReceiptDestinationsPanel";

const BG     = "#070711";
const CARD   = "#0d0f1f";
const BORDER = "#1e2240";
const VIOLET = "#8b5cf6";
const GREEN  = "#22c55e";
const AMBER  = "#f59e0b";
const ROSE   = "#f43f5e";

// ── FAM-WLG inventions ───────────────────────────────────────────────────────
const INVENTIONS = [
  { code: "WLGID-CR", gp: "GP-#1593", title: "White Label Identity Derivation",   color: VIOLET },
  { code: "WLGCO-CR", gp: "GP-#1594", title: "Change Order Gate",                 color: VIOLET },
  { code: "WLGPK-CR", gp: "GP-#1595", title: "Patch Kit Receipt",                 color: "#a78bfa" },
  { code: "WLGVR-CR", gp: "GP-#1596", title: "Patch Verification Receipt",        color: "#a78bfa" },
  { code: "WLGBV-CR", gp: "GP-#1597", title: "Baseline Variance Monitor",         color: "#c084fc" },
  { code: "WLGRL-CR", gp: "GP-#1598", title: "Rollback Lock",                     color: ROSE },
  { code: "WLGAU-CR", gp: "GP-#1599", title: "Audit Chain Custody",               color: "#60a5fa" },
  { code: "WLGSN-CR", gp: "GP-#1600", title: "SLA Patch Notification",            color: GREEN },
  { code: "WLGGF-CR", gp: "GP-#1601", title: "Governance Fusion",                 color: AMBER },
  { code: "WLGSD-CR", gp: "GP-#1602", title: "Sovereign Declaration",             color: VIOLET },
];

const PROTECTION_LAYERS = [
  {
    icon: Hash,
    title: "Code-tree Merkle root",
    body: "Every bundle ships with a SHA-256 Merkle root over the entire source tree. Any bit-level change to any file — including CSS, env templates, and config — produces a different root. The partner's Pi node verifies the root on every boot via WLGVR-CR.",
    receipt: "WLGID-CR + WLGVR-CR",
    color: VIOLET,
  },
  {
    icon: GitMerge,
    title: "Change Order gate (GP sign-off required)",
    body: "No patch reaches a partner deployment without a GP-approved WLGCO-CR receipt. The patch kit contains the receipt hash; the verifier refuses to apply any unsigned or unapproved diff. This gate is enforced at the node level — partners cannot self-serve around it.",
    receipt: "WLGCO-CR + WLGPK-CR",
    color: "#a78bfa",
  },
  {
    icon: Eye,
    title: "Continuous baseline variance monitor",
    body: "Each deployed Pi sends a heartbeat with its current code hash (WLGBV-CR). If the hash drifts from the last approved state — even a single character — the monitor flags the deployment as 'variant' and alerts GP within the SLA window.",
    receipt: "WLGBV-CR + WLGSN-CR",
    color: GREEN,
  },
  {
    icon: Lock,
    title: "Rollback lock",
    body: "Rolling back to a previous version also requires a WLGCO-CR receipt. Partners cannot silently revert to an older (potentially vulnerable) state. Unauthorized rollback attempts are logged in the audit chain and surfaced immediately.",
    receipt: "WLGRL-CR + WLGAU-CR",
    color: ROSE,
  },
];

const CO_TYPES = [
  { value: "patch",    label: "Patch — bug fix or security update" },
  { value: "feature",  label: "Feature — new capability added to the platform" },
  { value: "config",   label: "Config — environment or infra-level change" },
  { value: "rollback", label: "Rollback — revert to a prior approved state" },
  { value: "hotfix",   label: "Hotfix — critical production issue (expedited review)" },
];

const PRIORITY_OPTS = [
  { value: "critical", label: "Critical — production down / security breach", color: ROSE },
  { value: "high",     label: "High — significant degradation",               color: AMBER },
  { value: "standard", label: "Standard — planned work",                      color: "#60a5fa" },
  { value: "low",      label: "Low — cosmetic / informational",               color: "#94a3b8" },
];

const NEXT_STAGE: Record<string, "patch_issued" | "verified" | "archived"> = {
  approved:     "patch_issued",
  patch_issued: "verified",
  verified:     "archived",
};
interface ChangeOrder {
  id: number;
  co_number: string;
  partner_email: string;
  partner_org: string;
  deployment_id: string;
  change_type: string;
  change_title: string;
  description: string;
  affected_components: string;
  priority: string;
  status: "pending" | "approved" | "denied" | "patch_issued" | "verified" | "archived";
  receipt_hash: string | null;
  reviewer_note: string | null;
  created_at: string;
  reviewed_at: string | null;
  /** SCOAG-CR: true = partner has acknowledged current agreement version */
  partner_has_ack?: boolean;
}

function fmt(ts: string) {
  try {
    return new Date(ts).toLocaleString(undefined, {
      month: "short", day: "numeric", year: "numeric",
      hour: "2-digit", minute: "2-digit",
    });
  } catch { return ts; }
}

function statusColor(s: string) {
  if (s === "approved")     return GREEN;
  if (s === "denied")       return ROSE;
  if (s === "patch_issued") return AMBER;
  if (s === "verified")     return "#22d3ee"; // cyan
  if (s === "archived")     return "#64748b"; // slate
  return AMBER; // pending
}

// ── Main component ────────────────────────────────────────────────────────────
export default function WhiteLabelGovernance() {
  const { userEmail } = useAuth();
  const isAdmin = isSuperAdminEmail(userEmail ?? "");

  // CO form state
  const [showCoModal,  setShowCoModal]  = useState(false);
  const [coEmail,      setCoEmail]      = useState(userEmail ?? "");
  const [coOrg,        setCoOrg]        = useState("");
  const [coDeployId,   setCoDeployId]   = useState("");
  const [coType,       setCoType]       = useState("patch");
  const [coTitle,      setCoTitle]      = useState("");
  const [coDesc,       setCoDesc]       = useState("");
  const [coComponents, setCoComponents] = useState("");
  const [coPriority,   setCoPriority]   = useState("standard");
  const [coSubmitting, setCoSubmitting] = useState(false);
  const [coDone,       setCoDone]       = useState(false);
  const [coResult,     setCoResult]     = useState<{ coNumber: string } | null>(null);

  // Admin review state
  const [orders,       setOrders]       = useState<ChangeOrder[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [ordersError,  setOrdersError]  = useState<string | null>(null);
  const [rowStates,    setRowStates]    = useState<Record<number, string>>({});
  const [reviewNote,   setReviewNote]   = useState<Record<number, string>>({});
  const [expandedRow,  setExpandedRow]  = useState<number | null>(null);
  const [advanceStates, setAdvanceStates] = useState<Record<number, string>>({});

  // Partner CO status
  const [myOrders,     setMyOrders]     = useState<ChangeOrder[]>([]);

  // Admin: agreement acks
  interface AgreementAck {
    id: number;
    partner_email: string;
    partner_org: string;
    agreement_version: string;
    agreement_hash: string;
    acked_at: string;
  }
  const [acks,         setAcks]         = useState<AgreementAck[]>([]);
  const [acksLoading,  setAcksLoading]  = useState(false);
  const [currentAgreementVersion, setCurrentAgreementVersion] = useState<string>("");

  const loadOrders = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingOrders(true);
    setOrdersError(null);
    try {
      const token = localStorage.getItem("gp_token");
      const r = await fetch(`${getApiBase()}/api/wlg/change-orders`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: "include",
      });
      const d = await r.json() as { ok: boolean; orders?: ChangeOrder[]; error?: string };
      if (!d.ok) throw new Error(d.error ?? "Failed to load");
      setOrders(d.orders ?? []);
    } catch (e: unknown) {
      setOrdersError(e instanceof Error ? e.message : "Failed to load");
    } finally {
      setLoadingOrders(false);
    }
  }, [isAdmin]);

  const loadAcks = useCallback(async () => {
    if (!isAdmin) return;
    setAcksLoading(true);
    try {
      const token = localStorage.getItem("gp_token");
      const r = await fetch(`${getApiBase()}/api/sco/agreement-acks`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: "include",
      });
      const d = await r.json() as { ok: boolean; acks?: AgreementAck[]; currentVersion?: string };
      if (d.ok) {
        setAcks(d.acks ?? []);
        setCurrentAgreementVersion(d.currentVersion ?? "");
      }
    } catch { /* silent */ } finally {
      setAcksLoading(false);
    }
  }, [isAdmin]);

  const loadMine = useCallback(async () => {
    if (!userEmail || isAdmin) return;
    try {
      const token = localStorage.getItem("gp_token");
      const r = await fetch(`${getApiBase()}/api/wlg/change-order-status`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: "include",
      });
      const d = await r.json() as { ok: boolean; orders?: ChangeOrder[] };
      if (d.ok) setMyOrders(d.orders ?? []);
    } catch { /* silent */ }
  }, [userEmail, isAdmin]);

  useEffect(() => { loadOrders(); }, [loadOrders]);
  useEffect(() => { loadMine(); }, [loadMine]);
  useEffect(() => { loadAcks(); }, [loadAcks]);

  // CO error state (surfaced for SCOAG_HASH_MISMATCH)
  const [coError, setCoError] = useState<string | null>(null);

  async function submitCo() {
    if (!coEmail.includes("@") || !coTitle.trim()) return;
    setCoSubmitting(true);
    setCoError(null);
    try {
      const token = localStorage.getItem("gp_token");
      const r = await fetch(`${getApiBase()}/api/wlg/change-order`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        credentials: "include",
        body: JSON.stringify({
          partnerEmail: coEmail, partnerOrg: coOrg, deploymentId: coDeployId,
          changeType: coType, changeTitle: coTitle, description: coDesc,
          affectedComponents: coComponents, priority: coPriority,
        }),
      });
      const d = await r.json() as { ok: boolean; coNumber?: string; error?: string; detail?: string };
      if (!r.ok || !d.ok) {
        if (d.error === "SCOAG_HASH_MISMATCH") {
          setCoError(
            "SCOAG_HASH_MISMATCH — This partner email has no current Software Agreement acknowledgement on file. " +
            "The partner must acknowledge the SCOAG-CR agreement at /sovereign-composer before submitting a CO."
          );
        } else {
          setCoError(d.error ?? "Submission failed");
        }
        return;
      }
      setCoResult({ coNumber: d.coNumber ?? "" });
      setCoDone(true);
      loadMine();
    } catch { /* silent */ } finally {
      setCoSubmitting(false);
    }
  }

  async function advanceStage(id: number, stage: "patch_issued" | "verified" | "archived") {
    setAdvanceStates(s => ({ ...s, [id]: "advancing" }));
    try {
      const token = localStorage.getItem("gp_token");
      const r = await fetch(`${getApiBase()}/api/wlg/advance-co-stage`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        credentials: "include",
        body: JSON.stringify({ id, stage }),
      });
      const d = await r.json() as { ok: boolean; stage?: string; stageReceipt?: string; error?: string };
      if (d.ok) {
        setOrders(prev => prev.map(o =>
          o.id === id ? { ...o, status: d.stage as ChangeOrder["status"] } : o
        ));
        // Clear the approve/deny transient override so effStatus re-derives from co.status
        setRowStates(s => { const next = { ...s }; delete next[id]; return next; });
        setAdvanceStates(s => ({ ...s, [id]: "done" }));
        setTimeout(() => setAdvanceStates(s => ({ ...s, [id]: "idle" })), 1500);
      } else {
        setAdvanceStates(s => ({ ...s, [id]: "error" }));
        setTimeout(() => setAdvanceStates(s => ({ ...s, [id]: "idle" })), 2500);
      }
    } catch {
      setAdvanceStates(s => ({ ...s, [id]: "error" }));
      setTimeout(() => setAdvanceStates(s => ({ ...s, [id]: "idle" })), 2500);
    }
  }

  async function actOnOrder(id: number, action: "approve" | "deny") {
    setRowStates(s => ({ ...s, [id]: action === "approve" ? "approving" : "denying" }));
    try {
      const token = localStorage.getItem("gp_token");
      const r = await fetch(`${getApiBase()}/api/wlg/change-order-approve`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        credentials: "include",
        body: JSON.stringify({ id, action, reviewerNote: reviewNote[id] ?? "" }),
      });
      const d = await r.json() as { ok: boolean; status?: string; receiptHash?: string };
      if (d.ok) {
        setOrders(prev => prev.map(o =>
          o.id === id
            ? { ...o, status: d.status as ChangeOrder["status"], receipt_hash: d.receiptHash ?? o.receipt_hash, reviewed_at: new Date().toISOString() }
            : o
        ));
        setRowStates(s => ({ ...s, [id]: action === "approve" ? "done-approve" : "done-deny" }));
      } else {
        setRowStates(s => ({ ...s, [id]: "idle" }));
      }
    } catch {
      setRowStates(s => ({ ...s, [id]: "idle" }));
    }
  }

  const pending  = orders.filter(o => o.status === "pending");
  const reviewed = orders.filter(o => o.status !== "pending");

  return (
    <div style={{ background: BG, minHeight: "100vh", color: "#e2e8f0", fontFamily: "system-ui, sans-serif" }}>
      <div style={{ maxWidth: 1100, margin: "0 auto", padding: "2.5rem 1.5rem 6rem" }}>

        {/* ── Hero ───────────────────────────────────────────────────────── */}
        <motion.div
          initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}
          className="mb-12"
        >
          <div className="flex flex-wrap gap-2 mb-4">
            {["FAM-WLG", "GP-#1593–#1602", "WLGCO-CR", "WLGID-CR", "WLGBV-CR"].map(b => (
              <span key={b} className="text-xs font-mono px-2 py-1 rounded border"
                style={{ borderColor: VIOLET + "60", color: VIOLET, background: VIOLET + "0a" }}>
                {b}
              </span>
            ))}
          </div>

          <h1 className="text-5xl font-black mb-4 leading-tight" style={{ letterSpacing: "-0.03em" }}>
            White Label{" "}
            <span style={{
              background: `linear-gradient(135deg, ${VIOLET}, #c084fc)`,
              WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent",
            }}>
              Governance
            </span>
          </h1>

          <p className="text-lg text-gray-400 max-w-2xl leading-relaxed mb-6">
            The Guardian Posse codebase is the cryptographic baseline. Every white-label deployment
            is anchored to it by a Merkle root. Every change — patch, feature, rollback — flows
            through a GP-signed Change Order before it reaches a partner node.
            No CO, no update.
          </p>

          <div className="flex flex-wrap gap-3">
            <button
              onClick={() => { setShowCoModal(true); setCoDone(false); }}
              className="flex items-center gap-2 px-6 py-3 rounded-xl font-bold text-sm transition-all hover:opacity-90"
              style={{ background: VIOLET, color: "white" }}
            >
              <GitMerge size={16} />
              Submit Change Order
            </button>
            {!isAdmin && myOrders.length > 0 && (
              <a href="#my-orders"
                className="flex items-center gap-2 px-6 py-3 rounded-xl font-bold text-sm border transition-all hover:opacity-80"
                style={{ borderColor: VIOLET + "60", color: VIOLET }}>
                <Clock size={16} />
                My COs ({myOrders.length})
              </a>
            )}
          </div>
        </motion.div>

        {/* ── 4-layer protection model ────────────────────────────────────── */}
        <section className="mb-14">
          <h2 className="text-xs font-mono font-bold uppercase tracking-widest mb-6" style={{ color: "#64748b" }}>
            PROTECTION MODEL — 4 INDEPENDENT LAYERS
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {PROTECTION_LAYERS.map((layer, i) => (
              <motion.div
                key={layer.title}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.07, duration: 0.4 }}
                className="rounded-2xl p-6"
                style={{ background: CARD, border: `1px solid ${layer.color}20` }}
              >
                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                    style={{ background: layer.color + "15", border: `1px solid ${layer.color}30` }}>
                    <layer.icon size={20} style={{ color: layer.color }} />
                  </div>
                  <div className="flex-1">
                    <div className="font-bold text-white mb-1">{layer.title}</div>
                    <p className="text-sm text-gray-400 leading-relaxed mb-3">{layer.body}</p>
                    <div className="flex flex-wrap gap-1">
                      {layer.receipt.split(" + ").map(r => (
                        <span key={r} className="text-[10px] font-mono px-2 py-0.5 rounded"
                          style={{ background: layer.color + "15", color: layer.color }}>
                          {r}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </section>

        {/* ── Change Order flow diagram ────────────────────────────────────── */}
        <section className="mb-14">
          <h2 className="text-xs font-mono font-bold uppercase tracking-widest mb-6" style={{ color: "#64748b" }}>
            CHANGE ORDER LIFECYCLE — WLGCO-CR CHAIN
          </h2>
          <div className="rounded-2xl overflow-hidden" style={{ background: CARD, border: `1px solid ${BORDER}` }}>
            <div className="grid grid-cols-1 md:grid-cols-5 divide-y md:divide-y-0 md:divide-x"
              style={{ borderColor: BORDER }}>
              {[
                { n: "01", icon: Send,        title: "Partner submits CO",     body: "Describes the change, affected components, and priority. Duplicate pending COs for the same type are deduplicated automatically.",            color: "#60a5fa" },
                { n: "02", icon: Eye,         title: "GP reviews",             body: "GP Super Admin receives an alert email and reviews the CO in the admin inbox. Standard SLA: 1 business day.",                                  color: VIOLET },
                { n: "03", icon: CheckCircle2,title: "Approve → WLGCO-CR",     body: "Approved COs generate a WLGCO-CR receipt hash (SHA-256 over CO number + partner ID + deploy ID + timestamp). Requester is notified by email.", color: GREEN },
                { n: "04", icon: Package,     title: "Patch kit delivered",    body: "GP packages the patch with the WLGCO-CR receipt embedded. The node refuses to apply any patch that lacks a valid receipt.",                  color: AMBER },
                { n: "05", icon: Shield,      title: "WLGVR-CR confirmed",     body: "After application, the partner node re-derives the code-tree root and issues a WLGVR-CR that closes the CO. Baseline monitor restarts.",        color: GREEN },
              ].map(step => (
                <div key={step.n} className="px-5 py-6">
                  <div className="text-2xl font-black mb-2" style={{ color: step.color, opacity: 0.4 }}>{step.n}</div>
                  <div className="flex items-center gap-2 mb-2">
                    <step.icon size={16} style={{ color: step.color }} />
                    <span className="font-bold text-sm text-white">{step.title}</span>
                  </div>
                  <p className="text-xs text-gray-500 leading-relaxed">{step.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── 10 Inventions strip ─────────────────────────────────────────── */}
        <section className="mb-14">
          <h2 className="text-xs font-mono font-bold uppercase tracking-widest mb-5" style={{ color: "#64748b" }}>
            FAM-WLG — 10 INVENTIONS · GP-#1593–#1602
          </h2>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
            {INVENTIONS.map(inv => (
              <div key={inv.code} className="rounded-xl px-4 py-3"
                style={{ background: CARD, border: `1px solid ${inv.color}25` }}>
                <div className="text-[11px] font-mono font-bold mb-0.5" style={{ color: inv.color }}>{inv.code}</div>
                <div className="text-[10px] font-mono text-slate-400 mb-1">{inv.gp}</div>
                <div className="text-xs text-gray-300 leading-tight">{inv.title}</div>
              </div>
            ))}
          </div>
        </section>

        {/* ── WLGGF-CR fusion formula ─────────────────────────────────────── */}
        <section className="mb-14 rounded-2xl px-8 py-8" style={{ background: CARD, border: `1px solid ${BORDER}` }}>
          <div className="flex items-center gap-3 mb-4">
            <Zap size={18} style={{ color: AMBER }} />
            <span className="font-bold text-white">WLGGF-CR — Governance Fusion Formula</span>
            <span className="text-xs font-mono px-2 py-0.5 rounded" style={{ background: AMBER + "15", color: AMBER }}>GP-#1601</span>
          </div>
          <div className="font-mono text-sm leading-loose" style={{ color: "#94a3b8" }}>
            <span style={{ color: VIOLET }}>WLGGF-CR</span>
            {" = HMAC-SHA256("}
            <span style={{ color: "#60a5fa" }}>K_partner</span>
            {" , "}
            <span style={{ color: "#a78bfa" }}>WLGID-CR</span>
            {" ‖ "}
            <span style={{ color: "#a78bfa" }}>WLGCO-CR</span>
            {" ‖ "}
            <span style={{ color: "#a78bfa" }}>WLGPK-CR</span>
            {" ‖ "}
            <span style={{ color: "#a78bfa" }}>WLGVR-CR</span>
            {" ‖ "}
            <span style={{ color: GREEN }}>WLGBV-CR</span>
            {" ‖ "}
            <span style={{ color: ROSE }}>WLGRL-CR</span>
            {" ‖ "}
            <span style={{ color: "#60a5fa" }}>WLGAU-CR</span>
            {" ‖ "}
            <span style={{ color: GREEN }}>WLGSN-CR</span>
            {")"}
          </div>
          <p className="text-sm text-gray-500 mt-3 leading-relaxed">
            The fusion receipt binds all 8 chain heads into a single partner-specific governance posture.
            K_partner is the deployment key issued at FWLSK-CR (FAM-FWL Day 3–5 onboarding).
            WLGSD-CR closes over WLGGF-CR as the terminal sovereign declaration.
          </p>
        </section>

        {/* ── Partner: my COs ─────────────────────────────────────────────── */}
        {!isAdmin && myOrders.length > 0 && (
          <section id="my-orders" className="mb-14">
            <h2 className="text-xs font-mono font-bold uppercase tracking-widest mb-5" style={{ color: "#64748b" }}>
              MY CHANGE ORDERS
            </h2>
            <div className="space-y-3">
              {myOrders.map(co => (
                <div key={co.id} className="rounded-xl p-5"
                  style={{ background: CARD, border: `1px solid ${statusColor(co.status)}25` }}>
                  <div className="flex flex-wrap items-center gap-3 mb-2">
                    <span className="font-mono font-bold text-sm text-white">{co.co_number}</span>
                    <span className="text-xs font-mono px-2 py-0.5 rounded-full"
                      style={{ background: statusColor(co.status) + "18", color: statusColor(co.status), border: `1px solid ${statusColor(co.status)}40` }}>
                      {co.status}
                    </span>
                    <span className="text-xs font-mono text-slate-400">{co.change_type}</span>
                  </div>
                  {co.change_title && <div className="text-sm text-white mb-1">{co.change_title}</div>}
                  {co.receipt_hash && (
                    <div className="text-[10px] font-mono text-violet-400/70 break-all">
                      WLGCO-CR: {co.receipt_hash}
                    </div>
                  )}
                  {co.reviewer_note && (
                    <div className="text-xs text-gray-400 mt-1 italic">Note: {co.reviewer_note}</div>
                  )}
                  <div className="text-[11px] font-mono text-slate-400 mt-2">{fmt(co.created_at)}</div>
                </div>
              ))}
            </div>
          </section>
        )}

        <ReceiptDestinationsPanel scope="White-label change orders are cloud-project records; PCM and VeriGate receipts are separate source evidence." />

        {/* ── Admin: CO inbox ─────────────────────────────────────────────── */}
        {isAdmin && (
          <section className="mb-14">
            <div className="flex items-center justify-between gap-4 mb-5 flex-wrap">
              <h2 className="text-xs font-mono font-bold uppercase tracking-widest" style={{ color: "#64748b" }}>
                CHANGE ORDER INBOX
                {pending.length > 0 && (
                  <span className="ml-3 px-2 py-0.5 rounded-full text-[10px]"
                    style={{ background: AMBER + "20", color: AMBER }}>
                    {pending.length} pending
                  </span>
                )}
              </h2>
              <button onClick={loadOrders} disabled={loadingOrders}
                className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm transition-all"
                style={{ background: CARD, border: `1px solid ${BORDER}`, color: "#94a3b8", opacity: loadingOrders ? 0.6 : 1 }}>
                <RefreshCw size={13} className={loadingOrders ? "animate-spin" : ""} />
                Refresh
              </button>
            </div>

            {ordersError && (
              <div className="flex items-center gap-3 px-4 py-3 rounded-xl mb-5"
                style={{ background: ROSE + "10", border: `1px solid ${ROSE}30`, color: "#fca5a5" }}>
                <AlertTriangle size={15} />
                <span className="text-sm">{ordersError}</span>
              </div>
            )}

            {/* Stats */}
            <div className="grid grid-cols-3 gap-3 mb-6">
              {[
                { label: "Pending",  value: pending.length,                               color: AMBER },
                { label: "Approved", value: orders.filter(o => o.status === "approved").length, color: GREEN },
                { label: "Denied",   value: orders.filter(o => o.status === "denied").length,   color: ROSE },
              ].map(s => (
                <div key={s.label} className="rounded-xl px-5 py-4"
                  style={{ background: CARD, border: `1px solid ${BORDER}` }}>
                  <div className="text-2xl font-black" style={{ color: s.color }}>{s.value}</div>
                  <div className="text-xs font-mono mt-1 text-gray-500">{s.label}</div>
                </div>
              ))}
            </div>

            {loadingOrders && (
              <div className="text-center py-12 font-mono text-sm text-slate-400">Loading…</div>
            )}

            {!loadingOrders && orders.length === 0 && (
              <div className="flex flex-col items-center justify-center py-12 rounded-2xl"
                style={{ background: CARD, border: `1px solid ${BORDER}` }}>
                <Inbox size={32} style={{ color: "#374151", marginBottom: "0.75rem" }} />
                <p className="text-sm font-mono text-slate-400">No change orders yet</p>
              </div>
            )}

            {/* Pending first */}
            {[...pending, ...reviewed].map(co => {
              const rs    = rowStates[co.id] ?? "idle";
              const isBusy = rs === "approving" || rs === "denying";
              const effStatus = rs === "done-approve" ? "approved" : rs === "done-deny" ? "denied" : co.status;
              const expanded = expandedRow === co.id;

              return (
                <div key={co.id} className="mb-3 rounded-xl overflow-hidden"
                  style={{ background: CARD, border: `1px solid ${statusColor(effStatus)}20` }}>
                  {/* Row header */}
                  <div className="px-5 py-4 flex flex-wrap items-start gap-4">
                    <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                      style={{ background: VIOLET + "12" }}>
                      <GitBranch size={16} style={{ color: VIOLET }} />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-3 mb-1">
                        <span className="font-mono font-bold text-sm text-white">{co.co_number}</span>
                        <span className="text-xs font-mono px-2 py-0.5 rounded-full"
                          style={{ background: statusColor(effStatus) + "18", color: statusColor(effStatus), border: `1px solid ${statusColor(effStatus)}40` }}>
                          {effStatus}
                        </span>
                        <span className="text-xs font-mono text-violet-400/70">{co.change_type}</span>
                        {co.priority !== "standard" && (
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded"
                            style={{
                              background: co.priority === "critical" ? ROSE + "15" : co.priority === "high" ? AMBER + "15" : "#60a5fa15",
                              color: co.priority === "critical" ? ROSE : co.priority === "high" ? AMBER : "#60a5fa",
                            }}>
                            {co.priority}
                          </span>
                        )}
                      </div>
                      {co.change_title && <div className="text-sm text-white mb-1">{co.change_title}</div>}
                      <div className="text-xs text-gray-500">{co.partner_email} {co.partner_org ? `· ${co.partner_org}` : ""}</div>
                      <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                        {co.partner_has_ack === false && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded"
                            style={{ background: ROSE + "12", color: ROSE, border: `1px solid ${ROSE}25` }}>
                            <AlertTriangle size={9} /> no SCOAG-CR ack
                          </span>
                        )}
                        {co.partner_has_ack === true && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded"
                            style={{ background: GREEN + "10", color: GREEN, border: `1px solid ${GREEN}20` }}>
                            <BadgeCheck size={9} /> SCOAG-CR acked
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 mt-1">
                        <span className="flex items-center gap-1 text-[11px] font-mono text-slate-400">
                          <Clock size={10} /> {fmt(co.created_at)}
                        </span>
                        {co.reviewed_at && (
                          <span className="text-[11px] font-mono text-slate-400">reviewed {fmt(co.reviewed_at)}</span>
                        )}
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-2 shrink-0">
                      <button onClick={() => setExpandedRow(expanded ? null : co.id)}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs transition-all"
                        style={{ background: "#ffffff08", border: `1px solid ${BORDER}`, color: "#94a3b8" }}>
                        {expanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                        {expanded ? "Less" : "Details"}
                      </button>
                      {effStatus === "pending" && (
                        <>
                          <button onClick={() => actOnOrder(co.id, "approve")} disabled={isBusy}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all"
                            style={{ background: GREEN + "10", border: `1px solid ${GREEN}40`, color: GREEN, opacity: isBusy ? 0.6 : 1 }}>
                            <CheckCircle2 size={12} />
                            {rs === "approving" ? "Approving…" : "Approve"}
                          </button>
                          <button onClick={() => actOnOrder(co.id, "deny")} disabled={isBusy}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all"
                            style={{ background: ROSE + "08", border: `1px solid ${ROSE}30`, color: "#f87171", opacity: isBusy ? 0.6 : 1 }}>
                            <XCircle size={12} />
                            {rs === "denying" ? "Denying…" : "Deny"}
                          </button>
                        </>
                      )}
                      {/* Advance Stage button for approved / patch_issued / verified */}
                      {NEXT_STAGE[effStatus] && (() => {
                        const nextStage = NEXT_STAGE[effStatus];
                        const adv = advanceStates[co.id] ?? "idle";
                        const advBusy = adv === "advancing";
                        const stageColor = STAGE_COLORS[nextStage];
                        return (
                          <button
                            onClick={() => advanceStage(co.id, nextStage)}
                            disabled={advBusy}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all"
                            style={{
                              background: stageColor + "12",
                              border: `1px solid ${stageColor}40`,
                              color: stageColor,
                              opacity: advBusy ? 0.6 : 1,
                            }}
                          >
                            <ArrowRight size={12} />
                            {advBusy ? "Advancing…" : `→ ${STAGE_LABELS[nextStage]}`}
                          </button>
                        );
                      })()}
                      {/* Static label for archived */}
                      {effStatus === "archived" && (
                        <span className="flex items-center gap-1.5 text-xs font-mono opacity-50" style={{ color: "#64748b" }}>
                          <BadgeCheck size={13} /> Archived
                        </span>
                      )}
                      {effStatus === "denied" && (
                        <span className="flex items-center gap-1.5 text-xs font-mono line-through opacity-60" style={{ color: ROSE }}>
                          <XCircle size={13} /> Denied
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Expanded detail */}
                  {expanded && (
                    <div className="px-5 pb-5 pt-0 space-y-3 border-t" style={{ borderColor: BORDER }}>
                      {co.description && (
                        <div>
                          <div className="text-[10px] font-mono text-slate-400 mb-1">DESCRIPTION</div>
                          <p className="text-sm text-gray-300 leading-relaxed">{co.description}</p>
                        </div>
                      )}
                      {co.affected_components && (
                        <div>
                          <div className="text-[10px] font-mono text-slate-400 mb-1">AFFECTED COMPONENTS</div>
                          <p className="text-sm text-gray-300">{co.affected_components}</p>
                        </div>
                      )}
                      {co.deployment_id && (
                        <div>
                          <div className="text-[10px] font-mono text-slate-400 mb-1">DEPLOYMENT ID</div>
                          <p className="text-sm font-mono text-violet-300/80">{co.deployment_id}</p>
                        </div>
                      )}
                      {co.receipt_hash && (
                        <div>
                          <div className="text-[10px] font-mono text-slate-400 mb-1">WLGCO-CR RECEIPT</div>
                          <p className="text-[11px] font-mono text-violet-400/60 break-all">{co.receipt_hash}</p>
                        </div>
                      )}
                      {effStatus === "pending" && (
                        <div>
                          <div className="text-[10px] font-mono text-slate-400 mb-1">REVIEWER NOTE (optional)</div>
                          <textarea rows={2} value={reviewNote[co.id] ?? ""} onChange={e => setReviewNote(n => ({ ...n, [co.id]: e.target.value }))}
                            placeholder="Add a note for the partner…"
                            className="w-full px-3 py-2 rounded-lg text-sm text-white outline-none resize-none"
                            style={{ background: "#ffffff06", border: `1px solid ${BORDER}` }} />
                        </div>
                      )}
                      {co.reviewer_note && effStatus !== "pending" && (
                        <div>
                          <div className="text-[10px] font-mono text-slate-400 mb-1">REVIEWER NOTE</div>
                          <p className="text-sm text-gray-400 italic">{co.reviewer_note}</p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        )}

        {/* ── Admin: Agreement Ack Inbox (SCOAG-CR) ───────────────────────── */}
        {isAdmin && (
          <section className="mb-14">
            <div className="flex items-center justify-between gap-4 mb-5 flex-wrap">
              <h2 className="text-xs font-mono font-bold uppercase tracking-widest" style={{ color: "#64748b" }}>
                SCOAG-CR ACKNOWLEDGEMENT REGISTRY
                {acks.length > 0 && (
                  <span className="ml-3 px-2 py-0.5 rounded-full text-[10px]"
                    style={{ background: VIOLET + "20", color: VIOLET }}>
                    {acks.length} ack{acks.length !== 1 ? "s" : ""}
                  </span>
                )}
              </h2>
              <button onClick={loadAcks} disabled={acksLoading}
                className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm transition-all"
                style={{ background: CARD, border: `1px solid ${BORDER}`, color: "#94a3b8", opacity: acksLoading ? 0.6 : 1 }}>
                <RefreshCw size={13} className={acksLoading ? "animate-spin" : ""} />
                Refresh
              </button>
            </div>

            {acks.length === 0 && !acksLoading && (
              <div className="flex flex-col items-center justify-center py-10 rounded-2xl"
                style={{ background: CARD, border: `1px solid ${BORDER}` }}>
                <KeyRound size={28} style={{ color: "#374151", marginBottom: "0.75rem" }} />
                <p className="text-sm font-mono text-slate-400">No agreement acks on file</p>
              </div>
            )}

            {acksLoading && (
              <div className="text-center py-10 font-mono text-sm text-slate-400">Loading…</div>
            )}

            {acks.length > 0 && (
              <div className="rounded-2xl overflow-hidden" style={{ border: `1px solid ${BORDER}` }}>
                <table className="w-full text-xs" style={{ borderCollapse: "collapse" }}>
                  <thead>
                    <tr style={{ background: CARD, borderBottom: `1px solid ${BORDER}` }}>
                      {["Partner email", "Org", "Version", "Hash (truncated)", "Acked at", "Status"].map(h => (
                        <th key={h} className="text-left px-4 py-3 font-mono text-slate-400 uppercase tracking-wider text-[10px]">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {acks.map((ack, i) => {
                      const isCurrent = ack.agreement_version === currentAgreementVersion;
                      return (
                        <tr key={ack.id}
                          style={{ background: i % 2 === 0 ? "#0a0c1f" : "#080a1a", borderBottom: `1px solid ${BORDER}` }}>
                          <td className="px-4 py-3 font-mono text-white">{ack.partner_email}</td>
                          <td className="px-4 py-3 text-gray-400">{ack.partner_org || "—"}</td>
                          <td className="px-4 py-3 font-mono" style={{ color: isCurrent ? VIOLET : AMBER }}>
                            {ack.agreement_version}
                          </td>
                          <td className="px-4 py-3 font-mono text-gray-500">
                            {ack.agreement_hash.slice(0, 16)}…
                          </td>
                          <td className="px-4 py-3 font-mono text-gray-500">{fmt(ack.acked_at)}</td>
                          <td className="px-4 py-3">
                            {isCurrent ? (
                              <span className="flex items-center gap-1 text-[10px] font-mono"
                                style={{ color: GREEN }}>
                                <CheckCircle2 size={10} /> current
                              </span>
                            ) : (
                              <span className="flex items-center gap-1 text-[10px] font-mono"
                                style={{ color: AMBER }}>
                                <AlertTriangle size={10} /> superseded
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

      </div>

      {/* ── Submit CO Modal ──────────────────────────────────────────────────── */}
      {showCoModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: "rgba(0,0,0,0.75)", backdropFilter: "blur(6px)" }}
          onClick={e => { if (e.target === e.currentTarget) setShowCoModal(false); }}
        >
          <div className="w-full max-w-lg rounded-2xl border overflow-hidden"
            style={{ background: "#0a0f1e", borderColor: VIOLET + "60" }}>
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b"
              style={{ borderColor: VIOLET + "20", background: VIOLET + "0a" }}>
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg flex items-center justify-center"
                  style={{ background: VIOLET + "20", border: `1px solid ${VIOLET}40` }}>
                  <GitMerge size={16} style={{ color: VIOLET }} />
                </div>
                <div>
                  <div className="font-bold text-white text-sm">Submit Change Order</div>
                  <div className="text-[11px] font-mono text-violet-400/70">FAM-WLG · WLGCO-CR Gate</div>
                </div>
              </div>
              <button onClick={() => setShowCoModal(false)} className="text-gray-500 hover:text-white transition-colors">
                <X size={18} />
              </button>
            </div>

            {coDone ? (
              <div className="px-6 py-10 text-center">
                <div className="w-14 h-14 rounded-full flex items-center justify-center mx-auto mb-4"
                  style={{ background: GREEN + "15", border: `1px solid ${GREEN}40` }}>
                  <BadgeCheck size={28} style={{ color: GREEN }} />
                </div>
                <div className="font-bold text-white text-base mb-2">Change Order submitted</div>
                {coResult?.coNumber && (
                  <div className="font-mono text-violet-300 text-sm mb-3">{coResult.coNumber}</div>
                )}
                <p className="text-sm text-gray-400 mb-6">
                  Your CO is under review. You'll receive an email at <span className="text-violet-300">{coEmail}</span> when it's actioned.
                </p>
                <button onClick={() => setShowCoModal(false)}
                  className="px-6 py-2 rounded-lg font-bold text-sm"
                  style={{ background: VIOLET, color: "white" }}>
                  Close
                </button>
              </div>
            ) : (
              <div className="px-6 py-6 space-y-4 max-h-[70vh] overflow-y-auto">
                {coError && (
                  <div className="flex items-start gap-3 px-4 py-3 rounded-xl"
                    style={{ background: ROSE + "10", border: `1px solid ${ROSE}30`, color: "#fca5a5" }}>
                    <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                    <div>
                      <p className="text-xs font-mono font-bold mb-1">Submission blocked</p>
                      <p className="text-xs leading-relaxed">{coError}</p>
                      {coError.includes("SCOAG_HASH_MISMATCH") && (
                        <a href="/sovereign-composer"
                          className="inline-flex items-center gap-1 mt-2 text-[11px] font-mono underline"
                          style={{ color: VIOLET }}>
                          Go to Sovereign Composer → acknowledge agreement
                        </a>
                      )}
                    </div>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <div className="col-span-2">
                    <label className="block text-xs font-mono text-slate-400 mb-1.5">Partner email *</label>
                    <input type="email" value={coEmail} onChange={e => setCoEmail(e.target.value)}
                      placeholder="partner@org.com" className="w-full px-3 py-2 rounded-lg text-sm text-white outline-none"
                      style={{ background: "#ffffff08", border: `1px solid #ffffff15` }} />
                  </div>
                  <div>
                    <label className="block text-xs font-mono text-slate-400 mb-1.5">Organisation</label>
                    <input type="text" value={coOrg} onChange={e => setCoOrg(e.target.value)}
                      placeholder="Org name" className="w-full px-3 py-2 rounded-lg text-sm text-white outline-none"
                      style={{ background: "#ffffff08", border: `1px solid #ffffff15` }} />
                  </div>
                  <div>
                    <label className="block text-xs font-mono text-slate-400 mb-1.5">Deployment ID</label>
                    <input type="text" value={coDeployId} onChange={e => setCoDeployId(e.target.value)}
                      placeholder="e.g. bfs-nuclear-001" className="w-full px-3 py-2 rounded-lg text-sm text-white outline-none"
                      style={{ background: "#ffffff08", border: `1px solid #ffffff15` }} />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-mono text-slate-400 mb-1.5">Change type *</label>
                  <select value={coType} onChange={e => setCoType(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg text-sm text-white outline-none"
                    style={{ background: "#0d1021", border: `1px solid #ffffff15` }}>
                    {CO_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-mono text-slate-400 mb-1.5">Change title *</label>
                  <input type="text" value={coTitle} onChange={e => setCoTitle(e.target.value)}
                    placeholder="Brief summary of the change" className="w-full px-3 py-2 rounded-lg text-sm text-white outline-none"
                    style={{ background: "#ffffff08", border: `1px solid #ffffff15` }} />
                </div>

                <div>
                  <label className="block text-xs font-mono text-slate-400 mb-1.5">Affected components</label>
                  <input type="text" value={coComponents} onChange={e => setCoComponents(e.target.value)}
                    placeholder="e.g. SpiderClaw agent, Pi firmware, evidence pack" className="w-full px-3 py-2 rounded-lg text-sm text-white outline-none"
                    style={{ background: "#ffffff08", border: `1px solid #ffffff15` }} />
                </div>

                <div>
                  <label className="block text-xs font-mono text-slate-400 mb-1.5">Priority</label>
                  <div className="grid grid-cols-2 gap-2">
                    {PRIORITY_OPTS.map(p => (
                      <button key={p.value} onClick={() => setCoPriority(p.value)}
                        className="text-left px-3 py-2 rounded-lg text-xs transition-all"
                        style={{
                          background: coPriority === p.value ? p.color + "18" : "#ffffff06",
                          border: `1px solid ${coPriority === p.value ? p.color + "60" : "#ffffff10"}`,
                          color: coPriority === p.value ? p.color : "#94a3b8",
                        }}>
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-mono text-slate-400 mb-1.5">Description</label>
                  <textarea rows={3} value={coDesc} onChange={e => setCoDesc(e.target.value)}
                    placeholder="What does this change do, why is it needed, and what is the rollback plan?"
                    className="w-full px-3 py-2 rounded-lg text-sm text-white outline-none resize-none"
                    style={{ background: "#ffffff08", border: `1px solid #ffffff15` }} />
                </div>

                <div className="flex gap-3 pt-1">
                  <button onClick={() => setShowCoModal(false)}
                    className="flex-1 px-4 py-2.5 rounded-lg text-sm border font-semibold"
                    style={{ borderColor: "#ffffff15", color: "#94a3b8" }}>
                    Cancel
                  </button>
                  <button onClick={submitCo}
                    disabled={!coEmail.includes("@") || !coTitle.trim() || coSubmitting}
                    className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-bold transition-all disabled:opacity-50"
                    style={{ background: VIOLET, color: "white" }}>
                    {coSubmitting ? <RefreshCw size={14} className="animate-spin" /> : <Send size={14} />}
                    {coSubmitting ? "Submitting…" : "Submit CO"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

const STAGE_LABELS: Record<string, string> = {
  patch_issued: "Patch Issued",
  verified:     "Verified",
  archived:     "Archived",
};

const STAGE_COLORS: Record<string, string> = {
  patch_issued: "#f59e0b",  // amber
  verified:     "#22c55e",  // green
  archived:     "#64748b",  // slate
};
