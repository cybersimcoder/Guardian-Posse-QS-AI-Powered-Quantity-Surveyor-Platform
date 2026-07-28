/**
 * Cross-Platform SDK Console — Option C
 * Guardian Posse governance kernel across FreeRTOS · VxWorks · QNX ·
 * Embedded Linux · Kubernetes · Browser/WASM
 */

import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { getApiBase, apiHeaders } from "@/lib/api";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCopy,
  Code2,
  Cpu,
  Globe,
  Package,
  RefreshCw,
  Server,
  Shield,
  Terminal,
  Zap,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";

// ── Types ─────────────────────────────────────────────────────────────────────

interface Platform {
  id:           string;
  name:         string;
  category:     string;
  status:       string;
  maturity:     string;
  install_type: string;
  language:     string;
  footprint_kb: number | null;
  notes:        string;
  cmmc_domains: string[];
  receipt_chain: string;
}

interface SdkManifest {
  sdk_version:      string;
  product:          string;
  vendor:           string;
  receipt_standard: string;
  siem_bridge:      string;
  cmmc_level:       string;
  platforms:        Platform[];
  summary: { total: number; production: number; beta: number; partial: number };
}

interface K8sAdmitResult {
  apiVersion: string;
  kind: string;
  response: {
    uid: string;
    allowed: boolean;
    status: { code: number; message: string };
    auditAnnotations: Record<string, string>;
  };
  _gp_receipt: {
    receiptId: string;
    mac: string;
    issuedAt: string;
    workloadName: string;
    validation: {
      allowed: boolean;
      missing: string[];
      warnings: string[];
      cmmcDomains: string[];
    };
    note: string;
  };
}

interface ReceiptVerifyResult {
  valid:       boolean;
  chain_depth: number;
  summary:     string;
  results:     Array<{ index: number; receiptId: string; chain_ok: boolean; issues: string[] }>;
  note:        string;
}

// ── Constants ─────────────────────────────────────────────────────────────────

const CATEGORY_ICONS: Record<string, React.ElementType> = {
  RTOS:            Cpu,
  Linux:           Terminal,
  "Cloud/Container": Server,
  Edge:            Globe,
};

const MATURITY_COLORS: Record<string, string> = {
  production: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
  beta:       "border-sky-500/40   bg-sky-500/10   text-sky-300",
  partial:    "border-amber-500/40 bg-amber-500/10 text-amber-300",
};

const INSTALL_COLOR: Record<string, string> = {
  static_lib:  "border-violet-500/30 bg-violet-500/10 text-violet-300",
  npm_package: "border-blue-500/30  bg-blue-500/10  text-blue-300",
  helm_chart:  "border-cyan-500/30  bg-cyan-500/10  text-cyan-300",
};

// ── Sample K8s pod spec ───────────────────────────────────────────────────────

const SAMPLE_K8S_COMPLIANT = JSON.stringify({
  apiVersion: "admission.k8s.io/v1",
  kind: "AdmissionReview",
  request: {
    uid: "a1b2c3d4-0000-1111-2222-333344445555",
    kind: { group: "", version: "v1", kind: "Pod" },
    name: "llm-inference-worker",
    namespace: "ai-workloads",
    object: {
      metadata: {
        name: "llm-inference-worker",
        labels: {
          "guardian-posse.io/receipt-family": "PCM-CRTA",
          "guardian-posse.io/cmmc-domains":   "CM,AU,CA",
          "guardian-posse.io/workload-class": "ai-inference",
        },
        annotations: {
          "guardian-posse.io/model-id": "llama3-8b-q4",
          "guardian-posse.io/owner":    "mlops@example.com",
        },
      },
      spec: {
        containers: [
          { name: "inference", image: "registry.example.com/llm-server:v2.1.0" },
        ],
      },
    },
  },
}, null, 2);

const SAMPLE_K8S_DENIED = JSON.stringify({
  apiVersion: "admission.k8s.io/v1",
  kind: "AdmissionReview",
  request: {
    uid: "deadbeef-cafe-babe-face-000000000000",
    kind: { group: "", version: "v1", kind: "Pod" },
    name: "unlabeled-ai-pod",
    namespace: "default",
    object: {
      metadata: {
        name: "unlabeled-ai-pod",
        labels: { app: "my-model-server" },
      },
      spec: {
        containers: [
          { name: "model", image: "docker.io/myorg/model:latest" },
        ],
      },
    },
  },
}, null, 2);

