import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Shield, Download, ChevronDown, ChevronUp, RefreshCw,
  CheckCircle2, AlertCircle, Loader2, Hash,
  Clock, FileText,
} from 'lucide-react';
import { apiHeaders, getApiBase } from '@/lib/api';
import { getToken } from '@/lib/auth';

// ── Types ─────────────────────────────────────────────────────────────────────

interface DomainMeta {
  id: string;
  label: string;
  desc: string;
}

interface EvidencePackage {
  packageId: string;
  snapshotId: string;
  generatedAt: string;
  generatedBy: string;
  domain: string;
  label: string;
  description: string;
  scope: { type: string; ownerScopeId: string };
  content: {
    sourceCounts: { total: number; built: number; proposed: number; synthetic: number };
    evidenceCount: number;
    reviewedCount: number;
    unreviewedCount: number;
    observations: Array<Record<string, unknown>>;
    reviews: Array<Record<string, unknown>>;
    failures: Array<{ sourceId: string; detail: string }>;
    freshness: {
      capturedAt: string;
      newestObservedAt: string | null;
      status: string;
      receipt: null;
      limitation: string;
    };
    sources: Array<{
      id: string;
      status: 'Built' | 'Proposed' | 'Synthetic';
      transportStatus: 'available' | 'failed' | 'not-integrated';
      recordCount: number;
      capturedAt: string;
      observedAt: string | null;
      limitations: string[];
      failure?: string;
    }>;
    limitations: string[];
    assessmentStatus: string;
  };
  integrity: {
    algorithm: string;
    digestBasisVersion: string;
    digestScope: string;
    fullDigest: string;
    signature: { status: string; algorithm: string | null; keyId: string | null };
  };
  disclaimer: string;
}

// ── Fetchers ──────────────────────────────────────────────────────────────────

function packageHeaders(): Record<string, string> {
  const token = getToken();
  return apiHeaders(token ? { Authorization: `Bearer ${token}` } : {});
}

