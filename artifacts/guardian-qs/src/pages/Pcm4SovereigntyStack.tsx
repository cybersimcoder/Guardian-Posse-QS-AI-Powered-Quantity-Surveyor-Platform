import { NativeBridgeResults } from "@/components/NativeBridgeResults";
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "wouter";
import {
  Cpu, ShieldCheck, ShieldAlert,
  XOctagon, Upload,
  AlertTriangle, CheckCircle2, Info, Database,
  RefreshCw
} from "lucide-react";

import { NucleusCodecPanel } from "@/components/NucleusCodecPanel";
import {
  useNucleusStatus,
  useSubmitCandidate,
  useApproveCandidate,
  useActivateCandidate,
  useRevokeCandidate,
  useRunAcceptance,
  useAttestAcceptance,
  usePromoteCodebook,
  CodebookRecord
} from "@/hooks/use-nucleus-codebooks";
import { useAuth } from "@/lib/authContext";
import { buildRepresentativeNucleusStatus } from "@/lib/hub-representative-preview";

function FadeIn({ children, delay = 0, className = "" }: { children: React.ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay, ease: "easeOut" }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

function StatusBadge({ status, label }: { status: string; label?: string }) {
  let colorClass = "text-slate-400 bg-slate-900 border-slate-700";
  let display = status.replace(/_/g, " ").toUpperCase();

  if (status === "available" || status === "active" || status === "active_evaluation") {
    colorClass = "text-emerald-400 bg-emerald-950/40 border-emerald-800/50";
  } else if (status === "candidate" || status === "approved_evaluation" || status === "approved") {
    colorClass = "text-cyan-400 bg-cyan-950/40 border-cyan-800/50";
  } else if (status === "revoked" || status === "error") {
    colorClass = "text-rose-400 bg-rose-950/40 border-rose-800/50";
  } else if (status === "not_configured") {
    colorClass = "text-amber-400 bg-amber-950/40 border-amber-800/50";
  }

  return (
    <span className={`px-2 py-0.5 rounded text-[9px] font-mono border font-bold tracking-widest ${colorClass}`}>
      {label || display}
    </span>
  );
}

export default function NucleusEdgeSurface() {
  const { data: liveStatus, isLoading, isError } = useNucleusStatus();
  const { userEmail } = useAuth();
  const [previewMode, setPreviewMode] = useState(false);
  const status = previewMode ? buildRepresentativeNucleusStatus() : liveStatus;

  const submitCandidate = useSubmitCandidate();
  const approveCandidate = useApproveCandidate();
  const activateCandidate = useActivateCandidate();
  const revokeCandidate = useRevokeCandidate();
  const runAcceptance = useRunAcceptance();
  const attestAcceptance = useAttestAcceptance();
  const promoteCodebook = usePromoteCodebook();

  const [artifactJson, setArtifactJson] = useState("");
  const [signature, setSignature] = useState("");
  const [revokeReason, setRevokeReason] = useState("");
  const [revokingDigest, setRevokingDigest] = useState<string | null>(null);
  const [acceptanceArtifactDigest, setAcceptanceArtifactDigest] = useState("");
  const [workloadId, setWorkloadId] = useState("representative-telemetry-v1");
  const [workloadPayload, setWorkloadPayload] = useState('{"sensor":"RP-17","doseRate":0.0142,"unit":"mSv/h"}');
  const [attestationSignatures, setAttestationSignatures] = useState<Record<string, string>>({});

  const handleUpload = () => {
    if (previewMode) return;
    try {
      const parsed = JSON.parse(artifactJson);
      if (!signature.trim()) {
        alert("Signature is required to submit a codebook candidate.");
        return;
      }
      submitCandidate.mutate({ artifact: parsed, signature }, {
        onSuccess: () => {
          setArtifactJson("");
          setSignature("");
        }
      });
    } catch (err) {
      alert("Invalid JSON in artifact payload.");
    }
  };

  const handleRevoke = (digest: string) => {
    if (previewMode) return;
    if (!revokeReason.trim()) {
      alert("A reason is required to revoke an active codebook.");
      return;
    }
    revokeCandidate.mutate({ digest, reason: revokeReason }, {
      onSuccess: () => {
        setRevokingDigest(null);
        setRevokeReason("");
      }
    });
  };

  const selectedAcceptanceDigest = acceptanceArtifactDigest
    || status?.activeCodebook?.artifactDigest
    || status?.codebooks.find(record => record.state === "approved_evaluation")?.artifactDigest
    || "";

  const handleAcceptanceRun = () => {
    if (previewMode) return;
    if (!selectedAcceptanceDigest || !workloadPayload) return;
    runAcceptance.mutate({
      artifactDigest: selectedAcceptanceDigest,
      workloadId,
      cases: [{ caseId: "operator-supplied-payload", data: workloadPayload, encoding: "utf8" }],
    });
  };

  return (
    <div className="min-h-screen bg-[#020611] text-slate-300 font-sans selection:bg-cyan-900/50 selection:text-cyan-100 pb-20">
      <div className="mx-auto max-w-5xl px-6 pt-4"><NativeBridgeResults /></div>

      {/* Top Banner */}
      <div className="bg-[#030a17] border-b border-cyan-900/30 px-6 py-4 flex items-center justify-between sticky top-0 z-20">
        <div className="flex items-center gap-4">
          <div className="w-8 h-8 rounded bg-cyan-950 border border-cyan-800/60 flex items-center justify-center">
            <Cpu className="w-4 h-4 text-cyan-500" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-slate-100 tracking-wide uppercase">Nucleus Edge Appliance</h1>
            <div className="text-[10px] font-mono text-cyan-500/70 tracking-widest uppercase">Operator Surface PCM4</div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {previewMode && (
            <span
              data-testid="pcm4-preview-badge"
              className="rounded border border-cyan-700/70 bg-cyan-950/50 px-2.5 py-1 font-mono text-[10px] text-cyan-200"
            >
              REPRESENTATIVE PREVIEW — NOT LIVE HARDWARE
            </span>
          )}
          <button
            type="button"
            onClick={() => setPreviewMode(prev => !prev)}
            data-testid="pcm4-preview-toggle"
            className="rounded border border-cyan-800 px-3 py-1 text-[11px] font-medium text-cyan-300 hover:bg-cyan-950/40"
          >
            {previewMode ? "Hide Representative Data" : "Load Representative Data"}
          </button>
          <div className="text-[10px] font-mono text-slate-500 bg-slate-900/50 border border-slate-800 px-3 py-1 rounded">
            Operator: <span className="text-slate-300">{userEmail || "Unauthenticated"}</span>
          </div>
        </div>
      </div>

      {previewMode && (
        <div className="max-w-7xl mx-auto px-6 mt-4">
          <div className="rounded-lg border border-cyan-800/60 bg-cyan-950/30 px-4 py-2.5 text-xs text-cyan-100">
            Showing schema-identical representative PCM⁴ codebook and acceptance records for cloud preview. Live lifecycle mutations remain disabled in preview mode and never write to production storage.
          </div>
        </div>
      )}

      <div className="max-w-7xl mx-auto px-6 mt-8 grid grid-cols-1 xl:grid-cols-12 gap-6">

        {/* LEFT COLUMN: Policies & Lifecycle */}
        <div className="xl:col-span-7 space-y-6">

          {/* Identity & Constraints */}
          <FadeIn>
            <div className="bg-[#050b16] border border-slate-800/80 rounded-xl overflow-hidden shadow-xl shadow-black/50">
              <div className="bg-slate-900/40 border-b border-slate-800/80 px-5 py-3 flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-200 uppercase tracking-widest">
                  <ShieldCheck className="w-4 h-4 text-emerald-500" /> Operational Policy & Readiness
                </div>
                {isLoading && <RefreshCw className="w-3.5 h-3.5 text-slate-500 animate-spin" />}
              </div>

              {!previewMode && isError ? (
                <div className="p-8 text-center text-rose-400/80 text-xs flex flex-col items-center">
                  <AlertTriangle className="w-8 h-8 mb-2 opacity-50" />
                  Unable to reach Nucleus appliance management plane.
                </div>
              ) : status ? (
                <div className="p-5">
                  <div className="grid grid-cols-2 gap-4 mb-6">
                    <div className="bg-[#03060d] border border-slate-800 rounded p-4">
                      <div className="text-[10px] text-slate-500 font-mono mb-1 uppercase tracking-wider">Production Mode</div>
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-300">{status.product.productionProfile}</span>
                        <StatusBadge status={status.readiness.productionLossless} />
                      </div>
                    </div>
                    <div className="bg-[#03060d] border border-slate-800 rounded p-4">
                      <div className="text-[10px] text-slate-500 font-mono mb-1 uppercase tracking-wider">Evaluation Mode</div>
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-300">{status.product.codebookProfile}</span>
                        <StatusBadge status={status.readiness.codebookMode} />
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-slate-800/50 pt-5 space-y-3">
                    <div className="text-[10px] font-mono text-slate-500 uppercase tracking-widest mb-2">Enforced Constraints</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="flex gap-2">
                        {!status.policy.codebooksAreEncryptionKeys ? <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0" /> : <XOctagon className="w-4 h-4 text-rose-500 flex-shrink-0" />}
                        <span className="text-[11px] text-slate-400">Codebooks are not treated as encryption keys</span>
                      </div>
                      <div className="flex gap-2">
                        {status.policy.activationRequiresNamedSuperAdmin ? <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0" /> : <XOctagon className="w-4 h-4 text-rose-500 flex-shrink-0" />}
                        <span className="text-[11px] text-slate-400">Activation requires Named Super-Admin</span>
                      </div>
                      <div className="flex gap-2">
                        {!status.policy.codebookModeIsProductionCertified ? <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0" /> : <XOctagon className="w-4 h-4 text-rose-500 flex-shrink-0" />}
                        <span className="text-[11px] text-slate-400">Production promotion does not imply certification</span>
                      </div>
                      <div className="flex gap-2">
                        {!status.policy.aiCanAuthorizeLifecycleChanges ? <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0" /> : <XOctagon className="w-4 h-4 text-rose-500 flex-shrink-0" />}
                        <span className="text-[11px] text-slate-400">AI cannot authorize lifecycle changes</span>
                      </div>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          </FadeIn>

          {/* Active Codebook & Roster */}
          <FadeIn delay={0.1}>
            <div className="bg-[#050b16] border border-slate-800/80 rounded-xl overflow-hidden shadow-xl shadow-black/50 flex flex-col">
              <div className="bg-slate-900/40 border-b border-slate-800/80 px-5 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-200 uppercase tracking-widest">
                  <Database className="w-4 h-4 text-cyan-500" /> Signed Codebook Ledger
                </div>
                <StatusBadge
                  status={status?.trust.trustedPublicKeyConfigured ? "available" : "not_configured"}
                  label={status?.trust.trustedPublicKeyConfigured ? "SIGNER TRUST CONFIGURED" : "TRUST ROOT UNCONFIGURED"}
                />
              </div>

              <div className="p-5 flex-1 space-y-5">
                {status && (!status.trust.trustedPublicKeyConfigured || !status.acceptance.trustedReviewerConfigured) && (
                  <div className="bg-amber-950/20 border border-amber-800/40 rounded-lg p-3 text-[11px] text-amber-200/90 space-y-1">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-amber-400 font-bold">
                      Ed25519 Public Trust Root Required Before Staging or Attesting Codebooks
                    </div>
                    <div className="text-slate-300">
                      Codebook signer key: <span className="font-mono">{status.trust.trustedPublicKeyConfigured ? `Configured (${status.trust.trustedSignerFingerprint?.slice(0, 16)}…)` : "Not configured (set NUCLEUS_CODEBOOK_TRUSTED_PUBLIC_KEY_PEM or _PATH)"}</span>
                    </div>
                    <div className="text-slate-300">
                      Independent reviewer key: <span className="font-mono">{status.acceptance.trustedReviewerConfigured ? `Configured (${status.acceptance.trustedReviewerFingerprint?.slice(0, 16)}…)` : "Not configured (set NUCLEUS_CODEBOOK_ACCEPTANCE_TRUSTED_PUBLIC_KEY_PEM or _PATH)"}</span>
                    </div>
                  </div>
                )}

                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-[11px] font-bold text-slate-200 uppercase tracking-wider">
                        Byte-Exact Acceptance & Attestation
                      </div>
                      <div className="text-[10px] text-slate-500 mt-1">
                        Workload bytes are executed in memory; only hashes, sizes, and verdicts are retained.
                      </div>
                    </div>
                    <StatusBadge
                      status={status?.acceptance.promotionEligible ? "available" : "not_configured"}
                      label={status?.acceptance.promotionEligible ? "PROMOTION ELIGIBLE" : "PROMOTION BLOCKED"}
                    />
                  </div>

                  {status?.acceptance.promotionEligible
                    && status.activeCodebook?.state === "active_evaluation" && (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-emerald-900/50 bg-emerald-950/20 rounded-lg p-3">
                      <div>
                        <div className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider">
                          Independent acceptance complete
                        </div>
                        <div className="text-[9px] text-slate-500 mt-1">
                          Production promotion is a separate named super-admin action.
                        </div>
                      </div>
                      <button
                        onClick={() => promoteCodebook.mutate(status.activeCodebook!.artifactDigest)}
                        disabled={promoteCodebook.isPending}
                        className="px-4 py-2 rounded bg-emerald-800/50 border border-emerald-700 text-emerald-200 text-[9px] font-bold uppercase tracking-widest disabled:opacity-40"
                      >
                        {promoteCodebook.isPending ? "Promoting..." : "Promote to Production"}
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 bg-[#03060d] border border-slate-800 rounded-lg p-4">
                    <div className="space-y-3">
                      <label className="block text-[9px] font-mono text-slate-500 uppercase tracking-widest">
                        Codebook artifact
                      </label>
                      <select
                        value={selectedAcceptanceDigest}
                        onChange={event => setAcceptanceArtifactDigest(event.target.value)}
                        className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-2 text-[10px] font-mono text-slate-300"
                      >
                        <option value="">Select an approved Codebook</option>
                        {status?.codebooks
                          .filter(record => record.state !== "revoked")
                          .map(record => (
                            <option key={record.artifactDigest} value={record.artifactDigest}>
                              {record.artifactDigest.slice(0, 16)}… · {record.state}
                            </option>
                          ))}
                      </select>
                      <input
                        value={workloadId}
                        onChange={event => setWorkloadId(event.target.value)}
                        className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-2 text-[10px] font-mono text-slate-300"
                        placeholder="Stable workload ID"
                      />
                    </div>
                    <div className="space-y-3">
                      <textarea
                        value={workloadPayload}
                        onChange={event => setWorkloadPayload(event.target.value)}
                        className="w-full h-20 bg-slate-900 border border-slate-800 rounded p-2 text-[10px] font-mono text-slate-300 resize-none"
                        placeholder="Representative workload payload"
                      />
                      <button
                        onClick={handleAcceptanceRun}
                        disabled={!selectedAcceptanceDigest || !workloadId.trim() || !workloadPayload || runAcceptance.isPending}
                        className="w-full py-2 rounded bg-cyan-900/40 border border-cyan-800/60 text-cyan-400 text-[10px] font-bold uppercase tracking-widest disabled:opacity-40"
                      >
                        {runAcceptance.isPending ? "Executing..." : "Run Byte-Exact Acceptance"}
                      </button>
                    </div>
                  </div>

                  {status?.acceptance.records.length ? (
                    <div className="space-y-3">
                      {status.acceptance.records.slice().reverse().map(record => (
                        <div key={record.acceptanceDigest} className="bg-[#03060d] border border-slate-800 rounded-lg p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <div className="text-[10px] font-mono text-slate-300">
                                {record.workloadId} · {record.acceptanceDigest.slice(0, 16)}…
                              </div>
                              <div className="text-[9px] text-slate-500 mt-1">
                                Runner: {record.runBy} · {record.cases.length} case(s)
                              </div>
                            </div>
                            <StatusBadge
                              status={record.revokedAt ? "revoked" : record.passed ? "available" : "error"}
                              label={record.revokedAt ? "REVOKED" : record.passed ? "BYTE-EXACT PASS" : "BYTE DRIFT"}
                            />
                          </div>
                          <div className="mt-3 space-y-1">
                            {record.cases.map(testCase => (
                              <div key={testCase.caseId} className="flex justify-between gap-3 text-[9px] font-mono text-slate-500">
                                <span>{testCase.caseId}</span>
                                <span className={testCase.exact ? "text-emerald-500" : "text-rose-500"}>
                                  {testCase.exact ? "exact" : "mismatch"} · {testCase.inputBytes}B → {testCase.packedBytes}B
                                </span>
                              </div>
                            ))}
                          </div>
                          {record.passed && !record.attestedAt && !record.revokedAt && (
                            <div className="mt-3 pt-3 border-t border-slate-800 flex flex-col sm:flex-row gap-2">
                              <input
                                value={attestationSignatures[record.acceptanceDigest] ?? ""}
                                onChange={event => setAttestationSignatures(current => ({
                                  ...current,
                                  [record.acceptanceDigest]: event.target.value,
                                }))}
                                className="flex-1 bg-slate-900 border border-slate-800 rounded px-2 py-1.5 text-[9px] font-mono text-slate-300"
                                placeholder="Independent reviewer Ed25519 signature"
                              />
                              <button
                                onClick={() => attestAcceptance.mutate({
                                  acceptanceDigest: record.acceptanceDigest,
                                  signature: attestationSignatures[record.acceptanceDigest] ?? "",
                                })}
                                disabled={!attestationSignatures[record.acceptanceDigest] || attestAcceptance.isPending}
                                className="px-3 py-1.5 rounded bg-emerald-900/40 border border-emerald-800 text-emerald-400 text-[9px] font-bold uppercase tracking-wider disabled:opacity-40"
                              >
                                Attest
                              </button>
                            </div>
                          )}
                          {record.attestedBy && (
                            <div className="mt-3 pt-3 border-t border-emerald-900/30 text-[9px] text-emerald-500">
                              Independently attested by {record.attestedBy}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-[10px] text-slate-500 border border-dashed border-slate-800 rounded p-4 text-center">
                      No workload acceptance evidence has been recorded.
                    </div>
                  )}
                </div>

                {/* Submit New Candidate */}
                <div className="bg-[#03060d] border border-cyan-900/40 rounded-lg p-4 space-y-3">
                  <div className="flex items-center gap-2 text-[11px] font-bold text-cyan-400 uppercase tracking-wider mb-2">
                    <Upload className="w-3.5 h-3.5" /> Stage Evaluation Candidate
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-[9px] font-mono text-slate-500 uppercase tracking-widest">Artifact Payload (JSON)</label>
                      <textarea
                        value={artifactJson}
                        onChange={e => setArtifactJson(e.target.value)}
                        placeholder='{"model": "v2", ...}'
                        className="w-full h-24 bg-slate-900/80 border border-slate-800 rounded p-2 text-[10px] font-mono text-slate-300 resize-none focus:outline-none focus:border-cyan-700/60"
                      />
                    </div>
                    <div className="space-y-1.5 flex flex-col">
                      <label className="text-[9px] font-mono text-slate-500 uppercase tracking-widest">Ed25519 Signature</label>
                      <textarea
                        value={signature}
                        onChange={e => setSignature(e.target.value)}
                        placeholder="Base64 / Hex Signature..."
                        className="w-full flex-1 bg-slate-900/80 border border-slate-800 rounded p-2 text-[10px] font-mono text-slate-300 resize-none focus:outline-none focus:border-cyan-700/60"
                      />
                      <button
                        onClick={handleUpload}
                        disabled={!artifactJson.trim() || submitCandidate.isPending}
                        className="w-full mt-2 py-2 rounded bg-cyan-900/40 border border-cyan-800/60 text-cyan-400 text-[10px] font-bold uppercase tracking-widest hover:bg-cyan-800/60 disabled:opacity-50 transition-colors"
                      >
                        {submitCandidate.isPending ? "Submitting..." : "Submit to Ledger"}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Codebook List */}
                <div className="space-y-3">
                  <div className="text-[10px] font-mono text-slate-500 uppercase tracking-widest mb-1">Ledger History</div>
                  {status?.codebooks.length === 0 ? (
                    <div className="text-center py-6 text-[11px] text-slate-500 border border-dashed border-slate-800 rounded">
                      No codebooks provisioned on this appliance.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {status?.codebooks.map(cb => (
                        <div key={cb.artifactDigest} className={`border rounded-lg p-3 ${cb.state === 'active_evaluation' ? 'bg-cyan-950/20 border-cyan-800/50' : 'bg-[#03060d] border-slate-800/80'}`}>
                          <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between mb-3">
                            <div>
                              <div className="flex items-center gap-2 mb-1">
                                <span className="text-[11px] font-mono text-slate-300 bg-slate-900 px-1.5 py-0.5 rounded border border-slate-700">
                                  {cb.artifactDigest.slice(0, 16)}...
                                </span>
                                <StatusBadge status={cb.state} />
                              </div>
                              <div className="text-[9px] font-mono text-slate-500">
                                Provenance: {cb.trainingMode} · {cb.sourceFileCount} files · {cb.sourceBytes} bytes
                              </div>
                            </div>

                            {/* Action Buttons */}
                            <div className="flex gap-2">
                              {cb.state === "candidate" && (
                                <button
                                  onClick={() => approveCandidate.mutate(cb.artifactDigest)}
                                  disabled={approveCandidate.isPending}
                                  className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-bold uppercase tracking-wider transition-colors disabled:opacity-50"
                                >
                                  {approveCandidate.isPending ? "Wait..." : "Approve"}
                                </button>
                              )}
                              {(cb.state === "approved_evaluation" || cb.state === "retired") && (
                                <button
                                  onClick={() => activateCandidate.mutate(cb.artifactDigest)}
                                  disabled={activateCandidate.isPending}
                                  className="px-3 py-1.5 rounded bg-emerald-900/60 border border-emerald-800 hover:bg-emerald-800/60 text-emerald-400 text-[10px] font-bold uppercase tracking-wider transition-colors disabled:opacity-50"
                                >
                                  {activateCandidate.isPending ? "Wait..." : "Activate"}
                                </button>
                              )}
                              {cb.state === "active_evaluation" && revokingDigest !== cb.artifactDigest && (
                                <button
                                  onClick={() => setRevokingDigest(cb.artifactDigest)}
                                  className="px-3 py-1.5 rounded bg-rose-950/40 border border-rose-900/60 hover:bg-rose-900/60 text-rose-400 text-[10px] font-bold uppercase tracking-wider transition-colors"
                                >
                                  Revoke
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Revocation form */}
                          <AnimatePresence>
                            {revokingDigest === cb.artifactDigest && (
                              <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: 'auto', opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                className="overflow-hidden"
                              >
                                <div className="mt-2 pt-3 border-t border-rose-900/30 flex gap-2">
                                  <input
                                    type="text"
                                    value={revokeReason}
                                    onChange={e => setRevokeReason(e.target.value)}
                                    placeholder="Reason for revocation..."
                                    className="flex-1 bg-slate-900/80 border border-rose-900/50 rounded px-2 py-1.5 text-[10px] text-slate-300 focus:outline-none focus:border-rose-700"
                                  />
                                  <button
                                    onClick={() => handleRevoke(cb.artifactDigest)}
                                    disabled={revokeCandidate.isPending}
                                    className="px-3 py-1.5 rounded bg-rose-900/60 text-rose-100 text-[10px] font-bold uppercase tracking-wider hover:bg-rose-800/80 disabled:opacity-50"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    onClick={() => { setRevokingDigest(null); setRevokeReason(""); }}
                                    className="px-3 py-1.5 rounded bg-slate-800 text-slate-400 text-[10px] font-bold uppercase tracking-wider hover:bg-slate-700"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>

                          {/* Meta grid */}
                          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-3 pt-3 border-t border-slate-800/40">
                            <div>
                              <div className="text-[8px] font-mono text-slate-500 uppercase">Signer</div>
                              <div className="text-[10px] text-slate-400 font-mono truncate" title={cb.signerFingerprint}>{cb.signerFingerprint}</div>
                            </div>
                            {cb.approvedBy && (
                              <div>
                                <div className="text-[8px] font-mono text-slate-500 uppercase">Approved By</div>
                                <div className="text-[10px] text-slate-400 truncate" title={cb.approvedBy}>{cb.approvedBy}</div>
                              </div>
                            )}
                            {cb.activatedBy && (
                              <div>
                                <div className="text-[8px] font-mono text-slate-500 uppercase">Activated By</div>
                                <div className="text-[10px] text-slate-400 truncate" title={cb.activatedBy}>{cb.activatedBy}</div>
                              </div>
                            )}
                            {cb.revokedBy && (
                              <div>
                                <div className="text-[8px] font-mono text-rose-500 uppercase">Revoked By</div>
                                <div className="text-[10px] text-rose-400 truncate" title={cb.revokedBy}>{cb.revokedBy}</div>
                              </div>
                            )}
                          </div>
                          {cb.revocationReason && (
                            <div className="mt-2 pt-2 border-t border-rose-900/20 text-[10px] text-rose-400/80 flex items-start gap-1.5">
                              <Info className="w-3 h-3 flex-shrink-0 mt-0.5" /> {cb.revocationReason}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </FadeIn>
        </div>

        {/* RIGHT COLUMN: Codec Panel */}
        <div className="xl:col-span-5 space-y-6">
          <FadeIn delay={0.2}>
            <div className="bg-[#050b16] border border-slate-800/80 rounded-xl shadow-xl shadow-black/50 p-1">
              <NucleusCodecPanel />
            </div>
          </FadeIn>

          <FadeIn delay={0.3}>
             <div className="bg-[#03060d] border border-amber-900/30 rounded-lg p-5">
               <div className="flex items-center gap-2 text-amber-500 font-bold text-xs uppercase tracking-widest mb-3">
                 <ShieldAlert className="w-4 h-4" /> Evaluation Notice
               </div>
               <p className="text-[11px] leading-relaxed text-amber-500/70 mb-3">
                 Codebooks applied in this context are strictly restricted to the Evaluation boundary.
                 Any lossy boundary applied by candidate models is not authorized for primary SCADA
                 or dose calculations.
               </p>
               <p className="text-[11px] leading-relaxed text-slate-400">
                 All telemetry required for bounded regulatory compliance will default to the
                 Production Lossless NC2 Profile unless explicitly overridden by a Named Super-Admin
                 during a designated exercise window.
               </p>
             </div>
          </FadeIn>
        </div>

      </div>
    </div>
  );
}