const SAMPLE_RECEIPT_CHAIN = JSON.stringify([
  {
    receiptId: "CHAIN-ROOT-CR",
    mac:       "a1b2c3d4e5f6789012345678901234567890abcdef1234567890abcdef12345678",
    issuedAt:  "2026-07-18T10:00:00.000Z",
    payload:   { event: "session_init", sessionId: "sess_abc123" },
  },
  {
    receiptId: "DOC-COMP-CR",
    mac:       "b2c3d4e5f6789012345678901234567890abcdef1234567890abcdef123456789",
    issuedAt:  "2026-07-18T10:00:01.500Z",
    prevMac:   "a1b2c3d4e5f6789012345678901234567890abcdef1234567890abcdef12345678",
    payload:   { event: "doc_processed", docId: "DOC-001" },
  },
  {
    receiptId: "COMPLIANCE-CR",
    mac:       "c3d4e5f6789012345678901234567890abcdef1234567890abcdef1234567890ab",
    issuedAt:  "2026-07-18T10:00:02.100Z",
    prevMac:   "b2c3d4e5f6789012345678901234567890abcdef1234567890abcdef123456789",
    payload:   { event: "compliance_verified", domains: ["AU", "CM"] },
  },
], null, 2);

// ── Helpers ───────────────────────────────────────────────────────────────────

function copy(text: string, label: string, toast: ReturnType<typeof useToast>["toast"]) {
  navigator.clipboard.writeText(text).then(() =>
    toast({ title: `Copied ${label}` })
  );
}

// ── Platform card ─────────────────────────────────────────────────────────────

