import { useState } from 'react';
import { usePilotStatus, useFrameworks, useExportPilot, useMakeApplicability, useImplementationStatement, useVerifyEvidence, useAddPoam, useRefreshPilotStatus } from './api';
import { PreDecisionReadiness } from './PreDecisionReadiness';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ArrowLeft, Download, ShieldCheck, AlertTriangle, CheckCircle2, XCircle, RefreshCw } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

export function PilotDetailView({ pilotId, onBack }: { pilotId: number, onBack: () => void }) {
  const [selectedFrameworkIds, setSelectedFrameworkIds] = useState<number[]>([]);
  const { data, isLoading, error } = usePilotStatus(pilotId, selectedFrameworkIds);
  const frameworkQuery = useFrameworks();
  const exportPilot = useExportPilot();
  const refreshPilot = useRefreshPilotStatus();
  const { toast } = useToast();

  const handleExport = () => {
    exportPilot.mutate(pilotId, {
      onSuccess: (res) => {
        toast({ title: 'Export Generated', description: `Manifest SHA: ${res.manifestSha256}` });
        const blob = new Blob([JSON.stringify(res.manifest, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `pilot-${pilotId}-manifest.json`;
        a.click();
      },
      onError: (err: any) => toast({ title: 'Export failed', description: err.message, variant: 'destructive' })
    });
  };

  const handleRefresh = () => {
    if (!data?.pilot?.projectId) return;
    refreshPilot.mutate({ projectId: data.pilot.projectId, pilotId }, {
      onSuccess: () => toast({ title: 'Evidence Re-verified', description: 'Accepted proposal statuses have been updated.' }),
      onError: (err: any) => toast({ title: 'Refresh failed', description: err.message, variant: 'destructive' })
    });
  };

  if (isLoading) return <div className="p-8 text-center text-muted-foreground font-mono text-sm animate-pulse h-[600px] flex items-center justify-center">Loading pilot context...</div>;
  if (!data) return <div className="p-8 text-center text-destructive h-[600px] flex items-center justify-center">Failed to load pilot status.</div>;

  return (
    <div className="flex flex-col h-[600px] bg-background">
      <div className="flex items-center justify-between p-4 border-b border-border/50 bg-muted/10">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="sm" onClick={onBack} className="gap-2">
            <ArrowLeft className="w-4 h-4" /> Back
          </Button>
          <div>
            <h2 className="text-lg font-bold">{data.pilot.systemName}</h2>
            <div className="text-xs text-muted-foreground font-mono">Pilot ID: {data.pilot.id} | Project ID: {data.pilot.projectId}</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={handleRefresh} disabled={refreshPilot.isPending} variant="outline" size="sm" className="gap-2">
            <RefreshCw className={`w-4 h-4 ${refreshPilot.isPending ? 'animate-spin' : ''}`} />
            Refresh Evidence
          </Button>
          <Button onClick={handleExport} disabled={exportPilot.isPending} variant="outline" size="sm" className="gap-2">
            <Download className="w-4 h-4" />
            {exportPilot.isPending ? 'Exporting...' : 'Export Manifest'}
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6 space-y-4">
        <PreDecisionReadiness frameworks={frameworkQuery?.data?.frameworks ?? []}
          selected={selectedFrameworkIds} onSelect={setSelectedFrameworkIds} report={data.preDecision}
          error={error instanceof Error ? error.message : frameworkQuery?.error instanceof Error ? frameworkQuery.error.message : undefined} />
        {data.requirements.length === 0 ? (
          <div className="text-center p-12 text-muted-foreground border border-dashed border-border/50 rounded-xl max-w-lg mx-auto mt-12">
            <ShieldCheck className="w-12 h-12 mx-auto mb-4 opacity-20" />
            <h3 className="font-semibold text-foreground mb-1">No Requirements Mapped</h3>
            <p className="text-sm">Requirements are mapped through the catalog database. Run the catalog seed first if you haven't.</p>
          </div>
        ) : (
          data.requirements.map((reqRow: any) => (
            <RequirementCard key={reqRow.applicability?.id || reqRow.requirement.id} row={reqRow} pilotId={pilotId} />
          ))
        )}
      </div>
    </div>
  );
}

function RequirementCard({ row, pilotId }: { row: any, pilotId: number }) {
  const { requirement, applicability, status, verification } = row;
  
  const lastChecked = verification?.verifiedAt ? new Date(verification.verifiedAt).toLocaleString() : null;

  return (
    <div className="border border-border/50 rounded-xl p-5 space-y-4 bg-card shadow-sm">
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="font-mono text-xs font-bold text-primary bg-primary/10 px-2 py-0.5 rounded">
              {requirement.controlKey}
            </span>
            <span className="text-sm font-semibold">{requirement.title}</span>
          </div>
          <p className="text-xs text-muted-foreground line-clamp-2 max-w-3xl" title={requirement.requirementText}>{requirement.requirementText}</p>
          {lastChecked && (
             <div className="text-[10px] text-muted-foreground font-mono mt-2">
               Source revalidated: {lastChecked} 
               {status === 'stale' && " — Fail-closed: Evidence expired/stale"}
               {status === 'unsupported' && " — Fail-closed: Source inconclusive or rejected"}
             </div>
          )}
        </div>
        <StatusBadge status={status} />
      </div>

      <div className="grid grid-cols-4 gap-4 pt-4 border-t border-border/10">
        <div className="space-y-1">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-mono">Applicability</div>
          {applicability ? (
            <div className="text-xs font-semibold">
              <span className={applicability.decision === 'APPLICABLE' ? 'text-emerald-500' : applicability.decision === 'NOT_APPLICABLE' ? 'text-muted-foreground' : 'text-amber-500'}>
                {applicability.decision}
              </span>
            </div>
          ) : (
            <ApplicabilityAction pilotId={pilotId} requirementId={requirement.id} />
          )}
        </div>

        <div className="space-y-1 col-span-3">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-mono">Evidence & Actions</div>
          {applicability && applicability.decision === 'APPLICABLE' ? (
            <div className="flex items-center gap-2 flex-wrap">
              <ImplementationAction pilotId={pilotId} applicabilityId={applicability.id} />
              <VerifyAction pilotId={pilotId} applicabilityId={applicability.id} />
              <PoamAction pilotId={pilotId} applicabilityId={applicability.id} />
            </div>
          ) : applicability ? (
            <div className="text-xs text-muted-foreground font-mono italic">No actions available for non-applicable requirements.</div>
          ) : (
            <div className="text-xs text-muted-foreground font-mono italic">Set applicability to enable actions.</div>
          )}
        </div>
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  if (status === 'accepted') return <span className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-emerald-500/20 text-emerald-500 border border-emerald-500/30 text-[10px] font-bold uppercase tracking-wider"><CheckCircle2 className="w-3.5 h-3.5" /> Accepted</span>;
  if (status === 'N-A') return <span className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-muted text-muted-foreground border border-border text-[10px] font-bold uppercase tracking-wider">N/A</span>;
  if (status === 'stale') return <span className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-amber-500/20 text-amber-500 border border-amber-500/30 text-[10px] font-bold uppercase tracking-wider"><AlertTriangle className="w-3.5 h-3.5" /> Stale</span>;
  if (status === 'unsupported') return <span className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-destructive/20 text-destructive border border-destructive/30 text-[10px] font-bold uppercase tracking-wider"><XCircle className="w-3.5 h-3.5" /> Unsupported</span>;
  return <span className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-blue-500/20 text-blue-500 border border-blue-500/30 text-[10px] font-bold uppercase tracking-wider">Missing</span>;
}

// Dialogs

function ApplicabilityAction({ pilotId, requirementId }: { pilotId: number, requirementId: number }) {
  const [open, setOpen] = useState(false);
  const [decision, setDecision] = useState('APPLICABLE');
  const [rationale, setRationale] = useState('');
  const m = useMakeApplicability();
  const { toast } = useToast();

  const submit = () => {
    if (!rationale) {
      toast({ title: 'Rationale required', variant: 'destructive' });
      return;
    }
    m.mutate({ pilotId, requirementId, decision, rationale }, {
      onSuccess: () => { toast({ title: 'Decision saved' }); setOpen(false); },
      onError: (err: any) => toast({ title: 'Error', description: err.message, variant: 'destructive' })
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="outline" className="h-7 text-xs">Set Applicability</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Applicability Decision</DialogTitle></DialogHeader>
        <div className="space-y-4 pt-4">
          <Select value={decision} onValueChange={setDecision}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="APPLICABLE">Applicable</SelectItem>
              <SelectItem value="NOT_APPLICABLE">Not Applicable</SelectItem>
              <SelectItem value="PENDING">Pending</SelectItem>
            </SelectContent>
          </Select>
          <Textarea placeholder="Rationale" value={rationale} onChange={e => setRationale(e.target.value)} />
          <Button onClick={submit} disabled={m.isPending} className="w-full">Submit</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ImplementationAction({ pilotId, applicabilityId }: { pilotId: number, applicabilityId: number }) {
  const [open, setOpen] = useState(false);
  const [statement, setStatement] = useState('');
  const [owner, setOwner] = useState('');
  const m = useImplementationStatement();
  const { toast } = useToast();

  const submit = () => {
    if (!statement || !owner) {
      toast({ title: 'All fields required', variant: 'destructive' });
      return;
    }
    m.mutate({ pilotId, applicabilityId, statement, ownerActorId: owner }, {
      onSuccess: () => { toast({ title: 'Statement saved' }); setOpen(false); },
      onError: (err: any) => toast({ title: 'Error', description: err.message, variant: 'destructive' })
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="outline" className="h-7 text-xs">Add Impl. Statement</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Implementation Statement</DialogTitle></DialogHeader>
        <div className="space-y-4 pt-4">
          <Textarea placeholder="Implementation details..." value={statement} onChange={e => setStatement(e.target.value)} />
          <Input placeholder="Owner Actor ID (email)" value={owner} onChange={e => setOwner(e.target.value)} />
          <Button onClick={submit} disabled={m.isPending} className="w-full">Submit</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function VerifyAction({ pilotId, applicabilityId }: { pilotId: number, applicabilityId: number }) {
  const [open, setOpen] = useState(false);
  const [outcome, setOutcome] = useState('PASS');
  const [findings, setFindings] = useState('');
  const [method, setMethod] = useState('manual');
  const [refId, setRefId] = useState('');
  const m = useVerifyEvidence();
  const { toast } = useToast();

  const submit = () => {
    if (!findings) {
      toast({ title: 'Findings required', variant: 'destructive' });
      return;
    }
    m.mutate({ pilotId, applicabilityId, outcome, findings, verificationMethod: method, evidenceReferenceId: refId ? Number(refId) : undefined }, {
      onSuccess: () => { toast({ title: 'Verification logged' }); setOpen(false); },
      onError: (err: any) => toast({ title: 'Error', description: err.message, variant: 'destructive' })
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="outline" className="h-7 text-xs">Verify</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Log Verification</DialogTitle></DialogHeader>
        <div className="space-y-4 pt-4">
          <Select value={outcome} onValueChange={setOutcome}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="PASS">Pass</SelectItem>
              <SelectItem value="FAIL">Fail</SelectItem>
              <SelectItem value="INCONCLUSIVE">Inconclusive</SelectItem>
            </SelectContent>
          </Select>
          <Textarea placeholder="Findings" value={findings} onChange={e => setFindings(e.target.value)} />
          <Input placeholder="Verification Method (e.g. manual, automated)" value={method} onChange={e => setMethod(e.target.value)} />
          <Input placeholder="Evidence Ref ID (optional)" value={refId} onChange={e => setRefId(e.target.value)} type="number" />
          <Button onClick={submit} disabled={m.isPending} className="w-full">Submit</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function PoamAction({ pilotId, applicabilityId }: { pilotId: number, applicabilityId: number }) {
  const [open, setOpen] = useState(false);
  const [desc, setDesc] = useState('');
  const [owner, setOwner] = useState('');
  const [date, setDate] = useState('');
  const m = useAddPoam();
  const { toast } = useToast();

  const submit = () => {
    if (!desc || !owner || !date) {
      toast({ title: 'All fields required', variant: 'destructive' });
      return;
    }
    m.mutate({ pilotId, applicabilityId, ownerActorId: owner, description: desc, dueDate: date }, {
      onSuccess: () => { toast({ title: 'POA&M added' }); setOpen(false); },
      onError: (err: any) => toast({ title: 'Error', description: err.message, variant: 'destructive' })
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="outline" className="h-7 text-xs">Add POA&M</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Create POA&M Item</DialogTitle></DialogHeader>
        <div className="space-y-4 pt-4">
          <label className="block text-sm">Remediation plan<Textarea placeholder="Description of remediation plan..." value={desc} onChange={e => setDesc(e.target.value)} /></label>
          <label className="block text-sm">Remediation owner<Input placeholder="Owner Actor ID (email)" value={owner} onChange={e => setOwner(e.target.value)} /></label>
          <label className="block text-sm">Due date<Input placeholder="Due Date (YYYY-MM-DD)" value={date} onChange={e => setDate(e.target.value)} type="date" /></label>
          <Button onClick={submit} disabled={m.isPending} className="w-full">Submit</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
