import React, { useState } from 'react';
import { ACTIVE_FRAMEWORKS, type ActiveFramework } from '@/lib/governanceEvidenceModel';
import { buildPrintableComplianceReport, ReportValidationError, type ReportType, type ApprovalState, type ReportFinding, type PrintableReportInput } from '@/lib/printableComplianceReport';
import { FileText, Plus, Trash2, Download, Eye, ShieldCheck, AlertCircle, FileSignature } from 'lucide-react';

const REPORT_TYPES: ReportType[] = ["SSP", "SAP", "SAR", "POA&M", "cATO Package", "Insurance Package"];
const APPROVAL_STATES: ApprovalState[] = ["DRAFT", "REVIEWED", "APPROVED"];
const SEVERITY_OPTIONS = ["Low", "Moderate", "High", "Critical", "Informational"];
const STATUS_OPTIONS = ["Open", "Closed", "Risk Accepted", "Mitigated"];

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

  const [error, setError] = useState<string | null>(null);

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
    const html = generateHtml();
    if (!html) return;
    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank');
  };

  const handleDownload = () => {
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
        {details[field].length === 0 && <div className="text-xs text-muted-foreground italic">None added.</div>}
        <div className="space-y-2">
          {details[field].map((item: string, i: number) => (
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
        {details[field].length === 0 && <div className="text-xs text-muted-foreground italic">None added.</div>}
        <div className="space-y-2">
          {details[field].map((item: { label: string, value: string }, i: number) => (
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
            <textarea value={details.systemDescription} onChange={e => updateDetail('systemDescription', e.target.value)} rows={3} className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground resize-none" />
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
            <textarea value={details.assessmentScope} onChange={e => updateDetail('assessmentScope', e.target.value)} rows={2} className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground resize-none" />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground uppercase">Rules of Engagement</label>
            <textarea value={details.rulesOfEngagement} onChange={e => updateDetail('rulesOfEngagement', e.target.value)} rows={2} className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground resize-none" />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground uppercase">Sampling Strategy</label>
            <textarea value={details.samplingStrategy} onChange={e => updateDetail('samplingStrategy', e.target.value)} rows={2} className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground resize-none" />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground uppercase">Assessment Methods</label>
            <textarea value={details.assessmentMethods} onChange={e => updateDetail('assessmentMethods', e.target.value)} rows={2} className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground resize-none" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground uppercase">Schedule</label>
              <input type="text" value={details.schedule} onChange={e => updateDetail('schedule', e.target.value)} className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground uppercase">Assessor</label>
              <input type="text" value={details.assessor} onChange={e => updateDetail('assessor', e.target.value)} className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground" />
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground uppercase">Independence Statement</label>
            <textarea value={details.independenceStatement} onChange={e => updateDetail('independenceStatement', e.target.value)} rows={2} className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground resize-none" />
          </div>
        </>
      );
    }
    
    if (reportType === "SAR") {
      return (
        <>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground uppercase">Assessment Methodology</label>
            <textarea value={details.assessmentMethodology} onChange={e => updateDetail('assessmentMethodology', e.target.value)} rows={2} className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground resize-none" />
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
            <input type="text" value={details.weaknessSource} onChange={e => updateDetail('weaknessSource', e.target.value)} className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground" />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground uppercase">Root Cause</label>
            <textarea value={details.rootCause} onChange={e => updateDetail('rootCause', e.target.value)} rows={2} className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground resize-none" />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground uppercase">Resources Required</label>
            <input type="text" value={details.resources} onChange={e => updateDetail('resources', e.target.value)} className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground" />
          </div>
          <DetailRowArrayInput title="Milestones" field="milestones" labelHeader="Date / Status" valueHeader="Milestone description" />
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground uppercase">Closure Validation</label>
            <textarea value={details.closureValidation} onChange={e => updateDetail('closureValidation', e.target.value)} rows={2} className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground resize-none" />
          </div>
        </>
      );
    }
    
    if (reportType === "cATO Package") {
      return (
        <>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground uppercase">Monitoring Strategy</label>
            <textarea value={details.monitoringStrategy} onChange={e => updateDetail('monitoringStrategy', e.target.value)} rows={2} className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground resize-none" />
          </div>
          <DetailRowArrayInput title="Metrics" field="metrics" labelHeader="Metric Name" valueHeader="Value / Status" />
          <DetailRowArrayInput title="Significant Change Events" field="significantChangeEvents" labelHeader="Date" valueHeader="Change description" />
          <StringArrayInput title="Current Evidence Links" field="currentEvidence" />
          <DetailRowArrayInput title="Unresolved Risks" field="unresolvedRisks" labelHeader="Risk ID" valueHeader="Details" />
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground uppercase">AO Decision Record</label>
            <textarea value={details.aoDecisionRecord} onChange={e => updateDetail('aoDecisionRecord', e.target.value)} rows={2} className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground resize-none" />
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
            <textarea value={details.declarations} onChange={e => updateDetail('declarations', e.target.value)} rows={2} className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground resize-none" />
          </div>
        </>
      );
    }

    return null;
  };

  return (
    <div className="min-h-screen pt-20 pb-20 bg-background">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        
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
            </div>
            
            <div className="flex items-center gap-3 shrink-0">
              <button 
                onClick={handlePreview}
                className="flex items-center gap-2 px-4 py-2 rounded-lg border border-border/80 bg-card hover:bg-muted/50 text-sm font-semibold transition-colors text-foreground"
              >
                <Eye className="w-4 h-4" /> Preview
              </button>
              <button 
                onClick={handleDownload}
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 text-sm font-semibold transition-colors"
              >
                <Download className="w-4 h-4" /> Download HTML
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

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-6">
            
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
                    className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground"
                  >
                    {APPROVAL_STATES.map(st => <option key={st} value={st}>{st}</option>)}
                  </select>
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
                  <input type="text" value={formData.approvalName} onChange={e => updateField('approvalName', e.target.value)} placeholder="Name of formal approver" className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground" />
                </div>
                <div className="space-y-1.5">
                  <label className={`text-xs font-semibold uppercase ${formData.approvalState === 'APPROVED' ? 'text-destructive' : 'text-muted-foreground'}`}>Approval Date {formData.approvalState === 'APPROVED' ? '*' : '(Optional)'}</label>
                  <input type="text" value={formData.approvalDate} onChange={e => updateField('approvalDate', e.target.value)} placeholder="YYYY-MM-DD" className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 text-foreground" />
                </div>
                {formData.approvalState === "APPROVED" && (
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
            <div className="rounded-xl border border-border bg-card p-5 shadow-sm sticky top-24">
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
          </div>

        </div>
      </div>
    </div>
  );
}