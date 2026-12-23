import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Cloud,
  Cpu,
  ShieldCheck,
  Activity,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Search,
  RefreshCw,
  ArrowUpRight,
  Layers,
  Gauge,
  FileCheck2,
  Briefcase,
  Users,
  Scale,
  Calculator,
  Download,
  PenLine,
} from "lucide-react";
import { useAuth } from "@/lib/authContext";
import { getApiBase, apiHeaders } from "@/lib/api";
import { ReadinessGateSwitch, type ReadinessGateStep } from "@/components/ReadinessGateSwitch";

const GP_CLOUD_AGENT_GATES: readonly ReadinessGateStep[] = [
  {
    id: "operator-session",
    label: "Authenticated operator session",
    requirement: "Sign in so Clerk or local platform auth reaches ready status before calling GP cloud routes.",
    evidenceSource: "useAuth().apiSessionStatus",
    fieldKey: "apiSessionStatus",
    unmetValue: "signed_out",
    metValue: "ready",
  },
  {
    id: "cloud-provider-configured",
    label: "Connected cloud model configured",
    requirement: "At least one governed cloud LLM provider is configured on /api/gp-cloud-agent/summary.",
    evidenceSource: "GET /api/gp-cloud-agent/summary",
    fieldKey: "configuredProviders",
    unmetValue: 0,
    metValue: 1,
  },
  {
    id: "governance-receipt-recorded",
    label: "SHA-256 governance receipt logged",
    requirement: "A cloud consultation or Nucleus NC2 benchmark records an operator-scoped SHA-256 receipt.",
    evidenceSource: "POST /api/gp-cloud-agent/consult",
    fieldKey: "governanceReceiptsTotal",
    unmetValue: 0,
    metValue: 1,
  },
];

interface GpCloudModel {
  id: string;
  label: string;
  provider: "openai" | "anthropic" | "gemini";
  providerLabel: string;
  tier: "balanced" | "deep" | "fast";
  description: string;
  available: boolean;
}

interface GpModelsPayload {
  agent: string;
  name: string;
  mode: string;
  requiresOfflineDesktop: boolean;
  frameworks: string[];
  focusAreas: Array<{ id: string; label: string }>;
  models: GpCloudModel[];
  defaultModelId: string;
}

interface GpChatResult {
  ok: true;
  provider: string;
  providerLabel: string;
  modelId: string;
  resolvedModel: string;
  focusArea: string;
  answer: string;
  durationMs: number;
  totalTokens: number | null;
  receiptHash: string;
  evidence?: { id?: number; status?: string; governance?: string };
}

interface CloudProductCard {
  id: string;
  name: string;
  href: string;
  category: string;
  description: string;
  metricLabel: string;
}

interface CmmcControlItem {
  id: string;
  domain: string;
  domainFull: string;
  level: "L1" | "L2";
  title: string;
  description: string;
  sprsWeight: 5 | 3 | 1;
  status: "evidence_submitted" | "needs_evidence";
  evidenceDate: string | null;
  evidenceType: string | null;
  evidenceContent: string | null;
  highPriority: boolean;
}

interface CmmcDomainSummary {
  domain: string;
  domainFull: string;
  total: number;
  covered: number;
  pct: number;
}

interface GovernanceReceiptRow {
  id: number;
  createdAt: string;
  model: string;
  route: string;
  durationMs: number;
  tokenCount: number | null;
  sourceKind: string;
  receiptHash: string | null;
  outcome: string | null;
}

interface OverwatchSummaryPayload {
  ok: true;
  generatedAt: string;
  cloudProducts: CloudProductCard[];
  cmmc: {
    status: "live" | "unavailable";
    total: number;
    covered: number;
    remaining: number;
    pct: number;
    sprsScore: number;
    maxSprsScore: number;
    minSprsScore: number;
    sprsDeductions: number;
    sprsDisclaimer: string;
    domains: CmmcDomainSummary[];
    priorityGaps: CmmcControlItem[];
    controls: CmmcControlItem[];
  };
  governanceReceipts: {
    status: "live" | "unavailable";
    stats: {
      totalRecords: number;
      modelCalls: number;
      avgDurationMs: number;
      totalTokens: number;
    };
    recent: GovernanceReceiptRow[];
  };
  compressionTelemetry: {
    status: "live" | "unavailable";
    activeNodes: number;
    totalReceipts: number;
    verifiedChains: number;
    totalOriginalBytes: number;
    avgCompressionRatio: number | null;
    recentFieldReceipts: Array<{
      receiptId: string;
      nodeId: string;
      eventTs: string;
      originalBytes: number;
      compressionRatio: number | null;
      chainValid: boolean | null;
      runtimeVersion: string | null;
    }>;
  };
}

interface CompressionBenchmarkResult {
  ok: true;
  label: string;
  encoder: string;
  strategy: string;
  originalBytes: number;
  compressedBytes: number;
  framingBytes: number;
  compressionRatio: number;
  bandwidthSavedPct: number;
  encodeMs: number;
  verifyMs: number;
  totalMs: number;
  restoredSha256: string;
  pcmVerdict: string;
  gzipBaseline: {
    encoder: string;
    bytes: number;
    savedPct: number;
    encodeMs: number;
  };
}

type OverwatchTab = "ask" | "cmmc" | "compression" | "receipts";

const QUICK_PROMPTS = [
  {
    label: "NIST 800-171 + 800-160 Overwatch metrics",
    focusArea: "overwatch-cyber",
    prompt:
      "Outline a practical Overwatch cybersecurity metrics baseline mapping NIST SP 800-171 Rev. 2 control objectives alongside NIST SP 800-160 Vol. 1 & Vol. 2 systems security engineering and cyber resiliency metrics.",
  },
  {
    label: "Nucleus compression framing",
    focusArea: "nucleus-compression",
    prompt:
      "Explain how Nucleus lossless compression integrates with verifiable telemetry framing and SHA-256 receipt integrity without losing deterministic auditability.",
  },
  {
    label: "GP_RTOS + PCM timing posture",
    focusArea: "gp-rtos-pcm",
    prompt:
      "Provide an engineering checklist for GP_RTOS with Precision Control & Monitoring (PCM), highlighting deterministic scheduling metrics, latency bounds, and cyber-resiliency evidence under NIST SP 800-160.",
  },
];

const BENCHMARK_SAMPLES = [
  {
    id: "rtos-pcm",
    label: "GP_RTOS PCM Telemetry Stream (48 frames)",
    payload: JSON.stringify(
      Array.from({ length: 48 }, (_, i) => ({
        seq: 1000 + i,
        node: "edge-rtos-01",
        bus: "PCM-A",
        schedTickUs: 500,
        jitterUs: (i % 5) + 2,
        tempC: 41.2 + (i % 3) * 0.1,
        vBus: 24.01,
        crcOk: true,
        policy: "NIST-800-160-V2-RESILIENT",
      })),
      null,
      2,
    ),
  },
  {
    id: "cmmc-audit",
    label: "CMMC Audit Receipt Batch (32 events)",
    payload: JSON.stringify(
      Array.from({ length: 32 }, (_, i) => ({
        eventSeq: i + 1,
        control: i % 2 === 0 ? "AU.L2-3.3.1" : "IA.L2-3.5.3",
        actor: "operator@guardianposse.com",
        action: "evidence.verify",
        outcome: "RECORDED",
        mfaVerified: true,
        fipsMode: "TLS1.3-AES256-GCM",
        chainState: "VERIFIED_LOCAL",
      })),
      null,
      2,
    ),
  },
  {
    id: "scada-log",
    label: "Industrial Sensor / SCADA Log (60 rows)",
    payload: Array.from(
      { length: 60 },
      (_, i) =>
        `2026-12-18T14:00:${String(i).padStart(2, "0")}Z | UNIT=COOLING-LOOP-02 | FLOW_GPM=142.${i % 9} | PRESS_PSI=64.${(i + 2) % 9} | VALVE=OPEN | STATUS=NOMINAL | PCM_GATE=PASS`,
    ).join("\n"),
  },
];

