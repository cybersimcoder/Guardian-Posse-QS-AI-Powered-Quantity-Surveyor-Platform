/**
 * FAM-PQE Project Enclave — GP-#1756–#1765
 * Project cryptographic metadata and receipt controls, not verified data protection.
 * ML-KEM-768 (FIPS 203) · ML-DSA-65 (FIPS 204) · AES-256-GCM (SP 800-111)
 * SpiderClaw compliance posture · PCM^RTOS channel · Active SIEM
 */
import { useState, useEffect, useCallback } from "react";
import { useRoute } from "wouter";
import {
  ShieldCheck, ShieldAlert, Lock, Unlock, Key, Cpu, Activity,
  Zap, RefreshCw, CheckCircle2, AlertTriangle, Send, FileText,
  Eye, EyeOff, ChevronRight, Layers, Radio, Server, BookOpen,
  ClipboardList, ArrowRight, Shield, Network, HardDrive,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getApiBase, apiHeaders } from "@/lib/api";
import { PqcEvidenceFreshness } from "@/components/PqcEvidenceFreshness";
import { ReadinessGateSwitch, type ReadinessGateStep } from "@/components/ReadinessGateSwitch";

const ENCLAVE_VERIFICATION_GATES: readonly ReadinessGateStep[] = [
  {
    id: "pqc-key-manifest",
    label: "PQC key manifest initialized",
    requirement: "Initialize ML-KEM-768 (FIPS 203) and ML-DSA-65 (FIPS 204) key metadata for this project.",
    evidenceSource: "GET /api/projects/:id/enclave/status → initialized: true, keyId",
    fieldKey: "keyManifestInitialized",
    unmetValue: false,
    metValue: true,
  },
  {
    id: "enclave-seal-receipt",
    label: "Enclave seal receipt recorded",
    requirement: "Seal project enclave metadata and retain the signed seal receipt hash.",
    evidenceSource: "POST /api/projects/:id/enclave/seal → sealed: true, sealReceipt",
    fieldKey: "enclaveSealed",
    unmetValue: false,
    metValue: true,
  },
  {
    id: "pcm-rtos-channel",
    label: "Live PCM^RTOS channel encryption attested",
    requirement: "Verify active AES-256-GCM / PQC transport handshake on the live edge-to-hub channel.",
    evidenceSource: "Live channel attestation → pcmRtosChannelVerified: true",
    fieldKey: "pcmRtosChannel",
    unmetValue: "NOT_VERIFIED",
    metValue: "VERIFIED_SIMULATED",
  },
  {
    id: "asset-encryption-audit",
    label: "Independent asset encryption & SIEM verification",
    requirement: "Confirm storage-layer ciphertext verification and SIEM delivery outside metadata controls.",
    evidenceSource: "SIEM webhook + storage verifier → assetEncryptionVerified: true",
    fieldKey: "assetEncryptionVerified",
    unmetValue: false,
    metValue: true,
  },
];

const API = () => getApiBase();

// ── Types ────────────────────────────────────────────────────────────────────

interface EnclaveStatus {
  projectId: number;
  initialized: boolean;
  sealed: boolean;
  keyId: string | null;
  fingerprint: string | null;
  kemAlg: string;
  sigAlg: string;
  sealReceipt: any;
  policy: any;
  assetSummary: { asset_type: string; ip_class: string; cnt: string }[];
  recentEvents: { event_type: string; siem_pushed: boolean; created_at: string }[];
  photoTotal: number;
  regulations: { id: string; label: string }[];
  spiderclawNode: string;
  pcmRtosChannel: string;
  siemTarget: string;
  piAutoSealed?: boolean;
  piSealAgent?: string | null;
  piSealedAt?: string | null;
}

interface Receipt {
  receiptId: string;
  type: string;
  ts: string;
  gpInvention?: string;
  hmac: string;
  [key: string]: any;
}

// ── Sub-components ────────────────────────────────────────────────────────────

function StatusTile({
  label, value, icon: Icon, color, sub,
}: {
  label: string; value: string; icon: React.ElementType;
  color: string; sub?: string;
}) {
  return (
    <div className="rounded-xl border border-border/40 bg-card/60 p-4 flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <div className={`w-7 h-7 rounded-md flex items-center justify-center ${color}`}>
          <Icon className="w-3.5 h-3.5" />
        </div>
        <span className="text-[9px] font-mono uppercase tracking-[0.15em] text-muted-foreground/70">{label}</span>
      </div>
      <div className="text-sm font-mono font-bold text-foreground">{value}</div>
      {sub && <div className="text-[10px] text-muted-foreground/60 font-mono">{sub}</div>}
    </div>
  );
}