function PlatformCard({ p }: { p: Platform }) {
  const Icon = CATEGORY_ICONS[p.category] ?? Cpu;
  return (
    <Card className="border-white/8 bg-card/50 hover:border-white/15 transition-colors">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="rounded-lg border border-white/10 bg-white/5 p-2 shrink-0">
              <Icon className="h-4 w-4 text-muted-foreground" />
            </div>
            <div>
              <CardTitle className="text-sm font-semibold">{p.name}</CardTitle>
              <p className="text-[10px] text-zinc-500">{p.category}</p>
            </div>
          </div>
          <Badge variant="outline" className={`text-[9px] shrink-0 ${MATURITY_COLORS[p.maturity]}`}>
            {p.maturity.toUpperCase()}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-2.5">
        <p className="text-xs text-muted-foreground">{p.notes}</p>

        <div className="flex flex-wrap gap-1.5">
          <Badge variant="outline" className={`text-[9px] ${INSTALL_COLOR[p.install_type] ?? "border-white/10"}`}>
            {p.install_type.replace(/_/g, " ")}
          </Badge>
          <Badge variant="outline" className="text-[9px] border-white/10 text-zinc-400">
            <Code2 className="h-2.5 w-2.5 mr-1" />{p.language}
          </Badge>
          {p.footprint_kb && (
            <Badge variant="outline" className="text-[9px] border-white/10 text-zinc-400">
              ~{p.footprint_kb} KB
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap gap-1">
          {p.cmmc_domains.map(d => (
            <span key={d} className="text-[9px] font-mono font-bold text-sky-400/80 bg-sky-500/5 border border-sky-500/20 rounded px-1.5 py-0.5">
              {d}
            </span>
          ))}
        </div>

        <p className="text-[9px] text-zinc-600 font-mono">{p.receipt_chain}</p>
      </CardContent>
    </Card>
  );
}

// ── Install guide tab ─────────────────────────────────────────────────────────

interface InstallGuide {
  platform: string;
  meta: Platform;
  guide: {
    method: string;
    steps: string[];
    code_snippet: string;
    language: string;
  };
}

function InstallPanel({ manifest }: { manifest: SdkManifest }) {
  const [selectedId, setSelectedId] = useState("kubernetes");
  const { toast } = useToast();

  const guideQ = useQuery<InstallGuide>({
    queryKey: ["sdk-install", selectedId],
    queryFn: async () => {
      const r = await fetch(`${getApiBase()}/api/gp-sdk/install/${selectedId}`, { headers: apiHeaders() });
      if (!r.ok) throw new Error("guide_unavailable");
      return r.json();
    },
    staleTime: Infinity,
  });

  return (
    <div className="space-y-4">
      {/* Platform picker */}
      <div className="flex flex-wrap gap-2">
        {manifest.platforms.map(p => (
          <button
            key={p.id}
            onClick={() => setSelectedId(p.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
              selectedId === p.id
                ? "border-primary/50 bg-primary/10 text-primary"
                : "border-white/10 bg-white/5 text-muted-foreground hover:border-white/20"
            }`}
          >
            {p.name}
          </button>
        ))}
      </div>

      {guideQ.isLoading && (
        <div className="flex items-center gap-2 text-muted-foreground text-sm py-8">
          <RefreshCw className="h-4 w-4 animate-spin" /> Loading guide…
        </div>
      )}

      {guideQ.data && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <Badge variant="outline" className={`text-[9px] ${INSTALL_COLOR[guideQ.data.guide.method] ?? ""}`}>
              {guideQ.data.guide.method.replace(/_/g, " ")}
            </Badge>
            <Badge variant="outline" className={`text-[9px] ${MATURITY_COLORS[guideQ.data.meta.maturity]}`}>
              {guideQ.data.meta.maturity}
            </Badge>
          </div>

          {/* Steps */}
          <div className="rounded-xl border border-white/8 bg-card/50 p-4 space-y-2">
            <p className="text-[10px] font-bold tracking-widest text-muted-foreground uppercase mb-3">Setup Steps</p>
            {guideQ.data.guide.steps.map((step, i) => (
              <div key={i} className="flex items-start gap-2 text-xs text-muted-foreground">
                <span className="shrink-0 font-bold text-primary/60 w-5 tabular-nums">{i + 1}.</span>
                <span>{step}</span>
              </div>
            ))}
          </div>

          {/* Code snippet */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[10px] font-bold tracking-widest text-muted-foreground uppercase">
                Code Snippet — {guideQ.data.guide.language}
              </span>
              <button
                onClick={() => copy(guideQ.data!.guide.code_snippet, "code snippet", toast)}
                className="flex items-center gap-1 text-[10px] text-primary hover:text-primary/80"
              >
                <ClipboardCopy className="h-3 w-3" /> Copy
              </button>
            </div>
            <pre className="text-[10px] font-mono text-emerald-300/80 bg-emerald-500/5 border border-emerald-500/10 rounded-xl p-4 overflow-x-auto whitespace-pre-wrap">
              {guideQ.data.guide.code_snippet}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}

// ── K8s admission webhook tab ─────────────────────────────────────────────────

function K8sWebhookPanel() {
  const { toast } = useToast();
  const [input, setInput] = useState(SAMPLE_K8S_COMPLIANT);
  const [result, setResult] = useState<K8sAdmitResult | null>(null);
  const [inputError, setInputError] = useState<string | null>(null);

  const admitMutation = useMutation({
    mutationFn: async () => {
      let parsed: unknown;
      try {
        parsed = JSON.parse(input);
        setInputError(null);
      } catch {
        throw new Error("Invalid JSON — check your AdmissionReview format");
      }
      const r = await fetch(`${getApiBase()}/api/gp-sdk/k8s/admit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(parsed),
      });
      if (!r.ok) {
        const err = await r.json().catch(() => ({}));
        throw new Error(err.detail ?? err.error ?? "Admission request failed");
      }
      return r.json() as Promise<K8sAdmitResult>;
    },
    onSuccess: (data) => {
      setResult(data);
    },
    onError: (err: Error) => {
      setInputError(err.message);
      toast({ title: "Admission error", description: err.message, variant: "destructive" });
    },
  });

  const allowed = result?.response.allowed;

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">
        Paste a Kubernetes <code className="font-mono text-primary/80">AdmissionReview</code> JSON below.
        The webhook validates governance labels and returns an <code className="font-mono text-primary/80">AdmissionResponse</code> with a PCM receipt.
      </p>

      {/* Quick-load buttons */}
      <div className="flex gap-2">
        <button
          onClick={() => { setInput(SAMPLE_K8S_COMPLIANT); setResult(null); }}
          className="text-[10px] font-medium px-3 py-1.5 rounded border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/15"
        >
          Load Compliant Pod
        </button>
        <button
          onClick={() => { setInput(SAMPLE_K8S_DENIED); setResult(null); }}
          className="text-[10px] font-medium px-3 py-1.5 rounded border border-red-500/30 bg-red-500/10 text-red-300 hover:bg-red-500/15"
        >
          Load Non-Compliant Pod
        </button>
      </div>

      {/* Input */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[10px] font-bold tracking-widest text-muted-foreground uppercase">AdmissionReview JSON</span>
          <button
            onClick={() => copy(input, "AdmissionReview", toast)}
            className="flex items-center gap-1 text-[10px] text-primary hover:text-primary/80"
          >
            <ClipboardCopy className="h-3 w-3" /> Copy
          </button>
        </div>
        <textarea
          value={input}
          onChange={e => { setInput(e.target.value); setResult(null); setInputError(null); }}
          rows={16}
          spellCheck={false}
          className={`w-full font-mono text-[10px] bg-background rounded-xl border p-3 text-foreground resize-y ${
            inputError ? "border-red-500/50" : "border-white/10"
          }`}
        />
        {inputError && (
          <p className="text-[10px] text-red-400 mt-1 flex items-center gap-1">
            <AlertTriangle className="h-3 w-3" /> {inputError}
          </p>
        )}
      </div>

      <Button
        onClick={() => admitMutation.mutate()}
        disabled={admitMutation.isPending}
        className="w-full sm:w-auto"
      >
        {admitMutation.isPending
          ? <><RefreshCw className="h-4 w-4 animate-spin mr-2" />Validating…</>
          : <><Shield className="h-4 w-4 mr-2" />Submit to Admission Webhook</>
        }
      </Button>

      {/* Result */}
      {result && (
        <div className={`rounded-xl border p-4 space-y-3 ${
          allowed
            ? "border-emerald-500/30 bg-emerald-500/5"
            : "border-red-500/30 bg-red-500/5"
        }`}>
          <div className="flex items-center gap-2">
            {allowed
              ? <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
              : <AlertTriangle className="h-5 w-5 text-red-400 shrink-0" />
            }
            <span className={`text-sm font-semibold ${allowed ? "text-emerald-300" : "text-red-300"}`}>
              {allowed ? "ALLOWED — Governance Receipt Issued" : "DENIED — Missing Governance Labels"}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">{result.response.status.message}</p>

          {/* Validation details */}
          {result._gp_receipt.validation.missing.length > 0 && (
            <div className="space-y-1">
              <p className="text-[10px] font-bold text-red-400 uppercase tracking-widest">Missing Labels</p>
              {result._gp_receipt.validation.missing.map((m, i) => (
                <p key={i} className="text-xs text-red-300 font-mono pl-2">• {m}</p>
              ))}
            </div>
          )}
          {result._gp_receipt.validation.warnings.length > 0 && (
            <div className="space-y-1">
              <p className="text-[10px] font-bold text-amber-400 uppercase tracking-widest">Recommended Labels</p>
              {result._gp_receipt.validation.warnings.map((w, i) => (
                <p key={i} className="text-xs text-amber-300 font-mono pl-2">• {w} (missing)</p>
              ))}
            </div>
          )}
          {result._gp_receipt.validation.cmmcDomains.length > 0 && (
            <div className="flex gap-1.5 flex-wrap">
              <span className="text-[10px] text-muted-foreground">CMMC domains:</span>
              {result._gp_receipt.validation.cmmcDomains.map(d => (
                <span key={d} className="text-[9px] font-bold text-sky-300 bg-sky-500/10 border border-sky-500/20 rounded px-1.5 py-0.5">{d}</span>
              ))}
            </div>
          )}

          {/* Receipt */}
          {allowed && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Governance Receipt</p>
                <button
                  onClick={() => copy(JSON.stringify(result._gp_receipt, null, 2), "receipt", toast)}
                  className="flex items-center gap-1 text-[10px] text-primary"
                >
                  <ClipboardCopy className="h-3 w-3" /> Copy
                </button>
              </div>
              <pre className="text-[9px] font-mono text-sky-300/70 bg-sky-500/5 border border-sky-500/10 rounded p-2 overflow-x-auto max-h-40 overflow-y-auto">
                {JSON.stringify(result._gp_receipt, null, 2)}
              </pre>
            </div>
          )}

          {/* Full response */}
          <details>
            <summary className="text-[10px] cursor-pointer text-zinc-500 hover:text-zinc-400">Show full AdmissionReview response</summary>
            <pre className="mt-1.5 text-[9px] font-mono text-zinc-400/60 bg-white/2 rounded p-2 overflow-x-auto max-h-40 overflow-y-auto">
              {JSON.stringify({ apiVersion: result.apiVersion, kind: result.kind, response: result.response }, null, 2)}
            </pre>
          </details>
        </div>
      )}
    </div>
  );
}

// ── Receipt verifier tab ──────────────────────────────────────────────────────

function ReceiptVerifierPanel() {
  const { toast } = useToast();
  const [input, setInput] = useState(SAMPLE_RECEIPT_CHAIN);
  const [result, setResult] = useState<ReceiptVerifyResult | null>(null);
  const [inputError, setInputError] = useState<string | null>(null);

  const verifyMutation = useMutation({
    mutationFn: async () => {
      let parsed: unknown;
      try { parsed = JSON.parse(input); setInputError(null); }
      catch { throw new Error("Invalid JSON — must be a receipt object or array of receipts"); }
      const r = await fetch(`${getApiBase()}/api/gp-sdk/receipt/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(parsed),
      });
      if (!r.ok) {
        const err = await r.json().catch(() => ({}));
        throw new Error(err.error ?? "Verification failed");
      }
      return r.json() as Promise<ReceiptVerifyResult>;
    },
    onSuccess: setResult,
    onError: (err: Error) => {
      setInputError(err.message);
      toast({ title: "Verify error", description: err.message, variant: "destructive" });
    },
  });

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">
        Paste a PCM receipt (JSON object) or a chain of receipts (JSON array) to verify structural
        integrity and chain linkage. For full HMAC re-derivation, use{" "}
        <code className="font-mono text-primary/80">@guardian-posse/sdk-browser</code>.
      </p>

      <button
        onClick={() => { setInput(SAMPLE_RECEIPT_CHAIN); setResult(null); }}
        className="text-[10px] font-medium px-3 py-1.5 rounded border border-sky-500/30 bg-sky-500/10 text-sky-300 hover:bg-sky-500/15"
      >
        Load Sample 3-Receipt Chain
      </button>

      <div>
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[10px] font-bold tracking-widest text-muted-foreground uppercase">Receipt JSON</span>
          <button
            onClick={() => copy(input, "receipt JSON", toast)}
            className="flex items-center gap-1 text-[10px] text-primary hover:text-primary/80"
          >
            <ClipboardCopy className="h-3 w-3" /> Copy
          </button>
        </div>
        <textarea
          value={input}
          onChange={e => { setInput(e.target.value); setResult(null); setInputError(null); }}
          rows={14}
          spellCheck={false}
          className={`w-full font-mono text-[10px] bg-background rounded-xl border p-3 text-foreground resize-y ${
            inputError ? "border-red-500/50" : "border-white/10"
          }`}
        />
        {inputError && (
          <p className="text-[10px] text-red-400 mt-1 flex items-center gap-1">
            <AlertTriangle className="h-3 w-3" /> {inputError}
          </p>
        )}
      </div>

      <Button
        onClick={() => verifyMutation.mutate()}
        disabled={verifyMutation.isPending}
        className="w-full sm:w-auto"
      >
        {verifyMutation.isPending
          ? <><RefreshCw className="h-4 w-4 animate-spin mr-2" />Verifying…</>
          : <><CheckCircle2 className="h-4 w-4 mr-2" />Verify Chain</>
        }
      </Button>

      {result && (
        <div className={`rounded-xl border p-4 space-y-3 ${
          result.valid
            ? "border-emerald-500/30 bg-emerald-500/5"
            : "border-red-500/30 bg-red-500/5"
        }`}>
          <div className="flex items-center gap-2">
            {result.valid
              ? <CheckCircle2 className="h-5 w-5 text-emerald-400" />
              : <AlertTriangle className="h-5 w-5 text-red-400" />
            }
            <span className={`text-sm font-semibold ${result.valid ? "text-emerald-300" : "text-red-300"}`}>
              {result.valid ? "Chain Intact" : "Chain Integrity Failure"}
            </span>
            <Badge variant="outline" className="text-[9px] border-white/10 text-zinc-400 ml-auto">
              depth: {result.chain_depth}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">{result.summary}</p>

          <div className="space-y-1.5">
            {result.results.map(r => (
              <div key={r.index} className={`flex items-start gap-2 text-xs rounded p-2 ${
                r.chain_ok ? "bg-emerald-500/5" : "bg-red-500/5"
              }`}>
                {r.chain_ok
                  ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 mt-0.5 shrink-0" />
                  : <AlertTriangle className="h-3.5 w-3.5 text-red-400 mt-0.5 shrink-0" />
                }
                <div>
                  <span className="font-mono text-foreground/70">{r.receiptId}</span>
                  {r.issues.length > 0 && (
                    <ul className="mt-1 space-y-0.5">
                      {r.issues.map((iss, i) => (
                        <li key={i} className="text-red-300 pl-1">• {iss}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            ))}
          </div>

          <p className="text-[10px] text-zinc-500">{result.note}</p>
        </div>
      )}
    </div>
  );
}

// ── Tabs ──────────────────────────────────────────────────────────────────────

type Tab = "overview" | "k8s" | "verify" | "install";

const TABS: { id: Tab; label: string; icon: React.ElementType }[] = [
  { id: "overview", label: "Platform Matrix",     icon: Activity },
  { id: "k8s",     label: "K8s Webhook",          icon: Server },
  { id: "verify",  label: "Receipt Verifier",     icon: Shield },
  { id: "install", label: "Install Guide",        icon: Package },
];

// ── Main page ─────────────────────────────────────────────────────────────────

export default function SdkConsole() {
  const [tab, setTab] = useState<Tab>("overview");
  const { toast } = useToast();

  const manifestQ = useQuery<SdkManifest>({
    queryKey: ["gp-sdk-manifest"],
    queryFn: async () => {
      const r = await fetch(`${getApiBase()}/api/gp-sdk/manifest`, { headers: apiHeaders() });
      if (!r.ok) throw new Error("manifest_unavailable");
      return r.json();
    },
    staleTime: Infinity,
  });

  const manifest = manifestQ.data;

  return (
    <div className="min-h-screen bg-background text-foreground">

      {/* ── Hero ──────────────────────────────────────────────────────────── */}
      <div className="relative overflow-hidden border-b border-white/8 bg-gradient-to-br from-sky-500/10 to-transparent px-6 py-8">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="rounded-xl border border-sky-500/20 bg-sky-500/10 p-3">
                <Zap className="h-6 w-6 text-sky-400" />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight">Cross-Platform SDK</h1>
                <p className="text-sm text-muted-foreground">
                  One governance kernel — FreeRTOS · VxWorks · QNX · Linux · Kubernetes · WASM
                </p>
              </div>
            </div>
            {manifest && (
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline" className="border-emerald-500/30 bg-emerald-500/10 text-emerald-300 text-[10px]">
                  <CheckCircle2 className="h-3 w-3 mr-1" />
                  {manifest.summary.production} production
                </Badge>
                <Badge variant="outline" className="border-sky-500/30 bg-sky-500/10 text-sky-300 text-[10px]">
                  {manifest.summary.beta} beta
                </Badge>
                <Badge variant="outline" className="border-white/10 text-zinc-400 text-[10px]">
                  v{manifest.sdk_version}
                </Badge>
              </div>
            )}
          </div>

          {/* Architecture strip */}
          <div className="mt-6 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {[
              "PCM-CRTA Receipt",
              "→",
              "Platform Kernel",
              "→",
              "HMAC-SHA256 Tag",
              "→",
              "Audit Log Chain",
              "→",
              "SIEM Bridge",
            ].map((s, i) => (
              <span key={i} className={s === "→" ? "text-sky-500/60" : "rounded border border-white/8 bg-white/5 px-2 py-0.5 font-mono"}>
                {s}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* ── Tab bar ───────────────────────────────────────────────────────── */}
      <div className="border-b border-white/8 px-6">
        <div className="max-w-7xl mx-auto flex gap-1 overflow-x-auto">
          {TABS.map(t => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex items-center gap-1.5 px-4 py-3 text-xs font-semibold whitespace-nowrap border-b-2 transition-colors ${
                tab === t.id
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <t.icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── Body ──────────────────────────────────────────────────────────── */}
      <div className="max-w-7xl mx-auto px-6 py-8">

        {/* Overview tab */}
        {tab === "overview" && (
          <div className="space-y-8">
            {manifestQ.isLoading && (
              <div className="flex items-center gap-2 text-muted-foreground py-16">
                <RefreshCw className="h-4 w-4 animate-spin" /> Loading platform manifest…
              </div>
            )}

            {manifest && (
              <>
                {/* Summary row */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  {[
                    { label: "Platforms",   value: manifest.summary.total,      color: "text-foreground" },
                    { label: "Production",  value: manifest.summary.production,  color: "text-emerald-400" },
                    { label: "Beta",        value: manifest.summary.beta,        color: "text-sky-400" },
                    { label: "Partial",     value: manifest.summary.partial,     color: "text-amber-400" },
                  ].map(s => (
                    <div key={s.label} className="rounded-xl border border-white/8 bg-card/50 p-4 text-center">
                      <p className={`text-3xl font-bold tabular-nums ${s.color}`}>{s.value}</p>
                      <p className="text-[10px] text-muted-foreground mt-1 uppercase tracking-widest">{s.label}</p>
                    </div>
                  ))}
                </div>

                {/* Platform cards */}
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {manifest.platforms.map(p => <PlatformCard key={p.id} p={p} />)}
                </div>

                {/* Standards callout */}
                <div className="rounded-xl border border-white/8 bg-card/50 p-5 space-y-2">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-widest">Receipt Standard</p>
                  <div className="flex flex-wrap gap-3">
                    {[
                      { label: "Receipt family",     value: manifest.receipt_standard },
                      { label: "CMMC coverage",      value: manifest.cmmc_level },
                      { label: "SIEM integration",   value: "Datadog · Sumo Logic · Elastic · Webhook" },
                    ].map(r => (
                      <div key={r.label} className="flex items-center gap-2 text-xs">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                        <span className="text-muted-foreground">{r.label}:</span>
                        <span className="font-mono text-foreground/80 text-[10px]">{r.value}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* K8s webhook tab */}
        {tab === "k8s" && (
          <div className="max-w-3xl space-y-4">
            <div className="rounded-xl border border-sky-500/20 bg-sky-500/5 p-4">
              <p className="text-xs font-semibold text-sky-300 mb-1">How it works</p>
              <p className="text-xs text-muted-foreground">
                The Guardian Posse Kubernetes webhook registers as a <code className="font-mono text-sky-300/80">ValidatingAdmissionWebhook</code>.
                Every pod create/update event is sent here before it reaches the scheduler.
                Missing governance labels → immediate deny. Compliant pods receive a PCM-CRTA receipt in
                their <code className="font-mono text-sky-300/80">auditAnnotations</code>.
              </p>
            </div>
            <K8sWebhookPanel />
          </div>
        )}

        {/* Receipt verifier tab */}
        {tab === "verify" && (
          <div className="max-w-3xl space-y-4">
            <div className="rounded-xl border border-violet-500/20 bg-violet-500/5 p-4">
              <p className="text-xs font-semibold text-violet-300 mb-1">Two-tier verification</p>
              <p className="text-xs text-muted-foreground">
                <strong>Server-side (this panel):</strong> structural check — required fields, chain linkage, timestamp monotonicity.
                {" "}<strong>Browser-side:</strong> full HMAC re-derivation via{" "}
                <code className="font-mono text-violet-300/80">@guardian-posse/sdk-browser</code> — WebCrypto, no server round-trip, offline-capable.
              </p>
            </div>
            <ReceiptVerifierPanel />
          </div>
        )}

        {/* Install guide tab */}
        {tab === "install" && manifest && (
          <div className="max-w-3xl">
            <InstallPanel manifest={manifest} />
          </div>
        )}
        {tab === "install" && manifestQ.isLoading && (
          <div className="flex items-center gap-2 text-muted-foreground text-sm py-16">
            <RefreshCw className="h-4 w-4 animate-spin" /> Loading…
          </div>
        )}
      </div>
    </div>
  );
}
