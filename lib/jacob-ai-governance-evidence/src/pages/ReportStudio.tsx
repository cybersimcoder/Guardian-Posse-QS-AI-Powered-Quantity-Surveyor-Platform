import React, { useState, useEffect, useRef } from 'react';
import { useSearch } from 'wouter';
import SpiderClawDrafts from './SpiderClawDrafts';
import { ACTIVE_FRAMEWORKS, type ActiveFramework } from '@/lib/governanceEvidenceModel';
import { buildPrintableComplianceReport, ReportValidationError, type ReportType, type ApprovalState, type ReportFinding, type PrintableReportInput } from '@/lib/printableComplianceReport';
import { FileText, Plus, Trash2, Download, Eye, ShieldCheck, AlertCircle, FileSignature, Save, UploadCloud, History, MessageSquare, CheckCircle, Database, Copy, WandSparkles } from 'lucide-react';
import { apiHeaders, getApiBase, getStoredToken } from '@/lib/api';
import {
  useListGovernanceReportWorkspaces,
  useCreateGovernanceReportWorkspace,
  useGetGovernanceReportWorkspace,
  useUpdateGovernanceReportWorkspace,
  useCreateGovernanceReportRevision,
  useCreateGovernanceReportReview,
  useCreateGovernanceReportPostureImport,
  useExportGovernanceReportWorkspace,
  GovernanceReportReviewStatus,
  GovernanceReportPostureImportSource,
  GovernanceReportPostureImportFreshnessState,
  getListGovernanceReportWorkspacesQueryKey,
  getGetGovernanceReportWorkspaceQueryKey,
  getExportGovernanceReportWorkspaceQueryKey
} from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { useGovernanceContext, useGovernanceProjectScope, approvalEligibility, defaultApprover } from '@/lib/governanceContext';
import { GovernanceProjectSelect, ApproverSelect } from '@/components/governance/GovernanceScopeControls';
import { buildRevisionSnapshot, savedApproverMatches, TEMPLATE_SET_NOTE } from '@/lib/reportRevisionSnapshot';

type GrokDraftResponse = {
  provider: "perplexity";
  model: "xai/grok-4.6";
  draft: string;
  inputSha256: string;
  computerPacket: Record<string, unknown>;
};

export function GrokDraftAssistPanel({ workspaceId }: { workspaceId: string }) {
  const [result, setResult] = useState<GrokDraftResponse | null>(null);
  const [fallbackPacket, setFallbackPacket] = useState<Record<string, unknown> | null>(null);
  const [draft, setDraft] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copyMessage, setCopyMessage] = useState<string | null>(null);
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    controllerRef.current?.abort();
    setResult(null);
    setFallbackPacket(null);
    setDraft("");
    setIsLoading(false);
    setError(null);
    setCopyMessage(null);
    return () => controllerRef.current?.abort();
  }, [workspaceId]);

  const generateDraft = async () => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setResult(null);
    setDraft("");
    setIsLoading(true);
    setError(null);
    setFallbackPacket(null);
    setCopyMessage(null);

    try {
      const response = await fetch(
        `${getApiBase()}/api/governance-report-workspaces/${encodeURIComponent(workspaceId)}/grok-draft`,
        {
          method: "POST",
          headers: apiHeaders(),
          body: JSON.stringify({}),
          signal: controller.signal
        }
      );
      if (!response.ok) {
        let message = `Draft generation failed (${response.status})`;
        try {
          const errorBody = await response.json();
          if (!controller.signal.aborted && errorBody?.computerPacket?.label === "NOT_SENT_TO_COMPUTER") {
            setFallbackPacket(errorBody.computerPacket);
          }
          if (typeof errorBody?.details === "string") message = errorBody.details;
          else if (typeof errorBody?.message === "string") message = errorBody.message;
          else if (typeof errorBody?.error === "string") message = errorBody.error;
        } catch {
          // Keep the explicit status message when the response has no JSON error.
        }
        throw new Error(message);
      }

      const payload = await response.json();
      if (
        payload?.provider !== "perplexity" ||
        payload?.model !== "xai/grok-4.6" ||
        typeof payload?.draft !== "string" ||
        typeof payload?.inputSha256 !== "string" ||
        !payload?.computerPacket ||
        typeof payload.computerPacket !== "object" ||
        Array.isArray(payload.computerPacket)
      ) {
        throw new Error("The draft service returned an invalid response.");
      }
      setResult(payload as GrokDraftResponse);
      setDraft(payload.draft);
    } catch (e: any) {
      if (e?.name !== "AbortError") setError(e?.message || "Unable to generate a draft. Please retry.");
    } finally {
      if (!controller.signal.aborted) setIsLoading(false);
    }
  };

  const copyToClipboard = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopyMessage(`${label} copied.`);
    } catch {
      setCopyMessage(`Could not copy ${label.toLowerCase()}. Check clipboard permissions and retry.`);
    }
  };

  return (
    <section className="p-4 space-y-3 border-b border-border/50" aria-label="Grok draft assist">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
          <WandSparkles className="w-3.5 h-3.5" /> Grok Draft Assist
        </h4>
        <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded border border-amber-500/30 bg-amber-500/10 text-amber-600">
          Review required
        </span>
      </div>
      <p className="text-[10px] text-muted-foreground leading-relaxed">
        Generates a draft for your review. It is not evidence, proof, or approval. Nothing is saved or submitted; review and paste into the report yourself.
      </p>
      <button
        type="button"
        onClick={generateDraft}
        disabled={isLoading}
        data-testid="button-generate-grok-draft"
        className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded border border-primary/40 bg-primary/10 hover:bg-primary/20 text-primary text-xs font-semibold transition-colors disabled:opacity-50"
      >
        <WandSparkles className="w-3.5 h-3.5" /> {isLoading ? "Generating draft..." : result || error ? "Retry draft generation" : "Generate draft"}
      </button>
      {isLoading && <p role="status" data-testid="status-grok-draft-loading" className="text-[10px] text-muted-foreground">Requesting a workspace draft…</p>}
      {error && (
        <div role="alert" data-testid="status-grok-draft-error" className="rounded-md border border-destructive/30 bg-destructive/5 px-2.5 py-2 text-[10px] text-destructive">
          {error}
        </div>
      )}
      {fallbackPacket && (
        <button type="button" onClick={() => copyToClipboard(JSON.stringify(fallbackPacket, null, 2), "Computer packet")}
          className="w-full rounded border border-border px-3 py-2 text-xs font-semibold" data-testid="button-copy-computer-packet-fallback">
          Copy redacted Computer packet instead (manual handoff; not connected)
        </button>
      )}
      {result && (
        <div className="space-y-2.5">
          <div className="text-[9px] text-muted-foreground">
            Provider: {result.provider} · Model: {result.model}
          </div>
          <label htmlFor="grok-draft-text" className="block text-[10px] font-bold uppercase tracking-wider text-amber-600">
            Editable draft — REVIEW REQUIRED
          </label>
          <textarea
            id="grok-draft-text"
            data-testid="textarea-grok-draft"
            value={draft}
            onChange={e => setDraft(e.target.value)}
            rows={6}
            className="w-full bg-background border border-border rounded-md px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground resize-y"
          />
          <div className="text-[9px] text-muted-foreground">
            Input SHA-256: <span data-testid="text-grok-input-sha256" className="font-mono break-all">{result.inputSha256}</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => copyToClipboard(draft, "Draft")}
              data-testid="button-copy-grok-draft"
              className="flex items-center justify-center gap-1 px-2 py-1.5 rounded border border-border bg-muted/10 hover:bg-muted/30 text-[10px] font-semibold"
            >
              <Copy className="w-3 h-3" /> Copy draft
            </button>
            <button
              type="button"
              onClick={() => copyToClipboard(JSON.stringify(result.computerPacket, null, 2), "Computer packet")}
              data-testid="button-copy-computer-packet"
              className="flex items-center justify-center gap-1 px-2 py-1.5 rounded border border-border bg-muted/10 hover:bg-muted/30 text-[10px] font-semibold"
            >
              <Copy className="w-3 h-3" /> Copy Computer packet
            </button>
          </div>
          <details className="text-[10px]">
            <summary data-testid="button-view-computer-packet" className="cursor-pointer text-muted-foreground">View Computer packet</summary>
            <pre data-testid="text-computer-packet" className="mt-2 max-h-40 overflow-auto rounded border border-border bg-background p-2 text-[9px] whitespace-pre-wrap break-words">
              {JSON.stringify(result.computerPacket, null, 2)}
            </pre>
          </details>
          <p className="text-[9px] text-muted-foreground leading-relaxed">
            Copying the Computer packet is a manual handoff only. It has not been connected or sent anywhere.
          </p>
        </div>
      )}
      {copyMessage && <p role="status" data-testid="status-grok-draft-copy" className="text-[10px] text-muted-foreground">{copyMessage}</p>}
    </section>
  );
}

