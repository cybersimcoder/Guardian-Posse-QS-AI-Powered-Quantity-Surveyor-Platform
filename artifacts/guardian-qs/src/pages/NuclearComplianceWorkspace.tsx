import React, { useState } from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Shield, FileCheck, CheckCircle2, XCircle, AlertTriangle, AlertCircle, PlaySquare, Eye, ChevronRight, Activity, Database, Download, Network } from "lucide-react";
import {
  useGetProjects,
  useGetPilots,
  useCreatePilot,
  useGetPilotStatus,
  useGetFrameworks,
  useGetFrameworkRequirements,
  useCreateApplicability,
  useCreateVerification,
  useReviewVerification,
  useCreatePoam,
  useClosePoam,
  useGetPilotEvidence,
  useExportPilot,
  useGetBrokerSources,
  useCmmcL2SourceCustody,
  useImportCmmcL2Sources,
  useReverifyCmmcL2Sources
} from "@/hooks/use-nuclear-compliance";
import { useAuth } from "@/lib/authContext";

export default function NuclearComplianceWorkspace() {
  const { toast } = useToast();
  const { userEmail } = useAuth();
  
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const [selectedPilotId, setSelectedPilotId] = useState<number | null>(null);

  const { data: projects, isLoading: loadingProjects } = useGetProjects();
  const { data: pilots, isLoading: loadingPilots } = useGetPilots(selectedProjectId || 0);
  const { data: pilotStatus, isLoading: loadingPilotStatus } = useGetPilotStatus(selectedPilotId || 0);
  
  const { data: frameworks } = useGetFrameworks();
  const { data: brokerSources } = useGetBrokerSources();
  const { data: cmmcCustody } = useCmmcL2SourceCustody();

  const createPilot = useCreatePilot();
  const exportPilot = useExportPilot();
  const importCmmc = useImportCmmcL2Sources();
  const reverifyCmmc = useReverifyCmmcL2Sources();

  const handleCmmcCustody = async (operation: "import" | "reverify") => {
    try {
      await (operation === "import" ? importCmmc : reverifyCmmc).mutateAsync();
      toast({ title: operation === "import" ? "CMMC source set imported" : "CMMC sources reverified", description: "Private source custody metadata refreshed; this is not compliance evidence." });
    } catch (err: any) {
      toast({ title: "Admin source custody operation failed", description: err.message, variant: "destructive" });
    }
  };

  const [newPilotName, setNewPilotName] = useState("");
  const [newPilotBoundary, setNewPilotBoundary] = useState("");
  const [isCreatingPilot, setIsCreatingPilot] = useState(false);

  const handleCreatePilot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId || !newPilotName || !newPilotBoundary) return;
    try {
      const res = await createPilot.mutateAsync({
        projectId: selectedProjectId,
        systemName: newPilotName,
        systemBoundary: newPilotBoundary
      });
      toast({ title: "Pilot system registered", description: "The pilot boundary was established successfully." });
      setNewPilotName("");
      setNewPilotBoundary("");
      setIsCreatingPilot(false);
      setSelectedPilotId(res.pilot.id);
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const handleExport = async () => {
    if (!selectedPilotId) return;
    try {
      const res = await exportPilot.mutateAsync(selectedPilotId);
      toast({ title: "Exported successfully", description: `Manifest SHA256: ${res.manifestSha256.substring(0, 16)}...` });
      
      const blob = new Blob([JSON.stringify(res.manifest, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `pilot-${selectedPilotId}-export.json`;
      a.click();
    } catch (err: any) {
      toast({ title: "Export failed", description: err.message, variant: "destructive" });
    }
  };

  return (
    <div className="container mx-auto py-8 max-w-6xl space-y-8 animate-in fade-in zoom-in duration-300">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-display font-semibold tracking-tight flex items-center gap-3">
              <Shield className="h-8 w-8 text-primary" />
              Nuclear Compliance & AI Governance
            </h1>
            <p className="text-muted-foreground mt-2 max-w-3xl">
              Project-scoped operational handoff to the AI Governance Evidence system of record.
              Establish pilot boundaries, manage applicability, and broker cryptographically verified evidence.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Link href="/connection-fabric">
              <Button variant="outline" className="border-primary/50 text-primary hover:bg-primary/10">
                <Network className="h-4 w-4 mr-2" />
                Connection Fabric
              </Button>
            </Link>
            <Link href="/ai-governance-evidence">
              <Button variant="outline" className="border-primary/50 text-primary hover:bg-primary/10">
                <Database className="h-4 w-4 mr-2" />
                System of Record
              </Button>
            </Link>
          </div>
        </div>

        <Card className="glass-panel border-primary/30">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg flex items-center gap-2"><FileCheck className="h-5 w-5 text-primary" /> CMMC Level 2 Source Custody</CardTitle>
            <CardDescription>Admin-only import and immutable-generation reverification of the fixed NIST source set. The DoD assessment guide is a publisher-unavailable locator only. Source custody is not submitted compliance evidence.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-2 items-center">
              <Badge variant={cmmcCustody?.postureAuthoritative ? "default" : "secondary"}>{cmmcCustody?.postureAuthoritative ? "AUTHORITATIVE · RECENTLY REVERIFIED" : "NOT AUTHORITATIVE"}</Badge>
              <span className="text-xs text-muted-foreground">{cmmcCustody?.framework?.lastReverifiedAt ? `Last reverified ${new Date(cmmcCustody.framework.lastReverifiedAt).toLocaleString()}` : "No approved local source set"}</span>
            </div>
            <div className="text-xs text-muted-foreground">{cmmcCustody?.sources?.length ?? 0}/2 private immutable NIST source objects retained; bytes are never displayed or downloadable here. DoD assessment-guide custody: {cmmcCustody?.assessmentGuide?.custodyStatus ?? "publisher_unavailable"} (locator only; not evidence).</div>
          </CardContent>
          <CardFooter className="gap-2">
            <Button size="sm" onClick={() => handleCmmcCustody("import")} disabled={importCmmc.isPending || reverifyCmmc.isPending}>{importCmmc.isPending ? "Importing…" : "Import fixed source set"}</Button>
            <Button size="sm" variant="outline" onClick={() => handleCmmcCustody("reverify")} disabled={!cmmcCustody?.framework || importCmmc.isPending || reverifyCmmc.isPending}>{reverifyCmmc.isPending ? "Reverifying…" : "Reverify immutable sources"}</Button>
          </CardFooter>
        </Card>

        {/* Project & Pilot Selection */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card className="glass-panel">
            <CardHeader className="pb-3">
              <CardTitle className="text-lg">Operational Scope</CardTitle>
              <CardDescription>Select a project context for compliance activities.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>Project Context</Label>
                  <Select 
                    value={selectedProjectId?.toString() || ""} 
                    onValueChange={(val) => {
                      setSelectedProjectId(Number(val));
                      setSelectedPilotId(null);
                    }}
                    disabled={loadingProjects}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select a project..." />
                    </SelectTrigger>
                    <SelectContent>
                      {projects?.map((p: any) => (
                        <SelectItem key={p.id} value={p.id.toString()}>
                          {p.name || `Project ${p.id}`}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="glass-panel">
            <CardHeader className="pb-3 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-lg">Pilot System</CardTitle>
                <CardDescription>Select or register an AI system boundary.</CardDescription>
              </div>
              {selectedProjectId && (
                <Dialog open={isCreatingPilot} onOpenChange={setIsCreatingPilot}>
                  <DialogTrigger asChild>
                    <Button size="sm" variant="secondary">Register Pilot</Button>
                  </DialogTrigger>
                  <DialogContent className="glass-panel border-primary/30">
                    <form onSubmit={handleCreatePilot}>
                      <DialogHeader>
                        <DialogTitle>Register Pilot System</DialogTitle>
                        <DialogDescription>Define the boundary for this AI system.</DialogDescription>
                      </DialogHeader>
                      <div className="space-y-4 py-4">
                        <div className="space-y-2">
                          <Label htmlFor="pilotName">System Name</Label>
                          <Input id="pilotName" value={newPilotName} onChange={e => setNewPilotName(e.target.value)} required placeholder="e.g. Project Control Agent" />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="pilotBoundary">System Boundary</Label>
                          <Textarea id="pilotBoundary" value={newPilotBoundary} onChange={e => setNewPilotBoundary(e.target.value)} required placeholder="Describe the physical, logical, and procedural boundaries..." />
                        </div>
                      </div>
                      <DialogFooter>
                        <Button type="submit" disabled={createPilot.isPending}>Establish Boundary</Button>
                      </DialogFooter>
                    </form>
                  </DialogContent>
                </Dialog>
              )}
            </CardHeader>
            <CardContent>
               <div className="space-y-4">
                <div className="space-y-2">
                  <Label>Pilot System Selection</Label>
                  <Select 
                    value={selectedPilotId?.toString() || ""} 
                    onValueChange={(val) => setSelectedPilotId(Number(val))}
                    disabled={!selectedProjectId || loadingPilots}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={!selectedProjectId ? "Select a project first" : "Select a pilot system..."} />
                    </SelectTrigger>
                    <SelectContent>
                      {pilots?.pilots?.map((p: any) => (
                        <SelectItem key={p.id} value={p.id.toString()}>
                          {p.systemName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {selectedPilotId && pilotStatus && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-display font-medium text-primary flex items-center gap-2">
                <Activity className="h-6 w-6" />
                Pilot Control: {pilotStatus.pilot.systemName}
              </h2>
              <Button onClick={handleExport} variant="outline" size="sm" className="gap-2" disabled={exportPilot.isPending}>
                <Download className="h-4 w-4" />
                Export Ledger Snapshot
              </Button>
            </div>
            
            <Tabs defaultValue="status" className="w-full">
              <TabsList className="grid w-full grid-cols-3 max-w-md">
                <TabsTrigger value="status">Status & Obligations</TabsTrigger>
                <TabsTrigger value="poam">POA&M Work</TabsTrigger>
                <TabsTrigger value="diagnostics">Broker Diagnostics</TabsTrigger>
              </TabsList>
              
              <TabsContent value="status" className="mt-6 space-y-4">
                {pilotStatus.requirements?.length === 0 ? (
                  <Card className="glass-panel text-center py-12">
                    <CardContent className="flex flex-col items-center">
                      <AlertCircle className="h-12 w-12 text-muted-foreground mb-4" />
                      <p className="text-lg font-medium">No obligations evaluated</p>
                      <p className="text-muted-foreground max-w-sm mt-2 mb-6">
                        No frameworks or requirements have been assessed for this pilot boundary yet.
                      </p>
                      <ApplicabilityDialog pilotId={selectedPilotId} frameworks={frameworks?.frameworks} />
                    </CardContent>
                  </Card>
                ) : (
                  <>
                    <div className="flex justify-end mb-4">
                      <ApplicabilityDialog pilotId={selectedPilotId} frameworks={frameworks?.frameworks} />
                    </div>
                    <div className="grid grid-cols-1 gap-4">
                      {pilotStatus.requirements.map((req: any, idx: number) => (
                        <RequirementCard key={idx} req={req} pilotId={selectedPilotId} />
                      ))}
                    </div>
                  </>
                )}
              </TabsContent>
              
              <TabsContent value="poam" className="mt-6">
                <Card className="glass-panel">
                  <CardHeader>
                    <CardTitle>Plan of Action & Milestones</CardTitle>
                    <CardDescription>Remediation tracking for unsupported or failed controls.</CardDescription>
                  </CardHeader>
                  <CardContent>
                    {pilotStatus.requirements.filter((r: any) => r.poam).length === 0 ? (
                      <div className="text-center py-8 text-muted-foreground">
                        No active POA&M items.
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {pilotStatus.requirements.filter((r: any) => r.poam).map((req: any, idx: number) => (
                          <div key={idx} className="border border-border/50 bg-card/30 rounded-lg p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                            <div>
                              <div className="flex items-center gap-2 mb-1">
                                <span className="font-mono text-sm text-primary">{req.requirement.controlKey}</span>
                                <Badge variant={req.poam.status === "CLOSED" ? "outline" : "destructive"}>
                                  {req.poam.status}
                                </Badge>
                              </div>
                              <p className="text-sm font-medium">{req.requirement.title}</p>
                              <p className="text-sm text-muted-foreground mt-2">{req.poam.description}</p>
                              <div className="flex items-center gap-4 mt-3 text-xs text-muted-foreground font-mono">
                                <span>Owner: {req.poam.ownerActorId}</span>
                                <span>Due: {new Date(req.poam.dueDate).toLocaleDateString()}</span>
                              </div>
                            </div>
                            
                            {req.poam.status !== "CLOSED" && (
                              <ClosePoamDialog poamId={req.poam.id} />
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="diagnostics" className="mt-6">
                <Card className="glass-panel">
                  <CardHeader>
                    <CardTitle>Nuclear Evidence Broker Diagnostics</CardTitle>
                    <CardDescription>Live routing status for verifiable AI operational signals.</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-6">
                      <div>
                        <h3 className="text-sm font-medium mb-3 flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 text-green-400" />
                          Supported Priority Sources
                        </h3>
                        <div className="flex flex-wrap gap-2">
                          {brokerSources?.priority?.map((src: string) => (
                            <Badge key={src} variant="outline" className="bg-green-500/10 text-green-400 border-green-500/20 font-mono">
                              {src}
                            </Badge>
                          ))}
                        </div>
                      </div>
                      
                      <div>
                        <h3 className="text-sm font-medium mb-3 flex items-center gap-2">
                          <AlertTriangle className="h-4 w-4 text-orange-400" />
                          Unsupported / Blocked Sources
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {brokerSources?.unsupported?.map((src: any, idx: number) => (
                            <div key={idx} className="border border-orange-500/20 bg-orange-500/5 rounded-md p-3">
                              <p className="font-mono text-sm text-orange-300 font-semibold">{src.sourceClass}</p>
                              <p className="text-xs text-orange-200/70 mt-1 uppercase tracking-wider">{src.diagnostic.replace(/_/g, ' ')}</p>
                            </div>
                          ))}
                        </div>
                        <p className="text-xs text-muted-foreground mt-4 italic">
                          Calculators and advisory systems do not produce direct evidence. They are explicitly blocked from the broker routing.
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>
          </div>
        )}
    </div>
  );
}

function ApplicabilityDialog({ pilotId, frameworks }: { pilotId: number, frameworks: any[] }) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [selectedFramework, setSelectedFramework] = useState("");
  const [selectedReq, setSelectedReq] = useState("");
  const [decision, setDecision] = useState("APPLICABLE");
  const [rationale, setRationale] = useState("");
  
  const { data: reqs } = useGetFrameworkRequirements(selectedFramework);
  const createApplicability = useCreateApplicability();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReq || !rationale) return;
    try {
      await createApplicability.mutateAsync({
        pilotId,
        data: {
          requirementId: Number(selectedReq),
          decision,
          rationale
        }
      });
      toast({ title: "Applicability recorded", description: "The compliance obligation has been scoped." });
      setOpen(false);
      setRationale("");
    } catch (err: any) {
      toast({ title: "Failed to record", description: err.message, variant: "destructive" });
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="default" className="bg-primary text-primary-foreground">
          <PlaySquare className="h-4 w-4 mr-2" />
          Evaluate Obligation
        </Button>
      </DialogTrigger>
      <DialogContent className="glass-panel border-primary/30 max-w-md">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>Evaluate Obligation</DialogTitle>
            <DialogDescription>Determine if a control applies to this pilot boundary.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Framework</Label>
              <Select value={selectedFramework} onValueChange={setSelectedFramework}>
                <SelectTrigger>
                  <SelectValue placeholder="Select catalog..." />
                </SelectTrigger>
                <SelectContent>
                  {frameworks?.map((f: any) => (
                    <SelectItem key={f.frameworkKey} value={f.frameworkKey}>
                      {f.frameworkName} ({f.version})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            
            <div className="space-y-2">
              <Label>Requirement</Label>
              <Select value={selectedReq} onValueChange={setSelectedReq} disabled={!selectedFramework || !reqs?.requirements}>
                <SelectTrigger>
                  <SelectValue placeholder="Select control..." />
                </SelectTrigger>
                <SelectContent>
                  {reqs?.requirements?.map((r: any) => (
                    <SelectItem key={r.id} value={r.id.toString()}>
                      {r.controlKey}: {r.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Applicability Decision</Label>
              <Select value={decision} onValueChange={setDecision}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="APPLICABLE">Applicable</SelectItem>
                  <SelectItem value="NOT_APPLICABLE">Not Applicable</SelectItem>
                  <SelectItem value="PENDING">Pending Evaluation</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Rationale</Label>
              <Textarea 
                value={rationale} 
                onChange={e => setRationale(e.target.value)} 
                required 
                placeholder="Technical justification for this boundary decision..."
                className="h-24"
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="submit" disabled={createApplicability.isPending}>Record Decision</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RequirementCard({ req, pilotId }: { req: any, pilotId: number }) {
  const { userEmail } = useAuth();
  const statusColors: Record<string, string> = {
    "N-A": "bg-slate-500/20 text-slate-400 border-slate-500/30",
    "accepted": "bg-green-500/20 text-green-400 border-green-500/30",
    "missing": "bg-blue-500/20 text-blue-400 border-blue-500/30",
    "stale": "bg-orange-500/20 text-orange-400 border-orange-500/30",
    "unsupported": "bg-red-500/20 text-red-400 border-red-500/30",
  };
  
  const isVerifier = userEmail === req.verification?.verifierActorId;
  const isImplementer = req.implementations?.some((imp: any) => userEmail === imp.ownerActorId || userEmail === imp.statedBy) || userEmail === req.implementation?.ownerActorId || userEmail === req.implementation?.statedBy;
  const canReview = !isVerifier && !isImplementer;

  return (
    <div className="border border-border/50 bg-card/40 rounded-xl p-5 hover-lift transition-all">
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
        <div className="flex-1">
          <div className="flex items-center gap-3 mb-2">
            <span className="font-mono text-sm text-primary bg-primary/10 px-2 py-0.5 rounded border border-primary/20">
              {req.requirement.controlKey}
            </span>
            <Badge variant="outline" className={statusColors[req.status] || "bg-border text-foreground"}>
              {req.status.toUpperCase()}
            </Badge>
            {req.poam && req.poam.status !== "CLOSED" && (
              <Badge variant="destructive" className="font-mono text-[10px]">POA&M ACTIVE</Badge>
            )}
          </div>
          <h4 className="text-lg font-medium">{req.requirement.title}</h4>
          <p className="text-sm text-muted-foreground mt-1 mb-3 line-clamp-2">{req.requirement.requirementText}</p>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
            <div className="bg-background/50 p-3 rounded border border-border/50 text-sm">
              <span className="font-semibold block mb-1">Applicability Rationale:</span>
              <span className="text-muted-foreground">{req.rationale}</span>
            </div>
            {req.verification && req.status !== "accepted" && (
              <div className="bg-blue-500/5 p-3 rounded border border-blue-500/20 text-sm">
                <span className="font-semibold block mb-1 text-blue-400">Pending Verification:</span>
                <span className="text-muted-foreground block mb-1">Outcome: <span className="font-mono">{req.verification.outcome}</span></span>
                <span className="text-xs text-muted-foreground font-mono block">Submitted by: {req.verification.verifierActorId}</span>
                {req.implementations && req.implementations.length > 0 && (
                  <span className="text-xs text-muted-foreground font-mono block">
                    Implementers: {req.implementations.map((imp: any) => imp.ownerActorId).join(", ")}
                  </span>
                )}
                {req.implementation && !req.implementations?.length && (
                  <span className="text-xs text-muted-foreground font-mono block">Implementer: {req.implementation.ownerActorId}</span>
                )}
                {!canReview && (
                  <span className="text-xs text-orange-400 font-mono block mt-1">Review disabled: Same actor</span>
                )}
              </div>
            )}
          </div>
        </div>
        
        <div className="flex flex-col gap-2 min-w-[150px]">
          {req.applicability.decision === "APPLICABLE" && req.status !== "accepted" && (
            <>
              {req.verification && (!req.review || req.review.decision !== 'ACCEPTED') ? (
                <ReviewDialog verificationId={req.verification.id} disabled={!canReview} evidence={req.evidence} />
              ) : (
                <VerifyDialog applicabilityId={req.applicability.id} pilotId={pilotId} />
              )}
              {!req.poam && <CreatePoamDialog applicabilityId={req.applicability.id} />}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function ReviewDialog({ verificationId, disabled, evidence }: { verificationId: number, disabled: boolean, evidence?: any }) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [decision, setDecision] = useState("ACCEPTED");
  const [rationale, setRationale] = useState("");
  const reviewVerification = useReviewVerification();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rationale) return;
    try {
      await reviewVerification.mutateAsync({
        verificationId,
        data: { decision, rationale }
      });
      toast({ title: "Review logged", description: "Independent review recorded." });
      setOpen(false);
    } catch (err: any) {
      toast({ title: "Review failed", description: err.message, variant: "destructive" });
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="default" size="sm" className="w-full justify-start bg-blue-600 hover:bg-blue-700 text-white" disabled={disabled}>
          <Eye className="h-4 w-4 mr-2" />
          Independent Review
        </Button>
      </DialogTrigger>
      <DialogContent className="glass-panel border-primary/30 max-w-lg">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>Independent Verification Review</DialogTitle>
            <DialogDescription>Review the submitted verification. Must be performed by an independent actor.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            {evidence && (
              <div className="bg-muted/50 p-4 rounded-md border border-border text-sm space-y-2">
                <h4 className="font-semibold">Bound Evidence Provenance</h4>
                <div className="font-mono text-muted-foreground space-y-1 text-xs">
                  <div>Source: {evidence.sourceSystem}</div>
                  <div>Record: {evidence.externalReference}</div>
                  <div className="break-all">Hash: {evidence.sha256}</div>
                  <div>Signature: {evidence.signature ? `${evidence.signature.substring(0, 16)}... (${evidence.signatureAlgorithm})` : "None"}</div>
                  <div>Observed: {evidence.observedAt ? new Date(evidence.observedAt).toLocaleString() : "N/A"}</div>
                  <div>Reverified: {evidence.lastReverifiedAt ? new Date(evidence.lastReverifiedAt).toLocaleString() : "N/A"}</div>
                  {evidence.revokedAt && <div className="text-destructive">Revoked: {new Date(evidence.revokedAt).toLocaleString()}</div>}
                  <div className={evidence.sourceVerificationStatus === "VERIFIED" ? "text-green-500" : "text-destructive"}>
                    Status: {evidence.sourceVerificationStatus || "UNKNOWN"}
                  </div>
                </div>
              </div>
            )}
            
            <div className="space-y-2">
              <Label>Decision</Label>
              <Select value={decision} onValueChange={setDecision}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ACCEPTED">ACCEPT</SelectItem>
                  <SelectItem value="REJECTED">REJECT</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Rationale</Label>
              <Textarea 
                value={rationale} 
                onChange={e => setRationale(e.target.value)} 
                required 
                placeholder="Reasoning for acceptance or rejection..."
                className="h-24"
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="submit" disabled={reviewVerification.isPending}>Submit Review</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function VerifyDialog({ applicabilityId, pilotId }: { applicabilityId: number, pilotId: number }) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [outcome, setOutcome] = useState("PASS");
  const [findings, setFindings] = useState("");
  const [evidenceReferenceId, setEvidenceReferenceId] = useState("");
  const createVerification = useCreateVerification();
  const { data: evidenceData } = useGetPilotEvidence(pilotId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!findings) return;
    if (outcome === "PASS" && !evidenceReferenceId) {
      toast({ title: "Evidence Required", description: "Passing verifications must be bound to a canonical evidence reference.", variant: "destructive" });
      return;
    }
    
    try {
      await createVerification.mutateAsync({
        applicabilityId,
        data: { 
          outcome, 
          findings, 
          ...(evidenceReferenceId ? { evidenceReferenceId: Number(evidenceReferenceId) } : {})
        }
      });
      toast({ title: "Verification logged", description: "Verification recorded. Awaiting independent review." });
      setOpen(false);
      setOutcome("PASS");
      setFindings("");
      setEvidenceReferenceId("");
    } catch (err: any) {
      toast({ title: "Verification failed", description: err.message, variant: "destructive" });
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="secondary" size="sm" className="w-full justify-start">
          <CheckCircle2 className="h-4 w-4 mr-2" />
          Log Verification
        </Button>
      </DialogTrigger>
      <DialogContent className="glass-panel border-primary/30 max-w-lg">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>Log Verification Result</DialogTitle>
            <DialogDescription>Record the outcome of a control assessment. Passing states require evidence binding.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Outcome</Label>
              <Select value={outcome} onValueChange={setOutcome}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="PASS">PASS</SelectItem>
                  <SelectItem value="FAIL">FAIL</SelectItem>
                  <SelectItem value="INCONCLUSIVE">INCONCLUSIVE</SelectItem>
                </SelectContent>
              </Select>
            </div>
            
            {outcome === "PASS" && (
              <div className="space-y-2 bg-muted/50 p-4 rounded-md border border-border">
                <Label>Canonical Evidence Reference <span className="text-destructive">*</span></Label>
                <Select value={evidenceReferenceId} onValueChange={setEvidenceReferenceId} required>
                  <SelectTrigger>
                    <SelectValue placeholder="Select bound evidence..." />
                  </SelectTrigger>
                  <SelectContent>
                    {evidenceData?.evidence?.map((ev: any) => (
                      <SelectItem key={ev.id} value={ev.id.toString()}>
                        [{ev.sourceSystem}] {ev.externalReference} ({ev.sourceVerificationStatus})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {evidenceReferenceId && evidenceData?.evidence?.find((e: any) => e.id.toString() === evidenceReferenceId) && (
                  <div className="text-xs font-mono text-muted-foreground mt-2 space-y-1">
                    {(() => {
                      const ev = evidenceData.evidence.find((e: any) => e.id.toString() === evidenceReferenceId);
                      return (
                        <>
                          <div className="break-all">Hash: {ev.sha256}</div>
                          <div>Signature: {ev.signature ? `${ev.signature.substring(0, 16)}... (${ev.signatureAlgorithm})` : "None"}</div>
                          <div>Observed: {ev.observedAt ? new Date(ev.observedAt).toLocaleString() : "N/A"}</div>
                          <div>Reverified: {ev.lastReverifiedAt ? new Date(ev.lastReverifiedAt).toLocaleString() : "N/A"}</div>
                          {ev.revokedAt && <div className="text-destructive">Revoked: {new Date(ev.revokedAt).toLocaleString()}</div>}
                          <div className={ev.sourceVerificationStatus === "VERIFIED" ? "text-green-500" : "text-destructive"}>
                            Status: {ev.sourceVerificationStatus || "UNKNOWN"}
                          </div>
                        </>
                      );
                    })()}
                  </div>
                )}
              </div>
            )}
            
            <div className="space-y-2">
              <Label>Findings</Label>
              <Textarea 
                value={findings} 
                onChange={e => setFindings(e.target.value)} 
                required 
                placeholder="Detailed findings..."
                className="h-24"
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="submit" disabled={createVerification.isPending}>Submit Verification</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CreatePoamDialog({ applicabilityId }: { applicabilityId: number }) {
  const { toast } = useToast();
  const { userEmail } = useAuth();
  const [open, setOpen] = useState(false);
  const [dueDate, setDueDate] = useState("");
  const [description, setDescription] = useState("");
  const createPoam = useCreatePoam();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description || !dueDate) return;
    try {
      await createPoam.mutateAsync({
        applicabilityId,
        data: { 
          ownerActorId: userEmail || "system-user",
          dueDate: new Date(dueDate).toISOString(), 
          description 
        }
      });
      toast({ title: "POA&M Created", description: "Remediation item has been logged." });
      setOpen(false);
    } catch (err: any) {
      toast({ title: "Failed to create", description: err.message, variant: "destructive" });
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="w-full justify-start text-orange-400 border-orange-500/30 hover:bg-orange-500/10 hover:text-orange-300">
          <AlertTriangle className="h-4 w-4 mr-2" />
          Create POA&M
        </Button>
      </DialogTrigger>
      <DialogContent className="glass-panel border-orange-500/30">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>Open POA&M Item</DialogTitle>
            <DialogDescription>Track a remediation plan for this control.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Target Remediation Date</Label>
              <Input type="date" value={dueDate} onChange={e => setDueDate(e.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label>Remediation Plan</Label>
              <Textarea 
                value={description} 
                onChange={e => setDescription(e.target.value)} 
                required 
                placeholder="Steps to remediate this finding..."
                className="h-24"
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="submit" variant="default" disabled={createPoam.isPending}>Open POA&M</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ClosePoamDialog({ poamId }: { poamId: number }) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [evidenceId, setEvidenceId] = useState("");
  const closePoam = useClosePoam();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evidenceId) return;
    try {
      await closePoam.mutateAsync({
        poamId,
        data: { closureEvidenceReferenceId: Number(evidenceId) }
      });
      toast({ title: "POA&M Closed", description: "The remediation item is complete." });
      setOpen(false);
    } catch (err: any) {
      toast({ title: "Closure failed", description: err.message, variant: "destructive" });
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <CheckCircle2 className="h-4 w-4 mr-2" />
          Close Issue
        </Button>
      </DialogTrigger>
      <DialogContent className="glass-panel border-primary/30">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>Close POA&M Item</DialogTitle>
            <DialogDescription>Provide closing evidence reference to resolve this item.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Evidence Reference ID</Label>
              <Input type="number" value={evidenceId} onChange={e => setEvidenceId(e.target.value)} required placeholder="e.g. 42" />
              <p className="text-xs text-muted-foreground">An accepted verification review is required for closure.</p>
            </div>
          </div>
          <DialogFooter>
            <Button type="submit" disabled={closePoam.isPending}>Close POA&M</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
