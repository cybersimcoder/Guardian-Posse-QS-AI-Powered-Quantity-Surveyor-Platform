import { useState, type ReactNode } from "react";
import { formatBytes } from "@/lib/utils";
import {
  useCandidates,
  useReviewCandidate,
  usePosturePacks,
  useCreatePosturePack,
  useCompressionTrials,
  useCreateCompressionTrial,
  useBundleCensus,
  useLearningTargets,
  GovernedLearningSessionContext,
  type LearningCandidate,
  type PosturePack,
  type CompressionTrial,
} from "@/hooks/use-governed-learning";
import { evidenceSession } from "@/lib/hubAgentEvidenceClient";
import type { LearningSession } from "@/lib/governedLearningClient";
import { useToast } from "@/hooks/use-toast";
import { Check, X, Shield, FileArchive, Zap, Database, Server } from "lucide-react";

export function SectionBlock({
  title,
  titleColor = "text-muted-foreground",
  children,
  isEmpty,
  emptyMsg,
  action,
}: {
  title: string;
  titleColor?: string;
  children: ReactNode;
  isEmpty?: boolean;
  emptyMsg?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="bg-card/10 border border-border rounded-lg flex flex-col h-full overflow-hidden shadow-sm">
      <div className="border-b border-border/50 bg-card/30 px-4 py-2.5 flex items-center justify-between">
        <span className={`text-[10px] font-mono tracking-widest uppercase ${titleColor}`}>
          {title}
        </span>
        {action}
      </div>
      <div className="flex-1 flex flex-col overflow-hidden">
        {isEmpty ? (
          <div className="flex flex-1 items-center justify-center p-8">
            <span className="text-[10px] font-mono text-muted-foreground/40 uppercase tracking-widest border border-dashed border-border/50 bg-card/20 px-3 py-1.5 rounded">
              {emptyMsg || "No evidence"}
            </span>
          </div>
        ) : (
          children
        )}
      </div>
    </div>
  );
}