const REPORT_TYPES: ReportType[] = ["SSP", "SAP", "SAR", "POA&M", "cATO Package", "Insurance Package"];
const APPROVAL_STATES: ApprovalState[] = ["DRAFT", "REVIEWED", "APPROVED"];
const SEVERITY_OPTIONS = ["Low", "Moderate", "High", "Critical", "Informational"];
const STATUS_OPTIONS = ["Open", "Closed", "Risk Accepted", "Mitigated"];
export const POSTURE_HUB_BY_FRAMEWORK: Partial<Record<ActiveFramework, string>> = {
  "CMMC Level 2": "cmmc-hub",
  "CMMC Level 1": "cmmc-l1-hub",
  "SOC 2 Type II": "soc2-hub",
  "FedRAMP Moderate": "fedramp-hub",
  "NIST AI RMF": "nist-ai-rmf-hub",
  "ISO/IEC 27001:2022": "iso27001-hub",
  "NIST SP 800-171 Rev 3": "nist800171r3-hub",
  "IEC 62443-3-3": "iec62443-3-3-hub",
};

function getDefaultDetails(reportType: ReportType): any {
  switch (reportType) {
    case "SSP": return { systemDescription: "", boundaryComponents: [], assets: [], dataTypes: [], users: [], interconnections: [], controlImplementations: [] };
    case "SAP": return { assessmentScope: "", rulesOfEngagement: "", samplingStrategy: "", assessmentMethods: "", schedule: "", assessor: "", independenceStatement: "" };
    case "SAR": return { assessmentMethodology: "", results: [], determinations: [], risks: [], limitations: [], evidenceCitations: [] };
    case "POA&M": return { weaknessSource: "", rootCause: "", resources: "", milestones: [], closureValidation: "" };
    case "cATO Package": return { monitoringStrategy: "", metrics: [], significantChangeEvents: [], currentEvidence: [], unresolvedRisks: [], aoDecisionRecord: "" };
    case "Insurance Package": return { underwritingFacts: [], safeguards: [], resilienceBackupEvidence: [], vulnerabilitiesEdr: [], incidentsLossHistory: [], declarations: "" };
  }
}