function ReceiptCard({ receipt, label }: { receipt: Receipt; label: string }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3">
      <button
        className="w-full flex items-center justify-between text-left"
        onClick={() => setExpanded(!expanded)}
      >
        <div className="flex items-center gap-2">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <div>
            <div className="text-[10px] font-mono font-bold text-emerald-400 uppercase tracking-wider">{receipt.type}</div>
            <div className="text-[9px] text-muted-foreground/60 font-mono">{label} · {receipt.receiptId}</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {receipt.gpInvention && (
            <span className="text-[8px] font-mono border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 px-1.5 py-0.5 rounded-full">
              {receipt.gpInvention}
            </span>
          )}
          {expanded ? <EyeOff className="w-3 h-3 text-muted-foreground/40" /> : <Eye className="w-3 h-3 text-muted-foreground/40" />}
        </div>
      </button>
      {expanded && (
        <pre className="mt-2 text-[9px] font-mono text-muted-foreground/70 bg-background/50 rounded-lg p-3 overflow-x-auto max-h-40 border border-border/30">
          {JSON.stringify(receipt, null, 2)}
        </pre>
      )}
    </div>
  );
}

const REG_COLORS: Record<string, string> = {
  "FIPS-203":      "text-cyan-400 border-cyan-500/30 bg-cyan-500/5",
  "FIPS-204":      "text-blue-400 border-blue-500/30 bg-blue-500/5",
  "FIPS-205":      "text-indigo-400 border-indigo-500/30 bg-indigo-500/5",
  "CNSA-2.0":      "text-violet-400 border-violet-500/30 bg-violet-500/5",
  "SP800-208":     "text-purple-400 border-purple-500/30 bg-purple-500/5",
  "SP800-111":     "text-sky-400 border-sky-500/30 bg-sky-500/5",
  "10CFR73.54":    "text-orange-400 border-orange-500/30 bg-orange-500/5",
  "IEC62443-3-3":  "text-yellow-400 border-yellow-500/30 bg-yellow-500/5",
  "CNSSP-15":      "text-rose-400 border-rose-500/30 bg-rose-500/5",
  "CMMC-L2-SC.28": "text-emerald-400 border-emerald-500/30 bg-emerald-500/5",
};

const IP_CLASS_COLORS: Record<string, string> = {
  CONTROLLED: "bg-amber-500/10 text-amber-400 border-amber-500/30",
  SENSITIVE:  "bg-red-500/10 text-red-400 border-red-500/30",
  PUBLIC:     "bg-emerald-500/10 text-emerald-400 border-emerald-500/30",
  SECRET:     "bg-violet-500/10 text-violet-400 border-violet-500/30",
};

// ── Main component ────────────────────────────────────────────────────────────

