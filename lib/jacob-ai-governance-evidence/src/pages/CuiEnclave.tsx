import React, { useState, useRef } from 'react';
import { Link } from 'wouter';
import { getToken, decodeTokenPayload } from '@/lib/auth';
import {
  Lock, FileText, Send, Users, Key, Download, CheckCircle2,
  AlertTriangle, Fingerprint, Activity, Clock, FileArchive, Eye, LockKeyhole, FileKey, Shield, RefreshCw, X, FileUp, FileSearch, ShieldCheck, Map
} from 'lucide-react';
import {
  useCuiStatus, useCuiPosture, useCuiDocuments, useCuiTransfers, useCuiRecipients,
  useIngestDocument, useApproveAnalysis, useMapDocument, useReviewDocument,
  useSealDocument, useTransferDocument, useRevokeTransfer, useRotateKey,
  useAcknowledgeTransfer, exportEvidence
} from '@/hooks/use-cui-enclave';

// --- Utility Components ---

const Badge = ({ children, variant = 'default', className = '' }: any) => {
  const base = "inline-flex items-center rounded px-2 py-0.5 text-xs font-medium font-mono";
  const variants: Record<string, string> = {
    default: "bg-muted text-muted-foreground border border-border/40",
    success: "bg-emerald-500/10 text-emerald-400 border border-emerald-500/30",
    warning: "bg-amber-500/10 text-amber-400 border border-amber-500/30",
    danger: "bg-red-500/10 text-red-400 border border-red-500/30",
    info: "bg-sky-500/10 text-sky-400 border border-sky-500/30",
    purple: "bg-violet-500/10 text-violet-400 border border-violet-500/30"
  };
  return <span className={`${base} ${variants[variant] || variants.default} ${className}`}>{children}</span>;
};

const Modal = ({ isOpen, onClose, title, children }: any) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm">
      <div className="relative w-full max-w-lg p-6 bg-card border border-border/60 rounded-xl shadow-2xl animate-fade-up">
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-lg font-semibold tracking-tight">{title}</h3>
          <button onClick={onClose} className="p-1 rounded hover:bg-muted/50 text-muted-foreground transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
};

// --- Formatters ---

const formatBytes = (bytes: number) => {
  if (!bytes) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
};

const truncateHash = (hash: string | undefined | null) => {
  if (!hash) return 'N/A';
  return `${hash.slice(0, 8)}...${hash.slice(-8)}`;
};

const fileToBase64 = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => {
      const result = reader.result as string;
      const b64 = result.split(',')[1];
      resolve(b64);
    };
    reader.onerror = error => reject(error);
  });

type CheckState = 'ready' | 'checking' | 'attention' | 'blocked';

const checkStateLabel: Record<CheckState, string> = {
  ready: 'READY',
  checking: 'CHECKING',
  attention: 'ACTION NEEDED',
  blocked: 'BLOCKED',
};

const checkStateClass: Record<CheckState, string> = {
  ready: 'border-emerald-500/25 bg-emerald-500/5',
  checking: 'border-sky-500/25 bg-sky-500/5',
  attention: 'border-amber-500/25 bg-amber-500/5',
  blocked: 'border-red-500/25 bg-red-500/5',
};

const checkStateTextClass: Record<CheckState, string> = {
  ready: 'text-emerald-400',
  checking: 'text-sky-400',
  attention: 'text-amber-400',
  blocked: 'text-red-400',
};

function ReadinessIcon({ state }: { state: CheckState }) {
  if (state === 'ready') return <CheckCircle2 className="w-4 h-4 text-emerald-400" />;
  if (state === 'checking') return <RefreshCw className="w-4 h-4 text-sky-400 animate-spin" />;
  return <AlertTriangle className={`w-4 h-4 ${checkStateTextClass[state]}`} />;
}

// --- Page Component ---