export default function ReportStudio() {
  const queryClient = useQueryClient();
  const search = useSearch();
  const token = getStoredToken();
  const isSignedIn = !!token;

  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(null);
  const govCtx = useGovernanceContext();
  const projectScope = useGovernanceProjectScope('report-studio', govCtx.data, govCtx.scope);
  const [approverEmail, setApproverEmail] = useState('');
  const [legacyApprovalName, setLegacyApprovalName] = useState<string | null>(null);
  const approval = approvalEligibility(govCtx.data, approverEmail);

  useEffect(() => {
    const w = new URLSearchParams(search).get('workspace');
    if (w) setActiveWorkspaceId(w);
  }, [search]);

  const { data: workspaces = [], refetch: refetchWorkspaces } = useListGovernanceReportWorkspaces({
    query: { enabled: isSignedIn, queryKey: getListGovernanceReportWorkspacesQueryKey() },
    request: { headers: apiHeaders() }
  });

  const { data: activeWorkspaceDetail, refetch: refetchWorkspace } = useGetGovernanceReportWorkspace(
    activeWorkspaceId || "",
    {
      query: { enabled: !!activeWorkspaceId && isSignedIn, queryKey: getGetGovernanceReportWorkspaceQueryKey(activeWorkspaceId || "") },
      request: { headers: apiHeaders() }
    }
  );

  const createWorkspace = useCreateGovernanceReportWorkspace({ request: { headers: apiHeaders() } });
  const updateWorkspace = useUpdateGovernanceReportWorkspace({ request: { headers: apiHeaders() } });
  const createRevision = useCreateGovernanceReportRevision({ request: { headers: apiHeaders() } });
  const createReview = useCreateGovernanceReportReview({ request: { headers: apiHeaders() } });
  const createPostureImport = useCreateGovernanceReportPostureImport({ request: { headers: apiHeaders() } });

  const exportQuery = useExportGovernanceReportWorkspace(
    activeWorkspaceId || "",
    {
      query: { enabled: false, queryKey: getExportGovernanceReportWorkspaceQueryKey(activeWorkspaceId || "") },
      request: { headers: apiHeaders() }
    }
  );

  const [formData, setFormData] = useState<Omit<PrintableReportInput, 'findings' | 'evidenceProvenance' | 'details'> & {
    findings: ReportFinding[];
    evidenceProvenance: string[];
    details: any;
  }>({
    reportType: "SSP",
    organization: "",
    system: "",
    boundary: "",
    owner: "",
    preparer: "",
    classification: "",
    frameworks: [],
    reportingPeriod: "",
    approvalState: "DRAFT",
    documentId: "",
    generatedAt: new Date().toISOString(),
    approvalName: "",
    approvalDate: "",
    explicitHumanAttestation: false,
    findings: [],
    evidenceProvenance: [],
    details: getDefaultDetails("SSP")
  });

  useEffect(() => {
    if (activeWorkspaceDetail) {
      const docInput = activeWorkspaceDetail.documentInput as Record<string, any>;
      setFormData({
        reportType: activeWorkspaceDetail.reportType as ReportType,
        organization: docInput.organization || "",
        system: docInput.system || "",
        boundary: docInput.boundary || "",
        owner: docInput.owner || "",
        preparer: docInput.preparer || "",
        classification: docInput.classification || "",
        frameworks: (docInput.frameworks as ActiveFramework[]) || [],
        reportingPeriod: docInput.reportingPeriod || "",
        approvalState: activeWorkspaceDetail.approvalState as ApprovalState,
        documentId: docInput.documentId || "",
        generatedAt: docInput.generatedAt || new Date().toISOString(),
        approvalName: docInput.approverEmail ? (docInput.approvalName || "") : "",
        approvalDate: docInput.approvalDate || "",
        explicitHumanAttestation: docInput.explicitHumanAttestation || false,
        findings: (activeWorkspaceDetail.findings as unknown as ReportFinding[]) || [],
        evidenceProvenance: (activeWorkspaceDetail.evidenceReferences as any[] || []).map(ref => ref.name || ""),
        details: docInput.details || getDefaultDetails(activeWorkspaceDetail.reportType as ReportType)
      });
      // Legacy free-text approver names are kept visible as historical/unverified, never trusted.
      setLegacyApprovalName(!docInput.approverEmail && docInput.approvalName ? String(docInput.approvalName) : null);
      setApproverEmail(typeof docInput.approverEmail === 'string' ? docInput.approverEmail : defaultApprover(govCtx.data));
    }
  }, [activeWorkspaceDetail]);

  const compiledCmmc = (() => {
    const d = activeWorkspaceDetail?.documentInput as Record<string, unknown> | undefined;
    return !!d && (d.documentLayout === 'cmmc-collaboration-v1' || d.collaborationVersion === 1);
  })();
  const LOCKED_MSG = "This is a compiled CMMC evidence package. Its practices and evidence-index bindings are server-rendered and read-only here; the generic editor cannot update, freeze or re-import it. Create a new package from SpiderClaw drafts to regenerate. Reviews and verified downloads remain available.";
  const [error, setError] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState(false);

  // Review state
  useEffect(() => {
    if (!approverEmail) setApproverEmail(defaultApprover(govCtx.data));
  }, [govCtx.data?.actorEmail, govCtx.data?.canApprove]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setApproverEmail(''); setLegacyApprovalName(null); }, [govCtx.scope]);

  const selectApprover = (email: string) => {
    setApproverEmail(email);
    // approvalName stores the authoritative email (server matches it exactly at approval).
    setFormData(prev => ({ ...prev, approvalName: email ? email.trim().toLowerCase() : "" }));
  };

  const latestRevision = (activeWorkspaceDetail as any)?.latestRevision ?? null;
  const savedApproverReady = savedApproverMatches(latestRevision, govCtx.data?.actorEmail);
  const approveReviewReady = approval.allowed && savedApproverReady;

  const [reviewStatus, setReviewStatus] = useState<GovernanceReportReviewStatus>("REVIEWED");
  const [reviewRationale, setReviewRationale] = useState("");
  const [reviewAttestation, setReviewAttestation] = useState(false);

  const updateField = (field: keyof typeof formData, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const updateReportType = (rt: ReportType) => {
    setFormData(prev => ({
      ...prev,
      reportType: rt,
      details: getDefaultDetails(rt)
    }));
  };

  const toggleFramework = (fw: ActiveFramework) => {
    setFormData(prev => ({
      ...prev,
      frameworks: prev.frameworks.includes(fw)
        ? prev.frameworks.filter(f => f !== fw)
        : [...prev.frameworks, fw]
    }));
  };

  const addFinding = () => {
    const newFinding: ReportFinding = {
      id: `FND-${Date.now().toString().slice(-4)}`,
      title: "New finding",
      severity: "Moderate",
      status: "Open",
      description: "",
      owner: "",
      dueDate: ""
    };
    updateField('findings', [...formData.findings, newFinding]);
  };

  const updateFinding = (index: number, field: keyof ReportFinding, value: string) => {
    const newFindings = [...formData.findings];
    newFindings[index] = { ...newFindings[index], [field]: value };
    updateField('findings', newFindings);
  };

  const removeFinding = (index: number) => {
    const newFindings = [...formData.findings];
    newFindings.splice(index, 1);
    updateField('findings', newFindings);
  };

  const addProvenance = () => {
    updateField('evidenceProvenance', [...formData.evidenceProvenance, ""]);
  };

  const updateProvenance = (index: number, value: string) => {
    const newProv = [...formData.evidenceProvenance];
    newProv[index] = value;
    updateField('evidenceProvenance', newProv);
  };

  const removeProvenance = (index: number) => {
    const newProv = [...formData.evidenceProvenance];
    newProv.splice(index, 1);
    updateField('evidenceProvenance', newProv);
  };

  const updateDetail = (field: string, value: any) => {
    setFormData(prev => ({ ...prev, details: { ...prev.details, [field]: value } }));
  };

  const updateDetailStringArray = (field: string, index: number, value: string) => {
    const newArr = [...formData.details[field]];
    newArr[index] = value;
    updateDetail(field, newArr);
  };

  const addDetailStringArray = (field: string) => {
    updateDetail(field, [...formData.details[field], ""]);
  };

  const removeDetailStringArray = (field: string, index: number) => {
    const newArr = [...formData.details[field]];
    newArr.splice(index, 1);
    updateDetail(field, newArr);
  };

  const updateDetailRow = (field: string, index: number, subField: 'label' | 'value', value: string) => {
    const newArr = [...formData.details[field]];
    newArr[index] = { ...newArr[index], [subField]: value };
    updateDetail(field, newArr);
  };

  const addDetailRow = (field: string) => {
    updateDetail(field, [...formData.details[field], { label: "", value: "" }]);
  };

  const removeDetailRow = (field: string, index: number) => {
    const newArr = [...formData.details[field]];
    newArr.splice(index, 1);
    updateDetail(field, newArr);
  };

  const validate = (): boolean => {
    setError(null);
    if (!formData.organization || !formData.system || !formData.boundary || !formData.owner || !formData.preparer || !formData.classification || !formData.reportingPeriod) {
      setError("Please fill out all required common document context and metadata fields (Organization, System Name, Boundary, Owner, Preparer, Classification, Reporting Period).");
      return false;
    }

    if (formData.approvalState === "APPROVED") {
      if (!approval.allowed) {
        setError(`APPROVED is not available: ${approval.reason}`);
        return false;
      }
      if (!formData.approvalName || !formData.approvalDate || !formData.explicitHumanAttestation) {
        setError("APPROVED reports require an Approval Name, Approval Date, and Explicit Human Attestation.");
        return false;
      }
    }
    return true;
  };

  const generateHtml = () => {
    if (!validate()) return null;
    try {
      return buildPrintableComplianceReport(formData as PrintableReportInput);
    } catch (e: any) {
      if (e instanceof ReportValidationError) {
        setError(e.message);
      } else {
        setError("An unexpected error occurred during generation.");
      }
      return null;
    }
  };

  const handlePreview = () => {
    if (compiledCmmc) { void handleServerPreview(); return; }
    const html = generateHtml();
    if (!html) return;
    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank');
  };

  const handleDownload = () => {
    if (compiledCmmc) { void handleDownloadExport(); return; }
    const html = generateHtml();
    if (!html) return;
    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${formData.reportType.replace(/\s+/g, '_')}_${(formData.system || 'Report').replace(/\s+/g, '_')}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const getWorkspaceInput = () => {
    return {
      title: formData.system || "Untitled Workspace",
      reportType: formData.reportType as any,
      documentInput: {
        organization: formData.organization,
        system: formData.system,
        boundary: formData.boundary,
        owner: formData.owner,
        preparer: formData.preparer,
        classification: formData.classification,
        reportingPeriod: formData.reportingPeriod,
        approvalName: formData.approvalName,
        ...(approverEmail ? { approverEmail } : {}),
        ...(projectScope.project ? { projectId: projectScope.project.id, projectName: projectScope.project.name } : {}),
        approvalDate: formData.approvalDate,
        details: formData.details,
        frameworks: formData.frameworks,
        explicitHumanAttestation: formData.explicitHumanAttestation
      },
      findings: formData.findings as any[],
      evidenceReferences: formData.evidenceProvenance.map(ref => ({ name: ref })) as any[]
    };
  };

  const handleCreateWorkspace = async () => {
    if (!validate()) return;
    try {
      const ws = await createWorkspace.mutateAsync({ data: getWorkspaceInput() });
      setActiveWorkspaceId(ws.id);
      refetchWorkspaces();
    } catch (e: any) {
      setError(e.message || "Failed to create workspace");
    }
  };

  const handleSaveUpdates = async () => {
    if (compiledCmmc) { setError(LOCKED_MSG); return; }
    if (!activeWorkspaceId || !validate()) return;
    try {
      await updateWorkspace.mutateAsync({ workspaceId: activeWorkspaceId, data: getWorkspaceInput() });
      refetchWorkspace();
      refetchWorkspaces();
    } catch (e: any) {
      setError(e.message || "Failed to save updates");
    }
  };

  const handleCreateRevision = async () => {
    if (compiledCmmc) { setError(LOCKED_MSG); return; }
    if (!activeWorkspaceId || !validate()) return;
    try {
      const built = buildRevisionSnapshot({ ...formData }, {
        project: projectScope.project, templateSet: govCtx.data?.templateSet ?? 'gp-existing-professional-formats',
        approverEmail, capturedAt: new Date().toISOString(),
      });
      if (!built.ok) { setError(built.error); return; }
      await createRevision.mutateAsync({ workspaceId: activeWorkspaceId, data: { inputSnapshot: built.snapshot as any } });
      refetchWorkspace();
      refetchWorkspaces();
    } catch (e: any) {
      setError(e.message || "Failed to create revision");
    }
  };

  const handleAddReview = async () => {
    if (reviewStatus === "APPROVED" && !approval.allowed) {
      setError(`APPROVED review is not available: ${approval.reason}`);
      return;
    }
    if (reviewStatus === "APPROVED" && !savedApproverReady) {
      setError("APPROVED requires that the latest saved revision names you as approver. Select yourself and freeze a new DRAFT revision first, then approve that revision.");
      return;
    }
    if (reviewStatus === "APPROVED" && (!reviewAttestation || !formData.approvalName || !formData.approvalDate)) {
      setError("APPROVED reviews require checking the attestation box and ensuring Approval Name and Date are filled out.");
      return;
    }
    if (!activeWorkspaceId) return;
    try {
      await createReview.mutateAsync({
        workspaceId: activeWorkspaceId,
        data: {
          status: reviewStatus as any,
          rationale: reviewRationale,
          ...(approverEmail ? { approverEmail } : {}),
          ...(reviewStatus === "APPROVED" ? {
            explicitHumanAttestation: reviewAttestation,
            approvalDate: formData.approvalDate || new Date().toISOString().split('T')[0]
          } : {})
        }
      });
      setReviewRationale("");
      setReviewAttestation(false);
      refetchWorkspace();
      refetchWorkspaces();
    } catch (e: any) {
      const msg = String(e?.message ?? '');
      setError(/saved_approver_mismatch/.test(msg) || e?.status === 409
        ? "The server rejected approval: the latest saved revision does not name you as approver. Select yourself, freeze a new DRAFT revision, then approve it."
        : msg || "Failed to add review (may require admin for APPROVED)");
    }
  };

  const handleImportPosture = async () => {
    if (compiledCmmc) { setError(LOCKED_MSG); return; }
    if (!activeWorkspaceId) return;
    try {
      setIsImporting(true);
      const res = await fetch(`${getApiBase()}/api/evidence-hub/cexr/data`, { headers: apiHeaders() });
      if (!res.ok) throw new Error("Failed to fetch CEXR data");
      const cexrData = await res.json();
      const frameworksData = cexrData.frameworks || [];
      for (const fw of formData.frameworks) {
        const hubId = POSTURE_HUB_BY_FRAMEWORK[fw];
        const match = hubId ? frameworksData.find((f: any) => f.hubId === hubId) : null;
        if (!match) continue;
        const capturedAt = new Date().toISOString();
        const payload = {
          framework: fw,
          source: GovernanceReportPostureImportSource.route,
          capturedAt,
          sourceUpdatedAt: match.sourceUpdatedAt || capturedAt,
          freshnessState: match.connectionStatus === "CONNECTED"
            ? GovernanceReportPostureImportFreshnessState.FRESH
            : GovernanceReportPostureImportFreshnessState.UNKNOWN,
          rawSnapshot: { ...match, sourceHubId: hubId } as Record<string, unknown>
        };

        await createPostureImport.mutateAsync({
          workspaceId: activeWorkspaceId,
          data: payload as any
        });
      }
      refetchWorkspace();
    } catch (e: any) {
      setError(e.message || "Failed to import posture");
    } finally {
      setIsImporting(false);
    }
  };

  const handleServerPreview = async () => {
    try {
      const { data: html, error: exportError } = await exportQuery.refetch();
      if (exportError) throw exportError;
      if (!html) throw new Error("No HTML returned from export");
      window.open(URL.createObjectURL(new Blob([html], { type: 'text/html' })), '_blank');
    } catch (e: any) { setError(e.message || "Failed to open verified preview"); }
  };

  const handleDownloadEvidenceIndex = async () => {
    if (!activeWorkspaceId) return;
    try {
      const r = await fetch(`${getApiBase()}/api/governance-report-workspaces/${encodeURIComponent(activeWorkspaceId)}/cmmc-evidence-index`, { headers: apiHeaders(), credentials: 'include' });
      if (!r.ok) throw new Error(`Evidence index download refused (${r.status}); hash verification failed or index unavailable.`);
      const url = URL.createObjectURL(new Blob([await r.text()], { type: 'application/json' }));
      const a = document.createElement('a'); a.href = url; a.download = `cmmc-evidence-index-${activeWorkspaceId}.json`; a.click(); URL.revokeObjectURL(url);
    } catch (e: any) { setError(e.message || "Failed to download evidence index"); }
  };

    const handleDownloadExport = async () => {
    if (!activeWorkspaceId) return;
    try {
      const { data: html, error: exportError } = await exportQuery.refetch();
      if (exportError) throw exportError;
      if (!html) throw new Error("No HTML returned from export");

      const blob = new Blob([html], { type: 'text/html' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${formData.reportType.replace(/\s+/g, '_')}_${(formData.system || 'Report').replace(/\s+/g, '_')}_Verified.html`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e: any) {
      setError(e.message || "Failed to export verified HTML");
    }
  };

  const renderDetailsForm = () => {
    const { reportType, details } = formData;

    const StringArrayInput = ({ title, field }: { title: string, field: string }) => (
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-xs font-semibold text-muted-foreground uppercase">{title}</label>
          <button onClick={() => addDetailStringArray(field)} className="text-[10px] flex items-center gap-1 text-primary hover:text-primary/80 font-semibold">
            <Plus className="w-3 h-3" /> Add
          </button>
        </div>
        {(!details[field] || details[field].length === 0) && <div className="text-xs text-muted-foreground italic">None added.</div>}
        <div className="space-y-2">
          {details[field]?.map((item: string, i: number) => (
            <div key={i} className="flex items-center gap-2">
              <input type="text" value={item} onChange={e => updateDetailStringArray(field, i, e.target.value)} className="flex-1 bg-background border border-border rounded-md px-3 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground" />
              <button onClick={() => removeDetailStringArray(field, i)} className="p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-md transition-colors"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          ))}
        </div>
      </div>
    );

    const DetailRowArrayInput = ({ title, field, labelHeader = "Label", valueHeader = "Value" }: { title: string, field: string, labelHeader?: string, valueHeader?: string }) => (
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-xs font-semibold text-muted-foreground uppercase">{title}</label>
          <button onClick={() => addDetailRow(field)} className="text-[10px] flex items-center gap-1 text-primary hover:text-primary/80 font-semibold">
            <Plus className="w-3 h-3" /> Add
          </button>
        </div>
        {(!details[field] || details[field].length === 0) && <div className="text-xs text-muted-foreground italic">None added.</div>}
        <div className="space-y-2">
          {details[field]?.map((item: { label: string, value: string }, i: number) => (
            <div key={i} className="flex items-start gap-2">
              <input type="text" placeholder={labelHeader} value={item.label} onChange={e => updateDetailRow(field, i, 'label', e.target.value)} className="w-1/3 bg-background border border-border rounded-md px-3 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground" />
              <textarea placeholder={valueHeader} value={item.value} onChange={e => updateDetailRow(field, i, 'value', e.target.value)} rows={1} className="flex-1 bg-background border border-border rounded-md px-3 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground resize-none" />
              <button onClick={() => removeDetailRow(field, i)} className="p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-md transition-colors mt-0.5"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          ))}
        </div>
      </div>
    );

    if (reportType === "SSP") {
      return (
        <>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground uppercase">System Description</label>
            <textarea value={details?.systemDescription || ''} onChange={e => updateDetail('systemDescription', e.target.value)} rows={3} className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground resize-none" />
          </div>
          <StringArrayInput title="Boundary Components" field="boundaryComponents" />
          <StringArrayInput title="Assets" field="assets" />
          <StringArrayInput title="Data Types" field="dataTypes" />
          <StringArrayInput title="Users" field="users" />
          <DetailRowArrayInput title="Interconnections" field="interconnections" labelHeader="System/Component" valueHeader="Description" />
          <DetailRowArrayInput title="Control Implementations" field="controlImplementations" labelHeader="Control ID" valueHeader="Implementation details" />
        </>
      );
    }

    if (reportType === "SAP") {
      return (
        <>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground uppercase">Assessment Scope</label>
            <textarea value={details?.assessmentScope || ''} onChange={e => updateDetail('assessmentScope', e.target.value)} rows={2} className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground resize-none" />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground uppercase">Rules of Engagement</label>
            <textarea value={details?.rulesOfEngagement || ''} onChange={e => updateDetail('rulesOfEngagement', e.target.value)} rows={2} className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground resize-none" />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground uppercase">Sampling Strategy</label>
            <textarea value={details?.samplingStrategy || ''} onChange={e => updateDetail('samplingStrategy', e.target.value)} rows={2} className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground resize-none" />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground uppercase">Assessment Methods</label>
            <textarea value={details?.assessmentMethods || ''} onChange={e => updateDetail('assessmentMethods', e.target.value)} rows={2} className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground resize-none" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground uppercase">Schedule</label>
              <input type="text" value={details?.schedule || ''} onChange={e => updateDetail('schedule', e.target.value)} className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground uppercase">Assessor</label>
              <input type="text" value={details?.assessor || ''} onChange={e => updateDetail('assessor', e.target.value)} className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground" />
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground uppercase">Independence Statement</label>
            <textarea value={details?.independenceStatement || ''} onChange={e => updateDetail('independenceStatement', e.target.value)} rows={2} className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground resize-none" />
          </div>
        </>
      );
    }

    if (reportType === "SAR") {
      return (
        <>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground uppercase">Assessment Methodology</label>
            <textarea value={details?.assessmentMethodology || ''} onChange={e => updateDetail('assessmentMethodology', e.target.value)} rows={2} className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground resize-none" />
          </div>
          <DetailRowArrayInput title="Results" field="results" labelHeader="Control / Item" valueHeader="Result details" />
          <DetailRowArrayInput title="Determinations" field="determinations" labelHeader="Finding / Status" valueHeader="Determination details" />
          <DetailRowArrayInput title="Risks" field="risks" labelHeader="Risk Identifier" valueHeader="Risk description" />
          <StringArrayInput title="Limitations" field="limitations" />
          <StringArrayInput title="Evidence Citations" field="evidenceCitations" />
        </>
      );
    }

    if (reportType === "POA&M") {
      return (
        <>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground uppercase">Weakness Source</label>
            <input type="text" value={details?.weaknessSource || ''} onChange={e => updateDetail('weaknessSource', e.target.value)} className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground" />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground uppercase">Root Cause</label>
            <textarea value={details?.rootCause || ''} onChange={e => updateDetail('rootCause', e.target.value)} rows={2} className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground resize-none" />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground uppercase">Resources Required</label>
            <input type="text" value={details?.resources || ''} onChange={e => updateDetail('resources', e.target.value)} className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground" />
          </div>
          <DetailRowArrayInput title="Milestones" field="milestones" labelHeader="Date / Status" valueHeader="Milestone description" />
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground uppercase">Closure Validation</label>
            <textarea value={details?.closureValidation || ''} onChange={e => updateDetail('closureValidation', e.target.value)} rows={2} className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground resize-none" />
          </div>
        </>
      );
    }

    if (reportType === "cATO Package") {
      return (
        <>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground uppercase">Monitoring Strategy</label>
            <textarea value={details?.monitoringStrategy || ''} onChange={e => updateDetail('monitoringStrategy', e.target.value)} rows={2} className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground resize-none" />
          </div>
          <DetailRowArrayInput title="Metrics" field="metrics" labelHeader="Metric Name" valueHeader="Value / Status" />
          <DetailRowArrayInput title="Significant Change Events" field="significantChangeEvents" labelHeader="Date" valueHeader="Change description" />
          <StringArrayInput title="Current Evidence Links" field="currentEvidence" />
          <DetailRowArrayInput title="Unresolved Risks" field="unresolvedRisks" labelHeader="Risk ID" valueHeader="Details" />
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground uppercase">AO Decision Record</label>
            <textarea value={details?.aoDecisionRecord || ''} onChange={e => updateDetail('aoDecisionRecord', e.target.value)} rows={2} className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground resize-none" />
          </div>
        </>
      );
    }

    if (reportType === "Insurance Package") {
      return (
        <>
          <DetailRowArrayInput title="Underwriting Facts" field="underwritingFacts" labelHeader="Fact" valueHeader="Details" />
          <DetailRowArrayInput title="Safeguards" field="safeguards" labelHeader="Control Type" valueHeader="Implementation details" />
          <StringArrayInput title="Resilience & Backup Evidence" field="resilienceBackupEvidence" />
          <DetailRowArrayInput title="Vulnerabilities & EDR" field="vulnerabilitiesEdr" labelHeader="System / Tool" valueHeader="Status details" />
          <DetailRowArrayInput title="Incidents & Loss History" field="incidentsLossHistory" labelHeader="Date / Type" valueHeader="Incident details" />
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground uppercase">Declarations</label>
            <textarea value={details?.declarations || ''} onChange={e => updateDetail('declarations', e.target.value)} rows={2} className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground resize-none" />
          </div>
        </>
      );
    }

    return null;
  };

  return (
    <div className="min-h-screen pt-20 pb-20 bg-background">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

        <div className="mb-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <FileSignature className="w-5 h-5 text-primary" />
                <span className="text-xs font-mono font-bold uppercase tracking-widest text-muted-foreground">
                  Governance Artifacts
                </span>
              </div>
              <h1 className="text-3xl font-bold tracking-tight text-foreground">Report Studio</h1>
              <p className="text-sm text-muted-foreground mt-2 max-w-2xl">
                Generate static, self-contained HTML evidence packages for review. No claims of authorization, certification, or underwriting are made automatically.
              </p>
              <p data-testid="text-template-set" className="text-[11px] text-muted-foreground mt-1">{TEMPLATE_SET_NOTE} Frozen revisions are always DRAFT; approval is a separate signed-in review.</p>
              {isSignedIn && (
                <div className="mt-3 max-w-sm" data-testid="report-project-scope">
                  <GovernanceProjectSelect ctx={govCtx.data} isLoading={govCtx.isLoading} isError={govCtx.isError}
                    signedIn={govCtx.scope !== 'anonymous'} onRetry={() => void govCtx.refetch()}
                    projectId={projectScope.projectId} onSelect={projectScope.select} restoredDenied={projectScope.restoredDenied} />
                </div>
              )}
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <button
                onClick={handlePreview}
                className="flex items-center gap-2 px-4 py-2 rounded-lg border border-border/80 bg-card hover:bg-muted/50 text-sm font-semibold transition-colors text-foreground"
              >
                <Eye className="w-4 h-4" /> {compiledCmmc ? "Verified Preview" : "Local Preview"}
              </button>
              <button
                onClick={handleDownload}
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-card border border-border hover:bg-muted/50 text-foreground text-sm font-semibold transition-colors"
              >
                <Download className="w-4 h-4" /> {compiledCmmc ? "Verified HTML" : "Local HTML"}
              </button>
            </div>
          </div>
          {error && (
            <div className="mt-4 rounded-lg bg-destructive/10 border border-destructive/30 p-4 flex items-start gap-3 text-destructive animate-fade-in">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <div className="text-sm font-medium leading-relaxed">{error}</div>
            </div>
          )}
        </div>

        <SpiderClawDrafts onCreated={async id => {
          await refetchWorkspaces();
          setActiveWorkspaceId(id);
        }} />
        {compiledCmmc && (
          <div role="status" data-testid="cmmc-compiled-lock" className="mb-6 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-foreground space-y-2">
            <p className="font-semibold">Compiled CMMC package: read-only</p>
            <p>{LOCKED_MSG} The fields below are not the source of this document and are inert.</p>
            <button type="button" onClick={handleDownloadEvidenceIndex} className="underline text-xs font-semibold">Download hash-verified evidence index (JSON)</button>
          </div>
        )}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
          <div className={`lg:col-span-3 space-y-6${compiledCmmc ? ' opacity-50 pointer-events-none select-none' : ''}`} aria-hidden={compiledCmmc || undefined} {...(compiledCmmc ? ({ inert: true } as object) : {})}>

            <div className="rounded-xl border border-border bg-card p-6 space-y-4 shadow-sm">
              <h2 className="text-lg font-bold text-foreground border-b border-border/50 pb-2 mb-4">Document Context</h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-muted-foreground uppercase">Report Type</label>
                  <select
                    value={formData.reportType}
                    onChange={e => updateReportType(e.target.value as ReportType)}
                    className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground"
                  >
                    {REPORT_TYPES.map(rt => <option key={rt} value={rt}>{rt}</option>)}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-muted-foreground uppercase">Approval State</label>
                  <select
                    value={formData.approvalState}
                    onChange={e => updateField('approvalState', e.target.value as ApprovalState)}
                    disabled={!!activeWorkspaceId}
                    className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground disabled:opacity-50"
                  >
                    {APPROVAL_STATES.map(st => <option key={st} value={st} disabled={st === 'APPROVED' && !approval.allowed}>{st}</option>)}
                  </select>
                  {!!activeWorkspaceId && <p className="text-[10px] text-muted-foreground">Managed by server reviews.</p>}
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-muted-foreground uppercase text-destructive">Organization *</label>
                  <input
                    type="text" value={formData.organization} onChange={e => updateField('organization', e.target.value)}
                    placeholder="E.g., Acme Corp"
                    className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-muted-foreground uppercase text-destructive">System Name *</label>
                  <input
                    type="text" value={formData.system} onChange={e => updateField('system', e.target.value)}
                    placeholder="E.g., Production Environment"
                    className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground"
                  />
                </div>

                <div className="md:col-span-2 space-y-1.5">
                  <label className="text-xs font-semibold text-muted-foreground uppercase text-destructive">Boundary Description *</label>
                  <textarea
                    value={formData.boundary} onChange={e => updateField('boundary', e.target.value)} rows={3}
                    placeholder="Describe logical and physical bounds."
                    className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground resize-none"
                  />
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-6 space-y-4 shadow-sm">
              <h2 className="text-lg font-bold text-foreground border-b border-border/50 pb-2 mb-4">Metadata & Signatures</h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-muted-foreground uppercase text-destructive">System Owner *</label>
                  <input type="text" value={formData.owner} onChange={e => updateField('owner', e.target.value)} placeholder="Jane Doe" className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-muted-foreground uppercase text-destructive">Preparer *</label>
                  <input type="text" value={formData.preparer} onChange={e => updateField('preparer', e.target.value)} placeholder="John Smith" className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-muted-foreground uppercase text-destructive">Classification *</label>
                  <input type="text" value={formData.classification} onChange={e => updateField('classification', e.target.value)} placeholder="CUI / Sensitive" className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-muted-foreground uppercase text-destructive">Reporting Period *</label>
                  <input type="text" value={formData.reportingPeriod} onChange={e => updateField('reportingPeriod', e.target.value)} placeholder="YYYY-MM to YYYY-MM" className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground" />
                </div>
                <div className="space-y-1.5">
                  <label className={`text-xs font-semibold uppercase ${formData.approvalState === 'APPROVED' ? 'text-destructive' : 'text-muted-foreground'}`}>Approval Name {formData.approvalState === 'APPROVED' ? '*' : '(Optional)'}</label>
                  <ApproverSelect ctx={govCtx.data} value={approverEmail} onChange={selectApprover} legacyName={legacyApprovalName} />
                </div>
                <div className="space-y-1.5">
                  <label className={`text-xs font-semibold uppercase ${formData.approvalState === 'APPROVED' ? 'text-destructive' : 'text-muted-foreground'}`}>Approval Date {formData.approvalState === 'APPROVED' ? '*' : '(Optional)'}</label>
                  <input type="text" value={formData.approvalDate} onChange={e => updateField('approvalDate', e.target.value)} placeholder="YYYY-MM-DD" className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground" />
                </div>
                {formData.approvalState === "APPROVED" && !activeWorkspaceId && (
                  <div className="md:col-span-2 pt-2">
                    <label className="flex items-center gap-3 bg-destructive/5 border border-destructive/20 rounded-md p-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formData.explicitHumanAttestation}
                        onChange={e => updateField('explicitHumanAttestation', e.target.checked)}
                        className="w-4 h-4 text-primary bg-background border-border rounded focus:ring-primary/50"
                      />
                      <span className="text-xs font-medium text-foreground">
                        I attest that I am an authorized signatory, the evidence is correct, and I formally approve this package.
                      </span>
                    </label>
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-6 space-y-6 shadow-sm">
              <h2 className="text-lg font-bold text-foreground border-b border-border/50 pb-2">Report Specific Details: {formData.reportType}</h2>
              {renderDetailsForm()}
            </div>

            <div className="rounded-xl border border-border bg-card p-6 space-y-4 shadow-sm">
              <div className="flex items-center justify-between border-b border-border/50 pb-2 mb-4">
                <h2 className="text-lg font-bold text-foreground">Evidence Provenance</h2>
                <button onClick={addProvenance} className="text-xs flex items-center gap-1 text-primary hover:text-primary/80 font-semibold">
                  <Plus className="w-3.5 h-3.5" /> Add Source
                </button>
              </div>

              {formData.evidenceProvenance.length === 0 && (
                <div className="text-sm text-muted-foreground italic p-4 text-center border border-dashed border-border/60 rounded-lg">No evidence sources documented.</div>
              )}

              <div className="space-y-3">
                {formData.evidenceProvenance.map((prov, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <input
                      type="text" value={prov} onChange={e => updateProvenance(i, e.target.value)}
                      placeholder="Name/link to evidence source"
                      className="flex-1 bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground"
                    />
                    <button onClick={() => removeProvenance(i)} className="p-2 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-md transition-colors">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-6 space-y-4 shadow-sm">
              <div className="flex items-center justify-between border-b border-border/50 pb-2 mb-4">
                <h2 className="text-lg font-bold text-foreground">Findings & POA&M</h2>
                <button onClick={addFinding} className="text-xs flex items-center gap-1 text-primary hover:text-primary/80 font-semibold">
                  <Plus className="w-3.5 h-3.5" /> Add Finding
                </button>
              </div>

              {formData.findings.length === 0 && (
                <div className="text-sm text-muted-foreground italic p-6 text-center border border-dashed border-border/60 rounded-lg">No findings or POA&M items recorded.</div>
              )}

              <div className="space-y-4">
                {formData.findings.map((finding, i) => (
                  <div key={finding.id} className="border border-border/60 rounded-lg bg-background p-4 relative group">
                    <button onClick={() => removeFinding(i)} className="absolute top-3 right-3 text-muted-foreground hover:text-destructive hover:bg-destructive/10 p-1.5 rounded transition-colors opacity-0 group-hover:opacity-100">
                      <Trash2 className="w-4 h-4" />
                    </button>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-3 pr-8">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">ID</label>
                        <input type="text" value={finding.id} onChange={e => updateFinding(i, 'id', e.target.value)} className="w-full bg-muted/30 border border-border/50 rounded px-2 py-1 text-xs text-foreground font-mono" />
                      </div>
                      <div className="space-y-1 sm:col-span-3">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Title</label>
                        <input type="text" value={finding.title} onChange={e => updateFinding(i, 'title', e.target.value)} className="w-full bg-muted/30 border border-border/50 rounded px-2 py-1 text-xs text-foreground" />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Severity</label>
                        <select value={finding.severity} onChange={e => updateFinding(i, 'severity', e.target.value)} className="w-full bg-muted/30 border border-border/50 rounded px-2 py-1 text-xs text-foreground">
                          {SEVERITY_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Status</label>
                        <select value={finding.status} onChange={e => updateFinding(i, 'status', e.target.value)} className="w-full bg-muted/30 border border-border/50 rounded px-2 py-1 text-xs text-foreground">
                          {STATUS_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Owner</label>
                        <input type="text" value={finding.owner} onChange={e => updateFinding(i, 'owner', e.target.value)} placeholder="Unassigned" className="w-full bg-muted/30 border border-border/50 rounded px-2 py-1 text-xs text-foreground" />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Due Date</label>
                        <input type="text" value={finding.dueDate} onChange={e => updateFinding(i, 'dueDate', e.target.value)} placeholder="YYYY-MM-DD" className="w-full bg-muted/30 border border-border/50 rounded px-2 py-1 text-xs text-foreground font-mono" />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Description</label>
                      <textarea value={finding.description} onChange={e => updateFinding(i, 'description', e.target.value)} rows={2} className="w-full bg-muted/30 border border-border/50 rounded px-2 py-1 text-xs text-foreground resize-none" />
                    </div>
                  </div>
                ))}
              </div>
            </div>

          </div>

          <div className="space-y-6">
            <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
              <h3 className="font-bold text-foreground mb-4 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-primary" /> Scope Frameworks
              </h3>

              <div className="space-y-2">
                {ACTIVE_FRAMEWORKS.map(fw => {
                  const isActive = formData.frameworks.includes(fw);
                  return (
                    <button
                      key={fw}
                      onClick={() => toggleFramework(fw)}
                      className={`w-full text-left px-3 py-2 rounded-lg border text-sm transition-all flex items-center justify-between ${
                        isActive
                          ? 'border-primary/50 bg-primary/10 text-primary font-medium'
                          : 'border-border bg-background/50 text-muted-foreground hover:border-border/80 hover:text-foreground'
                      }`}
                    >
                      {fw}
                      {isActive && <ShieldCheck className="w-3.5 h-3.5" />}
                    </button>
                  );
                })}
              </div>

              <div className="mt-6 rounded-lg bg-amber-500/10 border border-amber-500/30 p-3">
                <h4 className="text-xs font-bold text-amber-500 mb-1 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5" /> Notice
                </h4>
                <p className="text-[10px] text-amber-500/80 leading-relaxed">
                  Generated reports do not automatically certify or bind coverage. Review limitations section in generated output. REVIEWED does not imply approval.
                </p>
              </div>
            </div>

            {/* WORKSPACE LIFECYCLE PANEL */}
            <div className="rounded-xl border border-border bg-card shadow-sm sticky top-24 overflow-hidden flex flex-col">
              <div className="p-4 border-b border-border/50 bg-muted/10">
                <h3 className="font-bold text-foreground flex items-center gap-2">
                  <Database className="w-4 h-4 text-primary" /> Workspace Hub
                </h3>
              </div>

              {!isSignedIn ? (
                <div className="p-5 text-center space-y-3">
                  <Database className="w-8 h-8 text-muted-foreground mx-auto opacity-50" />
                  <p className="text-xs text-muted-foreground leading-relaxed">Sign in to save workspaces, import posture, create revisions, and conduct formal reviews. Local preview remains available.</p>
                </div>
              ) : !activeWorkspaceId ? (
                <div className="p-4 space-y-4">
                  <div className="bg-primary/5 border border-primary/20 rounded-lg p-3 text-xs text-primary/80">
                    Draft Mode — Changes are local only until saved as a Workspace.
                  </div>

                  <div className="space-y-2">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Saved Workspaces</label>
                    <select
                      value=""
                      onChange={e => setActiveWorkspaceId(e.target.value)}
                      className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground"
                    >
                      <option value="" disabled>Open a workspace...</option>
                      {workspaces.map((ws: any) => (
                        <option key={ws.id} value={ws.id}>{ws.title} ({ws.reportType}) - {ws.approvalState}</option>
                      ))}
                    </select>
                  </div>

                  <button
                    onClick={handleCreateWorkspace}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 text-sm font-semibold transition-colors"
                  >
                    <Save className="w-4 h-4" /> Save as Workspace
                  </button>
                </div>
              ) : (
                <div className="flex flex-col h-full max-h-[70vh] overflow-y-auto">
                  <div className="p-4 space-y-4 border-b border-border/50">
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Active Workspace</div>
                      <div className="text-sm font-semibold text-foreground truncate">{activeWorkspaceDetail?.title || "Loading..."}</div>
                      <div className="mt-1 flex items-center gap-2">
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-border bg-muted/20">{activeWorkspaceDetail?.approvalState}</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={handleSaveUpdates} disabled={compiledCmmc} title={compiledCmmc ? "Compiled CMMC packages are read-only" : undefined}
                        className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded border border-border bg-muted/10 hover:bg-muted/30 text-xs font-semibold transition-colors"
                      >
                        <Save className="w-3.5 h-3.5" /> Update
                      </button>
                      <button
                        onClick={handleCreateRevision} disabled={compiledCmmc} title={compiledCmmc ? "Compiled CMMC packages are read-only" : undefined}
                        className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded border border-border bg-muted/10 hover:bg-muted/30 text-xs font-semibold transition-colors"
                      >
                        <History className="w-3.5 h-3.5" /> Freeze
                      </button>
                    </div>

                    <button
                      onClick={handleImportPosture} disabled={isImporting || compiledCmmc}
                      className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded border border-primary/40 bg-primary/10 hover:bg-primary/20 text-primary text-xs font-semibold transition-colors disabled:opacity-50"
                    >
                      <UploadCloud className="w-3.5 h-3.5" /> {isImporting ? 'Importing...' : 'Import Posture Data'}
                    </button>

                      <GrokDraftAssistPanel key={activeWorkspaceId} workspaceId={activeWorkspaceId} />

                    {activeWorkspaceDetail?.currentExportSha256 && (
    <div className="mt-2 text-center">
      <div className="text-[9px] uppercase tracking-wider text-muted-foreground font-bold mb-1">Current Export Hash</div>
      <div className="text-[10px] font-mono text-muted-foreground bg-background border border-border px-2 py-1 rounded truncate" title={activeWorkspaceDetail.currentExportSha256}>
        {activeWorkspaceDetail.currentExportSha256}
      </div>
    </div>
  )}
  {activeWorkspaceDetail?.currentExportSha256 && (
                      <button
                        onClick={handleDownloadExport}
                        className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-semibold transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" /> Download Verified Export
                      </button>
                    )}
                  </div>

                  <div className="p-4 space-y-4 border-b border-border/50">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5" /> Formal Review
                    </h4>
                    <div className="space-y-2">
                      <select
                        value={reviewStatus}
                        onChange={e => setReviewStatus(e.target.value as GovernanceReportReviewStatus)}
                        className="w-full bg-background border border-border rounded-md px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground"
                      >
                        <option value="REQUEST_CHANGES">Request Changes</option>
                        <option value="REVIEWED">Reviewed</option>
                        <option value="APPROVED" disabled={!approveReviewReady}>Approved</option>
                      </select>
                      {approval.allowed && !savedApproverReady && (
                        <div data-testid="approve-prerequisite" className="text-[10px] text-amber-500 border border-amber-500/30 bg-amber-500/5 rounded-md p-2 space-y-1.5">
                          <p>To approve, the latest saved revision must name you ({govCtx.data?.actorEmail}) as approver. Older revisions are not changed.</p>
                          <button type="button" data-testid="button-freeze-for-approval" onClick={() => void handleCreateRevision()} disabled={compiledCmmc || createRevision.isPending}
                            className="underline disabled:opacity-50">Freeze a new DRAFT revision with me as approver</button>
                          <p>Approval is then a separate review you submit on that revision.</p>
                        </div>
                      )}
                      {approveReviewReady && <p data-testid="approve-ready" className="text-[10px] text-emerald-500">Latest revision #{latestRevision?.number} names you as approver.</p>}
                      <textarea
                        value={reviewRationale} onChange={e => setReviewRationale(e.target.value)}
                        placeholder="Rationale / Notes" rows={2}
                        className="w-full bg-background border border-border rounded-md px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground resize-none"
                      />
                      {reviewStatus === "APPROVED" && (
                        <label className="flex items-start gap-2 bg-destructive/5 border border-destructive/20 rounded-md p-2 cursor-pointer mt-2">
                          <input
                            type="checkbox"
                            checked={reviewAttestation}
                            onChange={e => setReviewAttestation(e.target.checked)}
                            className="w-3.5 h-3.5 text-primary bg-background border-border rounded focus:ring-primary/50 mt-0.5"
                          />
                          <span className="text-[10px] font-medium text-foreground leading-tight">
                            I attest that I am an authorized signatory and formally approve this workspace.
                          </span>
                        </label>
                      )}
                      <button
                        onClick={handleAddReview}
                        className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded border border-border bg-card hover:bg-muted/50 text-xs font-semibold transition-colors mt-2"
                      >
                        <CheckCircle className="w-3.5 h-3.5" /> Submit Review
                      </button>
                    </div>
                  </div>

                  <div className="p-4 space-y-5">
                    {activeWorkspaceDetail?.revisions && activeWorkspaceDetail.revisions.length > 0 && (
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2">Revisions</div>
                        <div className="space-y-1.5">
                          {activeWorkspaceDetail.revisions.map((rev: any, idx: number) => (
                            <div key={idx} className="flex justify-between items-center bg-muted/20 px-2 py-1.5 rounded border border-border text-[10px] font-mono">
                              <span className="text-foreground">Rev {rev.number}</span>
                              <span className="text-muted-foreground">{new Date(rev.createdAt).toISOString().slice(0,10)}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {activeWorkspaceDetail?.postureImports && activeWorkspaceDetail.postureImports.length > 0 && (
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2">Posture Imports</div>
                        <div className="space-y-1.5">
                          {activeWorkspaceDetail.postureImports.map((imp: any, idx: number) => (
                            <div key={idx} className="flex flex-col bg-muted/20 px-2 py-1.5 rounded border border-border text-[10px]">
                              <div className="flex justify-between items-center mb-1">
                                <span className="font-semibold text-foreground">{imp.framework}</span>
                                <span className="font-mono text-muted-foreground">{new Date(imp.capturedAt).toISOString().slice(0,10)}</span>
                              </div>
                              <span className={`uppercase tracking-wider font-bold ${imp.freshnessState === 'NOT_CONNECTED' ? 'text-destructive' : 'text-primary'}`}>{imp.freshnessState}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {activeWorkspaceDetail?.reviews && activeWorkspaceDetail.reviews.length > 0 && (
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2">Reviews</div>
                        <div className="space-y-1.5">
                          {activeWorkspaceDetail.reviews.map((rev: any, idx: number) => (
                            <div key={idx} className="flex flex-col bg-muted/20 px-2 py-1.5 rounded border border-border text-[10px]">
                              <div className="flex justify-between items-center mb-1">
                                <span className={`font-bold ${rev.status === 'APPROVED' ? 'text-emerald-500' : rev.status === 'REQUEST_CHANGES' ? 'text-destructive' : 'text-primary'}`}>{rev.status}</span>
                                <span className="font-mono text-muted-foreground">{new Date(rev.createdAt).toISOString().slice(0,10)}</span>
                              </div>
                              {rev.rationale && <span className="text-foreground truncate">{rev.rationale}</span>}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                  </div>
                </div>
              )}
            </div>

          </div>

        </div>
      </div>
    </div>
  );
}