async function fetchDomains(): Promise<DomainMeta[]> {
  const base = getApiBase();
  const res = await fetch(`${base}/api/evidence-packages`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json() as { packages: DomainMeta[] };
  return data.packages;
}

async function fetchPackage(domain: string): Promise<EvidencePackage> {
  const base = getApiBase();
  const res = await fetch(`${base}/api/evidence-packages/${domain}?preview=1`, {
    headers: packageHeaders(),
    credentials: 'include',
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(res.status === 401 ? 'Sign in to generate an owner-scoped snapshot.' : `HTTP ${res.status}`);
  return res.json() as Promise<EvidencePackage>;
}

interface VerificationResult {
  snapshotId: string;
  valid: boolean;
  hashVerified: boolean;
  expectedDigest: string;
  actualDigest: string;
  signatureStatus: string;
  signatureVerified: boolean;
  scopeVerified: boolean;
  digestBasisVersion: string;
  checkedAt: string;
}

async function verifyPackage(snapshotId: string): Promise<VerificationResult> {
  const res = await fetch(`${getApiBase()}/api/evidence-packages/snapshots/${encodeURIComponent(snapshotId)}/verify`, {
    headers: packageHeaders(),
    credentials: 'include',
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(res.status === 404 ? 'Snapshot not found for this signed-in owner.' : `HTTP ${res.status}`);
  return res.json() as Promise<VerificationResult>;
}

function downloadPackage(packageData: EvidencePackage): void {
  const blob = new Blob([JSON.stringify(packageData, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `gp-evidence-${packageData.domain}-${packageData.snapshotId}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
}

// ── Sub-components ────────────────────────────────────────────────────────────

function ScoreBar({ value }: { value: string }) {
  const n = parseFloat(value);
  if (Number.isNaN(n)) return <span className="text-primary font-mono font-bold">{value}</span>;
  const pct = Math.min(n, 100);
  const color = pct >= 90 ? 'bg-emerald-500' : pct >= 75 ? 'bg-yellow-500' : 'bg-red-500';
  return (
    <div className="flex items-center gap-3">
      <div className="flex-1 h-1.5 bg-border rounded-full overflow-hidden">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-primary font-mono font-bold text-sm w-14 text-right">{value}</span>
    </div>
  );
}

function ContentSection({ content }: { content: Record<string, unknown> }) {
  // Score display
  const score = content.score as Record<string, unknown> | undefined;
  const overallScores = content.overallScores as Array<Record<string, unknown>> | undefined;
  const domainSummary = content.domainSummary as Array<Record<string, unknown>> | undefined;
  const familyCoverage = content.familyCoverage as Array<Record<string, unknown>> | undefined;
  const standardsCoverage = content.standardsCoverage as Array<Record<string, unknown>> | undefined;
  const requirementsCoverage = content.requirementsCoverage as Array<Record<string, unknown>> | undefined;
  const controlsCoverage = content.controlsCoverage as Array<Record<string, unknown>> | undefined;
  const gpChains = content.gpChains as Array<Record<string, unknown>> | undefined;
  const practiceEvidence = content.practiceEvidence as Array<Record<string, unknown>> | undefined;
  const platformComponents = content.platformComponents as Array<Record<string, unknown>> | undefined;
  const gpInventory = content.gpInventory as Record<string, unknown> | undefined;

  return (
    <div className="space-y-6">

      {/* Top-level score */}
      {score && (
        <div className="bg-background/60 border border-border/60 rounded-lg p-4">
          <div className="text-xs text-muted-foreground uppercase tracking-wider mb-3 font-mono">Posture Score</div>
          <div className="grid grid-cols-2 gap-2 text-sm">
            {Object.entries(score).map(([k, v]) =>
              typeof v === 'string' || typeof v === 'number' ? (
                <div key={k} className="flex flex-col gap-1">
                  <span className="text-xs text-muted-foreground capitalize">{k.replace(/([A-Z])/g, ' $1')}</span>
                  {k === 'percent' || String(v).endsWith('%')
                    ? <ScoreBar value={String(v).endsWith('%') ? String(v) : `${v}%`} />
                    : <span className="font-mono text-foreground text-sm">{String(v)}</span>}
                </div>
              ) : null,
            )}
          </div>
          {typeof score.note === 'string' && (
            <p className="text-xs text-muted-foreground mt-3 italic border-t border-border/40 pt-3">{score.note}</p>
          )}
        </div>
      )}

      {/* GP Inventory (platform-full) */}
      {gpInventory && (
        <div className="bg-primary/5 border border-primary/20 rounded-lg p-4">
          <div className="text-xs text-muted-foreground uppercase tracking-wider mb-3 font-mono">GP Inventory</div>
          <div className="grid grid-cols-2 gap-3 text-sm">
            {Object.entries(gpInventory).map(([k, v]) =>
              typeof v === 'string' ? (
                <div key={k}>
                  <div className="text-xs text-muted-foreground capitalize mb-0.5">{k.replace(/([A-Z])/g, ' $1')}</div>
                  <div className="font-semibold text-foreground">{v}</div>
                </div>
              ) : null,
            )}
          </div>
        </div>
      )}

      {/* Overall scores (platform-full) */}
      {overallScores && (
        <div>
          <div className="text-xs text-muted-foreground uppercase tracking-wider mb-3 font-mono">Framework Coverage</div>
          <div className="space-y-2">
            {overallScores.map((row, i) => (
              <div key={i} className="flex items-center gap-3 text-sm">
                <span className="text-foreground w-48 shrink-0 truncate">{String(row.framework ?? '')}</span>
                <ScoreBar value={String(row.score ?? '')} />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Platform components */}
      {platformComponents && (
        <div>
          <div className="text-xs text-muted-foreground uppercase tracking-wider mb-3 font-mono">Platform Components</div>
          <div className="grid sm:grid-cols-2 gap-2">
            {platformComponents.map((c, i) => (
              <div key={i} className="bg-background/50 border border-border/50 rounded p-3 text-xs">
                <div className="font-semibold text-primary mb-1">{String(c.component ?? '')}</div>
                <div className="text-muted-foreground">{String(c.role ?? '')}</div>
                <div className="text-emerald-400 mt-1 font-mono">{String(c.status ?? '')}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* GP chains */}
      {gpChains && gpChains.length > 0 && (
        <div>
          <div className="text-xs text-muted-foreground uppercase tracking-wider mb-3 font-mono">GP Chain Families</div>
          <div className="space-y-2">
            {gpChains.map((chain, i) => (
              <div key={i} className="flex items-start gap-3 bg-background/40 border border-border/40 rounded p-3 text-xs">
                <span className="text-primary font-mono font-bold shrink-0">{String(chain.family ?? '')}</span>
                <div className="min-w-0">
                  <span className="text-muted-foreground">{String(chain.patents ?? chain.standards ?? '')}</span>
                  {!!chain.note && <p className="text-foreground/70 mt-1">{String(chain.note)}</p>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Practice evidence (CMMC L1) */}
      {practiceEvidence && (
        <div>
          <div className="text-xs text-muted-foreground uppercase tracking-wider mb-3 font-mono">Practice Evidence</div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-border/40">
                  <th className="text-left py-2 pr-3 text-muted-foreground font-mono">Practice</th>
                  <th className="text-left py-2 pr-3 text-muted-foreground font-mono">Domain</th>
                  <th className="text-left py-2 pr-3 text-muted-foreground font-mono">Status</th>
                  <th className="text-left py-2 text-muted-foreground font-mono">Receipt</th>
                </tr>
              </thead>
              <tbody>
                {practiceEvidence.map((p, i) => (
                  <tr key={i} className="border-b border-border/20 hover:bg-muted/20">
                    <td className="py-1.5 pr-3 font-mono text-primary">{String(p.id ?? '')}</td>
                    <td className="py-1.5 pr-3 text-foreground">{String(p.domain ?? '')}</td>
                    <td className="py-1.5 pr-3">
                      <span className={`font-mono font-bold ${String(p.status) === 'PASS' ? 'text-emerald-400' : 'text-muted-foreground'}`}>
                        {String(p.status ?? '')}
                      </span>
                    </td>
                    <td className="py-1.5 font-mono text-primary/80">{String(p.gpReceipt ?? '')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Domain summary (CMMC L2) */}
      {domainSummary && (
        <div>
          <div className="text-xs text-muted-foreground uppercase tracking-wider mb-3 font-mono">Domain Summary</div>
          <div className="space-y-1.5">
            {domainSummary.map((d, i) => (
              <div key={i} className="flex items-center gap-3 text-xs">
                <span className="text-foreground/80 w-56 shrink-0 truncate">{String(d.domain ?? '')}</span>
                <ScoreBar value={String(d.score ?? '')} />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Family coverage (FedRAMP) */}
      {familyCoverage && (
        <div>
          <div className="text-xs text-muted-foreground uppercase tracking-wider mb-3 font-mono">Family Coverage</div>
          <div className="space-y-1.5">
            {familyCoverage.map((f, i) => (
              <div key={i} className="flex items-center gap-3 text-xs">
                <span className="text-foreground/80 w-56 shrink-0 truncate">{String(f.family ?? '')}</span>
                <ScoreBar value={String(f.score ?? '')} />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Standards coverage (NERC CIP) */}
      {standardsCoverage && (
        <div>
          <div className="text-xs text-muted-foreground uppercase tracking-wider mb-3 font-mono">Standards Coverage</div>
          <div className="space-y-2">
            {standardsCoverage.map((s, i) => (
              <div key={i} className="bg-background/40 border border-border/40 rounded p-2 text-xs flex items-start gap-3">
                <span className="text-primary font-mono font-bold shrink-0 w-24">{String(s.id ?? '')}</span>
                <div className="min-w-0 flex-1">
                  <div className="text-foreground mb-1">{String(s.title ?? '')}</div>
                  <ScoreBar value={String(s.score ?? '')} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Requirements coverage (Nuclear NRC) */}
      {requirementsCoverage && (
        <div>
          <div className="text-xs text-muted-foreground uppercase tracking-wider mb-3 font-mono">Requirements Coverage</div>
          <div className="space-y-2">
            {requirementsCoverage.map((r, i) => (
              <div key={i} className="bg-background/40 border border-border/40 rounded p-3 text-xs">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-primary font-mono font-bold">{String(r.ref ?? '')}</span>
                  <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                  <span className="text-emerald-400 font-mono">{String(r.status ?? '')}</span>
                </div>
                <div className="text-foreground font-semibold mb-1">{String(r.title ?? '')}</div>
                <div className="text-muted-foreground">{String(r.mechanism ?? '')}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Controls coverage (cATO) */}
      {controlsCoverage && (
        <div>
          <div className="text-xs text-muted-foreground uppercase tracking-wider mb-3 font-mono">Controls Coverage</div>
          <div className="space-y-2">
            {controlsCoverage.map((c, i) => (
              <div key={i} className="flex items-start gap-3 bg-background/40 border border-border/40 rounded p-2 text-xs">
                <span className="text-primary font-mono font-bold w-10 shrink-0">{String(c.id ?? '')}</span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="text-foreground font-medium">{String(c.title ?? '')}</span>
                    <span className={`font-mono text-[10px] px-1 rounded ${String(c.status) === 'MET' ? 'bg-emerald-900/40 text-emerald-400' : 'bg-yellow-900/40 text-yellow-400'}`}>
                      {String(c.status ?? '')}
                    </span>
                  </div>
                  <div className="text-muted-foreground">{String(c.note ?? '')}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function EvidenceDetail({ packageData }: { packageData: EvidencePackage }) {
  const { content } = packageData;
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          ['Sources', content.sourceCounts.total],
          ['Observed records', content.evidenceCount],
          ['Reviewer-verified links', content.reviewedCount],
          ['Unverified review links', content.unreviewedCount],
        ].map(([label, value]) => (
          <div key={label} className="bg-background/50 border border-border/50 rounded p-3">
            <div className="text-xs text-muted-foreground mb-1">{label}</div>
            <div className="font-mono text-lg font-semibold text-foreground">{value}</div>
          </div>
        ))}
      </div>

      <div className="bg-background/40 border border-border/50 rounded-lg p-4">
        <div className="flex items-center gap-2 mb-3">
          <FileText className="w-4 h-4 text-primary" />
          <h3 className="text-sm font-semibold text-foreground">Collected source adapters</h3>
        </div>
        <div className="space-y-3">
          {content.sources.map(source => (
            <div key={source.id} className="border border-border/50 rounded p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs text-foreground">{source.id}</span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-mono ${
                  source.status === 'Built' && source.transportStatus === 'available'
                    ? 'bg-emerald-900/30 text-emerald-300'
                    : 'bg-amber-900/30 text-amber-300'
                }`}>
                  {source.status} · {source.transportStatus}
                </span>
                <span className="text-xs text-muted-foreground">{source.recordCount} records</span>
              </div>
              <div className="mt-2 text-[11px] text-muted-foreground font-mono">
                Captured {new Date(source.capturedAt).toLocaleString()}
                {source.observedAt ? ` · newest observation ${new Date(source.observedAt).toLocaleString()}` : ' · no observation timestamp'}
              </div>
              {source.failure && <p className="mt-2 text-xs text-red-300">{source.failure}</p>}
              {source.limitations.map((limitation, i) => (
                <p key={i} className="mt-2 text-xs text-amber-200/80">{limitation}</p>
              ))}
            </div>
          ))}
        </div>
      </div>

      <div className="bg-background/40 border border-border/50 rounded-lg p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-foreground">Evidence observations</h3>
          <span className="text-xs text-muted-foreground">Showing {Math.min(content.observations.length, 40)} of {content.observations.length}</span>
        </div>
        {content.observations.length === 0 ? (
          <p className="text-sm text-muted-foreground">No evidence observations were returned by the available source adapters.</p>
        ) : (
          <div className="space-y-2 max-h-96 overflow-auto">
            {content.observations.slice(0, 40).map((record, i) => (
              <div key={`${String(record.sourceId)}-${i}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border/30 pb-2 text-xs">
                <span className="font-mono text-primary">{String(record.sourceId ?? '')}</span>
                <span className="text-foreground">{String(record.artifactId ?? record.runId ?? record.recordId ?? record.receiptId ?? (record.projectId ? `Project ${record.projectId}` : 'Observation'))}</span>
                {!!record.clientId && <span className="font-mono text-muted-foreground">Client {String(record.clientId)}</span>}
                {!!record.observationStatus && <span className="font-mono text-amber-300">{String(record.observationStatus)}</span>}
                {!!record.actorIdentityRecorded && <span className="text-muted-foreground">Operator identity recorded</span>}
                {!!record.controlId && <span className="font-mono text-muted-foreground">{String(record.controlId)}</span>}
                {!!record.reviewState && <span className="font-mono text-amber-300">Review: {String(record.reviewState)}</span>}
                {!!record.reviewStatus && (
                  <span className={`font-mono ${record.reviewStatus === 'reviewer_identity_recorded' ? 'text-emerald-300' : 'text-red-300'}`}>
                    Review check: {String(record.reviewStatus)}
                  </span>
                )}
                {!!record.reviewedBy && <span className="text-muted-foreground">Reviewed by {String(record.reviewedBy)}</span>}
                {!!record.reviewedAt && <span className="font-mono text-muted-foreground">Reviewed {new Date(String(record.reviewedAt)).toLocaleString()}</span>}
                {!!record.status && <span className="font-mono text-muted-foreground">Status: {String(record.status)}</span>}
                {'terminalVerified' in record && (
                  <span className="font-mono text-amber-300">
                    Source terminalVerified flag: {String(record.terminalVerified)}
                    {record.terminalHash ? ` · ${String(record.terminalHash).slice(0, 16)}…` : ' · no terminal hash'}
                  </span>
                )}
                {!!record.sha256 && <span className="font-mono text-muted-foreground">SHA-256 {String(record.sha256).slice(0, 16)}…</span>}
                {!!record.outputHash && <span className="font-mono text-muted-foreground">Output {String(record.outputHash).slice(0, 16)}…</span>}
                {!!record.observationDigest && <span className="font-mono text-muted-foreground">Metadata digest {String(record.observationDigest).slice(0, 16)}… (not a signature)</span>}
                {!!record.failureReason && <span className="text-red-300">Failure: {String(record.failureReason)}</span>}
                {!!record.lastReplayError && <span className="text-red-300">Replay failure: {String(record.lastReplayError)}</span>}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="bg-amber-950/20 border border-amber-800/40 rounded-lg p-4">
        <div className="text-xs uppercase tracking-wider font-mono text-amber-200 mb-2">Limitations and assessment state</div>
        <p className="text-xs text-amber-100/80 mb-2">
          Assessment status: <strong>{content.assessmentStatus}</strong>. Freshness status: <strong>{content.freshness.status}</strong>.
          No source completion, control MET, or current-freshness conclusion is inferred.
        </p>
        <p className="text-xs text-muted-foreground mb-2 font-mono">
          Captured {new Date(content.freshness.capturedAt).toLocaleString()}
          {content.freshness.newestObservedAt
            ? ` · newest source observation ${new Date(content.freshness.newestObservedAt).toLocaleString()}`
            : ' · no source observation timestamp'}
        </p>
        <p className="text-xs text-muted-foreground mb-2">{content.freshness.limitation}</p>
        {content.limitations.map((limitation, i) => <p key={i} className="text-xs text-muted-foreground mt-1">• {limitation}</p>)}
        {content.failures.map((failure, i) => (
          <p key={i} className="text-xs text-red-300 mt-2">{failure.sourceId}: {failure.detail}</p>
        ))}
      </div>
    </div>
  );
}

// ── Package card ──────────────────────────────────────────────────────────────

function PackageCard({ domain }: { domain: DomainMeta }) {
  const [open, setOpen] = useState(false);
  const [authRevision, setAuthRevision] = useState(0);
  const [verification, setVerification] = useState<VerificationResult | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const authPartition = getToken()?.slice(-16) ?? 'anonymous';

  useEffect(() => {
    const onAuthChanged = () => {
      setVerification(null);
      setVerifyError(null);
      setAuthRevision(value => value + 1);
    };
    window.addEventListener('gp-auth-changed', onAuthChanged);
    return () => window.removeEventListener('gp-auth-changed', onAuthChanged);
  }, []);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['evidence-package', domain.id, authPartition, authRevision],
    queryFn: () => fetchPackage(domain.id),
    enabled: open,
    staleTime: 0,
    gcTime: 0,
  });

  const checkIntegrity = async () => {
    if (!data) return;
    setVerification(null);
    setVerifyError(null);
    try {
      setVerification(await verifyPackage(data.snapshotId));
    } catch (error) {
      setVerifyError(error instanceof Error ? error.message : 'Verification unavailable.');
    }
  };

  return (
    <motion.div
      layout
      className="bg-card border border-border rounded-lg overflow-hidden hover:border-primary/40 transition-colors"
    >
      {/* Header row */}
      <button
        onClick={() => setOpen(o => {
          if (!o) {
            setVerification(null);
            setVerifyError(null);
          }
          return !o;
        })}
        className="w-full flex items-start gap-4 p-5 text-left group"
      >
        <div className="p-2.5 bg-primary/10 rounded-lg shrink-0 mt-0.5">
          <FileText className="w-5 h-5 text-primary" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="font-semibold text-foreground text-base mb-1">{domain.label}</div>
          <div className="text-sm text-muted-foreground leading-relaxed">{domain.desc}</div>
          <div className="mt-2 flex items-center gap-2">
            <span className="text-xs font-mono text-primary/70 bg-primary/5 border border-primary/20 px-2 py-0.5 rounded">
              {domain.id}
            </span>
          </div>
        </div>
        <div className="shrink-0 flex items-center gap-2 pl-2">
          {open ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
        </div>
      </button>

      {/* Expanded panel */}
      <AnimatePresence>
        {open && (
          <motion.div
            key="panel"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: 'easeInOut' }}
            className="overflow-hidden"
          >
            <div className="border-t border-border/60 p-5">
              {isLoading && (
                <div className="flex items-center gap-3 text-muted-foreground py-6 justify-center">
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span className="text-sm">Generating evidence package…</span>
                </div>
              )}

              {isError && (
                <div className="flex items-center gap-3 text-red-400 py-4">
                  <AlertCircle className="w-5 h-5 shrink-0" />
                  <span className="text-sm">Failed to load package.</span>
                  <button onClick={() => refetch()} className="ml-auto text-xs underline hover:no-underline">Retry</button>
                </div>
              )}

              {data && (
                <div className="space-y-5">
                  {/* Package metadata */}
                  <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="bg-background/50 border border-border/50 rounded p-3">
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-1.5">
                        <Hash className="w-3 h-3" /> Package ID
                      </div>
                      <div className="font-mono text-xs text-primary break-all">{data.packageId}</div>
                    </div>
                    <div className="bg-background/50 border border-border/50 rounded p-3">
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-1.5">
                        <Clock className="w-3 h-3" /> Generated
                      </div>
                      <div className="font-mono text-xs text-foreground">{new Date(data.generatedAt).toLocaleString()}</div>
                    </div>
                    <div className="bg-background/50 border border-border/50 rounded p-3">
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-1.5">
                        <Shield className="w-3 h-3" /> Full SHA-256 digest
                      </div>
                      <div className="font-mono text-[10px] text-primary/80 break-all">{data.integrity.fullDigest}</div>
                    </div>
                    <div className="bg-background/50 border border-border/50 rounded p-3">
                      <div className="text-xs text-muted-foreground mb-1.5">Immutable snapshot</div>
                      <div className="font-mono text-[10px] text-foreground break-all">{data.snapshotId}</div>
                    </div>
                  </div>

                  <div className="bg-background/30 border border-border/40 rounded p-3 text-xs text-muted-foreground">
                    Owner scope: <span className="font-mono text-foreground">{data.scope.type} · {data.scope.ownerScopeId}</span>
                    <span className="mx-2">·</span>
                    Assessment: <span className="font-mono text-amber-300">{data.content.assessmentStatus}</span>
                    <span className="mx-2">·</span>
                    Signature: <span className="font-mono text-amber-300">{data.integrity.signature.status}</span>
                  </div>

                  <EvidenceDetail packageData={data} />

                  <div className="rounded border border-border/50 bg-background/40 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-semibold text-foreground">Snapshot integrity</div>
                        <div className="text-xs text-muted-foreground mt-1">
                          {data.integrity.algorithm} · {data.integrity.digestBasisVersion}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={checkIntegrity}
                        className="px-3 py-2 border border-primary/30 rounded text-xs text-primary hover:bg-primary/10"
                      >
                        Verify stored snapshot
                      </button>
                    </div>
                    {verification && (
                      <div className={`mt-3 text-xs ${verification.valid ? 'text-emerald-300' : 'text-red-300'}`}>
                        <p>{verification.hashVerified ? 'Hash matches the complete stored package.' : 'Hash mismatch or owner scope mismatch.'}</p>
                        <p className="mt-1">Signature: {verification.signatureVerified ? 'verified' : 'not signed'} (hash verification is not signature verification).</p>
                        <p className="mt-1 font-mono break-all">Expected: {verification.expectedDigest}</p>
                        <p className="font-mono break-all">Stored: {verification.actualDigest}</p>
                      </div>
                    )}
                    {verifyError && <p className="mt-3 text-xs text-red-300">{verifyError}</p>}
                  </div>

                  {/* Disclaimer */}
                  <div className="text-xs text-muted-foreground/70 italic border-t border-border/40 pt-4 leading-relaxed">
                    {data.disclaimer}
                  </div>

                  {/* Download CTA */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <span className="text-xs text-muted-foreground font-mono">{data.integrity.digestScope}</span>
                    <button
                      type="button"
                      onClick={() => downloadPackage(data)}
                      className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground text-sm font-semibold rounded hover:bg-primary/90 transition-all"
                    >
                      <Download className="w-4 h-4" />
                      Download this snapshot
                    </button>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function Packages() {
  const { data: domains, isLoading, isError, refetch } = useQuery({
    queryKey: ['evidence-domains'],
    queryFn: fetchDomains,
    staleTime: 10 * 60 * 1000,
  });

  return (
    <div className="min-h-screen pt-16">
      {/* Hero */}
      <section className="py-16 border-b border-border/50 bg-card/20">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <span className="inline-block px-4 py-1.5 rounded-full border border-primary/30 bg-primary/10 text-primary text-xs font-mono uppercase tracking-wider mb-4">
              Authenticated Evidence Snapshots
            </span>
            <h1 className="text-4xl sm:text-5xl font-bold tracking-tight mb-4">
              Compliance <span className="text-primary italic" style={{ fontFamily: 'Georgia, serif' }}>Evidence</span>
            </h1>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              Owner-bound snapshots of the evidence adapters that actually returned data. Each package shows source gaps, review metadata, freshness limitations, and a complete SHA-256 digest; a digest is not a signature or assessment.
            </p>
          </motion.div>
        </div>
      </section>

      {/* Package grid */}
      <section className="py-12">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">

          {/* Status bar */}
          <div className="flex items-center justify-between mb-6">
            <div className="text-sm text-muted-foreground">
              {isLoading ? (
                <span className="flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Loading packages…</span>
              ) : isError ? (
                <span className="flex items-center gap-2 text-red-400"><AlertCircle className="w-4 h-4" /> Failed to load package list</span>
              ) : (
                <span className="flex items-center gap-2 text-emerald-400">
                  <CheckCircle2 className="w-4 h-4" />
                  {domains?.length ?? 0} evidence packages available
                </span>
              )}
            </div>
            <button
              onClick={() => refetch()}
              className="flex items-center gap-2 px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground border border-border/50 rounded hover:bg-muted/40 transition-all"
            >
              <RefreshCw className="w-3 h-3" /> Refresh
            </button>
          </div>

          {/* Cards */}
          {isError && (
            <div className="text-center py-16 text-muted-foreground">
              <AlertCircle className="w-12 h-12 mx-auto mb-4 text-red-400/60" />
              <p className="text-lg font-medium mb-2">API unavailable</p>
              <p className="text-sm">The evidence package service is unreachable. Ensure the API server is running.</p>
              <button onClick={() => refetch()} className="mt-4 px-4 py-2 bg-primary text-primary-foreground rounded text-sm font-semibold hover:bg-primary/90 transition-all">
                Retry
              </button>
            </div>
          )}

          {isLoading && (
            <div className="space-y-4">
              {[...Array(4)].map((_, i) => (
                <div key={i} className="bg-card border border-border rounded-lg p-5 animate-pulse">
                  <div className="flex gap-4">
                    <div className="w-10 h-10 bg-muted/40 rounded-lg shrink-0" />
                    <div className="flex-1 space-y-2">
                      <div className="h-4 bg-muted/40 rounded w-48" />
                      <div className="h-3 bg-muted/30 rounded w-72" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {domains && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.4 }}
              className="space-y-4"
            >
              {domains.map((domain, i) => (
                <motion.div
                  key={domain.id}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, delay: i * 0.06 }}
                >
                  <PackageCard domain={domain} />
                </motion.div>
              ))}
            </motion.div>
          )}

          {/* Note */}
          {domains && (
            <p className="mt-8 text-xs text-muted-foreground/60 text-center italic leading-relaxed">
              Evidence observations and control links are not proof of implementation, a MET determination, or certification.
              The package digest covers the complete snapshot and is distinct from a digital signature. Unsupported adapters and partial collection failures are shown as limitations.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