export default function CuiEnclave() {
  const token = getToken();
  const payload = token ? decodeTokenPayload(token) : null;
  const isAdmin = payload?.isAdmin ?? false;

  const [activeTab, setActiveTab] = useState<'documents' | 'transfers' | 'recipients'>('documents');
  const [expandedDoc, setExpandedDoc] = useState<string | null>(null);

  // Queries
  const { data: statusData, isLoading: statusLoading, isError: statusError, error: statusErrorDetail, refetch: refetchStatus } = useCuiStatus();
  const { data: postureData, isLoading: postureLoading, isError: postureError, refetch: refetchPosture } = useCuiPosture();
  const { data: docsData, isLoading: docsLoading, isError: docsError, refetch: refetchDocs } = useCuiDocuments();
  const { data: transfersData, isLoading: transfersLoading, isError: transfersError, refetch: refetchTransfers } = useCuiTransfers();
  const { data: recipientsData, isLoading: recipientsLoading, isError: recipientsError, refetch: refetchRecipients } = useCuiRecipients();

  // Mutations
  const ingestDoc = useIngestDocument();
  const approveAnalysis = useApproveAnalysis();
  const mapDoc = useMapDocument();
  const reviewDoc = useReviewDocument();
  const sealDoc = useSealDocument();
  const transferDoc = useTransferDocument();
  const revokeTransfer = useRevokeTransfer();
  const rotateKey = useRotateKey();
  const acknowledgeTransfer = useAcknowledgeTransfer();

  // Ingest Modal State
  const [isIngestModalOpen, setIngestModalOpen] = useState(false);
  const [ingestFile, setIngestFile] = useState<File | null>(null);
  const [ingestPurpose, setIngestPurpose] = useState('');
  const [ingestError, setIngestError] = useState('');

  const handleIngest = async (e: React.FormEvent) => {
    e.preventDefault();
    setIngestError("CUI ingestion is blocked pending organizational boundary qualification. Do not select real CUI.");
  };

  // Transfer Modal State
  const [isTransferModalOpen, setTransferModalOpen] = useState(false);
  const [transferDocId, setTransferDocId] = useState<string | null>(null);
  const [transferRecipient, setTransferRecipient] = useState('');
  const [transferPurpose, setTransferPurpose] = useState('');
  const [transferError, setTransferError] = useState('');

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    setTransferError('');
    if (!transferDocId || !transferRecipient || !transferPurpose.trim()) {
      setTransferError('Please fill all fields.');
      return;
    }
    try {
      await transferDoc.mutateAsync({
        id: transferDocId,
        recipientId: transferRecipient,
        purpose: transferPurpose
      });
      setTransferModalOpen(false);
      setTransferDocId(null);
      setTransferRecipient('');
      setTransferPurpose('');
    } catch (err: any) {
      setTransferError(err.message || 'Failed to initiate transfer');
    }
  };

  // Admin Review Modal State
  const [isReviewModalOpen, setReviewModalOpen] = useState(false);
  const [reviewDocId, setReviewDocId] = useState<string | null>(null);
  const [reviewDecision, setReviewDecision] = useState<'accepted' | 'rejected'>('accepted');
  const [reviewRationale, setReviewRationale] = useState('');
  const [reviewError, setReviewError] = useState('');

  const handleReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setReviewError('');
    if (!reviewDocId || !reviewRationale.trim()) {
      setReviewError('Please provide a rationale.');
      return;
    }
    try {
      await reviewDoc.mutateAsync({
        id: reviewDocId,
        decision: reviewDecision,
        rationale: reviewRationale
      });
      setReviewModalOpen(false);
      setReviewDocId(null);
      setReviewRationale('');
    } catch (err: any) {
      setReviewError(err.message || 'Failed to submit review');
    }
  };

  // Production may report only admission, deliberately omitting custody and
  // crypto metadata. Do not interpret an HTTP success as a full status record.
  const status = statusData?.ok && statusData.crypto ? statusData : null;
  // No organizationally admitted installed boundary exists in this release.
  // Neither an endpoint's success flag nor its process posture grants custody.
  const custodyQualified = false;
  // A denied refresh must not display an older React Query custody snapshot.
  const docs = custodyQualified ? (docsData?.documents || []) : [];
  const transfers = custodyQualified ? (transfersData?.transfers || []) : [];
  const recipients = custodyQualified ? (recipientsData?.recipients || []) : [];
  const enclaveVerified = Boolean(custodyQualified && status?.ok && status?.enclave);
  const selectedRecipient = recipients.find((recipient: any) => recipient.id === transferRecipient);
  const posture = postureData?.enclave && postureData?.egress ? postureData : null;
  const postureReady = Boolean(
    posture?.enclave?.offline === true &&
    posture?.egress?.installed === true,
  );
  const cryptoReady = Boolean(
    status?.crypto?.atRest === 'AES-256-GCM' &&
    (!status.crypto.fipsRequired || status.crypto.fipsActive),
  );
  const mtlsReady = Boolean(status?.transport?.directMtlsConfigured);
  const recipientReady = !recipientsError && recipients.length > 0;
  const checklistChecking = statusLoading || postureLoading || recipientsLoading;
  const checklistBlocked = !checklistChecking && Boolean(
    statusError ||
    postureError ||
    !enclaveVerified ||
    !postureReady ||
    !cryptoReady ||
    !mtlsReady,
  );
  const checklistReady = enclaveVerified && postureReady && cryptoReady && mtlsReady && recipientReady;
  const refreshAll = () => {
    void refetchStatus();
    void refetchPosture();
    void refetchDocs();
    void refetchTransfers();
    void refetchRecipients();
  };
  const checklistItems: Array<{
    title: string;
    detail: string;
    state: CheckState;
    action?: string;
    onAction?: () => void;
  }> = [
    {
      title: 'Dedicated enclave connection',
      detail: statusError
        ? 'The CUI exchange endpoint did not respond. The general API is not used as a fallback.'
        : enclaveVerified
          ? 'Authenticated CUI exchange endpoint is responding.'
          : 'Waiting for the authenticated enclave status response.',
      state: statusLoading ? 'checking' : statusError ? 'blocked' : enclaveVerified ? 'ready' : 'attention',
      action: statusError || !enclaveVerified ? 'Retry connection' : undefined,
      onAction: statusError || !enclaveVerified ? refreshAll : undefined,
    },
    {
      title: 'Offline egress guard',
      detail: postureError
        ? 'Runtime posture could not be verified.'
        : postureReady
          ? 'Offline mode and the installed default-deny guard are both observed.'
          : 'The enclave must report offline mode with its egress guard installed.',
      state: postureLoading ? 'checking' : postureError ? 'blocked' : postureReady ? 'ready' : 'blocked',
      action: postureError ? 'Retry posture check' : undefined,
      onAction: postureError ? refreshAll : undefined,
    },
    {
      title: 'Encryption and crypto policy',
      detail: !status
        ? 'Waiting for live enclave crypto posture.'
        : cryptoReady
          ? `At-rest protection is ${status.crypto.atRest}${status.crypto.fipsActive ? ' with active FIPS mode' : ''}.`
          : status.crypto.fipsRequired
            ? 'FIPS mode is required but not active; CUI operations remain blocked.'
            : 'The enclave did not report the required AES-256-GCM at-rest protection.',
      state: statusLoading ? 'checking' : !status ? 'blocked' : cryptoReady ? 'ready' : 'blocked',
    },
    {
      title: 'Direct mutual TLS',
      detail: mtlsReady
        ? status?.transport?.clientCertificateVerified
          ? 'Direct mTLS is configured and this connection has a verified client certificate.'
          : 'Direct mTLS is configured; this browser connection is not presenting a verified client certificate.'
        : 'The dedicated enclave has not reported direct mTLS configuration.',
      state: statusLoading ? 'checking' : mtlsReady ? 'ready' : 'blocked',
    },
    {
      title: 'Authorized recipient',
      detail: recipientsError
        ? 'The recipient directory could not be read.'
        : recipients.length > 0
          ? `${recipients.length} authorized recipient${recipients.length === 1 ? '' : 's'} available for policy-bound transfer.`
          : 'Register an authorized recipient before sending a package.',
      state: recipientsLoading ? 'checking' : recipientsError ? 'blocked' : recipientReady ? 'ready' : 'attention',
      action: !recipientReady ? 'Open directory' : undefined,
      onAction: !recipientReady ? () => setActiveTab('recipients') : undefined,
    },
  ];

  return (
    <div className="min-h-screen bg-background pt-24 pb-16 text-foreground font-sans">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Header Section */}
        <div className="mb-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
            <div>
              <div className="flex items-center gap-2 mb-3">
                <Lock className="w-4 h-4 text-sky-500" />
                <span className="text-[10px] font-mono font-bold text-sky-500 uppercase tracking-widest">
                  Custody qualification
                </span>
              </div>
              <h1 className="text-3xl font-bold tracking-tight mb-2 text-slate-100">CUI Enclave</h1>
              <p className="text-sm text-slate-400 max-w-2xl leading-relaxed">
                Custody implementation awaiting complete installed-boundary evidence and organizational approval. CUI ingestion, custody reads, transfer and export are blocked.
              </p>
            </div>
            <div className="flex flex-col items-end gap-3 shrink-0">
              {isAdmin && enclaveVerified && (
                <button 
                  onClick={() => {
                    if(confirm('Are you sure you want to rotate the enclave Key Encryption Key?')) {
                      rotateKey.mutate();
                    }
                  }}
                  disabled={rotateKey.isPending}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded bg-red-500/10 text-red-400 border border-red-500/30 text-xs font-mono font-bold hover:bg-red-500/20 transition-all disabled:opacity-50"
                >
                  <Key className={`w-3.5 h-3.5 ${rotateKey.isPending ? 'animate-spin' : ''}`} />
                  {rotateKey.isPending ? 'ROTATING...' : 'ROTATE KEK'}
                </button>
              )}
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  onClick={refreshAll}
                  className="px-2.5 py-1 rounded text-[10px] font-mono border border-border/40 text-muted-foreground hover:bg-muted/20 transition-colors"
                >
                  Refresh enclave
                </button>
                <Link href="/live-evidence" className="px-2.5 py-1 rounded text-[10px] font-mono border border-border/40 text-muted-foreground hover:bg-muted/20 transition-colors">/live-evidence</Link>
                <Link href="/evidence-provenance" className="px-2.5 py-1 rounded text-[10px] font-mono border border-border/40 text-muted-foreground hover:bg-muted/20 transition-colors">/evidence-provenance</Link>
              </div>
            </div>
          </div>

          {statusError && (
            <div className="mb-6 rounded-xl border border-red-500/30 bg-red-500/10 p-5 flex gap-4">
              <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-semibold text-red-300">CUI enclave unavailable — operations disabled</h2>
                <p className="text-xs text-slate-400 leading-relaxed mt-1">
                  This web application will not process CUI through the general API. Connect it to the dedicated offline enclave with direct TLS and the authorized UI origin configured.
                </p>
                <p className="text-[10px] font-mono text-red-300/80 mt-2">{statusErrorDetail instanceof Error ? statusErrorDetail.message : 'cui_enclave_unavailable'}</p>
              </div>
            </div>
          )}

          {statusData?.ok && !custodyQualified && (
            <div role="alert" className="mb-6 rounded-xl border border-amber-500/30 bg-amber-500/10 p-5">
              <h2 className="text-sm font-semibold text-amber-200">CUI custody qualification pending</h2>
              <p className="mt-1 text-xs text-slate-300">
                The status endpoint responded, but organizational approval and validated-cryptography
                evidence are not established. Custody actions remain blocked; no document data is loaded.
              </p>
            </div>
          )}

          {/* Guided setup checklist */}
          <section className="mb-6 rounded-xl border border-border/50 bg-card/30 overflow-hidden">
            <div className="px-5 py-4 border-b border-border/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-sky-400" />
                  <h2 className="text-sm font-semibold text-slate-100">Setup readiness</h2>
                  <Badge variant={checklistReady ? 'success' : checklistBlocked ? 'danger' : 'warning'}>
                    {checklistReady ? 'READY FOR TRANSFER' : checklistBlocked ? 'BLOCKED' : 'COMPLETE SETUP'}
                  </Badge>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Complete these checks before handling a real CUI package. Readiness is based on observed enclave posture, not labels or configuration alone.
                </p>
              </div>
              <div className="text-[10px] font-mono text-slate-500 shrink-0">
                {checklistItems.filter(item => item.state === 'ready').length}/{checklistItems.length} checks ready
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3 p-4">
              {checklistItems.map((item) => (
                <div key={item.title} className={`rounded-lg border p-3 min-h-[142px] flex flex-col ${checkStateClass[item.state]}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ReadinessIcon state={item.state} />
                      <span className={`text-[10px] font-mono font-bold tracking-wide ${checkStateTextClass[item.state]}`}>
                        {checkStateLabel[item.state]}
                      </span>
                    </div>
                  </div>
                  <h3 className="text-xs font-semibold text-slate-200 mt-3">{item.title}</h3>
                  <p className="text-[11px] leading-relaxed text-slate-400 mt-1.5 flex-1">{item.detail}</p>
                  {item.action && (
                    <button
                      onClick={item.onAction}
                      className={`mt-3 self-start text-[10px] font-mono underline underline-offset-2 ${checkStateTextClass[item.state]} hover:text-slate-100`}
                    >
                      {item.action}
                    </button>
                  )}
                </div>
              ))}
            </div>
            <div className={`px-5 py-3 border-t border-border/40 text-xs ${checklistReady ? 'text-emerald-300' : 'text-slate-400'}`}>
              {checklistReady
                ? 'The enclave is ready for a policy-bound transfer. Continue to Documents to ingest or seal a package.'
                : checklistChecking
                  ? 'Checking live enclave posture…'
                  : 'CUI operations remain disabled until all required checks report ready.'}
            </div>
          </section>

          {/* Status Metrics Dashboard */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="p-4 rounded-xl border border-border/50 bg-card/40 flex flex-col justify-between relative overflow-hidden">
              <div className="absolute top-0 left-0 w-1 h-full bg-emerald-500/50" />
              <div className="flex items-center justify-between mb-3 pl-2">
                <span className="text-xs font-medium text-slate-400">Enclave Status</span>
                {statusLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin text-slate-500" /> : enclaveVerified ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> : <AlertTriangle className="w-3.5 h-3.5 text-red-400" />}
              </div>
              <div className="pl-2 flex items-baseline gap-2">
                <span className={`text-xl font-bold tracking-tight ${enclaveVerified ? 'text-emerald-300' : 'text-red-300'}`}>{enclaveVerified ? 'VERIFIED' : 'UNAVAILABLE'}</span>
                {status?.policyVersion && <span className="text-[10px] font-mono text-emerald-400">{status.policyVersion}</span>}
              </div>
            </div>

            <div className="p-4 rounded-xl border border-border/50 bg-card/40 flex flex-col justify-between relative overflow-hidden">
              <div className="absolute top-0 left-0 w-1 h-full bg-sky-500/50" />
              <div className="flex items-center justify-between mb-3 pl-2">
                <span className="text-xs font-medium text-slate-400">Cryptography</span>
                <LockKeyhole className="w-3.5 h-3.5 text-sky-400" />
              </div>
              <div className="pl-2 space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500 font-mono">FIPS Mode</span>
                  <span className={status?.crypto?.fipsActive ? "text-emerald-400 font-mono" : "text-amber-400 font-mono"}>
                    {status ? (status.crypto?.fipsActive ? 'ACTIVE' : status.crypto?.fipsRequired ? 'REQUIRED / INACTIVE' : 'NOT REQUIRED') : 'UNKNOWN'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500 font-mono">At Rest</span>
                  <span className="text-slate-300 font-mono">{status?.crypto?.atRest || 'UNKNOWN'}</span>
                </div>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-border/50 bg-card/40 flex flex-col justify-between relative overflow-hidden">
              <div className="absolute top-0 left-0 w-1 h-full bg-violet-500/50" />
              <div className="flex items-center justify-between mb-3 pl-2">
                <span className="text-xs font-medium text-slate-400">Transport Security</span>
                <ShieldCheck className="w-3.5 h-3.5 text-violet-400" />
              </div>
              <div className="pl-2 space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500 font-mono">mTLS Configured</span>
                  <span className={status?.transport?.directMtlsConfigured ? "text-emerald-400 font-mono" : "text-slate-400 font-mono"}>
                    {status?.transport?.directMtlsConfigured ? 'YES' : 'NO'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500 font-mono">Envelope Auth</span>
                  <span className={status?.transport?.recipientEnvelopeEncryption ? "text-emerald-400 font-mono" : "text-slate-400 font-mono"}>
                    {status?.transport?.recipientEnvelopeEncryption ? 'YES' : 'NO'}
                  </span>
                </div>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-border/50 bg-card/40 flex flex-col justify-between relative overflow-hidden">
              <div className="absolute top-0 left-0 w-1 h-full bg-amber-500/50" />
              <div className="flex items-center justify-between mb-3 pl-2">
                <span className="text-xs font-medium text-slate-400">Volume</span>
                <Activity className="w-3.5 h-3.5 text-amber-400" />
              </div>
              <div className="pl-2 flex items-baseline gap-4">
                <div className="flex flex-col">
                  <span className="text-xl font-bold tracking-tight text-slate-100">{status?.counts?.documents || 0}</span>
                  <span className="text-[10px] font-mono text-slate-500">DOCS</span>
                </div>
                <div className="flex flex-col">
                  <span className="text-xl font-bold tracking-tight text-slate-100">{status?.counts?.transfers || 0}</span>
                  <span className="text-[10px] font-mono text-slate-500">XFERS</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Main Content Tabs */}
        <div className="flex items-center gap-1 border-b border-border/50 mb-6">
          <button
            onClick={() => setActiveTab('documents')}
            className={`px-5 py-3 text-sm font-medium border-b-2 transition-colors ${
              activeTab === 'documents' ? 'border-sky-500 text-sky-400 bg-sky-500/5' : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-muted/30'
            }`}
          >
            <div className="flex items-center gap-2">
              <FileArchive className="w-4 h-4" />
              Documents
            </div>
          </button>
          <button
            onClick={() => setActiveTab('transfers')}
            className={`px-5 py-3 text-sm font-medium border-b-2 transition-colors ${
              activeTab === 'transfers' ? 'border-amber-500 text-amber-400 bg-amber-500/5' : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-muted/30'
            }`}
          >
            <div className="flex items-center gap-2">
              <Send className="w-4 h-4" />
              Transfers
            </div>
          </button>
          <button
            onClick={() => setActiveTab('recipients')}
            className={`px-5 py-3 text-sm font-medium border-b-2 transition-colors ${
              activeTab === 'recipients' ? 'border-violet-500 text-violet-400 bg-violet-500/5' : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-muted/30'
            }`}
          >
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4" />
              Directory
            </div>
          </button>
        </div>

        {/* --- DOCUMENTS TAB --- */}
        {activeTab === 'documents' && (
          <div className="space-y-6 animate-fade-in">
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-400">
                Data rests in isolated, encrypted partitions. No plaintext is accessible from this UI.
              </p>
              <button 
                onClick={() => setIngestModalOpen(true)}
                disabled={!enclaveVerified}
                className="inline-flex items-center gap-2 px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white text-sm font-semibold rounded-lg shadow-lg shadow-sky-900/20 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <FileUp className="w-4 h-4" />
                Ingest Document
              </button>
            </div>

            {docsLoading ? (
              <div className="py-20 flex flex-col items-center justify-center text-slate-500 gap-3 border border-border/40 rounded-xl bg-card/20">
                <RefreshCw className="w-6 h-6 animate-spin text-sky-500/50" />
                <span className="text-sm">Scanning secure partitions...</span>
              </div>
            ) : docsError ? (
              <div className="py-16 flex flex-col items-center justify-center text-red-300 gap-3 border border-red-500/30 rounded-xl bg-red-500/5">
                <AlertTriangle className="w-7 h-7" />
                <span className="text-sm">Document custody records are unavailable. No empty-state assumption was made.</span>
              </div>
            ) : docs.length === 0 ? (
              <div className="py-20 flex flex-col items-center justify-center text-slate-500 gap-3 border border-border/40 rounded-xl bg-card/20">
                <FileKey className="w-8 h-8 text-slate-600 mb-2 opacity-50" />
                <span className="text-sm">No CUI documents currently stored in enclave.</span>
              </div>
            ) : (
              <div className="border border-border/50 rounded-xl bg-card/30 overflow-x-auto">
                <table className="w-full text-left text-sm whitespace-nowrap">
                  <thead className="bg-muted/40 border-b border-border/50 text-slate-400 font-medium">
                    <tr>
                      <th className="px-5 py-3 w-10"></th>
                      <th className="px-5 py-3">Filename / Type</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3">Size / Hashes</th>
                      <th className="px-5 py-3 text-right">Added</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {docs.map((doc: any) => {
                      const isExpanded = expandedDoc === doc.id;
                      const statusVariant = doc.lifecycle === 'classified' || doc.lifecycle === 'approved_for_analysis' ? 'info' :
                                            doc.lifecycle === 'mapped' ? 'purple' :
                                            doc.lifecycle === 'sealed' ? 'success' : 
                                            doc.lifecycle === 'quarantined' || doc.lifecycle === 'revoked' ? 'danger' :
                                            doc.lifecycle === 'queued_for_transfer' ? 'warning' : 'default';

                      return (
                        <React.Fragment key={doc.id}>
                          <tr className={`hover:bg-muted/20 transition-colors cursor-pointer ${isExpanded ? 'bg-muted/20' : ''}`} onClick={() => setExpandedDoc(isExpanded ? null : doc.id)}>
                            <td className="px-5 py-4 text-slate-500">
                              <Eye className={`w-4 h-4 transition-transform ${isExpanded ? 'text-sky-400' : ''}`} />
                            </td>
                            <td className="px-5 py-4">
                              <div className="font-semibold text-slate-200">{doc.filename}</div>
                              <div className="text-[10px] text-slate-500 font-mono mt-0.5">{doc.mimeType} • ID: {doc.id.split('-')[0]}</div>
                            </td>
                            <td className="px-5 py-4">
                              <Badge variant={statusVariant} className="uppercase">{doc.lifecycle}</Badge>
                            </td>
                            <td className="px-5 py-4">
                              <div className="text-slate-300">{formatBytes(doc.sizeBytes)}</div>
                              <div className="text-[10px] text-slate-500 font-mono mt-0.5" title={doc.ciphertextSha256}>
                                CT: {truncateHash(doc.ciphertextSha256)}
                              </div>
                            </td>
                            <td className="px-5 py-4 text-right text-slate-400 font-mono text-xs">
                              {new Date(doc.createdAt).toLocaleDateString()}
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr className="bg-background border-t-0">
                              <td colSpan={5} className="p-0">
                                <div className="px-6 py-4 border-l-2 border-sky-500 ml-4 mb-4 mt-2 bg-card/50 rounded-r-lg">
                                  <div className="grid grid-cols-3 gap-6 mb-5">
                                    <div className="space-y-3">
                                      <div>
                                        <div className="text-[10px] font-mono text-slate-500 uppercase tracking-widest mb-1">Purpose</div>
                                        <div className="text-sm text-slate-300">{doc.purpose}</div>
                                      </div>
                                      <div>
                                        <div className="text-[10px] font-mono text-slate-500 uppercase tracking-widest mb-1">Classification</div>
                                        <div className="text-sm text-slate-300">{doc.classification?.label || 'PENDING'}</div>
                                      </div>
                                    </div>
                                    <div className="space-y-3">
                                      <div>
                                        <div className="text-[10px] font-mono text-slate-500 uppercase tracking-widest mb-1">Source Hash (SHA-256)</div>
                                        <div className="text-xs font-mono text-slate-400">{doc.sourceSha256 || 'N/A'}</div>
                                      </div>
                                      <div>
                                        <div className="text-[10px] font-mono text-slate-500 uppercase tracking-widest mb-1">Codec Mode</div>
                                        <div className="text-xs font-mono text-slate-400">{doc.codec ? `${doc.codec.id} · ${doc.codec.mode}` : 'N/A'}</div>
                                      </div>
                                    </div>
                                    <div className="space-y-3">
                                      <div>
                                        <div className="text-[10px] font-mono text-slate-500 uppercase tracking-widest mb-1">Review State</div>
                                        <div className="text-xs font-mono text-slate-300">
                                          {doc.review ? <span className={doc.review.decision === 'accepted' ? 'text-emerald-400' : 'text-red-400'}>{doc.review.decision.toUpperCase()} by independent reviewer</span> : 'Not Reviewed'}
                                        </div>
                                      </div>
                                      <div>
                                        <div className="text-[10px] font-mono text-slate-500 uppercase tracking-widest mb-1">Retention</div>
                                        <div className="text-xs font-mono text-slate-400">{doc.retentionUntil ? new Date(doc.retentionUntil).toLocaleDateString() : 'N/A'}</div>
                                      </div>
                                    </div>
                                  </div>
                                  
                                  <div className="flex items-center gap-3 pt-4 border-t border-border/50 flex-wrap">
                                    {/* Action Buttons based on lifecycle/state */}
                                    <button 
                                      onClick={() => approveAnalysis.mutate(doc.id)}
                                      disabled={!enclaveVerified || doc.lifecycle !== 'classified' || approveAnalysis.isPending}
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-muted hover:bg-muted/80 text-xs font-medium text-slate-300 disabled:opacity-30 transition-colors"
                                    >
                                      <FileSearch className="w-3.5 h-3.5" /> Approve Analysis
                                    </button>
                                    
                                    <button 
                                      onClick={() => mapDoc.mutate(doc.id)}
                                      disabled={!enclaveVerified || doc.lifecycle !== 'approved_for_analysis' || mapDoc.isPending}
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-muted hover:bg-muted/80 text-xs font-medium text-slate-300 disabled:opacity-30 transition-colors"
                                    >
                                      <Map className="w-3.5 h-3.5" /> Map Structure
                                    </button>

                                    {isAdmin && (
                                      <button 
                                        onClick={() => { setReviewDocId(doc.id); setReviewModalOpen(true); }}
                                         disabled={!enclaveVerified || doc.lifecycle !== 'mapped' || !!doc.review}
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-sky-500/30 text-sky-400 hover:bg-sky-500/10 text-xs font-medium disabled:opacity-30 transition-colors"
                                      >
                                        <ShieldCheck className="w-3.5 h-3.5" /> Admin Review
                                      </button>
                                    )}

                                    <button 
                                      onClick={() => sealDoc.mutate(doc.id)}
                                      disabled={!enclaveVerified || doc.lifecycle !== 'mapped' || doc.review?.decision !== 'accepted' || sealDoc.isPending}
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10 text-xs font-medium disabled:opacity-30 transition-colors"
                                    >
                                      <Lock className="w-3.5 h-3.5" /> Seal For Transit
                                    </button>

                                    <button 
                                      onClick={() => { setTransferDocId(doc.id); setTransferModalOpen(true); }}
                                      disabled={!enclaveVerified || doc.lifecycle !== 'sealed'}
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium disabled:opacity-30 transition-colors ml-auto"
                                    >
                                      <Send className="w-3.5 h-3.5" /> Initiate Transfer
                                    </button>

                                    <button 
                                      onClick={() => exportEvidence(doc.id, doc.filename)}
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-border/50 text-slate-300 hover:bg-muted/50 text-xs font-medium transition-colors"
                                    >
                                      <Download className="w-3.5 h-3.5" /> Evidence
                                    </button>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* --- TRANSFERS TAB --- */}
        {activeTab === 'transfers' && (
          <div className="space-y-6 animate-fade-in">
            <p className="text-sm text-slate-400">
              Active and historical CUI package transfers. Delivery guarantees via direct mTLS connections.
            </p>

            {transfersLoading ? (
              <div className="py-20 flex flex-col items-center justify-center text-slate-500 gap-3 border border-border/40 rounded-xl bg-card/20">
                <RefreshCw className="w-6 h-6 animate-spin text-amber-500/50" />
              </div>
            ) : transfersError ? (
              <div className="py-16 flex flex-col items-center justify-center text-red-300 gap-3 border border-red-500/30 rounded-xl bg-red-500/5">
                <AlertTriangle className="w-7 h-7" />
                <span className="text-sm">Transfer records are unavailable.</span>
              </div>
            ) : transfers.length === 0 ? (
              <div className="py-20 flex flex-col items-center justify-center text-slate-500 gap-3 border border-border/40 rounded-xl bg-card/20">
                <Send className="w-8 h-8 text-slate-600 mb-2 opacity-50" />
                <span className="text-sm">No transfer records found.</span>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4">
                {transfers.map((tx: any) => (
                  <div key={tx.id} className="p-5 border border-border/50 rounded-xl bg-card/40 flex flex-col md:flex-row gap-5 justify-between">
                    <div className="space-y-3 flex-1">
                      <div className="flex items-center gap-3">
                        <Badge variant={tx.lifecycle === 'delivered' ? 'success' : tx.lifecycle === 'revoked' ? 'danger' : 'warning'} className="uppercase">
                          {tx.lifecycle}
                        </Badge>
                        <span className="text-xs font-mono text-slate-500">TX: {tx.id}</span>
                      </div>
                      
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div>
                          <div className="text-[10px] font-mono text-slate-500 uppercase tracking-widest mb-0.5">Recipient</div>
                          <div className="text-sm font-medium text-slate-200">{tx.recipient?.displayName || tx.recipientId}</div>
                          <div className="text-xs text-slate-400">{tx.recipient?.principalEmail}</div>
                        </div>
                        <div>
                          <div className="text-[10px] font-mono text-slate-500 uppercase tracking-widest mb-0.5">Purpose</div>
                          <div className="text-sm text-slate-300">{tx.purpose}</div>
                        </div>
                        <div>
                          <div className="text-[10px] font-mono text-slate-500 uppercase tracking-widest mb-0.5">Digest</div>
                          <div className="text-xs font-mono text-slate-400" title={tx.envelopeDigest}>{truncateHash(tx.envelopeDigest)}</div>
                        </div>
                      </div>
                    </div>
                    
                    <div className="flex flex-row md:flex-col items-center justify-end gap-2 md:pl-5 md:border-l border-border/40 shrink-0">
                      {tx.lifecycle === 'queued_for_transfer' && (
                        <>
                          <button 
                            onClick={() => acknowledgeTransfer.mutate(tx.id)}
                            disabled={!status?.transport?.clientCertificateVerified || acknowledgeTransfer.isPending}
                            className="w-full justify-center inline-flex items-center gap-1.5 px-4 py-2 rounded bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                            title={!status?.transport?.clientCertificateVerified ? "The recipient's direct mTLS identity must be verified on this connection" : "Acknowledge receipt"}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> ACK Receipt
                          </button>
                          <button 
                            onClick={() => {
                              if(confirm('Revoke this transfer?')) revokeTransfer.mutate(tx.id);
                            }}
                            disabled={revokeTransfer.isPending}
                            className="w-full justify-center inline-flex items-center gap-1.5 px-4 py-2 rounded border border-red-500/30 text-red-400 hover:bg-red-500/10 text-xs font-semibold transition-colors disabled:opacity-50"
                          >
                            <AlertTriangle className="w-3.5 h-3.5" /> Revoke
                          </button>
                        </>
                      )}
                      {tx.lifecycle !== 'queued_for_transfer' && (
                        <div className="text-xs font-mono text-slate-500 text-right">
                          {tx.deliveredAt ? `Delivered: ${new Date(tx.deliveredAt).toLocaleDateString()}` : 
                           tx.revokedAt ? `Revoked: ${new Date(tx.revokedAt).toLocaleDateString()}` : ''}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* --- RECIPIENTS TAB --- */}
        {activeTab === 'recipients' && (
          <div className="space-y-6 animate-fade-in">
            <p className="text-sm text-slate-400">
              Verified endpoint identities authorized for CUI exchange. Keys mapped to MTLS certificates.
            </p>

            {recipientsLoading ? (
              <div className="py-20 flex flex-col items-center justify-center text-slate-500 gap-3 border border-border/40 rounded-xl bg-card/20">
                <RefreshCw className="w-6 h-6 animate-spin text-violet-500/50" />
              </div>
            ) : recipientsError ? (
              <div className="py-16 flex flex-col items-center justify-center text-red-300 gap-3 border border-red-500/30 rounded-xl bg-red-500/5">
                <AlertTriangle className="w-7 h-7" />
                <span className="text-sm">Authorized recipient directory is unavailable.</span>
              </div>
            ) : recipients.length === 0 ? (
              <div className="py-20 flex flex-col items-center justify-center text-slate-500 gap-3 border border-border/40 rounded-xl bg-card/20">
                <Users className="w-8 h-8 text-slate-600 mb-2 opacity-50" />
                <span className="text-sm">No external recipients registered.</span>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {recipients.map((rec: any) => (
                  <div key={rec.id} className="p-5 border border-border/50 rounded-xl bg-card/40 flex flex-col gap-4">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-violet-500/10 border border-violet-500/30 flex items-center justify-center">
                          <Shield className="w-5 h-5 text-violet-400" />
                        </div>
                        <div>
                          <div className="font-semibold text-slate-200">{rec.displayName}</div>
                          <div className="text-xs text-slate-400">{rec.principalEmail}</div>
                        </div>
                      </div>
                      <Badge variant={rec.active ? 'success' : 'default'}>{rec.active ? 'ACTIVE' : 'INACTIVE'}</Badge>
                    </div>
                    
                    <div className="bg-background/50 p-3 rounded-lg border border-border/40 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-mono text-slate-500 flex items-center gap-1.5"><Fingerprint className="w-3 h-3"/> CERT</span>
                        <span className="text-[10px] font-mono text-slate-400" title={rec.certificateFingerprint}>{truncateHash(rec.certificateFingerprint)}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-mono text-slate-500 flex items-center gap-1.5"><Key className="w-3 h-3"/> KEY</span>
                        <span className="text-[10px] font-mono text-slate-400" title={rec.encryptionKeyFingerprint}>{truncateHash(rec.encryptionKeyFingerprint)}</span>
                      </div>
                    </div>
                    
                    {rec.allowedPurposes?.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {rec.allowedPurposes.map((p: string, i: number) => (
                          <span key={i} className="px-2 py-0.5 rounded-full bg-muted/50 text-slate-400 text-[10px] font-medium border border-border/40">
                            {p}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

      </div>

      {/* --- MODALS --- */}
      
      {/* Ingest Modal */}
      <Modal isOpen={isIngestModalOpen} onClose={() => setIngestModalOpen(false)} title="Ingest CUI Document">
        <form onSubmit={handleIngest} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">File Payload</label>
            <input 
              type="file" disabled aria-label="CUI file input blocked pending organizational qualification"
              onChange={e => setIngestFile(e.target.files?.[0] || null)}
              accept=".pdf,.docx,.txt,.md,.csv,.json"
              className="w-full text-sm text-slate-300 file:mr-4 file:py-2 file:px-4 file:rounded file:border-0 file:text-sm file:font-semibold file:bg-sky-500/10 file:text-sky-400 hover:file:bg-sky-500/20 cursor-pointer border border-border/50 rounded-lg bg-background"
            />
            <p className="text-[10px] text-slate-500 mt-1.5">File bytes will be base64-encoded prior to transit.</p>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Operational Purpose</label>
            <input 
              type="text" 
              value={ingestPurpose}
              onChange={e => setIngestPurpose(e.target.value)}
              placeholder="e.g. Audit evidence submission"
              className="w-full px-3 py-2 bg-background border border-border/50 rounded-lg text-sm focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500 transition-all"
            />
          </div>
          {ingestError && (
            <div className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 p-2 rounded flex items-center gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> {ingestError}
            </div>
          )}
          <div className="pt-2 flex justify-end gap-3">
            <button type="button" onClick={() => setIngestModalOpen(false)} className="px-4 py-2 text-sm font-medium text-slate-400 hover:text-slate-200">Cancel</button>
            <button type="submit" disabled={ingestDoc.isPending} className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white text-sm font-semibold rounded-lg shadow-lg shadow-sky-900/20 transition-all disabled:opacity-50 flex items-center gap-2">
              {ingestDoc.isPending && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
              Execute Ingest
            </button>
          </div>
        </form>
      </Modal>

      {/* Transfer Modal */}
      <Modal isOpen={isTransferModalOpen} onClose={() => setTransferModalOpen(false)} title="Initiate Document Transfer">
        <form onSubmit={handleTransfer} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Recipient Endpoint</label>
            <select
              value={transferRecipient}
              onChange={e => setTransferRecipient(e.target.value)}
              className="w-full px-3 py-2 bg-background border border-border/50 rounded-lg text-sm text-slate-200 focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500 transition-all appearance-none"
            >
              <option value="" disabled>Select an authorized recipient...</option>
              {recipients.map((r: any) => (
                <option key={r.id} value={r.id}>{r.displayName} ({r.principalEmail})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Transfer Purpose</label>
            <select
              value={transferPurpose}
              onChange={e => setTransferPurpose(e.target.value)}
              className="w-full px-3 py-2 bg-background border border-border/50 rounded-lg text-sm focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500 transition-all"
              disabled={!selectedRecipient}
            >
              <option value="">Select an authorized purpose...</option>
              {(selectedRecipient?.allowedPurposes ?? []).map((purpose: string) => (
                <option key={purpose} value={purpose}>{purpose}</option>
              ))}
            </select>
          </div>
          {transferError && (
            <div className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 p-2 rounded flex items-center gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> {transferError}
            </div>
          )}
          <div className="pt-2 flex justify-end gap-3">
            <button type="button" onClick={() => setTransferModalOpen(false)} className="px-4 py-2 text-sm font-medium text-slate-400 hover:text-slate-200">Cancel</button>
            <button type="submit" disabled={transferDoc.isPending} className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white text-sm font-semibold rounded-lg shadow-lg shadow-sky-900/20 transition-all disabled:opacity-50 flex items-center gap-2">
              {transferDoc.isPending && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
              Authorize Transfer
            </button>
          </div>
        </form>
      </Modal>

      {/* Review Modal */}
      <Modal isOpen={isReviewModalOpen} onClose={() => setReviewModalOpen(false)} title="Administrator Review">
        <form onSubmit={handleReview} className="space-y-4">
          <div className="flex gap-4 p-1 rounded-lg bg-background border border-border/50 w-max">
            <button
              type="button"
              onClick={() => setReviewDecision('accepted')}
              className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors ${reviewDecision === 'accepted' ? 'bg-emerald-500/20 text-emerald-400' : 'text-slate-400 hover:text-slate-200'}`}
            >
              Approve
            </button>
            <button
              type="button"
              onClick={() => setReviewDecision('rejected')}
              className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors ${reviewDecision === 'rejected' ? 'bg-red-500/20 text-red-400' : 'text-slate-400 hover:text-slate-200'}`}
            >
              Reject
            </button>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Review Rationale</label>
            <textarea 
              value={reviewRationale}
              onChange={e => setReviewRationale(e.target.value)}
              placeholder="Explain the administrative decision..."
              className="w-full px-3 py-2 bg-background border border-border/50 rounded-lg text-sm min-h-[100px] resize-none focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500 transition-all"
            />
          </div>
          {reviewError && (
            <div className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 p-2 rounded flex items-center gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> {reviewError}
            </div>
          )}
          <div className="pt-2 flex justify-end gap-3">
            <button type="button" onClick={() => setReviewModalOpen(false)} className="px-4 py-2 text-sm font-medium text-slate-400 hover:text-slate-200">Cancel</button>
            <button type="submit" disabled={reviewDoc.isPending} className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white text-sm font-semibold rounded-lg shadow-lg shadow-sky-900/20 transition-all disabled:opacity-50 flex items-center gap-2">
              {reviewDoc.isPending && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
              Commit Decision
            </button>
          </div>
        </form>
      </Modal>

    </div>
  );
}
