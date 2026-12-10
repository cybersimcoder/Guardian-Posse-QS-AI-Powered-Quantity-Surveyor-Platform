import React, { useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { Shield, Network, Zap, CheckCircle2, XCircle, AlertTriangle, AlertCircle, PlaySquare, Eye, ChevronRight, Activity, Database, Download, Lock, Key, Globe, FileText, Send, Clock, Layers } from "lucide-react";
import {
  useGetProjects,
  useGetFabricStatus,
  useEnrolPartnerKey,
  useDiscoverPartner,
  usePinConnection,
  useCreateDraft,
  useApproveEnvelope,
  useAttachSignature,
  useQueueEnvelope,
  useDispatchEnvelope,
  usePollAck,
  useProjectEvidence,
  useCreateAckDraft,
  useAttachAckSignature,
  useGetFabricAudit
} from "@/hooks/use-guardian-fabric";

export default function GuardianConnectionFabric() {
  const { toast } = useToast();
  const [chosenProjectId, setChosenProjectId] = useState<number | null>(null);
  const [location, navigate] = useLocation();
  const requestedProject = new URLSearchParams(useSearch()).get("project");

  const { data: projects, isLoading: loadingProjects, error: projectsError, refetch: retryProjects } = useGetProjects();
  // ?project=<id> is honoured only when it matches the server-authorized list.
  const projectList: any[] = Array.isArray(projects) ? projects : [];
  const candidateId = requestedProject ?? (chosenProjectId === null ? null : String(chosenProjectId));
  const urlProject = candidateId ? projectList.find((p: any) => String(p.id) === candidateId) : undefined;
  const selectedProjectId: number | null = urlProject ? Number(urlProject.id) : null;
  const setSelectedProjectId = (id: number) => {
    setChosenProjectId(id);
    navigate(`${location}?project=${id}`, { replace: true });
  };
  const { data: fabricStatusData, isLoading: loadingStatus, error: statusError } = useGetFabricStatus(selectedProjectId);
  const { data: auditData, isLoading: loadingAudit } = useGetFabricAudit(selectedProjectId);

  const fabricStatus = fabricStatusData?.status || [];

  return (
    <div className="container mx-auto py-8 max-w-7xl space-y-8 animate-in fade-in zoom-in duration-300">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-display font-semibold tracking-tight flex items-center gap-3">
            <Network className="h-8 w-8 text-primary" />
            Guardian Connection Fabric
          </h1>
          <p className="text-muted-foreground mt-2 max-w-3xl">
            Operational workspace for cryptographically verified cross-boundary evidence exchange.
            Enrol partner keys, discover manifests, and manage signed transmission queues.
            Legacy relay status is separate and never treated as Fabric trust.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/ai-governance-evidence">
            <Button variant="outline" className="border-primary/50 text-primary hover:bg-primary/10">
              <Database className="h-4 w-4 mr-2" />
              AI Governance Evidence
            </Button>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="glass-panel md:col-span-1">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg flex items-center gap-2">
              <Layers className="h-5 w-5 text-primary" />
              Project Context
            </CardTitle>
            <CardDescription>Select a project to manage fabric connections.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>Authoritative Project</Label>
                <Select 
                  value={selectedProjectId?.toString() || ""} 
                  onValueChange={(val) => setSelectedProjectId(Number(val))}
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
                {projectsError && (
                  <div className="text-xs text-destructive" role="alert" data-testid="status-fabric-projects-error">
                    Project access could not be confirmed. Retained project details are hidden.
                    <button type="button" className="ml-2 underline" onClick={() => retryProjects()}>Retry</button>
                  </div>
                )}
                {requestedProject && !loadingProjects && !projectsError && !urlProject && (
                  <p className="text-xs text-destructive" role="status" data-testid="status-fabric-project-rejected">
                    Project {requestedProject} is not in your authorized project list.
                  </p>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        {selectedProjectId && (
          <Card className="glass-panel md:col-span-2">
            <CardHeader className="pb-3 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Globe className="h-5 w-5 text-primary" />
                  Connection Posture
                </CardTitle>
                <CardDescription>Current cryptographic bounds and state.</CardDescription>
              </div>
              <EnrolPartnerDialog projectId={selectedProjectId} />
            </CardHeader>
            <CardContent>
              {loadingStatus ? (
                <div className="py-8 text-center text-muted-foreground flex flex-col items-center">
                  <Activity className="h-8 w-8 animate-pulse mb-3" />
                  Loading fabric topology...
                </div>
              ) : statusError ? (
                <div className="py-8 text-center text-destructive border border-destructive/30 bg-destructive/5 rounded-lg">
                  <AlertTriangle className="h-8 w-8 mx-auto mb-3 opacity-80" />
                  Failed to load connection posture.
                  <p className="text-sm mt-2 opacity-80">{statusError instanceof Error ? statusError.message : "Unknown error"}</p>
                </div>
              ) : fabricStatus.length === 0 ? (
                <div className="py-8 text-center text-muted-foreground border border-dashed border-border/50 rounded-lg">
                  <Network className="h-8 w-8 mx-auto mb-3 opacity-50" />
                  No Guardian Fabric connections established for this project.
                  <p className="text-sm mt-2">Enrol a partner key to begin.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {fabricStatus.map((status: any, idx: number) => (
                    <ConnectionCard key={idx} status={status} projectId={selectedProjectId} />
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      {selectedProjectId && auditData && (
        <Tabs defaultValue="outbox" className="w-full">
          <TabsList className="grid w-full grid-cols-3 max-w-2xl">
            <TabsTrigger value="outbox">Outbox & Drafts</TabsTrigger>
            <TabsTrigger value="inbox">Inbox & Acknowledgements</TabsTrigger>
            <TabsTrigger value="audit">Cryptographic Audit Log</TabsTrigger>
          </TabsList>
          
          <TabsContent value="outbox" className="mt-6">
            <OutboxView auditData={auditData} fabricStatus={fabricStatus} projectId={selectedProjectId} />
          </TabsContent>
          
          <TabsContent value="inbox" className="mt-6">
            <InboxView auditData={auditData} fabricStatus={fabricStatus} projectId={selectedProjectId} />
          </TabsContent>

          <TabsContent value="audit" className="mt-6">
            <AuditLogView auditData={auditData} />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}

function ConnectionCard({ status, projectId }: { status: any, projectId: number }) {
  const { toast } = useToast();
  const discoverPartner = useDiscoverPartner();
  const pinConnection = usePinConnection();

  const handleDiscover = async () => {
    try {
      await discoverPartner.mutateAsync({ projectId, partnerId: status.partnerId, pilotId: status.pilotId });
      toast({ title: "Discovery Complete", description: "Successfully fetched and verified partner manifest." });
    } catch (err: any) {
      toast({ title: "Discovery Failed", description: err.message, variant: "destructive" });
    }
  };

  const handlePin = async () => {
    try {
      await pinConnection.mutateAsync({ 
        projectId, 
        partnerId: status.partnerId, 
        pilotId: status.pilotId, 
        manifestDigest: status.manifestDigest,
        keyFingerprint: status.activeKeyFingerprint 
      });
      toast({ title: "Connection Pinned", description: "Cryptographic identities locked for this partner." });
    } catch (err: any) {
      toast({ title: "Pin Failed", description: err.message, variant: "destructive" });
    }
  };

  const getStateColor = (state: string) => {
    switch(state) {
      case "CONNECTED": return "bg-green-500/20 text-green-400 border-green-500/30";
      case "ENROLLED": return "bg-blue-500/20 text-blue-400 border-blue-500/30";
      case "DISCOVERED": return "bg-purple-500/20 text-purple-400 border-purple-500/30";
      case "DEGRADED": return "bg-orange-500/20 text-orange-400 border-orange-500/30";
      case "STALE": return "bg-yellow-500/20 text-yellow-400 border-yellow-500/30";
      case "REVOKED": 
      case "INCOMPATIBLE": return "bg-red-500/20 text-red-400 border-red-500/30";
      default: return "bg-slate-500/20 text-slate-400 border-slate-500/30";
    }
  };

  return (
    <div className="border border-border/50 bg-card/40 rounded-xl p-4 flex flex-col gap-4">
      <div className="flex justify-between items-start">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="font-mono text-sm font-semibold">{status.partnerId}</span>
            <Badge variant="outline" className={getStateColor(status.state)}>{status.state}</Badge>
          </div>
          <p className="text-xs text-muted-foreground flex items-center gap-1">
            <Layers className="h-3 w-3" /> Pilot: {status.pilotId}
          </p>
        </div>
        <Badge variant="outline" className="font-mono text-[10px] uppercase">
          {status.mode || "DIRECT"}
        </Badge>
      </div>

      <div className="bg-background/50 rounded-md p-3 text-xs space-y-2 border border-border/30">
        <div className="flex justify-between">
          <span className="text-muted-foreground">Key Fingerprint:</span>
          <span className="font-mono text-primary truncate max-w-[150px]" title={status.activeKeyFingerprint}>
            {status.activeKeyFingerprint ? `${status.activeKeyFingerprint.substring(0, 16)}...` : "None active"}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground">Manifest Digest:</span>
          <span className="font-mono text-primary truncate max-w-[150px]" title={status.manifestDigest}>
            {status.manifestDigest ? `${status.manifestDigest.substring(0, 16)}...` : "Undiscovered"}
          </span>
        </div>
        <div className="flex justify-between pt-1 border-t border-border/30">
          <span className="text-muted-foreground">Pinned Match:</span>
          <span className="font-mono flex items-center gap-1">
            {status.manifestPinnedMatch ? (
              <span className="text-green-400 flex items-center"><CheckCircle2 className="h-3 w-3 mr-1" /> VERIFIED</span>
            ) : (
              <span className="text-orange-400 flex items-center"><AlertTriangle className="h-3 w-3 mr-1" /> UNPINNED</span>
            )}
          </span>
        </div>
        
        <div className="grid grid-cols-1 gap-1 pt-2 border-t border-border/30">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Last Discovery:</span>
            <span>{status.lastDiscoveryAt ? new Date(status.lastDiscoveryAt).toLocaleString() : "Never"}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Last Exchange:</span>
            <span>{status.lastSignedExchangeAt ? new Date(status.lastSignedExchangeAt).toLocaleString() : "Never"}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Last Verified Ack:</span>
            <span>{status.lastVerifiedAckAt ? new Date(status.lastVerifiedAckAt).toLocaleString() : "Never"}</span>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 pt-2 text-center border-t border-border/30">
          <div>
            <div className="text-[10px] text-muted-foreground uppercase">Inbox</div>
            <div className="font-mono font-medium">{status.pendingInboxCount}</div>
          </div>
          <div>
            <div className="text-[10px] text-muted-foreground uppercase">Outbox</div>
            <div className="font-mono font-medium">{status.pendingOutboxCount}</div>
          </div>
          <div>
            <div className="text-[10px] text-muted-foreground uppercase">Unknown</div>
            <div className="font-mono font-medium text-orange-400">{status.submittedUnknownCount}</div>
          </div>
        </div>
      </div>

      <div className="text-[11px] bg-blue-500/5 text-blue-300 p-2 rounded flex gap-2">
        <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
        <span>{status.nextOperatorAction}</span>
      </div>

      <div className="flex gap-2 mt-auto pt-2">
        <Button 
          size="sm" 
          variant="outline" 
          className="w-full text-xs" 
          onClick={handleDiscover}
          disabled={discoverPartner.isPending}
          title="Discover from gpcybersecurity.com"
        >
          <Globe className="h-3.5 w-3.5 mr-1.5" />
          Discover (gpcybersecurity.com)
        </Button>
        <Button 
          size="sm" 
          variant={status.manifestPinnedMatch ? "secondary" : "default"} 
          className="w-full text-xs" 
          onClick={handlePin}
          disabled={status.manifestPinnedMatch || !status.manifestDigest || !status.activeKeyFingerprint || pinConnection.isPending}
        >
          <Lock className="h-3.5 w-3.5 mr-1.5" />
          Pin Bounds
        </Button>
      </div>
    </div>
  );
}

function EnrolPartnerDialog({ projectId }: { projectId: number }) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [partnerId, setPartnerId] = useState("");
  const [pilotId, setPilotId] = useState("");
  const [keyId, setKeyId] = useState("");
  const [publicKeyPem, setPublicKeyPem] = useState("");
  
  const enrolKey = useEnrolPartnerKey();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partnerId || !pilotId || !keyId || !publicKeyPem) return;
    try {
      await enrolKey.mutateAsync({ projectId, partnerId, pilotId, keyId, publicKeyPem });
      toast({ title: "Partner Key Enrolled", description: "Key added to the project trust store." });
      setOpen(false);
      setPartnerId(""); setPilotId(""); setKeyId(""); setPublicKeyPem("");
    } catch (err: any) {
      toast({ title: "Enrolment Failed", description: err.message, variant: "destructive" });
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" className="bg-primary text-primary-foreground">
          <Key className="h-4 w-4 mr-2" />
          Enrol Partner Key
        </Button>
      </DialogTrigger>
      <DialogContent className="glass-panel border-primary/30 max-w-lg">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>Enrol Partner Key</DialogTitle>
            <DialogDescription>Manually enrol an offline-exchanged public key for a connection.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Partner ID</Label>
                <Input value={partnerId} onChange={e => setPartnerId(e.target.value)} placeholder="e.g. nrc-region-1" required />
              </div>
              <div className="space-y-2">
                <Label>Pilot ID (Scope)</Label>
                <Input value={pilotId} onChange={e => setPilotId(e.target.value)} placeholder="e.g. 1" required />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Key ID</Label>
              <Input value={keyId} onChange={e => setKeyId(e.target.value)} placeholder="e.g. 2024-q3-root" required />
            </div>
            <div className="space-y-2">
              <Label>Public Key PEM</Label>
              <Textarea 
                value={publicKeyPem} 
                onChange={e => setPublicKeyPem(e.target.value)} 
                required 
                placeholder="-----BEGIN PUBLIC KEY-----\n..."
                className="font-mono text-xs h-32"
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="submit" disabled={enrolKey.isPending}>Enrol Key to Trust Store</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function OutboxView({ auditData, fabricStatus, projectId }: { auditData: any, fabricStatus: any[], projectId: number }) {
  const outbox = auditData.envelopes?.filter((e: any) => e.direction === "OUTBOUND") || [];
  
  return (
    <Card className="glass-panel border-primary/20">
      <CardHeader className="flex flex-row justify-between items-start pb-2">
        <div>
          <CardTitle>Outbound Queue</CardTitle>
          <CardDescription>Envelopes pending signature or dispatch.</CardDescription>
        </div>
        <CreateDraftDialog projectId={projectId} fabricStatus={fabricStatus} />
      </CardHeader>
      <CardContent>
        {outbox.length === 0 ? (
          <div className="py-8 text-center text-muted-foreground border border-dashed border-border/50 rounded-lg">
            No outbound envelopes found.
          </div>
        ) : (
          <div className="space-y-3">
            {outbox.map((env: any) => (
              <EnvelopeCard key={env.id} env={env} projectId={projectId} type="outbound" />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function InboxView({ auditData, fabricStatus, projectId }: { auditData: any, fabricStatus: any[], projectId: number }) {
  const inbox = auditData.envelopes?.filter((e: any) => e.direction === "INBOUND") || [];
  
  return (
    <Card className="glass-panel border-primary/20">
      <CardHeader className="pb-2">
        <CardTitle>Inbound Queue</CardTitle>
        <CardDescription>Received envelopes pending governance handoff.</CardDescription>
      </CardHeader>
      <CardContent>
        {inbox.length === 0 ? (
          <div className="py-8 text-center text-muted-foreground border border-dashed border-border/50 rounded-lg">
            No inbound envelopes found.
          </div>
        ) : (
          <div className="space-y-3">
            {inbox.map((env: any) => (
              <EnvelopeCard key={env.id} env={env} projectId={projectId} type="inbound" />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function EnvelopeCard({ env, projectId, type }: { env: any, projectId: number, type: "inbound" | "outbound" }) {
  const { toast } = useToast();
  
  const approveEnvelope = useApproveEnvelope();
  const queueEnvelope = useQueueEnvelope();
  const dispatchEnvelope = useDispatchEnvelope();
  const pollAck = usePollAck();
  const projectEvidence = useProjectEvidence();

  const handleApprove = async () => {
    try {
      await approveEnvelope.mutateAsync({ projectId, messageId: env.messageId });
      toast({ title: "Draft Approved", description: "Ready for offline signature." });
    } catch(err:any) { toast({ title: "Error", description: err.message, variant: "destructive" }); }
  };

  const handleQueue = async () => {
    try {
      await queueEnvelope.mutateAsync({ projectId, messageId: env.messageId });
      toast({ title: "Queued for Dispatch", description: "Envelope will be submitted." });
    } catch(err:any) { toast({ title: "Error", description: err.message, variant: "destructive" }); }
  };

  const handleDispatch = async () => {
    try {
      await dispatchEnvelope.mutateAsync({ projectId, messageId: env.messageId });
      toast({ title: "Envelope Dispatched", description: "Sent to partner." });
    } catch(err:any) { toast({ title: "Error", description: err.message, variant: "destructive" }); }
  };

  const handlePoll = async () => {
    try {
      await pollAck.mutateAsync({ projectId, messageId: env.messageId });
      toast({ title: "Acknowledgement Polled", description: "Checked partner endpoint." });
    } catch(err:any) { toast({ title: "Error", description: err.message, variant: "destructive" }); }
  };

  const handleProject = async () => {
    try {
      await projectEvidence.mutateAsync({ projectId, messageId: env.messageId });
      toast({ title: "Evidence Projected", description: "Handoff to AI Governance Evidence complete." });
    } catch(err:any) { toast({ title: "Error", description: err.message, variant: "destructive" }); }
  };

  const getEnvStateColor = (state: string) => {
    if (state.includes("ACKNOWLEDGED")) return "bg-green-500/20 text-green-400";
    if (state === "DRAFT") return "bg-slate-500/20 text-slate-400";
    if (state === "HUMAN_APPROVED" || state === "SIGNED") return "bg-blue-500/20 text-blue-400";
    if (state === "QUEUED" || state === "SUBMITTED" || state === "ACK_PENDING") return "bg-purple-500/20 text-purple-400";
    if (state === "SUBMITTED_UNKNOWN") return "bg-orange-500/20 text-orange-400";
    return "bg-red-500/20 text-red-400";
  };

  return (
    <div className="border border-border/50 bg-background/50 rounded-lg p-4 flex flex-col md:flex-row gap-4 items-start md:items-center justify-between">
      <div className="flex-1 space-y-2">
        <div className="flex items-center gap-3">
          <Badge variant="outline" className={`font-mono text-[10px] ${getEnvStateColor(env.state)}`}>
            {env.state}
          </Badge>
          <span className="font-mono text-xs text-muted-foreground">{env.messageId}</span>
          <Badge variant="secondary" className="text-[10px]">{env.classification}</Badge>
        </div>
        <p className="text-sm font-medium">{env.purpose}</p>
        <div className="grid grid-cols-2 text-xs text-muted-foreground font-mono gap-x-4">
          <div><span className="text-primary/70">From:</span> {env.sender}</div>
          <div><span className="text-primary/70">To:</span> {env.recipient}</div>
          <div className="col-span-2 truncate"><span className="text-primary/70">Payload:</span> {env.payloadSha256?.substring(0,24)}...</div>
        </div>
      </div>

      <div className="flex flex-col gap-2 min-w-[140px]">
        {type === "outbound" && env.state === "DRAFT" && (
          <Button size="sm" variant="default" onClick={handleApprove} disabled={approveEnvelope.isPending}>
            <CheckCircle2 className="h-4 w-4 mr-2" /> Approve
          </Button>
        )}
        {type === "outbound" && env.state === "HUMAN_APPROVED" && (
          <AttachSignatureDialog projectId={projectId} messageId={env.messageId} canonicalPreimage={env.canonicalPreimage} />
        )}
        {type === "outbound" && env.state === "SIGNED" && (
          <Button size="sm" variant="secondary" onClick={handleQueue} disabled={queueEnvelope.isPending}>
            <Send className="h-4 w-4 mr-2" /> Queue Dispatch
          </Button>
        )}
        {type === "outbound" && env.state === "QUEUED" && (
          <Button size="sm" variant="default" onClick={handleDispatch} disabled={dispatchEnvelope.isPending}>
            <Send className="h-4 w-4 mr-2" /> Dispatch Now
          </Button>
        )}
        {type === "outbound" && ["SUBMITTED", "SUBMITTED_UNKNOWN", "ACK_PENDING"].includes(env.state) && (
          <Button size="sm" variant="outline" onClick={handlePoll} disabled={pollAck.isPending}>
            <Activity className="h-4 w-4 mr-2" /> Poll Ack
          </Button>
        )}
        {type === "inbound" && env.state === "ACK_PENDING" && (
          <AckWorkflowDialog projectId={projectId} messageId={env.messageId} />
        )}
        {type === "inbound" && env.state === "ACKNOWLEDGED_REVIEW" && !env.evidenceProjectionId && (
          <Button size="sm" variant="default" onClick={handleProject} disabled={projectEvidence.isPending}>
            <Database className="h-4 w-4 mr-2" /> Handoff
          </Button>
        )}
        {env.evidenceProjectionId && (
          <Badge variant="outline" className="justify-center border-green-500/30 text-green-400 bg-green-500/10">
            Projected
          </Badge>
        )}
      </div>
    </div>
  );
}

function AckWorkflowDialog({ projectId, messageId }: { projectId: number, messageId: string }) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<1 | 2>(1);
  const [disposition, setDisposition] = useState<"RECEIVED" | "REJECTED" | "ACCEPTED_FOR_REVIEW">("RECEIVED");
  const [reason, setReason] = useState("");
  const [canonicalPreimage, setCanonicalPreimage] = useState("");
  const [signature, setSignature] = useState("");
  
  const createAckDraft = useCreateAckDraft();
  const attachAckSignature = useAttachAckSignature();

  const handleDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await createAckDraft.mutateAsync({ projectId, messageId, disposition, reason });
      setCanonicalPreimage(res.canonicalPreimage);
      setStep(2);
      toast({ title: "Ack Draft Created", description: "Ready for offline signature." });
    } catch (err: any) {
      toast({ title: "Failed to create draft", description: err.message, variant: "destructive" });
    }
  };

  const handleSign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signature) return;
    try {
      await attachAckSignature.mutateAsync({ projectId, messageId, signature });
      toast({ title: "Ack Signed", description: "Acknowledgement cryptographically signed and published." });
      setOpen(false);
      setTimeout(() => { setStep(1); setSignature(""); setCanonicalPreimage(""); setReason(""); }, 300);
    } catch (err: any) {
      toast({ title: "Signature Failed", description: err.message, variant: "destructive" });
    }
  };

  return (
    <Dialog open={open} onOpenChange={(val) => {
      setOpen(val);
      if (!val) setTimeout(() => { setStep(1); setSignature(""); setCanonicalPreimage(""); }, 300);
    }}>
      <DialogTrigger asChild>
        <Button size="sm" variant="default">
          <CheckCircle2 className="h-4 w-4 mr-2" /> Acknowledge
        </Button>
      </DialogTrigger>
      <DialogContent className="glass-panel border-primary/30 max-w-lg">
        {step === 1 ? (
          <form onSubmit={handleDraft}>
            <DialogHeader>
              <DialogTitle>Draft Acknowledgement</DialogTitle>
              <DialogDescription>Acknowledge receipt or reject the inbound envelope.</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label>Disposition</Label>
                <Select value={disposition} onValueChange={(v: any) => setDisposition(v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="RECEIVED">RECEIVED</SelectItem>
                    <SelectItem value="REJECTED">REJECTED</SelectItem>
                    <SelectItem value="ACCEPTED_FOR_REVIEW">ACCEPTED_FOR_REVIEW</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Reason (Optional)</Label>
                <Input value={reason} onChange={e => setReason(e.target.value)} placeholder="Reason for rejection or review..." />
              </div>
            </div>
            <DialogFooter>
              <Button type="submit" disabled={createAckDraft.isPending}>Generate Preimage</Button>
            </DialogFooter>
          </form>
        ) : (
          <form onSubmit={handleSign}>
            <DialogHeader>
              <DialogTitle>Attach Offline Signature</DialogTitle>
              <DialogDescription>Sign the ack canonical preimage with the enrolled private key.</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label>Ack Preimage (for offline signing tool)</Label>
                <Textarea 
                  readOnly
                  value={canonicalPreimage}
                  className="font-mono text-[10px] h-32 bg-muted/50"
                />
              </div>
              <div className="space-y-2">
                <Label>Ed25519 Signature (Base64URL)</Label>
                <Input 
                  value={signature} 
                  onChange={e => setSignature(e.target.value)} 
                  required 
                  placeholder="Offline-generated signature..."
                  className="font-mono text-xs"
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setStep(1)}>Back</Button>
              <Button type="submit" disabled={attachAckSignature.isPending}>Publish Ack</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

function AttachSignatureDialog({ projectId, messageId, canonicalPreimage }: { projectId: number, messageId: string, canonicalPreimage: string }) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [signature, setSignature] = useState("");
  const attachSignature = useAttachSignature();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signature) return;
    try {
      await attachSignature.mutateAsync({ projectId, messageId, signature });
      toast({ title: "Signature Attached", description: "Envelope cryptographically signed." });
      setOpen(false);
      setSignature("");
    } catch (err: any) {
      toast({ title: "Signature Failed", description: err.message, variant: "destructive" });
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" className="border-blue-500/30 text-blue-400 hover:bg-blue-500/10">
          <Key className="h-4 w-4 mr-2" /> Attach Signature
        </Button>
      </DialogTrigger>
      <DialogContent className="glass-panel border-primary/30 max-w-lg">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>Attach Offline Signature</DialogTitle>
            <DialogDescription>Sign the canonical preimage with the enrolled private key.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Canonical Preimage (for offline signing tool)</Label>
              <Textarea 
                readOnly
                value={canonicalPreimage}
                className="font-mono text-[10px] h-32 bg-muted/50"
              />
            </div>
            <div className="space-y-2">
              <Label>Ed25519 Signature (Base64URL)</Label>
              <Input 
                value={signature} 
                onChange={e => setSignature(e.target.value)} 
                required 
                placeholder="Offline-generated signature..."
                className="font-mono text-xs"
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="submit" disabled={attachSignature.isPending}>Attach & Lock</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CreateDraftDialog({ projectId, fabricStatus }: { projectId: number, fabricStatus: any[] }) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const createDraft = useCreateDraft();

  const [pilotId, setPilotId] = useState("");
  const [recipient, setRecipient] = useState("");
  const [purpose, setPurpose] = useState("");
  const [classification, setClassification] = useState<"PUBLIC" | "INTERNAL" | "CUI">("PUBLIC");
  const [sha256, setSha256] = useState("");
  const [byteCount, setByteCount] = useState("0");
  const [reference, setReference] = useState("");
  
  // Find manifest for selected connection
  const connection = fabricStatus.find(s => s.partnerId === recipient && s.pilotId === pilotId);
  const manifestDigest = connection?.pinnedManifestDigest || connection?.manifestDigest || "";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pilotId || !recipient || !purpose || !sha256 || !reference || !manifestDigest) {
      toast({ title: "Missing fields", description: "Fill all fields and ensure a manifest digest is available.", variant: "destructive" });
      return;
    }

    try {
      await createDraft.mutateAsync({
        projectId,
        pilotId,
        recipient,
        purpose,
        classification,
        payload: { sha256, byteCount: parseInt(byteCount, 10), reference },
        manifestDigest
      });
      toast({ title: "Draft Created", description: "Envelope ready for approval." });
      setOpen(false);
    } catch (err: any) {
      toast({ title: "Failed to create draft", description: err.message, variant: "destructive" });
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" className="gap-2">
          <FileText className="h-4 w-4" /> New Draft
        </Button>
      </DialogTrigger>
      <DialogContent className="glass-panel border-primary/30 max-w-xl">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>Create Outbound Draft</DialogTitle>
            <DialogDescription>Stage a reference-only envelope for verification.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Recipient Partner ID</Label>
                <Input value={recipient} onChange={e => setRecipient(e.target.value)} required />
              </div>
              <div className="space-y-2">
                <Label>Pilot Scope ID</Label>
                <Input value={pilotId} onChange={e => setPilotId(e.target.value)} required />
              </div>
            </div>
            
            <div className="space-y-2">
              <Label>Manifest Digest (Auto-filled from connection)</Label>
              <Input value={manifestDigest} readOnly className="bg-muted/50 font-mono text-xs" placeholder="Requires selected partner & pilot" />
            </div>

            <div className="space-y-2">
              <Label>Purpose</Label>
              <Input value={purpose} onChange={e => setPurpose(e.target.value)} required />
            </div>

            <div className="space-y-2">
              <Label>Classification</Label>
              <Select value={classification} onValueChange={(v: any) => setClassification(v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="PUBLIC">PUBLIC</SelectItem>
                  <SelectItem value="INTERNAL">INTERNAL</SelectItem>
                  <SelectItem value="CUI">CUI</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="border border-border/50 rounded-md p-3 space-y-3 bg-card/30">
              <Label className="text-primary/70">Payload Metadata</Label>
              <div className="space-y-2">
                <Label className="text-xs">SHA-256 Hash</Label>
                <Input value={sha256} onChange={e => setSha256(e.target.value)} required className="font-mono text-xs" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-xs">Byte Count</Label>
                  <Input type="number" value={byteCount} onChange={e => setByteCount(e.target.value)} required />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs">External Reference URI</Label>
                  <Input value={reference} onChange={e => setReference(e.target.value)} required />
                </div>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button type="submit" disabled={createDraft.isPending || !manifestDigest}>Create Draft Envelope</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AuditLogView({ auditData }: { auditData: any }) {
  const events = auditData.events || [];
  
  return (
    <Card className="glass-panel">
      <CardHeader>
        <div className="flex justify-between items-start">
          <div>
            <CardTitle>Cryptographic Audit Log</CardTitle>
            <CardDescription>Immutable record of connection state and envelope transitions.</CardDescription>
          </div>
          {auditData.continuity && (
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono text-muted-foreground">
                HEAD: {auditData.continuity.head ? `${auditData.continuity.head.substring(0,16)}...` : "None"}
              </span>
              <Badge variant="outline" className={auditData.continuity.valid ? "bg-green-500/10 text-green-400 border-green-500/30" : "bg-red-500/10 text-red-400 border-red-500/30"}>
                {auditData.continuity.valid ? "Chain Verified" : "Chain Broken"}
              </Badge>
            </div>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {events.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">No audit events found.</div>
        ) : (
          <div className="space-y-2">
            {events.map((ev: any) => (
              <div key={ev.id} className="border border-border/30 rounded p-3 text-sm flex flex-col md:flex-row gap-4 hover:bg-card/50">
                <div className="min-w-[150px] font-mono text-xs text-muted-foreground">
                  {new Date(ev.occurredAt || ev.createdAt).toLocaleString()}
                </div>
                <div className="flex-1">
                  <span className="font-semibold text-primary">{ev.eventType}</span>
                  {ev.entityId && <span className="ml-2 font-mono text-xs text-muted-foreground">ID: {ev.entityId}</span>}
                  <div className="mt-1 font-mono text-[10px] text-muted-foreground break-all">
                    Hash: {ev.eventSha256}
                  </div>
                </div>
                <div className="text-xs text-muted-foreground">
                  By: {ev.actorId}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