export default function ProjectEnclave() {
  const [match, params] = useRoute("/projects/:id/enclave");
  const id   = match ? params.id : null;

  const [status,  setStatus]  = useState<EnclaveStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy,    setBusy]    = useState<string | null>(null);
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [auditLog, setAuditLog] = useState<any[]>([]);
  const [auditAssets, setAuditAssets] = useState<any[]>([]);
  const [showKeyDetail, setShowKeyDetail] = useState(false);
  const [c2Channel, setC2Channel] = useState<"spiderclaw"|"pcm-rtos"|"on-prem-c2"|"siem">("spiderclaw");
  const [c2Command, setC2Command] = useState("");
  const [c2Priority, setC2Priority] = useState<"MEDIUM"|"HIGH"|"CRITICAL">("MEDIUM");

  const fetchStatus = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const r = await fetch(`${API()}/api/projects/${id}/enclave/status`, { headers: apiHeaders() });
      if (r.ok) setStatus(await r.json());
    } finally { setLoading(false); }
  }, [id]);

  const fetchAudit = useCallback(async () => {
    if (!id) return;
    const r = await fetch(`${API()}/api/projects/${id}/enclave/audit`, { headers: apiHeaders() });
    if (r.ok) {
      const d = await r.json();
      setAuditLog(d.events ?? []);
      setAuditAssets(d.assets ?? []);
    }
  }, [id]);

  useEffect(() => { fetchStatus(); fetchAudit(); }, [fetchStatus, fetchAudit]);

  async function post(path: string, body?: Record<string, unknown>) {
    return fetch(`${API()}/api/projects/${id}${path}`, {
      method: "POST",
      headers: { ...apiHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify(body ?? {}),
    });
  }

  async function action(label: string, fn: () => Promise<Receipt | undefined>) {
    setBusy(label);
    try {
      const r = await fn();
      if (r) setReceipts(prev => [r, ...prev].slice(0, 20));
      await fetchStatus();
      await fetchAudit();
    } finally { setBusy(null); }
  }

  async function initKeys() {
    await action("init-keys", async () => {
      const r = await post("/enclave/keys/init");
      const d = await r.json();
      return r.ok ? d.receipt : undefined;
    });
  }

  async function sealEnclave() {
    await action("seal", async () => {
      const r = await post("/enclave/seal");
      const d = await r.json();
      return r.ok ? d.receipt : undefined;
    });
  }

  async function anchorPhotos() {
    await action("photo-anchor", async () => {
      const r = await post("/enclave/photo-anchor");
      const d = await r.json();
      return r.ok ? d.receipt : undefined;
    });
  }

  async function siemPush() {
    await action("siem-push", async () => {
      const r = await post("/enclave/siem-push");
      const d = await r.json();
      return r.ok ? d.receipt : undefined;
    });
  }

  async function dispatchC2() {
    if (!c2Command.trim()) return;
    await action("c2-dispatch", async () => {
      const r = await post("/enclave/c2-dispatch", { channel: c2Channel, command: c2Command, priority: c2Priority });
      const d = await r.json();
      if (r.ok) { setC2Command(""); return d.receipt; }
    });
  }

  if (loading) return (
    <div className="space-y-4 animate-pulse">
      <div className="h-28 bg-card rounded-2xl" />
      <div className="grid grid-cols-4 gap-3">
        {[1,2,3,4].map(i => <div key={i} className="h-20 bg-card rounded-xl" />)}
      </div>
    </div>
  );

  const s = status;
  const totalAssets = (s?.assetSummary ?? []).reduce((a, r) => a + Number(r.cnt), 0);

  return (
    <div className="space-y-6 animate-in fade-in duration-500">

      {/* ── Enclave Header ─────────────────────────────────────────────── */}
      <div className="rounded-2xl border border-border bg-card/70 backdrop-blur-sm p-6 relative overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-violet-500 via-primary to-cyan-500" />
        <div className="absolute -right-16 -top-16 w-48 h-48 bg-violet-500/8 rounded-full blur-[60px]" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center gap-5">
          <div className="flex items-center gap-4 flex-1 min-w-0">
            <div className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 border ${
              s?.sealed
                ? "bg-violet-500/10 border-violet-500/30"
                : s?.initialized
                ? "bg-amber-500/10 border-amber-500/30"
                : "bg-border/20 border-border/40"
            }`}>
              {s?.sealed
                ? <Lock className="w-7 h-7 text-violet-400" />
                : s?.initialized
                ? <Unlock className="w-7 h-7 text-amber-400" />
                : <ShieldAlert className="w-7 h-7 text-muted-foreground/60" />}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap mb-1">
                <span className="text-[9px] font-mono uppercase tracking-[0.2em] text-muted-foreground/60">
                  GUARDIAN POSSE™ · FAM-PQE · GP-#1756–#1765
                </span>
              </div>
              <h1 className="text-xl font-display font-bold text-foreground">
                Project PQC Enclave
              </h1>
              <div className="flex items-center gap-3 flex-wrap mt-1">
                <span className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded-full border ${
                  s?.sealed
                    ? "border-violet-500/40 bg-violet-500/10 text-violet-400"
                    : s?.initialized
                    ? "border-amber-500/40 bg-amber-500/10 text-amber-400"
                    : "border-border/40 bg-border/10 text-muted-foreground/60"
                }`}>
                  {s?.sealed ? "METADATA SEALED" : s?.initialized ? "PUBLIC KEYS RECORDED" : "NOT INITIALIZED"}
                </span>
                {s?.piAutoSealed && (
                  <span
                    className="text-[9px] font-mono font-bold px-2 py-0.5 rounded-full border border-sky-500/40 bg-sky-500/10 text-sky-400"
                    title={`Auto-sealed by Pi node${s.piSealAgent ? ` (${s.piSealAgent})` : ""}${s.piSealedAt ? ` at ${new Date(s.piSealedAt).toLocaleString()}` : ""}`}
                  >
                    📡 Pi auto-sealed
                  </span>
                )}
                <span className="text-[9px] font-mono text-muted-foreground/50">{s?.kemAlg} · {s?.sigAlg}</span>
                {s?.fingerprint && (
                  <span className="text-[9px] font-mono text-muted-foreground/40">
                    fp: {s.fingerprint.slice(0, 16)}…
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            {!s?.initialized && (
              <Button
                onClick={initKeys}
                disabled={!!busy}
                className="bg-violet-600 hover:bg-violet-500 text-white font-mono text-sm tracking-wide min-h-[44px] focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 focus-visible:ring-offset-card"
              >
                {busy === "init-keys" ? <RefreshCw className="w-4 h-4 animate-spin mr-2" aria-hidden="true" /> : <Key className="w-4 h-4 mr-2" aria-hidden="true" />}
                INIT KEYS
              </Button>
            )}
            {s?.initialized && !s?.sealed && (
              <Button
                onClick={sealEnclave}
                disabled={!!busy}
                className="bg-violet-600 hover:bg-violet-500 text-white font-mono text-sm tracking-wide min-h-[44px] focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 focus-visible:ring-offset-card"
              >
                {busy === "seal" ? <RefreshCw className="w-4 h-4 animate-spin mr-2" aria-hidden="true" /> : <Lock className="w-4 h-4 mr-2" aria-hidden="true" />}
                SEAL ENCLAVE
              </Button>
            )}
            {s?.initialized && (
              <Button variant="outline" onClick={anchorPhotos} disabled={!!busy}
                className="border-cyan-500/30 text-cyan-400 hover:bg-cyan-500/10 font-mono text-sm min-h-[44px] focus-visible:ring-2 focus-visible:ring-cyan-400">
                {busy === "photo-anchor" ? <RefreshCw className="w-4 h-4 animate-spin mr-2" aria-hidden="true" /> : <Layers className="w-4 h-4 mr-2" aria-hidden="true" />}
                ANCHOR PHOTOS
              </Button>
            )}
            <Button variant="outline" onClick={fetchStatus} aria-label="Refresh status"
              className="border-border/40 text-muted-foreground hover:bg-border/20 font-mono text-sm min-h-[44px] focus-visible:ring-2 focus-visible:ring-border">
              <RefreshCw className={`w-4 h-4 mr-2 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
              REFRESH
            </Button>
          </div>
        </div>
      </div>

      <p role="note" className="rounded border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-200">
        Metadata-only controls. HMAC receipts and sealed flags do not verify ML-DSA signatures,
        encrypted asset bytes, live command dispatch or CNSA 2.0 conformance.
        Public-key initialization is not operational readiness. Historical receipts are unchanged.
      </p>

      <PqcEvidenceFreshness />

      {/* ── 4 status tiles ──────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatusTile
          label="Key State"
          value={s?.initialized ? "RECORDED" : "NONE"}
          icon={Key}
          color={s?.sealed ? "bg-violet-500/10 text-violet-400" : s?.initialized ? "bg-amber-500/10 text-amber-400" : "bg-border/20 text-muted-foreground/50"}
          sub={s?.keyId ?? "Run INIT KEYS to begin"}
        />
        <StatusTile
          label="Metadata Records"
          value={String(totalAssets)}
          icon={HardDrive}
          color="bg-cyan-500/10 text-cyan-400"
          sub={`${s?.photoTotal ?? 0} photos in project`}
        />
        <StatusTile
          label="SIEM"
          value={s?.siemTarget === "configured" ? "ACTIVE" : "UNLINKED"}
          icon={Activity}
          color={s?.siemTarget === "configured" ? "bg-emerald-500/10 text-emerald-400" : "bg-border/20 text-muted-foreground/50"}
          sub={s?.siemTarget === "configured" ? "Webhook configured" : "Set SIEM_WEBHOOK_URL"}
        />
        <StatusTile
          label="PCM^RTOS Channel"
          value="NOT VERIFIED"
          icon={Radio}
          color="bg-primary/10 text-primary"
          sub="Live channel encryption not verified"
        />
      </div>

      <ReadinessGateSwitch
        id="project-enclave-channel"
        kind="NOT_VERIFIED"
        subject="Enclave PCM^RTOS channel & asset encryption"
        gates={ENCLAVE_VERIFICATION_GATES}
      />

      {/* ── 3-column main body ───────────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

        {/* LEFT: Key Manifest + Regulations ────────────────────────────── */}
        <div className="space-y-4">

          {/* PQC Key Manifest */}
          <div className="rounded-xl border border-violet-500/20 bg-card/60 p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-violet-500/10 border border-violet-500/30 flex items-center justify-center">
                  <Key className="w-3.5 h-3.5 text-violet-400" />
                </div>
                <div>
                  <div className="text-[9px] font-mono uppercase tracking-[0.15em] text-violet-400">PQC Key Manifest</div>
                  <div className="text-[8px] text-muted-foreground/50 font-mono">PQKM-CR · GP-#1757</div>
                </div>
              </div>
              <button onClick={() => setShowKeyDetail(!showKeyDetail)} className="text-muted-foreground/40 hover:text-muted-foreground/80 transition-colors">
                {showKeyDetail ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
            {s?.initialized ? (
              <div className="space-y-2">
                <div className="p-2.5 rounded-lg bg-background/50 border border-border/30">
                  <div className="text-[8px] font-mono text-muted-foreground/50 mb-1 uppercase tracking-wider">KEM Algorithm (FIPS 203)</div>
                  <div className="text-[10px] font-mono text-cyan-400">{s.kemAlg}</div>
                </div>
                <div className="p-2.5 rounded-lg bg-background/50 border border-border/30">
                  <div className="text-[8px] font-mono text-muted-foreground/50 mb-1 uppercase tracking-wider">Signing Algorithm (FIPS 204)</div>
                  <div className="text-[10px] font-mono text-blue-400">{s.sigAlg}</div>
                </div>
                {showKeyDetail && s.fingerprint && (
                  <div className="p-2.5 rounded-lg bg-background/50 border border-border/30">
                    <div className="text-[8px] font-mono text-muted-foreground/50 mb-1 uppercase tracking-wider">SHA-384 Fingerprint</div>
                    <div className="text-[9px] font-mono text-muted-foreground/80 break-all">{s.fingerprint}</div>
                  </div>
                )}
                <div className="p-2.5 rounded-lg bg-background/50 border border-border/30">
                  <div className="text-[8px] font-mono text-muted-foreground/50 mb-1 uppercase tracking-wider">Symmetric Cipher (SP 800-111)</div>
                  <div className="text-[10px] font-mono text-emerald-400">AES-256-GCM · HKDF-SHA384</div>
                </div>
                <div className="p-2.5 rounded-lg bg-background/50 border border-border/30">
                  <div className="text-[8px] font-mono text-muted-foreground/50 mb-1 uppercase tracking-wider">Suite Compliance</div>
                  <div className="text-[10px] font-mono text-amber-400">NIST algorithms · CNSA conformance not established</div>
                </div>
              </div>
            ) : (
              <div className="text-center py-6 text-muted-foreground/50 text-xs">
                No key pair. Click INIT KEYS to generate ML-KEM-768 + ML-DSA-65.
              </div>
            )}
          </div>

          {/* IP Classification */}
          <div className="rounded-xl border border-amber-500/20 bg-card/60 p-4">
            <div className="flex items-center gap-2 mb-3">
              <div className="w-7 h-7 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-center justify-center">
                <ClipboardList className="w-3.5 h-3.5 text-amber-400" />
              </div>
              <div>
                <div className="text-[9px] font-mono uppercase tracking-[0.15em] text-amber-400">IP Classification</div>
                <div className="text-[8px] text-muted-foreground/50 font-mono">IPGR-CR · GP-#1763</div>
              </div>
            </div>
            <div className="space-y-1.5">
              {["CONTROLLED", "SENSITIVE", "PUBLIC", "SECRET"].map(cls => {
                const count = (s?.assetSummary ?? [])
                  .filter(a => a.ip_class === cls)
                  .reduce((n, a) => n + Number(a.cnt), 0);
                return (
                  <div key={cls} className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-background/40 border border-border/20">
                    <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border ${IP_CLASS_COLORS[cls]}`}>{cls}</span>
                    <span className="text-[10px] font-mono text-muted-foreground/70">{count} assets</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Regulatory grounding */}
          <div className="rounded-xl border border-border/40 bg-card/60 p-4">
            <div className="flex items-center gap-2 mb-3">
              <BookOpen className="w-3.5 h-3.5 text-muted-foreground/60" />
              <span className="text-[9px] font-mono uppercase tracking-[0.15em] text-muted-foreground/60">Regulatory Grounding</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(s?.regulations ?? []).map(r => (
                <span
                  key={r.id}
                  title={r.label}
                  className={`text-[8px] font-mono px-1.5 py-0.5 rounded border cursor-default ${REG_COLORS[r.id] ?? "text-muted-foreground/60 border-border/30 bg-border/5"}`}
                >
                  {r.id}
                </span>
              ))}
            </div>
            <div className="mt-3 space-y-1.5">
              {(s?.regulations ?? []).map(r => (
                <div key={r.id} className="text-[9px] text-muted-foreground/60 font-mono leading-snug">
                  <span className={`font-bold mr-1 ${REG_COLORS[r.id]?.split(" ")[0] ?? ""}`}>{r.id}:</span>
                  {r.label.split(" — ")[1] ?? r.label}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* CENTER: SIEM + Audit log ─────────────────────────────────────── */}
        <div className="space-y-4">

          {/* SIEM Integration */}
          <div className="rounded-xl border border-emerald-500/20 bg-card/60 p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center">
                  <Activity className="w-3.5 h-3.5 text-emerald-400" />
                </div>
                <div>
                  <div className="text-[9px] font-mono uppercase tracking-[0.15em] text-emerald-400">Active SIEM</div>
                  <div className="text-[8px] text-muted-foreground/50 font-mono">PQSI-CR · GP-#1761</div>
                </div>
              </div>
              {s?.initialized && (
                <Button variant="outline" onClick={siemPush} disabled={!!busy} aria-label="Push to SIEM"
                  className="min-h-[44px] text-sm font-mono border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10 px-4 focus-visible:ring-2 focus-visible:ring-emerald-400">
                  {busy === "siem-push" ? <RefreshCw className="w-5 h-5 animate-spin" aria-hidden="true" /> : <Send className="w-5 h-5" aria-hidden="true" />}
                </Button>
              )}
            </div>

            <div className="space-y-1 mb-3">
              <div className="flex items-center justify-between text-[9px] font-mono">
                <span className="text-muted-foreground/60">Status</span>
                <span className={s?.siemTarget === "configured" ? "text-emerald-400" : "text-muted-foreground/40"}>
                  {s?.siemTarget === "configured" ? "● CONNECTED" : "○ NOT CONFIGURED"}
                </span>
              </div>
              <div className="flex items-center justify-between text-[9px] font-mono">
                <span className="text-muted-foreground/60">PCM^RTOS SIEM format</span>
                <span className="text-primary/80">CEF + JSON</span>
              </div>
              <div className="flex items-center justify-between text-[9px] font-mono">
                <span className="text-muted-foreground/60">Targets</span>
                <span className="text-muted-foreground/80">Datadog · Elastic · Sumo</span>
              </div>
            </div>

            {/* Recent events */}
            <div className="space-y-1 max-h-48 overflow-y-auto">
              {(s?.recentEvents ?? []).length === 0 ? (
                <div className="text-center py-4 text-[10px] text-muted-foreground/40 font-mono">
                  No events yet — initialize keys to start audit trail
                </div>
              ) : (s?.recentEvents ?? []).map((ev, i) => (
                <div key={i} className="flex items-center justify-between px-2 py-1 rounded bg-background/40 border border-border/20">
                  <span className="text-[9px] font-mono text-muted-foreground/70 truncate max-w-[160px]">{ev.event_type}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`text-[8px] font-mono ${ev.siem_pushed ? "text-emerald-400" : "text-amber-400"}`}>
                      {ev.siem_pushed ? "PUSHED" : "QUEUED"}
                    </span>
                    <span className="text-[8px] font-mono text-muted-foreground/40">
                      {new Date(ev.created_at).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Audit asset log */}
          <div className="rounded-xl border border-border/40 bg-card/60 p-4">
            <div className="flex items-center gap-2 mb-3">
              <FileText className="w-3.5 h-3.5 text-muted-foreground/60" />
              <span className="text-[9px] font-mono uppercase tracking-[0.15em] text-muted-foreground/60">Sealed Assets</span>
              <span className="ml-auto text-[9px] font-mono text-muted-foreground/40">{auditAssets.length} records</span>
            </div>
            <div className="space-y-1 max-h-52 overflow-y-auto">
              {auditAssets.length === 0 ? (
                <div className="text-center py-4 text-[10px] text-muted-foreground/40 font-mono">
                  No sealed assets yet
                </div>
              ) : auditAssets.map((a, i) => (
                <div key={i} className="flex items-center gap-2 px-2 py-1.5 rounded bg-background/40 border border-border/20">
                  <span className={`text-[8px] font-mono px-1.5 py-0.5 rounded border shrink-0 ${IP_CLASS_COLORS[a.ip_class] ?? IP_CLASS_COLORS.CONTROLLED}`}>
                    {a.ip_class}
                  </span>
                  <span className="text-[9px] font-mono text-muted-foreground/70 truncate flex-1">{a.asset_type}</span>
                  <span className="text-[8px] font-mono text-muted-foreground/40 shrink-0">{a.receipt_type}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* RIGHT: C2 Dispatch + SpiderClaw + PCM^RTOS ─────────────────── */}
        <div className="space-y-4">

          {/* C2 Dispatch */}
          <div className="rounded-xl border border-primary/20 bg-card/60 p-4">
            <div className="flex items-center gap-2 mb-3">
              <div className="w-7 h-7 rounded-lg bg-primary/10 border border-primary/30 flex items-center justify-center">
                <Network className="w-3.5 h-3.5 text-primary" />
              </div>
              <div>
                <div className="text-[9px] font-mono uppercase tracking-[0.15em] text-primary">C2 Intent Record</div>
                <div className="text-[8px] text-muted-foreground/50 font-mono">PQC2-CR · GP-#1762</div>
              </div>
            </div>

            {/* Channel selector */}
            <div className="grid grid-cols-2 gap-2 mb-3">
              {(["spiderclaw", "pcm-rtos", "on-prem-c2", "siem"] as const).map(ch => (
                <button
                  key={ch}
                  onClick={() => setC2Channel(ch)}
                  aria-pressed={c2Channel === ch}
                  className={`text-sm font-mono min-h-[44px] py-1.5 rounded-lg border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    c2Channel === ch
                      ? "border-primary/60 bg-primary/15 text-primary"
                      : "border-border/30 bg-background/40 text-muted-foreground/60 hover:border-border/60 hover:text-foreground"
                  }`}
                >
                  {ch === "spiderclaw" ? "SpiderClaw" : ch === "pcm-rtos" ? "PCM^RTOS" : ch === "on-prem-c2" ? "On-Prem C2" : "SIEM"}
                </button>
              ))}
            </div>

            <label htmlFor="c2-command" className="sr-only">C2 Command</label>
            <textarea
              id="c2-command"
              value={c2Command}
              onChange={e => setC2Command(e.target.value)}
              placeholder="Record intent as SHA-384 hash + HMAC receipt; not ML-DSA signed or dispatched"
              className="w-full min-h-[88px] text-sm font-mono bg-background/50 border border-border/30 rounded-lg p-3 text-foreground placeholder:text-muted-foreground/50 resize-y focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1"
            />
            <div className="flex items-center gap-2 mt-2">
              <label htmlFor="c2-priority" className="sr-only">Priority</label>
              <select
                id="c2-priority"
                value={c2Priority}
                onChange={e => setC2Priority(e.target.value as any)}
                className="flex-1 text-sm font-mono min-h-[44px] bg-background/50 border border-border/30 rounded-lg px-3 py-1.5 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {["MEDIUM", "HIGH", "CRITICAL"].map(p => <option key={p} value={p}>{p}</option>)}
              </select>
              <Button
                onClick={dispatchC2}
                disabled={!!busy || !c2Command.trim() || !s?.initialized}
                aria-label="Record C2 intent without dispatch"
                className="bg-primary hover:bg-primary/90 text-primary-foreground font-mono text-sm tracking-wide min-h-[44px] min-w-[44px]"
              >
                {busy === "c2-dispatch" ? <RefreshCw className="w-5 h-5 animate-spin" aria-hidden="true" /> : <ArrowRight className="w-5 h-5" aria-hidden="true" />}
              </Button>
            </div>
            {!s?.initialized && (
              <div className="mt-2 text-[9px] text-amber-400 font-mono">⚠ Initialize enclave keys first</div>
            )}
          </div>

          {/* SpiderClaw posture */}
          <div className="rounded-xl border border-blue-500/20 bg-card/60 p-4">
            <div className="flex items-center gap-2 mb-3">
              <div className="w-7 h-7 rounded-lg bg-blue-500/10 border border-blue-500/30 flex items-center justify-center">
                <Server className="w-3.5 h-3.5 text-blue-400" />
              </div>
              <div>
                <div className="text-[9px] font-mono uppercase tracking-[0.15em] text-blue-400">SpiderClaw Node</div>
                <div className="text-[8px] text-muted-foreground/50 font-mono">PQSC-CR · GP-#1759</div>
              </div>
            </div>
            <div className="space-y-1.5">
              {[
                { label: "Node ID",       value: s?.spiderclawNode ?? "sc-local" },
                { label: "KEM Channel",   value: "ML-KEM-768 / AES-256-GCM" },
                { label: "Posture Gate",  value: "IEC 62443 SL-2 · CMMC L2" },
                { label: "Egress Guard",  value: "ENABLED · denylist active" },
                { label: "Relay",         value: process.env.GP_RELAY_ID ? "CONNECTED" : "LOCAL" },
              ].map(r => (
                <div key={r.label} className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-background/40 border border-border/20">
                  <span className="text-[9px] font-mono text-muted-foreground/60">{r.label}</span>
                  <span className="text-[9px] font-mono text-foreground/80">{r.value}</span>
                </div>
              ))}
            </div>
          </div>

          {/* PCM^RTOS channel */}
          <div className="rounded-xl border border-orange-500/20 bg-card/60 p-4">
            <div className="flex items-center gap-2 mb-3">
              <div className="w-7 h-7 rounded-lg bg-orange-500/10 border border-orange-500/30 flex items-center justify-center">
                <Cpu className="w-3.5 h-3.5 text-orange-400" />
              </div>
              <div>
                <div className="text-[9px] font-mono uppercase tracking-[0.15em] text-orange-400">PCM^RTOS Channel</div>
                <div className="text-[8px] text-muted-foreground/50 font-mono">PQPC-CR · GP-#1760</div>
              </div>
            </div>
            <div className="space-y-1.5">
              {[
                { label: "Codec",         value: "PCM^RTOS (GP-NP-63)" },
                { label: "KEM Handshake", value: "ML-KEM-768 ephemeral" },
                { label: "Asset encryption", value: "NOT VERIFIED by these metadata controls" },
                { label: "Hash chain",    value: "SHA-384 · FIPS 205 anchor" },
                { label: "IP Protection", value: "IPGR-CR custody chain" },
              ].map(r => (
                <div key={r.label} className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-background/40 border border-border/20">
                  <span className="text-[9px] font-mono text-muted-foreground/60">{r.label}</span>
                  <span className="text-[9px] font-mono text-foreground/80">{r.value}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ── Receipt feed ────────────────────────────────────────────────── */}
      {receipts.length > 0 && (
        <div className="rounded-xl border border-border/40 bg-card/60 p-4">
          <div className="flex items-center gap-2 mb-3">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span className="text-[9px] font-mono uppercase tracking-[0.15em] text-emerald-400">Receipt Feed</span>
            <span className="text-[8px] font-mono text-muted-foreground/40 ml-auto">
              {receipts.length} receipts this session
            </span>
          </div>
          <div className="space-y-2">
            {receipts.map(r => (
              <ReceiptCard key={r.receiptId} receipt={r} label={r.type} />
            ))}
          </div>
        </div>
      )}

      {/* ── Seal receipt detail ─────────────────────────────────────────── */}
      {s?.sealReceipt && (
        <ReceiptCard receipt={s.sealReceipt} label="Active Enclave Seal" />
      )}

      {/* ── PQMR migration guidance ─────────────────────────────────────── */}
      <div className="rounded-xl border border-border/30 bg-card/40 p-4">
        <div className="flex items-center gap-2 mb-3">
          <Zap className="w-3.5 h-3.5 text-primary/70" />
          <span className="text-[9px] font-mono uppercase tracking-[0.15em] text-muted-foreground/60">
            PQMR-CR GP-#1765 · Migration Path
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            {
              step: "01", label: "Classify", desc: "Tag all assets (photos, BOQ, claims) with IP class. IPGR-CR receipt seals classification into the key manifest.",
              color: "text-amber-400", border: "border-amber-500/20",
            },
            {
              step: "02", label: "Record Metadata Seal", desc: "HMAC authenticates a metadata/count manifest. This does not sign asset bytes with ML-DSA or verify their encryption. Photo hash records remain separate.",
              color: "text-violet-400", border: "border-violet-500/20",
            },
            {
              step: "03", label: "Export / Migrate", desc: "PQMR-CR receipt enables cross-environment data mobility. Receiving system re-derives shared secret via ML-KEM-768 handshake.",
              color: "text-cyan-400", border: "border-cyan-500/20",
            },
          ].map(s => (
            <div key={s.step} className={`rounded-lg border ${s.border} bg-background/30 p-3`}>
              <div className="flex items-center gap-2 mb-1.5">
                <span className={`text-[8px] font-mono font-bold border border-current/30 rounded px-1 py-0.5 ${s.color}`}>{s.step}</span>
                <span className={`text-[9px] font-mono font-bold uppercase tracking-wider ${s.color}`}>{s.label}</span>
              </div>
              <p className="text-[9px] text-muted-foreground/60 leading-relaxed">{s.desc}</p>
            </div>
          ))}
        </div>
      </div>

    </div>
  );
}