function productIcon(id: string) {
  switch (id) {
    case "guardian-crm":
      return <Briefcase size={16} aria-hidden="true" />;
    case "talent-scout":
      return <Users size={16} aria-hidden="true" />;
    case "ai-governance-evidence":
      return <ShieldCheck size={16} aria-hidden="true" />;
    case "nucleus-grid":
      return <Activity size={16} aria-hidden="true" />;
    case "verified-legal-ai":
      return <Scale size={16} aria-hidden="true" />;
    default:
      return <Calculator size={16} aria-hidden="true" />;
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
}

function formatShortTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function GpCloudAgentPanel() {
  const auth = useAuth();
  const [activeTab, setActiveTab] = useState<OverwatchTab>("ask");

  // Cloud models & chat state
  const [catalog, setCatalog] = useState<GpModelsPayload | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [modelId, setModelId] = useState<string>("gpt-6.1-sol");
  const [focusArea, setFocusArea] = useState<string>("overwatch-cyber");
  const [prompt, setPrompt] = useState<string>("");
  const [context, setContext] = useState<string>("");
  const [approved, setApproved] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GpChatResult | null>(null);

  // Overwatch live summary state
  const [summary, setSummary] = useState<OverwatchSummaryPayload | null>(null);
  const [summaryLoading, setSummaryLoading] = useState<boolean>(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  // CMMC filter & inline evidence state
  const [cmmcQuery, setCmmcQuery] = useState<string>("");
  const [cmmcDomain, setCmmcDomain] = useState<string>("ALL");
  const [cmmcFilter, setCmmcFilter] = useState<"all" | "needs_evidence" | "evidence_submitted">("all");
  const [editingControlId, setEditingControlId] = useState<string | null>(null);
  const [evidenceType, setEvidenceType] = useState<"operator_note" | "policy" | "procedure" | "config_export" | "screenshot_ref">("operator_note");
  const [evidenceContent, setEvidenceContent] = useState<string>("");
  const [evidenceSaving, setEvidenceSaving] = useState<boolean>(false);
  const [evidenceFeedback, setEvidenceFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  // Pi1 Cloud Telemetry enrollment state
  const [showPi1Enroll, setShowPi1Enroll] = useState<boolean>(false);
  const [pi1NodeId, setPi1NodeId] = useState<string>("pi1-cloud-nucleus");
  const [pi1NodeLabel, setPi1NodeLabel] = useState<string>("Sovereign Pi 1 Cloud Relay");
  const [pi1CredId, setPi1CredId] = useState<string>("pi1-cloud-nucleus-ed25519-v1");
  const [pi1PubKey, setPi1PubKey] = useState<string>("");
  const [pi1Enrolling, setPi1Enrolling] = useState<boolean>(false);
  const [pi1Feedback, setPi1Feedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  // Compression benchmark state
  const [benchLabel, setBenchLabel] = useState<string>(BENCHMARK_SAMPLES[0].label);
  const [benchPayload, setBenchPayload] = useState<string>(BENCHMARK_SAMPLES[0].payload);
  const [benchLoading, setBenchLoading] = useState<boolean>(false);
  const [benchError, setBenchError] = useState<string | null>(null);
  const [benchResult, setBenchResult] = useState<CompressionBenchmarkResult | null>(null);

  const ready = auth.isSignedIn && auth.apiSessionStatus === "ready";

  const loadSummary = useCallback(async () => {
    if (!ready) return;
    setSummaryLoading(true);
    setSummaryError(null);
    try {
      const res = await fetch(`${getApiBase()}/api/gp-cloud/overwatch-summary`, {
        headers: apiHeaders(),
        credentials: "include",
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`Could not load Overwatch summary (HTTP ${res.status}).`);
      const data = (await res.json()) as OverwatchSummaryPayload;
      setSummary(data);
    } catch (err) {
      setSummaryError(err instanceof Error ? err.message : "Could not load Overwatch summary.");
    } finally {
      setSummaryLoading(false);
    }
  }, [ready]);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    setCatalogError(null);
    fetch(`${getApiBase()}/api/gp-cloud/models`, {
      headers: apiHeaders(),
      credentials: "include",
      cache: "no-store",
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`Could not load GP cloud models (HTTP ${res.status}).`);
        return res.json() as Promise<GpModelsPayload>;
      })
      .then((data) => {
        if (cancelled) return;
        setCatalog(data);
        if (data.defaultModelId) setModelId(data.defaultModelId);
      })
      .catch((err) => {
        if (!cancelled) setCatalogError(err instanceof Error ? err.message : "Could not load cloud model catalog.");
      });
    void loadSummary();
    return () => {
      cancelled = true;
    };
  }, [ready, loadSummary]);

  const filteredControls = useMemo(() => {
    const all = summary?.cmmc.controls ?? [];
    const q = cmmcQuery.trim().toLowerCase();
    return all.filter((c) => {
      if (cmmcDomain !== "ALL" && c.domain !== cmmcDomain) return false;
      if (cmmcFilter !== "all" && c.status !== cmmcFilter) return false;
      if (!q) return true;
      return (
        c.id.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.domainFull.toLowerCase().includes(q)
      );
    });
  }, [summary, cmmcQuery, cmmcDomain, cmmcFilter]);

  function openEvidenceEditor(ctrl: CmmcControlItem) {
    setEditingControlId(ctrl.id);
    setEvidenceType((ctrl.evidenceType as "operator_note" | "policy" | "procedure" | "config_export" | "screenshot_ref") || "operator_note");
    setEvidenceContent(ctrl.evidenceContent ?? "");
    setEvidenceFeedback(null);
  }

  async function handleSaveEvidence(event: React.FormEvent) {
    event.preventDefault();
    if (!ready || !editingControlId || evidenceContent.trim().length < 4 || evidenceSaving) return;
    setEvidenceSaving(true);
    setEvidenceFeedback(null);
    try {
      const res = await fetch(`${getApiBase()}/api/gp-cloud/cmmc-evidence`, {
        method: "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          controlId: editingControlId,
          evidenceType,
          content: evidenceContent.trim(),
        }),
      });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; receiptHash?: string; error?: string };
      if (!res.ok || !body.ok) {
        throw new Error(body.error || `Could not save CMMC evidence (HTTP ${res.status}).`);
      }
      setEvidenceFeedback({
        kind: "ok",
        text: `Saved evidence for ${editingControlId} · receipt ${(body.receiptHash ?? "").slice(0, 14)}…`,
      });
      setEditingControlId(null);
      setEvidenceContent("");
      await loadSummary();
    } catch (err) {
      setEvidenceFeedback({
        kind: "err",
        text: err instanceof Error ? err.message : "Could not save CMMC evidence.",
      });
    } finally {
      setEvidenceSaving(false);
    }
  }

  function handleExportSspPoam() {
    if (!summary) return;
    const { cmmc, generatedAt } = summary;
    const implemented = cmmc.controls.filter((c) => c.status === "evidence_submitted");
    const openGaps = cmmc.controls
      .filter((c) => c.status === "needs_evidence")
      .sort((a, b) => b.sprsWeight - a.sprsWeight || a.id.localeCompare(b.id));

    const lines: string[] = [
      "# System Security Plan (SSP) & POA&M Readiness Package",
      "",
      `- **Generated:** ${generatedAt}`,
      `- **Baseline:** NIST SP 800-171 Rev. 2 / CMMC Level 2 (110 Practices)`,
      `- **Evidence Coverage:** ${cmmc.covered} / ${cmmc.total} practices (${cmmc.pct}%)`,
      `- **Self-Assessment SPRS Estimate:** ${cmmc.sprsScore} / ${cmmc.maxSprsScore} (deductions: -${cmmc.sprsDeductions})`,
      `- **Notice:** ${cmmc.sprsDisclaimer}`,
      "",
      "## Domain Coverage Summary",
      "",
      "| Domain | Name | Covered | Total | Coverage |",
      "|---|---|---:|---:|---:|",
      ...cmmc.domains.map((d) => `| ${d.domain} | ${d.domainFull} | ${d.covered} | ${d.total} | ${d.pct}% |`),
      "",
      `## Section 1 — Implemented Practices with Submitted Evidence (${implemented.length})`,
      "",
      ...(implemented.length === 0
        ? ["_No practices have submitted evidence records yet._", ""]
        : implemented.flatMap((c) => [
            `### ${c.id} — ${c.title} (${c.sprsWeight}-pt weight)`,
            `- **Domain:** ${c.domainFull}`,
            `- **Evidence Type:** ${c.evidenceType ?? "operator_note"}`,
            `- **Last Updated:** ${c.evidenceDate ?? "recorded"}`,
            `- **Requirement:** ${c.description}`,
            "",
            c.evidenceContent ?? "",
            "",
          ])),
      `## Section 2 — Open Plan of Action & Milestones (POA&M) Gaps (${openGaps.length})`,
      "",
      "| Priority Weight | Practice ID | Domain | Title | Requirement |",
      "|---:|---|---|---|---|",
      ...openGaps.map((c) => `| ${c.sprsWeight} pt | ${c.id} | ${c.domain} | ${c.title} | ${c.description.replace(/\|/g, "\\|")} |`),
      "",
    ];

    const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `gp-cmmc-ssp-poam-${new Date().toISOString().slice(0, 10)}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function sendToGp(nextFocusArea: string, nextPrompt: string, nextContext?: string) {
    setFocusArea(nextFocusArea);
    setPrompt(nextPrompt);
    if (nextContext !== undefined) setContext(nextContext);
    setActiveTab("ask");
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!ready || !approved || !prompt.trim() || loading) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch(`${getApiBase()}/api/gp-cloud/chat`, {
        method: "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          modelId,
          prompt: prompt.trim(),
          focusArea,
          ...(context.trim() ? { context: context.trim() } : {}),
          approvedCloudProcessing: true,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as Partial<GpChatResult> & { error?: string };
      if (!res.ok || !body.ok) {
        throw new Error(body.error || `Cloud request failed (HTTP ${res.status}).`);
      }
      setResult(body as GpChatResult);
      void loadSummary();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reach the GP cloud model.");
    } finally {
      setLoading(false);
    }
  }

  async function handleEnrollPi1(event: React.FormEvent) {
    event.preventDefault();
    if (!ready || !pi1PubKey.trim() || pi1Enrolling) return;
    setPi1Enrolling(true);
    setPi1Feedback(null);
    try {
      const res = await fetch(`${getApiBase()}/api/gp-cloud/enroll-field-node`, {
        method: "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          nodeId: pi1NodeId.trim(),
          nodeLabel: pi1NodeLabel.trim(),
          credentialId: pi1CredId.trim(),
          publicKey: pi1PubKey.trim(),
          platform: "linux-arm64",
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        nodeId?: string;
        publicKeyFingerprint?: string;
        error?: string;
      };
      if (!res.ok || !body.ok) {
        throw new Error(body.error || `Could not enroll Pi1 (HTTP ${res.status}).`);
      }
      setPi1Feedback({
        kind: "ok",
        text: `Enrolled ${body.nodeId} · key fingerprint ${(body.publicKeyFingerprint ?? "").slice(0, 16)}… — now run the send command on Pi1.`,
      });
      setPi1PubKey("");
      await loadSummary();
    } catch (err) {
      setPi1Feedback({
        kind: "err",
        text: err instanceof Error ? err.message : "Could not enroll Pi1.",
      });
    } finally {
      setPi1Enrolling(false);
    }
  }

  async function handleBenchmark(event: React.FormEvent) {
    event.preventDefault();
    if (!ready || !benchPayload.trim() || benchLoading) return;
    setBenchLoading(true);
    setBenchError(null);
    try {
      const res = await fetch(`${getApiBase()}/api/gp-cloud/compression-benchmark`, {
        method: "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          payload: benchPayload,
          label: benchLabel,
          approvedCloudProcessing: true,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as Partial<CompressionBenchmarkResult> & { error?: string };
      if (!res.ok || !body.ok) {
        throw new Error(body.error || `Compression benchmark failed (HTTP ${res.status}).`);
      }
      setBenchResult(body as CompressionBenchmarkResult);
      void loadSummary();
    } catch (err) {
      setBenchError(err instanceof Error ? err.message : "Could not run Nucleus compression benchmark.");
    } finally {
      setBenchLoading(false);
    }
  }

  const availableModels = catalog?.models.filter((m) => m.available) ?? [];
  const selectedModel = catalog?.models.find((m) => m.id === modelId);

  return (
    <section
      aria-label="GP Cloud Overwatch Workspace"
      data-testid="gp-cloud-agent-panel"
      style={{
        margin: "0 0 1.4rem",
        padding: "1.35rem",
        borderRadius: "20px",
        border: "1px solid rgba(92, 238, 255, 0.34)",
        background:
          "radial-gradient(64% 48% at 10% 0%, rgba(92, 238, 255, 0.14), transparent 70%), linear-gradient(180deg, rgba(6, 26, 36, 0.96), rgba(4, 16, 24, 0.98))",
        color: "#eafcff",
        boxShadow: "0 18px 42px -24px rgba(0, 0, 0, 0.92)",
      }}
    >
      {/* Header */}
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-start", justifyContent: "space-between", gap: "0.75rem", marginBottom: "1rem" }}>
        <div>
          <div style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem", fontSize: "12px", fontWeight: 700, letterSpacing: "0.14em", textTransform: "uppercase", color: "#7ef3ff" }}>
            <Cloud size={15} aria-hidden="true" />
            <span>GP · Online Cloud Overwatch Workspace · No Desktop Install Required</span>
          </div>
          <h2 style={{ margin: "0.3rem 0 0.25rem", fontSize: "1.4rem", fontWeight: 700, color: "#ffffff" }}>
            Cloud Products, CMMC Assessment, Compression Telemetry &amp; Governed Multi-Model AI
          </h2>
          <p style={{ margin: 0, fontSize: "0.9rem", color: "#b8dce6", maxWidth: "66rem" }}>
            Everyday cloud operations in one place: launch Guardian CRM and Talent Scout, search all 110 NIST SP 800-171 Rev. 2 practices, run live Nucleus NC2 lossless compression benchmarks, and consult OpenAI, Anthropic Claude, and Google Gemini with automatic SHA-256 governance receipts.
          </p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "0.45rem" }}>
          <button
            type="button"
            onClick={() => void loadSummary()}
            disabled={!ready || summaryLoading}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "0.35rem",
              padding: "0.4rem 0.8rem",
              borderRadius: "999px",
              border: "1px solid rgba(92, 238, 255, 0.35)",
              background: "rgba(6, 30, 42, 0.85)",
              color: "#aef7ff",
              fontSize: "0.78rem",
              fontWeight: 600,
              cursor: ready && !summaryLoading ? "pointer" : "default",
            }}
          >
            <RefreshCw size={13} aria-hidden="true" />
            <span>{summaryLoading ? "Refreshing…" : "Refresh live data"}</span>
          </button>
        </div>
      </div>

      {/* Cloud Products Launch Bar */}
      <div style={{ marginBottom: "1.1rem" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", fontSize: "0.74rem", fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", color: "#8eeef9", marginBottom: "0.55rem" }}>
          <Layers size={13} aria-hidden="true" />
          <span>Cloud Products</span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "0.65rem" }}>
          {(summary?.cloudProducts ?? [
            { id: "guardian-crm", name: "Guardian CRM", href: "/guardian-crm/", category: "Revenue & Operations", description: "Deals, contacts, follow-ups, meetings, and governed work orders.", metricLabel: "Cloud CRM" },
            { id: "talent-scout", name: "Talent Scout", href: "/kojie-talent-scout/", category: "Engineering Recruiting", description: "BEM-calibrated candidate matching, resume vault, and recruiting pipeline.", metricLabel: "Recruiting Suite" },
            { id: "ai-governance-evidence", name: "AI Governance & CMMC", href: "/ai-governance-evidence/", category: "Compliance & Audit", description: "NIST SP 800-171 Rev. 2 evidence hub, CMMC scorecards, and review records.", metricLabel: "110 practices" },
            { id: "nucleus-grid", name: "Nucleus Grid & Telemetry", href: "/guardianposse-grid/", category: "Compression & RTOS", description: "Nucleus NC2 lossless codec, VeriGate CRTA pipeline, and GP_RTOS + PCM.", metricLabel: "Compression + PCM" },
            { id: "verified-legal-ai", name: "Verified Legal AI", href: "/verified-legal-ai/", category: "Legal Verification", description: "Replay-identity legal review, LCRA citation chains, and audit packs.", metricLabel: "LCRA receipted" },
            { id: "kojie-tools", name: "Engineering Calculators", href: "/kojie-tools/", category: "Field Engineering", description: "Nuclear, MARSSIM, electrical, mechanical, and ICS engineering tools.", metricLabel: "270+ calculators" },
          ]).map((prod) => (
            <a
              key={prod.id}
              href={prod.href}
              data-testid={`gp-cloud-product-${prod.id}`}
              style={{
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                gap: "0.45rem",
                padding: "0.75rem 0.85rem",
                borderRadius: "14px",
                border: "1px solid rgba(92, 238, 255, 0.24)",
                background: "rgba(4, 20, 30, 0.78)",
                color: "#eafcff",
                textDecoration: "none",
                transition: "border-color 0.16s ease, background 0.16s ease",
              }}
            >
              <div>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.4rem" }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem", fontWeight: 700, fontSize: "0.92rem", color: "#ffffff" }}>
                    <span style={{ color: "#66efff", display: "inline-flex" }}>{productIcon(prod.id)}</span>
                    {prod.name}
                  </span>
                  <ArrowUpRight size={14} style={{ color: "#7ef3ff", flexShrink: 0 }} aria-hidden="true" />
                </div>
                <p style={{ margin: "0.3rem 0 0", fontSize: "0.78rem", lineHeight: 1.4, color: "#a8cfda" }}>
                  {prod.description}
                </p>
              </div>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.35rem", fontSize: "0.72rem" }}>
                <span style={{ color: "#7aa7b5" }}>{prod.category}</span>
                <span style={{ padding: "0.14rem 0.5rem", borderRadius: "999px", border: "1px solid rgba(92, 238, 255, 0.3)", background: "rgba(92, 238, 255, 0.09)", color: "#aef7ff", fontWeight: 600 }}>
                  {prod.metricLabel}
                </span>
              </div>
            </a>
          ))}
        </div>
      </div>

      {/* Overwatch KPI Strip */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "0.65rem", marginBottom: "1.05rem" }}>
        <div style={{ padding: "0.7rem 0.85rem", borderRadius: "12px", border: "1px solid rgba(92, 238, 255, 0.2)", background: "rgba(3, 16, 24, 0.72)" }}>
          <div style={{ fontSize: "0.72rem", textTransform: "uppercase", letterSpacing: "0.08em", color: "#8eeef9" }}>CMMC L2 &amp; SPRS Estimate</div>
          <div style={{ fontSize: "1.25rem", fontWeight: 700, color: "#ffffff", marginTop: "0.15rem" }}>
            {summary ? `${summary.cmmc.sprsScore} / ${summary.cmmc.maxSprsScore}` : "— / 110"}
          </div>
          <div style={{ fontSize: "0.76rem", color: "#9dc5d1" }}>
            {summary ? `${summary.cmmc.covered}/${summary.cmmc.total} practices (${summary.cmmc.pct}%) · self-estimate` : "Loading NIST 800-171 Rev. 2…"}
          </div>
        </div>

        <div style={{ padding: "0.7rem 0.85rem", borderRadius: "12px", border: "1px solid rgba(92, 238, 255, 0.2)", background: "rgba(3, 16, 24, 0.72)" }}>
          <div style={{ fontSize: "0.72rem", textTransform: "uppercase", letterSpacing: "0.08em", color: "#8eeef9" }}>AI Governance Receipts</div>
          <div style={{ fontSize: "1.25rem", fontWeight: 700, color: "#ffffff", marginTop: "0.15rem" }}>
            {summary ? summary.governanceReceipts.stats.totalRecords : "—"}
          </div>
          <div style={{ fontSize: "0.76rem", color: "#9dc5d1" }}>
            {summary ? `Avg model latency ${summary.governanceReceipts.stats.avgDurationMs} ms` : "Operator SHA-256 trail"}
          </div>
        </div>

        <div style={{ padding: "0.7rem 0.85rem", borderRadius: "12px", border: "1px solid rgba(92, 238, 255, 0.2)", background: "rgba(3, 16, 24, 0.72)" }}>
          <div style={{ fontSize: "0.72rem", textTransform: "uppercase", letterSpacing: "0.08em", color: "#8eeef9" }}>Nucleus Telemetry</div>
          <div style={{ fontSize: "1.25rem", fontWeight: 700, color: "#ffffff", marginTop: "0.15rem" }}>
            {benchResult
              ? `${benchResult.compressionRatio}× NC2`
              : summary?.compressionTelemetry.avgCompressionRatio
                ? `${summary.compressionTelemetry.avgCompressionRatio}× field`
                : `${summary?.compressionTelemetry.activeNodes ?? 0} nodes`}
          </div>
          <div style={{ fontSize: "0.76rem", color: "#9dc5d1" }}>
            {benchResult
              ? `${benchResult.bandwidthSavedPct}% saved · ${benchResult.totalMs} ms verified`
              : summary && summary.compressionTelemetry.totalReceipts > 0
                ? `${summary.compressionTelemetry.verifiedChains}/${summary.compressionTelemetry.totalReceipts} chains verified`
                : "Run browser NC2 benchmark below"}
          </div>
        </div>

        <div style={{ padding: "0.7rem 0.85rem", borderRadius: "12px", border: "1px solid rgba(92, 238, 255, 0.2)", background: "rgba(3, 16, 24, 0.72)" }}>
          <div style={{ fontSize: "0.72rem", textTransform: "uppercase", letterSpacing: "0.08em", color: "#8eeef9" }}>Connected Cloud Models</div>
          <div style={{ fontSize: "1.25rem", fontWeight: 700, color: "#ffffff", marginTop: "0.15rem" }}>
            {catalog ? `${availableModels.length} / ${catalog.models.length}` : "—"}
          </div>
          <div style={{ fontSize: "0.76rem", color: "#9dc5d1" }}>OpenAI · Anthropic Claude · Gemini</div>
        </div>
      </div>

      {summaryError && (
        <div role="alert" style={{ display: "flex", alignItems: "center", gap: "0.5rem", padding: "0.65rem 0.85rem", borderRadius: "12px", border: "1px solid rgba(255, 196, 86, 0.45)", background: "rgba(62, 42, 10, 0.45)", color: "#ffe3a3", fontSize: "0.84rem", marginBottom: "0.9rem" }}>
          <AlertCircle size={15} aria-hidden="true" />
          <span>{summaryError}</span>
        </div>
      )}

      {/* Overwatch Workspace Tabs */}
      <div role="tablist" aria-label="GP Overwatch sections" style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem", marginBottom: "1rem", borderBottom: "1px solid rgba(92, 238, 255, 0.2)", paddingBottom: "0.65rem" }}>
        {(
          [
            { id: "ask", label: "Ask GP (Multi-Model)", icon: <Sparkles size={14} aria-hidden="true" /> },
            { id: "cmmc", label: `CMMC Assessment (${summary?.cmmc.total ?? 110})`, icon: <ShieldCheck size={14} aria-hidden="true" /> },
            { id: "compression", label: "Compression Telemetry (NC2 / PCM)", icon: <Gauge size={14} aria-hidden="true" /> },
            { id: "receipts", label: `AI Governance Trail (${summary?.governanceReceipts.stats.totalRecords ?? 0})`, icon: <FileCheck2 size={14} aria-hidden="true" /> },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`gp-tab-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "0.4rem",
                padding: "0.5rem 0.9rem",
                borderRadius: "999px",
                border: active ? "1px solid #8ff6ff" : "1px solid rgba(92, 238, 255, 0.24)",
                background: active
                  ? "linear-gradient(180deg, rgba(114, 243, 255, 0.24), rgba(28, 182, 212, 0.18))"
                  : "rgba(5, 22, 32, 0.72)",
                color: active ? "#ffffff" : "#b8dce6",
                fontSize: "0.84rem",
                fontWeight: active ? 700 : 600,
                cursor: "pointer",
              }}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: ASK GP */}
      {activeTab === "ask" && (
        <div>
          {catalogError && (
            <div role="alert" style={{ display: "flex", alignItems: "center", gap: "0.5rem", padding: "0.7rem 0.9rem", borderRadius: "12px", border: "1px solid rgba(255, 196, 86, 0.5)", background: "rgba(62, 42, 10, 0.5)", color: "#ffe3a3", fontSize: "0.88rem", marginBottom: "0.9rem" }}>
              <AlertCircle size={16} aria-hidden="true" />
              <span>{catalogError}</span>
            </div>
          )}

          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem", marginBottom: "0.9rem" }}>
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q.label}
                type="button"
                onClick={() => {
                  setFocusArea(q.focusArea);
                  setPrompt(q.prompt);
                }}
                style={{
                  padding: "0.4rem 0.75rem",
                  borderRadius: "999px",
                  border: "1px solid rgba(92, 238, 255, 0.34)",
                  background: "rgba(7, 36, 48, 0.8)",
                  color: "#d9fbff",
                  fontSize: "0.8rem",
                  cursor: "pointer",
                }}
              >
                <Sparkles size={12} style={{ display: "inline", marginRight: "0.3rem", verticalAlign: "-1px" }} aria-hidden="true" />
                {q.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} style={{ display: "grid", gap: "0.85rem" }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: "0.75rem" }}>
              <label style={{ display: "grid", gap: "0.3rem", fontSize: "0.8rem", fontWeight: 600, color: "#a5dae6" }}>
                <span>
                  <Cpu size={13} style={{ display: "inline", marginRight: "0.3rem", verticalAlign: "-2px" }} aria-hidden="true" />
                  Cloud Model ({availableModels.length} connected)
                </span>
                <select
                  value={modelId}
                  onChange={(e) => setModelId(e.target.value)}
                  disabled={!catalog}
                  data-testid="gp-cloud-model-select"
                  style={{
                    minHeight: "40px",
                    padding: "0.45rem 0.7rem",
                    borderRadius: "10px",
                    border: "1px solid rgba(92, 238, 255, 0.34)",
                    background: "#051924",
                    color: "#f2feff",
                    fontSize: "0.9rem",
                  }}
                >
                  {(catalog?.models ?? []).map((m) => (
                    <option key={m.id} value={m.id} disabled={!m.available}>
                      {m.providerLabel} — {m.label} ({m.tier}){m.available ? "" : " [not configured]"}
                    </option>
                  ))}
                </select>
                {selectedModel && (
                  <span style={{ fontSize: "0.76rem", fontWeight: 400, color: "#8fb7c4" }}>{selectedModel.description}</span>
                )}
              </label>

              <label style={{ display: "grid", gap: "0.3rem", fontSize: "0.8rem", fontWeight: 600, color: "#a5dae6" }}>
                <span>
                  <Activity size={13} style={{ display: "inline", marginRight: "0.3rem", verticalAlign: "-2px" }} aria-hidden="true" />
                  Technical Focus
                </span>
                <select
                  value={focusArea}
                  onChange={(e) => setFocusArea(e.target.value)}
                  data-testid="gp-cloud-focus-select"
                  style={{
                    minHeight: "40px",
                    padding: "0.45rem 0.7rem",
                    borderRadius: "10px",
                    border: "1px solid rgba(92, 238, 255, 0.34)",
                    background: "#051924",
                    color: "#f2feff",
                    fontSize: "0.9rem",
                  }}
                >
                  {(
                    catalog?.focusAreas ?? [
                      { id: "overwatch-cyber", label: "Cybersecurity & Overwatch Metrics (NIST 800-171 / 800-160)" },
                      { id: "nucleus-compression", label: "Nucleus Compression & Telemetry" },
                      { id: "gp-rtos-pcm", label: "GP_RTOS with Precision Control & Monitoring (PCM)" },
                      { id: "general-cloud", label: "General GP Cloud Engineering" },
                    ]
                  ).map((area) => (
                    <option key={area.id} value={area.id}>
                      {area.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label style={{ display: "grid", gap: "0.3rem", fontSize: "0.8rem", fontWeight: 600, color: "#a5dae6" }}>
              <span>Question or engineering task</span>
              <textarea
                rows={4}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Ask GP about CMMC Level 2 control evidence, Nucleus lossless compression framing, GP_RTOS + PCM timing metrics, or NIST SP 800-171 / 800-160 Overwatch posture..."
                data-testid="gp-cloud-prompt"
                style={{
                  padding: "0.7rem 0.85rem",
                  borderRadius: "12px",
                  border: "1px solid rgba(92, 238, 255, 0.3)",
                  background: "#04151f",
                  color: "#f2feff",
                  fontSize: "0.92rem",
                  lineHeight: 1.5,
                  resize: "vertical",
                }}
              />
            </label>

            <label style={{ display: "grid", gap: "0.3rem", fontSize: "0.8rem", fontWeight: 600, color: "#a5dae6" }}>
              <span>Optional non-CUI technical context (metrics, control ID, architecture notes)</span>
              <textarea
                rows={2}
                value={context}
                onChange={(e) => setContext(e.target.value)}
                placeholder="Optional: paste non-CUI telemetry numbers, control IDs, or benchmark output..."
                style={{
                  padding: "0.6rem 0.85rem",
                  borderRadius: "12px",
                  border: "1px solid rgba(92, 238, 255, 0.22)",
                  background: "#04151f",
                  color: "#f2feff",
                  fontSize: "0.86rem",
                  resize: "vertical",
                }}
              />
            </label>

            <label style={{ display: "flex", alignItems: "flex-start", gap: "0.55rem", fontSize: "0.83rem", color: "#cdecf5", cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={approved}
                onChange={(e) => setApproved(e.target.checked)}
                data-testid="gp-cloud-approve-checkbox"
                style={{ marginTop: "0.2rem", accentColor: "#4de0f5" }}
              />
              <span>
                I confirm this request contains <strong>no CUI, ITAR, or restricted credentials</strong> and approve governed cloud model processing with SHA-256 audit logging.
              </span>
            </label>

            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0.75rem" }}>
              <button
                type="submit"
                disabled={!ready || !approved || !prompt.trim() || loading}
                data-testid="gp-cloud-submit"
                style={{
                  minHeight: "42px",
                  padding: "0.55rem 1.25rem",
                  borderRadius: "999px",
                  border: "1.5px solid #aef7ff",
                  background:
                    !ready || !approved || !prompt.trim() || loading
                      ? "rgba(77, 224, 245, 0.22)"
                      : "linear-gradient(180deg, #8ff6ff 0%, #4de0f5 55%, #1cb6d4 100%)",
                  color: !ready || !approved || !prompt.trim() || loading ? "#8bb6c2" : "#031d28",
                  fontWeight: 700,
                  fontSize: "0.92rem",
                  cursor: !ready || !approved || !prompt.trim() || loading ? "not-allowed" : "pointer",
                }}
              >
                {loading ? "Consulting GP Cloud Model…" : "Ask GP in the Cloud"}
              </button>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", fontSize: "0.78rem", color: "#8fb7c4" }}>
                <ShieldCheck size={14} aria-hidden="true" />
                Server-side keys · Open to all signed-in users · SHA-256 receipted
              </span>
            </div>
          </form>

          {error && (
            <div role="alert" style={{ marginTop: "0.9rem", padding: "0.75rem 0.9rem", borderRadius: "12px", border: "1px solid rgba(255, 118, 118, 0.5)", background: "rgba(74, 16, 22, 0.6)", color: "#ffd2d2", fontSize: "0.88rem" }}>
              {error}
            </div>
          )}

          {result && (
            <div
              data-testid="gp-cloud-result"
              style={{
                marginTop: "1rem",
                padding: "1rem 1.1rem",
                borderRadius: "14px",
                border: "1px solid rgba(92, 238, 255, 0.36)",
                background: "rgba(3, 18, 27, 0.9)",
              }}
            >
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "0.5rem", marginBottom: "0.65rem", fontSize: "0.78rem", color: "#8decf8" }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", fontWeight: 700 }}>
                  <CheckCircle2 size={15} aria-hidden="true" />
                  {result.providerLabel} · {result.resolvedModel}
                </span>
                <span>
                  {result.durationMs} ms
                  {result.totalTokens != null ? ` · ${result.totalTokens} tokens` : ""}
                  {` · receipt ${result.receiptHash.slice(0, 14)}…`}
                </span>
              </div>
              <div style={{ whiteSpace: "pre-wrap", fontSize: "0.92rem", lineHeight: 1.6, color: "#eefcff" }}>
                {result.answer}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: CMMC ASSESSMENT & CONTROL SEARCH */}
      {activeTab === "cmmc" && (
        <div data-testid="gp-cmmc-panel" style={{ display: "grid", gap: "0.9rem" }}>
          {/* Progress bar + SPRS + Export + Priority Gaps */}
          <div style={{ padding: "0.85rem 1rem", borderRadius: "14px", border: "1px solid rgba(92, 238, 255, 0.24)", background: "rgba(3, 16, 24, 0.78)" }}>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "0.6rem", marginBottom: "0.45rem", fontSize: "0.85rem" }}>
              <div>
                <strong>NIST SP 800-171 Rev. 2 / CMMC Level 2 Readiness</strong>
                <div style={{ fontSize: "0.76rem", color: "#9dc5d1", marginTop: "0.15rem" }}>
                  {summary
                    ? `Self-Assessment SPRS Estimate: ${summary.cmmc.sprsScore} / 110 (${summary.cmmc.covered} of ${summary.cmmc.total} practices · ${summary.cmmc.pct}%) — not an official C3PAO score.`
                    : "Loading…"}
                </div>
              </div>
              <button
                type="button"
                onClick={handleExportSspPoam}
                disabled={!summary}
                data-testid="gp-cmmc-export-ssp"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.35rem",
                  padding: "0.42rem 0.85rem",
                  borderRadius: "999px",
                  border: "1px solid #8ff6ff",
                  background: "rgba(92, 238, 255, 0.14)",
                  color: "#e6fcff",
                  fontSize: "0.78rem",
                  fontWeight: 700,
                  cursor: summary ? "pointer" : "default",
                }}
              >
                <Download size={13} aria-hidden="true" />
                <span>Download SSP &amp; POA&amp;M (.md)</span>
              </button>
            </div>
            <div style={{ height: "9px", borderRadius: "999px", background: "rgba(92, 238, 255, 0.14)", overflow: "hidden" }}>
              <div
                style={{
                  height: "100%",
                  width: `${summary?.cmmc.pct ?? 0}%`,
                  background: "linear-gradient(90deg, #4de0f5, #7ef3ff)",
                  borderRadius: "999px",
                  transition: "width 0.3s ease",
                }}
              />
            </div>
            {evidenceFeedback && (
              <div
                role="status"
                style={{
                  marginTop: "0.65rem",
                  padding: "0.5rem 0.75rem",
                  borderRadius: "10px",
                  border: evidenceFeedback.kind === "ok" ? "1px solid rgba(74, 222, 128, 0.45)" : "1px solid rgba(255, 118, 118, 0.5)",
                  background: evidenceFeedback.kind === "ok" ? "rgba(12, 48, 28, 0.55)" : "rgba(74, 16, 22, 0.55)",
                  color: evidenceFeedback.kind === "ok" ? "#bbf7d0" : "#ffd2d2",
                  fontSize: "0.8rem",
                }}
              >
                {evidenceFeedback.text}
              </div>
            )}
            {summary && summary.cmmc.priorityGaps.length > 0 && (
              <div style={{ marginTop: "0.75rem" }}>
                <div style={{ fontSize: "0.75rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "#ffd875", marginBottom: "0.4rem" }}>
                  High-Impact Priority Gaps (Most Audited First)
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem" }}>
                  {summary.cmmc.priorityGaps.map((gap) => (
                    <button
                      key={gap.id}
                      type="button"
                      onClick={() =>
                        sendToGp(
                          "overwatch-cyber",
                          `For NIST SP 800-171 Rev. 2 practice ${gap.id} (${gap.title}): "${gap.description}", draft (1) a concise SSP implementation statement template, (2) the exact Examine/Interview/Test evidence artifacts an assessor will ask for, and (3) practical NIST SP 800-160 engineering checks.`,
                        )
                      }
                      style={{
                        padding: "0.35rem 0.65rem",
                        borderRadius: "999px",
                        border: "1px solid rgba(255, 207, 63, 0.45)",
                        background: "rgba(58, 44, 12, 0.45)",
                        color: "#ffe9a8",
                        fontSize: "0.77rem",
                        cursor: "pointer",
                      }}
                    >
                      {gap.id} · {gap.title} → Draft with GP
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Search & Domain Filter */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr auto auto", gap: "0.6rem" }}>
            <label style={{ position: "relative", display: "flex", alignItems: "center" }}>
              <Search size={15} style={{ position: "absolute", left: "0.75rem", color: "#7ec8d8" }} aria-hidden="true" />
              <input
                type="search"
                value={cmmcQuery}
                onChange={(e) => setCmmcQuery(e.target.value)}
                placeholder="Search 110 CMMC practices (e.g., 3.5.3, MFA, FIPS, audit, SSP, POA&M)…"
                data-testid="gp-cmmc-search"
                style={{
                  width: "100%",
                  minHeight: "38px",
                  padding: "0.45rem 0.75rem 0.45rem 2.2rem",
                  borderRadius: "10px",
                  border: "1px solid rgba(92, 238, 255, 0.3)",
                  background: "#04151f",
                  color: "#f2feff",
                  fontSize: "0.86rem",
                }}
              />
            </label>
            <select
              aria-label="Filter by CMMC domain"
              value={cmmcDomain}
              onChange={(e) => setCmmcDomain(e.target.value)}
              style={{
                minHeight: "38px",
                padding: "0.4rem 0.65rem",
                borderRadius: "10px",
                border: "1px solid rgba(92, 238, 255, 0.3)",
                background: "#04151f",
                color: "#f2feff",
                fontSize: "0.84rem",
              }}
            >
              <option value="ALL">All 14 Domains</option>
              {(summary?.cmmc.domains ?? []).map((d) => (
                <option key={d.domain} value={d.domain}>
                  {d.domain} — {d.domainFull} ({d.covered}/{d.total})
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by evidence status"
              value={cmmcFilter}
              onChange={(e) => setCmmcFilter(e.target.value as "all" | "needs_evidence" | "evidence_submitted")}
              style={{
                minHeight: "38px",
                padding: "0.4rem 0.65rem",
                borderRadius: "10px",
                border: "1px solid rgba(92, 238, 255, 0.3)",
                background: "#04151f",
                color: "#f2feff",
                fontSize: "0.84rem",
              }}
            >
              <option value="all">All Statuses</option>
              <option value="needs_evidence">Needs Evidence</option>
              <option value="evidence_submitted">Evidence Submitted</option>
            </select>
          </div>

          {/* Controls List */}
          <div style={{ maxHeight: "360px", overflowY: "auto", display: "grid", gap: "0.45rem", paddingRight: "0.2rem" }}>
            {filteredControls.slice(0, 40).map((ctrl) => (
              <div
                key={ctrl.id}
                style={{
                  display: "grid",
                  gap: "0.55rem",
                  padding: "0.65rem 0.85rem",
                  borderRadius: "12px",
                  border: "1px solid rgba(92, 238, 255, 0.18)",
                  background: "rgba(4, 19, 28, 0.82)",
                }}
              >
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "0.6rem" }}>
                  <div style={{ flex: "1 1 320px", minWidth: 0 }}>
                    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0.4rem", marginBottom: "0.18rem" }}>
                      <span style={{ fontFamily: "monospace", fontSize: "0.8rem", fontWeight: 700, color: "#7ef3ff" }}>{ctrl.id}</span>
                      <strong style={{ fontSize: "0.88rem", color: "#ffffff" }}>{ctrl.title}</strong>
                      <span
                        style={{
                          fontSize: "0.68rem",
                          padding: "0.08rem 0.42rem",
                          borderRadius: "999px",
                          border: "1px solid rgba(92, 238, 255, 0.3)",
                          color: "#b8dce6",
                        }}
                      >
                        {ctrl.sprsWeight} pt
                      </span>
                      <span
                        style={{
                          fontSize: "0.7rem",
                          padding: "0.1rem 0.45rem",
                          borderRadius: "999px",
                          border:
                            ctrl.status === "evidence_submitted"
                              ? "1px solid rgba(74, 222, 128, 0.45)"
                              : "1px solid rgba(255, 207, 63, 0.4)",
                          color: ctrl.status === "evidence_submitted" ? "#86efac" : "#ffe494",
                        }}
                      >
                        {ctrl.status === "evidence_submitted" ? "Evidence Submitted" : "Needs Evidence"}
                      </span>
                    </div>
                    <p style={{ margin: 0, fontSize: "0.8rem", color: "#a8cfda" }}>{ctrl.description}</p>
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem" }}>
                    <button
                      type="button"
                      onClick={() =>
                        editingControlId === ctrl.id ? setEditingControlId(null) : openEvidenceEditor(ctrl)
                      }
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "0.3rem",
                        padding: "0.38rem 0.72rem",
                        borderRadius: "999px",
                        border: "1px solid rgba(255, 207, 63, 0.42)",
                        background: "rgba(58, 44, 12, 0.35)",
                        color: "#ffe9a8",
                        fontSize: "0.76rem",
                        fontWeight: 600,
                        cursor: "pointer",
                        whiteSpace: "nowrap",
                      }}
                    >
                      <PenLine size={12} aria-hidden="true" />
                      <span>{ctrl.status === "evidence_submitted" ? "Edit Evidence" : "Record Evidence"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        sendToGp(
                          "overwatch-cyber",
                          `For CMMC practice ${ctrl.id} (${ctrl.title} — ${ctrl.domainFull}): "${ctrl.description}", provide: 1) plain-English assessor expectations (Examine, Interview, Test), 2) concrete evidence artifacts to collect, and 3) a concise SSP narrative draft.`,
                        )
                      }
                      style={{
                        padding: "0.38rem 0.75rem",
                        borderRadius: "999px",
                        border: "1px solid rgba(92, 238, 255, 0.36)",
                        background: "rgba(92, 238, 255, 0.1)",
                        color: "#ccf9ff",
                        fontSize: "0.76rem",
                        fontWeight: 600,
                        cursor: "pointer",
                        whiteSpace: "nowrap",
                      }}
                    >
                      Ask GP →
                    </button>
                  </div>
                </div>

                {editingControlId === ctrl.id && (
                  <form
                    onSubmit={handleSaveEvidence}
                    style={{
                      display: "grid",
                      gap: "0.55rem",
                      padding: "0.7rem 0.8rem",
                      borderRadius: "10px",
                      border: "1px solid rgba(92, 238, 255, 0.28)",
                      background: "rgba(3, 14, 21, 0.9)",
                    }}
                  >
                    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "0.5rem" }}>
                      <strong style={{ fontSize: "0.8rem", color: "#8eeef9" }}>Record Evidence for {ctrl.id}</strong>
                      <select
                        aria-label="Evidence type"
                        value={evidenceType}
                        onChange={(e) => setEvidenceType(e.target.value as typeof evidenceType)}
                        style={{
                          padding: "0.3rem 0.55rem",
                          borderRadius: "8px",
                          border: "1px solid rgba(92, 238, 255, 0.3)",
                          background: "#04151f",
                          color: "#f2feff",
                          fontSize: "0.78rem",
                        }}
                      >
                        <option value="operator_note">Operator Note / SSP Narrative</option>
                        <option value="policy">Policy Document Reference</option>
                        <option value="procedure">Standard Operating Procedure</option>
                        <option value="config_export">Configuration Export Reference</option>
                        <option value="screenshot_ref">Assessor Screenshot Reference</option>
                      </select>
                    </div>
                    <textarea
                      rows={3}
                      value={evidenceContent}
                      onChange={(e) => setEvidenceContent(e.target.value)}
                      placeholder="Describe the verified implementation, system owner, and non-CUI artifact location (e.g., Clerk MFA enforced across all accounts; verified config export hash)..."
                      style={{
                        padding: "0.55rem 0.7rem",
                        borderRadius: "8px",
                        border: "1px solid rgba(92, 238, 255, 0.28)",
                        background: "#03121b",
                        color: "#f2feff",
                        fontSize: "0.82rem",
                        resize: "vertical",
                      }}
                    />
                    <div style={{ display: "flex", gap: "0.5rem" }}>
                      <button
                        type="submit"
                        disabled={evidenceSaving || evidenceContent.trim().length < 4}
                        style={{
                          padding: "0.38rem 0.85rem",
                          borderRadius: "999px",
                          border: "1px solid #aef7ff",
                          background: "linear-gradient(180deg, #8ff6ff 0%, #4de0f5 55%, #1cb6d4 100%)",
                          color: "#031d28",
                          fontSize: "0.78rem",
                          fontWeight: 700,
                          cursor: evidenceSaving || evidenceContent.trim().length < 4 ? "not-allowed" : "pointer",
                        }}
                      >
                        {evidenceSaving ? "Saving…" : "Save Evidence & Receipt"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingControlId(null)}
                        style={{
                          padding: "0.38rem 0.75rem",
                          borderRadius: "999px",
                          border: "1px solid rgba(92, 238, 255, 0.25)",
                          background: "transparent",
                          color: "#b8dce6",
                          fontSize: "0.78rem",
                          cursor: "pointer",
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
              </div>
            ))}
            {filteredControls.length === 0 && (
              <p style={{ margin: "0.5rem 0", fontSize: "0.85rem", color: "#9dc5d1" }}>
                No CMMC practices match your current search/filter.
              </p>
            )}
            {filteredControls.length > 40 && (
              <p style={{ margin: "0.25rem 0 0", fontSize: "0.78rem", color: "#8fb7c4" }}>
                Showing first 40 of {filteredControls.length} matching practices. Narrow your search or select a domain above.
              </p>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: NUCLEUS COMPRESSION & GP_RTOS / PCM TELEMETRY */}
      {activeTab === "compression" && (
        <div data-testid="gp-compression-panel" style={{ display: "grid", gap: "1rem" }}>
          {/* Field Telemetry Snapshot + Connect Pi1 */}
          <div style={{ padding: "0.85rem 1rem", borderRadius: "14px", border: "1px solid rgba(92, 238, 255, 0.24)", background: "rgba(3, 16, 24, 0.78)", display: "grid", gap: "0.65rem" }}>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "0.5rem" }}>
              <div>
                <strong style={{ fontSize: "0.9rem" }}>Nucleus Field Node Telemetry</strong>
                <div style={{ fontSize: "0.78rem", color: "#8eeef9", marginTop: "0.1rem" }}>
                  {summary?.compressionTelemetry.activeNodes
                    ? `${summary.compressionTelemetry.activeNodes} active nodes · ${summary.compressionTelemetry.totalReceipts} receipts · ${summary.compressionTelemetry.verifiedChains} verified chains`
                    : "No remote Edge/Pi field nodes reporting yet — enroll Pi1 below or run the browser NC2 benchmark"}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPi1Enroll((v) => !v)}
                data-testid="gp-pi1-enroll-toggle"
                style={{
                  padding: "0.38rem 0.8rem",
                  borderRadius: "999px",
                  border: "1px solid #8ff6ff",
                  background: showPi1Enroll ? "rgba(92, 238, 255, 0.22)" : "rgba(92, 238, 255, 0.1)",
                  color: "#e6fcff",
                  fontSize: "0.78rem",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                {showPi1Enroll ? "Hide Pi1 Cloud Setup" : "Connect Pi1 to Cloud Telemetry"}
              </button>
            </div>

            {showPi1Enroll && (
              <form
                onSubmit={handleEnrollPi1}
                data-testid="gp-pi1-enroll-form"
                style={{
                  display: "grid",
                  gap: "0.65rem",
                  padding: "0.85rem 0.95rem",
                  borderRadius: "12px",
                  border: "1px solid rgba(92, 238, 255, 0.3)",
                  background: "rgba(3, 13, 20, 0.9)",
                }}
              >
                <div style={{ fontSize: "0.8rem", color: "#cdecf5", lineHeight: 1.5 }}>
                  <strong>Runs alongside Pi1&apos;s existing Mac Hub connection</strong> (never modifies <code>/etc/pi-fleet-agent</code>):
                  <div style={{ marginTop: "0.35rem", fontFamily: "monospace", fontSize: "0.75rem", color: "#8eeef9", background: "#020c12", padding: "0.5rem 0.65rem", borderRadius: "8px", overflowX: "auto" }}>
                    <div>1) node scripts/pi-telemetry/pi1-cloud-nucleus-relay.mjs init</div>
                    <div>2) Paste the printed Public Key below and click Enroll Pi1</div>
                    <div>3) node scripts/pi-telemetry/pi1-cloud-nucleus-relay.mjs send --hub https://gpjacob.com --loop 30</div>
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "0.55rem" }}>
                  <label style={{ display: "grid", gap: "0.2rem", fontSize: "0.76rem", color: "#a5dae6" }}>
                    <span>Node ID</span>
                    <input
                      type="text"
                      value={pi1NodeId}
                      onChange={(e) => setPi1NodeId(e.target.value)}
                      style={{ padding: "0.4rem 0.6rem", borderRadius: "8px", border: "1px solid rgba(92, 238, 255, 0.28)", background: "#04151f", color: "#f2feff", fontSize: "0.82rem" }}
                    />
                  </label>
                  <label style={{ display: "grid", gap: "0.2rem", fontSize: "0.76rem", color: "#a5dae6" }}>
                    <span>Node Label</span>
                    <input
                      type="text"
                      value={pi1NodeLabel}
                      onChange={(e) => setPi1NodeLabel(e.target.value)}
                      style={{ padding: "0.4rem 0.6rem", borderRadius: "8px", border: "1px solid rgba(92, 238, 255, 0.28)", background: "#04151f", color: "#f2feff", fontSize: "0.82rem" }}
                    />
                  </label>
                  <label style={{ display: "grid", gap: "0.2rem", fontSize: "0.76rem", color: "#a5dae6" }}>
                    <span>Credential ID</span>
                    <input
                      type="text"
                      value={pi1CredId}
                      onChange={(e) => setPi1CredId(e.target.value)}
                      style={{ padding: "0.4rem 0.6rem", borderRadius: "8px", border: "1px solid rgba(92, 238, 255, 0.28)", background: "#04151f", color: "#f2feff", fontSize: "0.82rem" }}
                    />
                  </label>
                </div>

                <label style={{ display: "grid", gap: "0.2rem", fontSize: "0.76rem", color: "#a5dae6" }}>
                  <span>Pi1 Ed25519 Public Key PEM</span>
                  <textarea
                    rows={4}
                    value={pi1PubKey}
                    onChange={(e) => setPi1PubKey(e.target.value)}
                    placeholder="-----BEGIN PUBLIC KEY-----&#10;...&#10;-----END PUBLIC KEY-----"
                    style={{ padding: "0.55rem 0.7rem", borderRadius: "8px", border: "1px solid rgba(92, 238, 255, 0.28)", background: "#020c12", color: "#d9fbff", fontFamily: "monospace", fontSize: "0.78rem", resize: "vertical" }}
                  />
                </label>

                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0.6rem" }}>
                  <button
                    type="submit"
                    disabled={!ready || !pi1PubKey.trim() || pi1Enrolling}
                    style={{
                      padding: "0.42rem 0.95rem",
                      borderRadius: "999px",
                      border: "1px solid #aef7ff",
                      background: "linear-gradient(180deg, #8ff6ff 0%, #4de0f5 55%, #1cb6d4 100%)",
                      color: "#031d28",
                      fontSize: "0.8rem",
                      fontWeight: 700,
                      cursor: !ready || !pi1PubKey.trim() || pi1Enrolling ? "not-allowed" : "pointer",
                    }}
                  >
                    {pi1Enrolling ? "Enrolling Pi1…" : "Enroll Pi1 for Cloud Telemetry"}
                  </button>
                  <span style={{ fontSize: "0.74rem", color: "#8fb7c4" }}>Admin sign-in required · Ed25519 signature verified on every frame</span>
                </div>

                {pi1Feedback && (
                  <div
                    role="status"
                    style={{
                      padding: "0.5rem 0.75rem",
                      borderRadius: "8px",
                      border: pi1Feedback.kind === "ok" ? "1px solid rgba(74, 222, 128, 0.45)" : "1px solid rgba(255, 118, 118, 0.5)",
                      background: pi1Feedback.kind === "ok" ? "rgba(12, 48, 28, 0.55)" : "rgba(74, 16, 22, 0.55)",
                      color: pi1Feedback.kind === "ok" ? "#bbf7d0" : "#ffd2d2",
                      fontSize: "0.8rem",
                    }}
                  >
                    {pi1Feedback.text}
                  </div>
                )}
              </form>
            )}

            {summary && summary.compressionTelemetry.recentFieldReceipts.length > 0 && (
              <div style={{ display: "grid", gap: "0.35rem", marginTop: "0.5rem", fontSize: "0.8rem" }}>
                {summary.compressionTelemetry.recentFieldReceipts.map((r) => (
                  <div
                    key={r.receiptId}
                    style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "0.5rem", padding: "0.45rem 0.65rem", borderRadius: "8px", background: "rgba(5, 24, 34, 0.75)" }}
                  >
                    <span style={{ fontFamily: "monospace", color: "#7ef3ff" }}>{r.nodeId}</span>
                    <span>{formatBytes(r.originalBytes)}</span>
                    <span>{r.compressionRatio != null ? `${r.compressionRatio}×` : "—"}</span>
                    <span style={{ color: r.chainValid ? "#86efac" : "#ffe494" }}>
                      {r.chainValid ? "Chain Verified" : "Unverified"}
                    </span>
                    <span style={{ color: "#8fb7c4" }}>{formatShortTime(r.eventTs)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Interactive Browser Nucleus NC2 Benchmark */}
          <form onSubmit={handleBenchmark} style={{ display: "grid", gap: "0.75rem", padding: "0.95rem 1rem", borderRadius: "14px", border: "1px solid rgba(92, 238, 255, 0.28)", background: "rgba(4, 20, 30, 0.84)" }}>
            <div>
              <strong style={{ fontSize: "0.95rem", color: "#ffffff" }}>Live Browser Nucleus NC2 Compression &amp; Round-Trip Verification</strong>
              <p style={{ margin: "0.2rem 0 0", fontSize: "0.8rem", color: "#a8cfda" }}>
                Runs the real Nucleus NC2-LZ77 v2 / NC2F v1 lossless encoder, strict byte-for-byte decoder, SHA-256 checksum verification, and gzip-6 baseline comparison right from your browser.
              </p>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem" }}>
              {BENCHMARK_SAMPLES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setBenchLabel(s.label);
                    setBenchPayload(s.payload);
                  }}
                  style={{
                    padding: "0.35rem 0.7rem",
                    borderRadius: "999px",
                    border: benchLabel === s.label ? "1px solid #8ff6ff" : "1px solid rgba(92, 238, 255, 0.28)",
                    background: benchLabel === s.label ? "rgba(92, 238, 255, 0.18)" : "rgba(5, 22, 32, 0.72)",
                    color: "#e2fbff",
                    fontSize: "0.78rem",
                    cursor: "pointer",
                  }}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <textarea
              rows={5}
              value={benchPayload}
              onChange={(e) => setBenchPayload(e.target.value)}
              placeholder="Paste any non-CUI JSON, telemetry frame, or log payload (up to 64 KiB)…"
              data-testid="gp-compression-payload"
              style={{
                padding: "0.65rem 0.8rem",
                borderRadius: "10px",
                border: "1px solid rgba(92, 238, 255, 0.26)",
                background: "#03121b",
                color: "#d9fbff",
                fontFamily: "monospace",
                fontSize: "0.8rem",
                lineHeight: 1.45,
                resize: "vertical",
              }}
            />

            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0.7rem" }}>
              <button
                type="submit"
                disabled={!ready || !benchPayload.trim() || benchLoading}
                data-testid="gp-compression-run"
                style={{
                  minHeight: "40px",
                  padding: "0.45rem 1.15rem",
                  borderRadius: "999px",
                  border: "1.5px solid #aef7ff",
                  background: "linear-gradient(180deg, #8ff6ff 0%, #4de0f5 55%, #1cb6d4 100%)",
                  color: "#031d28",
                  fontWeight: 700,
                  fontSize: "0.86rem",
                  cursor: !ready || !benchPayload.trim() || benchLoading ? "not-allowed" : "pointer",
                }}
              >
                {benchLoading ? "Encoding & Verifying NC2…" : "Run Nucleus NC2 Benchmark"}
              </button>
              <span style={{ fontSize: "0.78rem", color: "#8fb7c4" }}>
                Payload size: {formatBytes(new TextEncoder().encode(benchPayload).length)} · Non-CUI test samples only
              </span>
            </div>

            {benchError && (
              <div role="alert" style={{ padding: "0.65rem 0.85rem", borderRadius: "10px", border: "1px solid rgba(255, 118, 118, 0.45)", background: "rgba(74, 16, 22, 0.55)", color: "#ffd2d2", fontSize: "0.84rem" }}>
                {benchError}
              </div>
            )}

            {benchResult && (
              <div data-testid="gp-compression-result" style={{ display: "grid", gap: "0.75rem", padding: "0.9rem 1rem", borderRadius: "12px", border: "1px solid rgba(92, 238, 255, 0.35)", background: "rgba(3, 15, 22, 0.92)" }}>
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "0.5rem" }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", color: "#86efac", fontWeight: 700, fontSize: "0.86rem" }}>
                    <CheckCircle2 size={15} aria-hidden="true" />
                    {benchResult.pcmVerdict} ({benchResult.encoder})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      sendToGp(
                        "nucleus-compression",
                        `Interpret this real Nucleus NC2 compression telemetry benchmark for our GP_RTOS + PCM link budget and NIST SP 800-160 resiliency posture.`,
                        JSON.stringify(benchResult, null, 2),
                      )
                    }
                    style={{
                      padding: "0.32rem 0.75rem",
                      borderRadius: "999px",
                      border: "1px solid rgba(92, 238, 255, 0.4)",
                      background: "rgba(92, 238, 255, 0.12)",
                      color: "#ccf9ff",
                      fontSize: "0.76rem",
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    Interpret with GP →
                  </button>
                </div>

                {/* Visual Bar Comparison */}
                <div style={{ display: "grid", gap: "0.45rem", fontSize: "0.8rem" }}>
                  <div>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "0.18rem" }}>
                      <span>Original Payload</span>
                      <strong>{formatBytes(benchResult.originalBytes)} (100%)</strong>
                    </div>
                    <div style={{ height: "8px", borderRadius: "999px", background: "rgba(255,255,255,0.12)" }}>
                      <div style={{ height: "100%", width: "100%", borderRadius: "999px", background: "#64748b" }} />
                    </div>
                  </div>
                  <div>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "0.18rem" }}>
                      <span>Nucleus NC2 Framed Output ({benchResult.strategy})</span>
                      <strong style={{ color: "#7ef3ff" }}>
                        {formatBytes(benchResult.compressedBytes)} ({benchResult.compressionRatio}× · {benchResult.bandwidthSavedPct}% saved)
                      </strong>
                    </div>
                    <div style={{ height: "8px", borderRadius: "999px", background: "rgba(92, 238, 255, 0.12)" }}>
                      <div
                        style={{
                          height: "100%",
                          width: `${Math.min(100, Math.max(4, Math.round((benchResult.compressedBytes / benchResult.originalBytes) * 100)))}%`,
                          borderRadius: "999px",
                          background: "linear-gradient(90deg, #4de0f5, #8ff6ff)",
                        }}
                      />
                    </div>
                  </div>
                  <div>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "0.18rem" }}>
                      <span>Baseline ({benchResult.gzipBaseline.encoder})</span>
                      <span style={{ color: "#b8dce6" }}>
                        {formatBytes(benchResult.gzipBaseline.bytes)} ({benchResult.gzipBaseline.savedPct}% saved)
                      </span>
                    </div>
                    <div style={{ height: "8px", borderRadius: "999px", background: "rgba(255,255,255,0.1)" }}>
                      <div
                        style={{
                          height: "100%",
                          width: `${Math.min(100, Math.max(4, Math.round((benchResult.gzipBaseline.bytes / benchResult.originalBytes) * 100)))}%`,
                          borderRadius: "999px",
                          background: "#94a3b8",
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* Timing & SHA-256 Proof */}
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "0.5rem", fontSize: "0.78rem", color: "#b8dce6" }}>
                  <div>Encode time: <strong style={{ color: "#fff" }}>{benchResult.encodeMs} ms</strong></div>
                  <div>Strict decode + verify: <strong style={{ color: "#fff" }}>{benchResult.verifyMs} ms</strong></div>
                  <div>Framing header: <strong style={{ color: "#fff" }}>{benchResult.framingBytes} B</strong></div>
                  <div>Total round-trip: <strong style={{ color: "#7ef3ff" }}>{benchResult.totalMs} ms</strong></div>
                </div>
                <div style={{ fontFamily: "monospace", fontSize: "0.74rem", color: "#8eeef9", wordBreak: "break-all" }}>
                  Restored SHA-256: {benchResult.restoredSha256}
                </div>
              </div>
            )}
          </form>
        </div>
      )}

      {/* TAB 4: AI GOVERNANCE RECEIPT TRAIL */}
      {activeTab === "receipts" && (
        <div data-testid="gp-receipts-panel" style={{ display: "grid", gap: "0.75rem" }}>
          <div style={{ fontSize: "0.84rem", color: "#b8dce6" }}>
            Every GP cloud consultation and Nucleus compression benchmark is automatically recorded in your operator-scoped governance trail without retaining raw sensitive content.
          </div>
          {summary && summary.governanceReceipts.recent.length > 0 ? (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.8rem" }}>
                <thead>
                  <tr style={{ textAlign: "left", borderBottom: "1px solid rgba(92, 238, 255, 0.24)", color: "#8eeef9" }}>
                    <th style={{ padding: "0.5rem 0.6rem" }}>Time</th>
                    <th style={{ padding: "0.5rem 0.6rem" }}>Model / Engine</th>
                    <th style={{ padding: "0.5rem 0.6rem" }}>Route</th>
                    <th style={{ padding: "0.5rem 0.6rem" }}>Latency</th>
                    <th style={{ padding: "0.5rem 0.6rem" }}>Outcome</th>
                    <th style={{ padding: "0.5rem 0.6rem" }}>Receipt SHA-256</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.governanceReceipts.recent.map((row) => (
                    <tr key={row.id} style={{ borderBottom: "1px solid rgba(92, 238, 255, 0.12)" }}>
                      <td style={{ padding: "0.5rem 0.6rem", color: "#a8cfda", whiteSpace: "nowrap" }}>{formatShortTime(row.createdAt)}</td>
                      <td style={{ padding: "0.5rem 0.6rem", fontWeight: 600, color: "#ffffff" }}>{row.model}</td>
                      <td style={{ padding: "0.5rem 0.6rem", fontFamily: "monospace", color: "#b8dce6" }}>{row.route}</td>
                      <td style={{ padding: "0.5rem 0.6rem", whiteSpace: "nowrap" }}>
                        {row.durationMs} ms{row.tokenCount != null && row.tokenCount > 0 ? ` · ${row.tokenCount} tok` : ""}
                      </td>
                      <td style={{ padding: "0.5rem 0.6rem" }}>
                        <span style={{ color: row.outcome === "failed" ? "#fca5a5" : "#86efac", fontWeight: 600 }}>
                          {row.outcome ?? "recorded"}
                        </span>
                      </td>
                      <td style={{ padding: "0.5rem 0.6rem", fontFamily: "monospace", color: "#7ef3ff" }}>
                        {row.receiptHash ? `${row.receiptHash.slice(0, 16)}…` : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div style={{ padding: "0.9rem 1rem", borderRadius: "12px", border: "1px solid rgba(92, 238, 255, 0.2)", background: "rgba(3, 16, 24, 0.72)", fontSize: "0.84rem", color: "#a8cfda" }}>
              No governance receipts recorded for your account yet. Ask GP a question or run a Nucleus NC2 compression benchmark to generate your first SHA-256 receipt.
            </div>
          )}
        </div>
      )}

      <ReadinessGateSwitch
        id="gp-cloud-agent"
        kind="NOT_READY"
        subject="GP Cloud Agent"
        gates={GP_CLOUD_AGENT_GATES}
      />
    </section>
  );
}

export default GpCloudAgentPanel;