function CandidateRow({ candidate, targets, canReview, canStage }: {
  candidate: LearningCandidate;
  targets: Array<{ id: string; name: string }>;
  canReview: boolean; canStage: boolean;
}) {
  const reviewMutation = useReviewCandidate();
  const { toast } = useToast();
  const createPackMutation = useCreatePosturePack();

  const [selectedTarget, setSelectedTarget] = useState<string>("");
  const [reviewDecision, setReviewDecision] = useState<"approved-for-preparation" | "rejected" | null>(null);
  const [reason, setReason] = useState("");
  const currentTarget = targets.some(target => target.id === selectedTarget) ? selectedTarget : "";

  const handleReview = (disposition: "approved-for-preparation" | "rejected") => {
    reviewMutation.mutate(
      { id: candidate.candidateId, disposition, reason, expectedDisposition: candidate.disposition },
      {
        onSuccess: () => {
          setReviewDecision(null);
          setReason("");
          toast({
            title: "Evidence Updated",
            description: `Candidate marked as ${disposition.replace("-", " ")}`,
          });
        },
        onError: (err) => {
          toast({
            title: "Update Failed",
            description: err.message,
            variant: "destructive",
          });
        },
      }
    );
  };

  const handleStagePack = () => {
    if (!currentTarget) return;
    createPackMutation.mutate(
      { candidateId: candidate.candidateId, targetId: currentTarget },
      {
        onSuccess: () => {
          toast({
            title: "Pack Staged",
            description: "Metadata pack staged. Nothing was activated, deployed or certified.",
          });
        },
        onError: (err) => {
          toast({
            title: "Staging Failed",
            description: err.message,
            variant: "destructive",
          });
        },
      }
    );
  };

  const statusColors = {
    "awaiting-review": "text-secondary border-secondary/30 bg-secondary/10",
    "approved-for-preparation": "text-primary border-primary/30 bg-primary/10",
    rejected: "text-destructive border-destructive/30 bg-destructive/10",
    "not-evidence-of-correctness": "text-muted-foreground border-border bg-muted",
  };

  return (
    <div className="flex flex-col gap-2 p-4 border-b border-border/30 hover:bg-card/40 transition-colors">
      <div className="flex flex-col lg:flex-row justify-between items-start gap-4">
        <div className="flex flex-col gap-1 min-w-0">
          <div className="flex items-center gap-2">
            <Shield className="w-3.5 h-3.5 text-accent" />
            <span className="text-xs font-bold text-foreground font-mono truncate">
              {candidate.sourceId}
            </span>
            <span
              className={`px-1.5 py-0.5 border rounded text-[9px] uppercase tracking-wider ${
                statusColors[candidate.disposition]
              }`}
            >
              {candidate.disposition}
            </span>
          </div>
          <div className="text-[10px] text-muted-foreground font-mono flex items-center gap-2 mt-1">
            <span className="text-muted-foreground/60">CLASS:</span>
            {candidate.sourceClass}
            <span className="text-muted-foreground/60 ml-2">STATUS:</span>
            <span data-testid={`status-evidence-${candidate.candidateId}`}>{candidate.evidenceStatus}</span>
            <span className="text-muted-foreground/60 ml-2">TYPE:</span>
            {candidate.sourceType}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canReview && (
            <>
              <button
                onClick={() => setReviewDecision("approved-for-preparation")}
                disabled={reviewMutation.isPending}
                className="flex items-center gap-1.5 px-2 py-1 text-[10px] uppercase tracking-widest font-bold font-mono bg-primary/10 text-primary border border-primary/30 hover:bg-primary/20 rounded transition-colors disabled:opacity-50"
                data-testid={`button-approve-${candidate.candidateId}`}
              >
                <Check className="w-3 h-3" /> Approve for preparation
              </button>
              <button
                onClick={() => setReviewDecision("rejected")}
                disabled={reviewMutation.isPending}
                className="flex items-center gap-1.5 px-2 py-1 text-[10px] uppercase tracking-widest font-bold font-mono bg-destructive/10 text-destructive border border-destructive/30 hover:bg-destructive/20 rounded transition-colors disabled:opacity-50"
                data-testid={`button-reject-${candidate.candidateId}`}
              >
                <X className="w-3 h-3" /> Reject
              </button>
            </>
          )}
          {candidate.disposition === "approved-for-preparation" && (
            <div className="flex items-center gap-2">
              <select
                className="bg-card/50 border border-border text-[10px] font-mono rounded px-2 py-1 text-foreground focus:ring-1 focus:ring-primary outline-none"
                value={currentTarget}
                aria-label={`Target for ${candidate.candidateId}`}
                onChange={(e) => setSelectedTarget(e.target.value)}
                data-testid={`select-target-${candidate.candidateId}`}
              >
                <option value="" disabled>Select Target</option>
                {targets.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              <button
                onClick={handleStagePack}
                 disabled={createPackMutation.isPending || !currentTarget || !canStage}
                className="flex items-center gap-1.5 px-2 py-1 text-[10px] uppercase tracking-widest font-bold font-mono bg-accent/10 text-accent border border-accent/30 hover:bg-accent/20 rounded transition-colors disabled:opacity-50"
                data-testid={`button-stage-${candidate.candidateId}`}
              >
                <FileArchive className="w-3 h-3" /> Stage Pack
              </button>
            </div>
          )}
        </div>
      </div>
      <details className="text-xs text-muted-foreground">
        <summary className="cursor-pointer text-primary">Inspect evidence and review record</summary>
        <p className="mt-2">References are metadata only. A stored reference or local diagnostic does not prove correctness, model training, production readiness or compliance.</p>
        <pre className="mt-2 whitespace-pre-wrap break-all">{JSON.stringify({
          evidenceRefs: candidate.evidenceRefs, sourceDigest: candidate.sourceDigest,
          dataHash: candidate.dataHash, configHash: candidate.configHash, modelHash: candidate.modelHash,
          review: candidate.reviewRecord,
        }, null, 2)}</pre>
      </details>
      {!canReview && <p className="text-xs text-muted-foreground">Review is read-only for this session. An evidence administrator must approve or reject.</p>}
      {candidate.disposition === "approved-for-preparation" && !targets.length &&
        <p className="text-xs text-secondary">No active owner-bound target is enrolled. Hub connection alone does not enroll a target; staging remains blocked.</p>}
      {reviewDecision && <div className="p-3 border border-border rounded text-xs space-y-2">
        <p>{reviewDecision === "rejected" ? "Reject this candidate for preparation?" : "Approve this candidate for preparation consideration only?"} This is not a correctness certification or authorization to deploy.</p>
        <label className="block">Review reason (optional)
          <textarea className="block w-full bg-background border border-border rounded p-2 mt-1"
            aria-label={`Review reason for ${candidate.candidateId}`} maxLength={1000}
            value={reason} onChange={event => setReason(event.target.value)} />
        </label>
        <button type="button" disabled={reviewMutation.isPending} className="border border-primary rounded px-2 py-1"
          onClick={() => handleReview(reviewDecision)}>
          {reviewMutation.isPending ? "Saving review…" : reviewDecision === "rejected" ? "Confirm rejection" : "Confirm preparation approval"}
        </button>
        <button type="button" className="ml-2 underline" onClick={() => setReviewDecision(null)}>Cancel review</button>
        {reviewMutation.isError && <p role="alert" className="text-destructive">{reviewMutation.error.message}</p>}
      </div>}
      {createPackMutation.isError && <p role="alert" className="text-destructive">{createPackMutation.error.message}</p>}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-2 bg-background/50 p-2.5 rounded border border-border/50 text-[10px] font-mono">
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground/60 uppercase tracking-widest">Candidate ID</span>
            <span className="text-accent" data-testid={`text-candidateid-${candidate.candidateId}`}>{candidate.candidateId}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground/60 uppercase tracking-widest">Scope</span>
            <span className="text-foreground">{candidate.ownerScope}</span>
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground/60 uppercase tracking-widest">Source Digest</span>
            <span className="text-foreground truncate max-w-[150px]" title={candidate.sourceDigest}>
              {candidate.sourceDigest}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground/60 uppercase tracking-widest">Data Hash</span>
            <span className="text-muted-foreground truncate max-w-[150px]">
              {candidate.dataHash || "unavailable"}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function PosturePackRow({
  pack,
  trials,
  canStage,
}: {
  pack: PosturePack;
  trials: CompressionTrial[];
  canStage: boolean;
}) {
  const trialMutation = useCreateCompressionTrial();
  const { toast } = useToast();

  const handleTrial = () => {
    trialMutation.mutate(pack.packId, {
      onSuccess: () => {
        toast({
          title: "Trial Recorded",
          description: "The staged metadata round trip was recorded. No pack was delivered or activated.",
        });
      },
      onError: (err) => {
        toast({
          title: "Trial Failed",
          description: err.message,
          variant: "destructive",
        });
      },
    });
  };

  const packTrials = trials.filter((t) => t.packId === pack.packId);

  return (
    <div className="flex flex-col gap-3 p-4 border-b border-border/30 hover:bg-card/40 transition-colors">
      <div className="flex justify-between items-start">
        <div className="flex flex-col min-w-0">
          <div className="flex items-center gap-2">
            <Server className="w-3.5 h-3.5 text-primary" />
            <span className="text-xs font-bold text-foreground font-mono truncate" data-testid={`text-packid-${pack.packId}`}>
              {pack.packId}
            </span>
            <span className="px-1.5 py-0.5 border rounded text-[9px] uppercase tracking-wider text-primary border-primary/30 bg-primary/10">
              {pack.receiptState}
            </span>
            {pack.readiness === "OBSERVED_READY" ? (
              <span className="px-1.5 py-0.5 border rounded text-[9px] uppercase tracking-wider text-[#00C8A0] border-[#00C8A0]/30 bg-[#00C8A0]/10">
                OBSERVED_READY
              </span>
            ) : (
              <span className="px-1.5 py-0.5 border rounded text-[9px] uppercase tracking-wider text-muted-foreground border-border bg-muted">
                NOT_OBSERVED
              </span>
            )}
          </div>
          <div className="text-[10px] text-muted-foreground font-mono flex items-center gap-2 mt-1">
            <span className="text-muted-foreground/60">CANDIDATE:</span>
            <span className="truncate max-w-[120px]">{pack.candidateId}</span>
            <span className="text-muted-foreground/60 ml-2">TARGET:</span>
            <span className="truncate max-w-[100px]">{pack.targetId}</span>
          </div>
        </div>
        <button
          onClick={handleTrial}
           disabled={trialMutation.isPending || !canStage || pack.currentCandidateDisposition !== "approved-for-preparation" || pack.integrity !== "checksum-verified"}
          className="flex items-center gap-1.5 px-2 py-1 text-[10px] uppercase tracking-widest font-bold font-mono bg-secondary/10 text-secondary border border-secondary/30 hover:bg-secondary/20 rounded transition-colors disabled:opacity-50 shrink-0"
          data-testid={`button-trial-${pack.packId}`}
        >
          <Zap className="w-3 h-3" /> Run Trial
        </button>
      </div>

      {packTrials.length > 0 && (
        <div className="bg-background/50 rounded border border-border/50 mt-1">
          <div className="border-b border-border/30 px-3 py-1.5 bg-card/30">
            <span className="text-[9px] font-mono text-muted-foreground/70 uppercase tracking-widest">
              Compression Trials
            </span>
          </div>
          <div className="divide-y divide-border/30">
            {packTrials.map((t) => (
              <div
                key={t.trialId}
                className="p-2.5 flex items-center justify-between text-[10px] font-mono"
              >
                <div className="flex items-center gap-4">
                  <span className="text-accent font-bold" data-testid={`text-trialid-${t.trialId}`}>
                    {t.trialId.substring(0, 8)}
                  </span>
                  <div className="flex gap-2">
                    <span className="text-muted-foreground">
                      {formatBytes(t.originalBytes)} →
                    </span>
                    <span className="text-primary font-bold">
                      {formatBytes(t.compressedBytes)}
                    </span>
                  </div>
                  <span className="text-secondary">
                    {t.originalBytes > 0 ? `${(Math.abs(t.originalBytes - t.compressedBytes) / t.originalBytes * 100).toFixed(1)}% ${t.compressedBytes <= t.originalBytes ? "SMALLER" : "LARGER"}` : "SIZE CHANGE UNAVAILABLE"}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-muted-foreground/60">{t.algorithm}</span>
                   {t.roundTrip === "passed" ? (
                    <span className="text-[#00C8A0] flex items-center gap-1">
                       <Check className="w-3 h-3" /> ROUND-TRIP PASS
                    </span>
                  ) : (
                    <span className="text-destructive flex items-center gap-1">
                      <X className="w-3 h-3" /> failed-round-trip
                    </span>
                  )}
                </div>
                {t.trialReceipt && (
                  <div className="mt-2 border-t border-white/5 pt-2 text-[9px] text-muted-foreground/60">
                    TRIAL RECEIPT: {t.trialReceipt.trialCompressedSha256.slice(0, 12)}…
                    {" · "}{t.trialReceipt.deliveryStatus}
                    {" · "}{t.trialReceipt.claimScope}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function GovernedEvidenceSection({ session }: { session?: LearningSession }) {
  return <GovernedLearningSessionContext.Provider value={session ?? evidenceSession(false)}>
    <GovernedEvidenceContent />
  </GovernedLearningSessionContext.Provider>;
}

function LoadState({ query, label }: {
  query: { isLoading: boolean; isError: boolean; error: Error | null; refetch: () => unknown };
  label: string;
}) {
  if (query.isLoading) return <p className="p-3 text-xs text-muted-foreground">Loading {label}…</p>;
  if (!query.isError) return null;
  return <div role="alert" className="p-3 text-xs text-destructive">
    {label} unavailable: {query.error?.message} <button type="button" className="underline" onClick={() => query.refetch()}>Retry {label}</button>
  </div>;
}

function GovernedEvidenceContent() {
  const candidateQuery = useCandidates();
  const packQuery = usePosturePacks();
  const trialQuery = useCompressionTrials();
  const censusQuery = useBundleCensus();
  const targetQuery = useLearningTargets();
  const candidates = candidateQuery.isError ? [] : candidateQuery.data?.candidates ?? [];
  const packs = packQuery.isError ? [] : packQuery.data ?? [];
  const trials = trialQuery.isError ? [] : trialQuery.data ?? [];
  const census = censusQuery.isError ? undefined : censusQuery.data;
  const targets = targetQuery.isError || targetQuery.data?.state !== "available" ? [] : targetQuery.data.targets;
  const canReview = !targetQuery.isError && targetQuery.data?.permissions?.canReview === true;
  const canStage = !targetQuery.isError && targetQuery.data?.permissions?.canStage === true;

  return (
    <div className="mt-8 flex flex-col gap-6">
      <div className="flex items-center gap-3 border-b border-border/60 pb-3">
        <Database className="w-5 h-5 text-accent" />
        <h2 className="text-lg font-display font-semibold tracking-wide text-foreground">
          Evidence Preparation & Analysis
        </h2>
      </div>
      <p className="text-xs text-muted-foreground">Review authorizes preparation consideration only. Staged packs are metadata snapshots, not deployed posture, approved codebooks, trained models or compliance certifications.</p>
      <LoadState query={targetQuery} label="targets and review permissions" />
      {targetQuery.data?.state === "unavailable" && <p role="alert" className="text-xs text-secondary">{targetQuery.data.reason}</p>}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 flex flex-col gap-6">
          <div className="min-h-[350px]">
            <SectionBlock
              title="Candidate Evidence Review"
              action={<button type="button" className="text-xs text-primary underline" onClick={() => { candidateQuery.refetch(); targetQuery.refetch(); }}>Refresh candidates</button>}
              isEmpty={!candidateQuery.isLoading && !candidateQuery.isError && !candidates.length && !candidateQuery.data?.sources.some(source => source.state === "unavailable")}
              emptyMsg="NO CANDIDATES OBSERVED FOR THIS OWNER"
            >
              <LoadState query={candidateQuery} label="candidates" />
              {(candidateQuery.isError ? [] : candidateQuery.data?.sources ?? []).filter(source => source.state === "unavailable").map(source =>
                <p key={source.source} role="status" className="px-4 py-1 text-xs text-secondary">{source.source}: unavailable; other available sources remain visible.</p>)}
              {!candidateQuery.isLoading && !candidateQuery.isError && !candidates.length &&
                <p className="px-4 py-2 text-xs text-muted-foreground">No candidates observed from available sources. Unavailable sources have not been checked.</p>}
              <p className="px-4 py-2 text-xs text-muted-foreground">Latest 100 stored candidates. Curated references and local health diagnostics are not evidence of full controls.</p>
              <div className="flex-1 overflow-y-auto max-h-[400px]">
                {candidates.map((c) => (
                  <CandidateRow key={c.candidateId} candidate={c} targets={targets} canReview={canReview} canStage={canStage} />
                ))}
              </div>
            </SectionBlock>
          </div>

          <div className="min-h-[350px]">
            <SectionBlock
              title="Staged Posture Packs"
              action={<button type="button" className="text-xs text-primary underline" onClick={() => { packQuery.refetch(); trialQuery.refetch(); }}>Refresh posture packs</button>}
              isEmpty={!packQuery.isLoading && !packQuery.isError && !trialQuery.isLoading && !trialQuery.isError && !packs.length}
              emptyMsg="NO PACKS STAGED"
            >
              <LoadState query={packQuery} label="posture packs" />
              <LoadState query={trialQuery} label="compression trials" />
              <div className="flex-1 overflow-y-auto max-h-[400px]">
                {packs.map((p) => (
                  <div key={p.packId}>
                    <PosturePackRow pack={p} trials={trials} canStage={canStage} />
                    <div className="px-4 pb-3 text-xs text-muted-foreground">
                      <p>Checksum: {p.integrity ?? "unavailable"} · Current candidate: {p.currentCandidateDisposition ?? "unavailable"}</p>
                      <p>Metadata trial only. Nothing is delivered or activated.</p>
                      {p.currentCandidateDisposition !== "approved-for-preparation" && <p className="text-secondary">Current preparation approval is absent; compression trials are blocked.</p>}
                      <details><summary className="cursor-pointer text-primary">Inspect staged manifest</summary>
                        <pre className="mt-2 whitespace-pre-wrap break-all">{JSON.stringify(p, null, 2)}</pre>
                      </details>
                    </div>
                  </div>
                ))}
              </div>
            </SectionBlock>
          </div>
        </div>

        <div className="flex flex-col gap-6">
          <div className="flex-1">
            <SectionBlock
              title="Bundle Census"
              isEmpty={!censusQuery.isLoading && !censusQuery.isError && (!census || census.state === "unavailable")}
              emptyMsg="CENSUS UNAVAILABLE"
            >
              <LoadState query={censusQuery} label="bundle census" />
              {census?.state === "observed" && census.report && (
                <div className="p-4 flex flex-col gap-5 overflow-y-auto max-h-[770px]">
                  <div className="bg-primary/10 border border-primary/30 p-4 rounded-lg flex flex-col gap-1 items-center justify-center shadow-[inset_0_0_20px_rgba(0,229,255,0.05)] text-center">
                    <span className="text-[10px] font-mono text-primary uppercase tracking-widest">
                      Total Analyzed Footprint
                    </span>
                    <span className="text-3xl font-display font-bold text-foreground">
                      {formatBytes(census.report.total.bytes)}
                    </span>
                    <span className="text-[11px] font-mono text-muted-foreground">
                       Across {census.report.total.files.toLocaleString()} files
                    </span>
                  </div>

                  <div className="flex flex-col gap-2">
                    <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest border-b border-border/50 pb-1">
                      Category Distribution
                    </span>
                    {Object.entries(census.report.categories).map(([cat, stats]) => (
                      <div key={cat} className="flex justify-between items-end gap-2 text-[10px] font-mono bg-card/30 p-2 rounded">
                        <div className="flex flex-col">
                          <span className="text-foreground capitalize">{cat}</span>
                          <span className="text-muted-foreground/60">{stats.files} files</span>
                        </div>
                        <span className="text-accent font-bold">
                          {formatBytes(stats.bytes)}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-col gap-2">
                    <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest border-b border-border/50 pb-1">
                      Largest Contributors
                    </span>
                    {census.report.largestContributors.map((item, idx) => (
                      <div key={idx} className="flex justify-between items-center gap-2 text-[10px] font-mono bg-card/30 p-2 rounded">
                        <span
                          className="text-muted-foreground truncate max-w-[180px]"
                          title={item.path}
                        >
                          {item.path.split("/").pop()}
                        </span>
                        <span className="text-secondary shrink-0">
                          {formatBytes(item.bytes)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </SectionBlock>
          </div>
        </div>
      </div>
    </div>
  );
}
