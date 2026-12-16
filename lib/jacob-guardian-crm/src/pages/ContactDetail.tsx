import { useRoute, useLocation, Link } from "wouter";
import { useState, useCallback, useRef, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { 
  useGetCrmContact, 
  useListCrmDeals, 
  useListCrmActivities,
  useUpdateCrmContact,
  getGetCrmContactQueryKey,
  getListCrmContactsQueryKey,
  getListCrmDealsQueryKey,
  getListCrmActivitiesQueryKey,
} from "@workspace/api-client-react";
import { formatCurrency } from "@/lib/utils";
import { OmegaScore } from "@/components/ui/OmegaScore";
import { CmmcBadge } from "@/components/ui/CmmcBadge";
import { StageBadge } from "@/components/ui/StageBadge";
import { CrtaReceipt } from "@/components/ui/CrtaReceipt";
import { GovRndCoSig } from "@/components/ui/GovRndCoSig";
import { crmFetch } from "@/lib/crm-api";
import { Button } from "@/components/ui/button";
import ContactTagsEditor from "@/components/tags/ContactTagsEditor";
import EditContactButton from "@/components/EditContactButton";
import LogContactEventButton from "@/components/LogContactEventButton";
import ContactOpportunityButton from "@/components/ContactOpportunityButton";
import { JourneyLinks } from "@/components/ContactJourney";
import ContactMeetingHistory from "@/components/ContactMeetingHistory";
import { LeadStrategyPanel } from "@/components/LeadStrategy";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Building2, Mail, Phone, MapPin, Tag, Activity as ActivityIcon,
  Shield, ChevronDown, ChevronUp, Loader2, RefreshCw,
  CheckCircle2, AlertTriangle, AlertCircle, Info, Trash2,
} from "lucide-react";
import { DeleteContactDialog } from "@/components/DeleteContactDialog";

// ── Helpers ───────────────────────────────────────────────────────────────────

interface ScanFinding {
  standardId: string;
  standardName: string;
  status: "pass" | "warn" | "fail";
  severity: string;
  finding: string;
  recommendation: string;
  whyItMatters?: string;
}

interface ScanPayload {
  source: string;
  riskScore: number;
  overallPosture: string;
  findings: ScanFinding[];
  passCount: number;
  failCount: number;
  warnCount: number;
  summary?: string;
  scannedAt: string;
}

interface ComplianceScanActivity {
  id: number;
  type: string;
  subject: string;
  body: string;
  outcome: string | null;
  crtaReceiptHash: string;
  createdAt: string;
}

function postureColor(posture: string) {
  if (posture === "critical") return "text-red-400 border-red-700/40 bg-red-900/20";
  if (posture === "high")     return "text-orange-400 border-orange-700/40 bg-orange-900/20";
  if (posture === "medium")   return "text-yellow-400 border-yellow-700/40 bg-yellow-900/20";
  return "text-emerald-400 border-emerald-700/40 bg-emerald-900/20";
}

function statusIcon(status: "pass" | "warn" | "fail") {
  if (status === "pass") return <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0 mt-0.5" />;
  if (status === "warn") return <AlertTriangle className="w-3 h-3 text-yellow-400 shrink-0 mt-0.5" />;
  return <AlertCircle className="w-3 h-3 text-red-400 shrink-0 mt-0.5" />;
}

// ── GP Compliance Scan Panel ──────────────────────────────────────────────────

function GpComplianceScanPanel({ contactId }: { contactId: number }) {
  const [open, setOpen] = useState(false);
  const [scans, setScans] = useState<ComplianceScanActivity[] | null>(null);
  const [scanning, setScanning] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);
  const scanOperation = useRef(0);

  useEffect(() => () => { requestId.current++; scanOperation.current++; }, [contactId]);

  const loadScans = useCallback(async () => {
    const currentRequest = ++requestId.current;
    setLoading(true);
    setError(null);
    try {
      const res = await crmFetch(`/api/crm/contacts/${contactId}/compliance-scans`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!Array.isArray(data)) throw new Error("Invalid compliance scan history response.");
      if (currentRequest === requestId.current) setScans(data);
    } catch (e) {
      if (currentRequest === requestId.current) setError(e instanceof Error ? e.message : "Failed to load scans");
    } finally {
      if (currentRequest === requestId.current) setLoading(false);
    }
  }, [contactId]);

  useEffect(() => {
    setScans(null);
    setError(null);
  }, [contactId]);
  useEffect(() => {
    if (open && scans === null) void loadScans();
  }, [open, scans, loadScans]);

  const runScan = useCallback(async () => {
    const currentRequest = ++scanOperation.current;
    setScanning(true);
    setError(null);
    try {
      const res = await crmFetch(`/api/crm/contacts/${contactId}/compliance-scan`, { method: "POST" });
      if (!res.ok) {
        const j = await res.json().catch(() => ({})) as { error?: string };
        throw new Error(j.error ?? `HTTP ${res.status}`);
      }
      if (currentRequest === scanOperation.current) await loadScans();
    } catch (e) {
      if (currentRequest === scanOperation.current) setError(e instanceof Error ? e.message : "Scan failed");
    } finally {
      if (currentRequest === scanOperation.current) setScanning(false);
    }
  }, [contactId, loadScans]);

  const handleToggle = () => {
    setOpen(o => !o);
  };

  const latestScan = scans?.[0];
  const latestPayload: ScanPayload | null = latestScan
    ? (() => { try { return JSON.parse(latestScan.body) as ScanPayload; } catch { return null; } })()
    : null;

  return (
    <Card className="bg-card/30 border-border/50 rounded-none">
      <CardHeader className="py-3 px-4 flex flex-row items-center justify-between border-b border-border/50">
        <CardTitle className="text-xs font-mono text-muted-foreground uppercase tracking-wider flex items-center gap-2">
          <Shield className="w-3 h-3 text-primary" /> GP Compliance Scan
          {latestPayload && (
            <span className={`text-[9px] px-1.5 py-0.5 border font-mono uppercase ${postureColor(latestPayload.overallPosture)}`}>
              {latestPayload.overallPosture} · {latestPayload.riskScore}
            </span>
          )}
        </CardTitle>
        <div className="flex items-center gap-2">
          <Button
            variant="outline" size="sm"
            className="h-6 text-xs font-mono rounded-none gap-1"
            onClick={runScan}
            disabled={scanning}
          >
            {scanning ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
            {scanning ? "SCANNING…" : "SCAN"}
          </Button>
          <button onClick={handleToggle} className="text-muted-foreground hover:text-foreground transition-colors">
            {open ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </CardHeader>

      {open && (
        <CardContent className="px-4 pb-4 pt-3 space-y-3">
          {error && (
            <div className="text-xs text-red-400 font-mono border border-red-700/30 bg-red-900/10 px-3 py-2 flex items-center gap-2">
              <AlertCircle className="w-3 h-3 shrink-0" /> {error}
            </div>
          )}

          {loading && (
            <div className="text-xs font-mono text-primary animate-pulse">LOADING SCAN HISTORY…</div>
          )}

          {!loading && scans?.length === 0 && (
            <p className="text-xs text-muted-foreground font-mono">
              No scans yet. Click SCAN to run a CMMC / NIST 800-171 gap assessment for this contact.
            </p>
          )}

          {latestPayload && (
            <>
              <div className="text-[10px] font-mono text-muted-foreground/60 uppercase">
                Latest scan · {new Date(latestPayload.scannedAt).toLocaleString()}
              </div>

              {/* Summary */}
              {latestPayload.summary ?? latestScan?.outcome ? (
                <p className="text-xs text-muted-foreground border-l-2 border-primary/40 pl-3 leading-relaxed">
                  {latestPayload.summary ?? latestScan?.outcome}
                </p>
              ) : null}

              {/* Score bar */}
              <div className="space-y-1">
                <div className="flex justify-between items-center text-[10px] font-mono">
                  <span className="text-muted-foreground/60 uppercase">Risk Score</span>
                  <span className={postureColor(latestPayload.overallPosture).split(" ")[0]}>{latestPayload.riskScore}/100</span>
                </div>
                <div className="h-1.5 w-full bg-muted overflow-hidden">
                  <div
                    className={`h-full transition-all duration-500 ${latestPayload.riskScore >= 75 ? "bg-red-500" : latestPayload.riskScore >= 50 ? "bg-yellow-500" : "bg-emerald-500"}`}
                    style={{ width: `${latestPayload.riskScore}%` }}
                  />
                </div>
              </div>

              {/* Counts */}
              <div className="grid grid-cols-3 gap-2 text-[10px] font-mono">
                <div className="border border-emerald-700/30 bg-emerald-900/10 px-2 py-1.5 text-center">
                  <div className="text-emerald-400 font-bold text-sm">{latestPayload.passCount}</div>
                  <div className="text-muted-foreground/60 uppercase">Pass</div>
                </div>
                <div className="border border-yellow-700/30 bg-yellow-900/10 px-2 py-1.5 text-center">
                  <div className="text-yellow-400 font-bold text-sm">{latestPayload.warnCount}</div>
                  <div className="text-muted-foreground/60 uppercase">Warn</div>
                </div>
                <div className="border border-red-700/30 bg-red-900/10 px-2 py-1.5 text-center">
                  <div className="text-red-400 font-bold text-sm">{latestPayload.failCount}</div>
                  <div className="text-muted-foreground/60 uppercase">Fail</div>
                </div>
              </div>

              {/* Findings list */}
              {latestPayload.findings.length > 0 && (
                <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                  {latestPayload.findings.map((f, i) => (
                    <div key={i} className="border border-border/30 bg-background/30 px-3 py-2 space-y-0.5">
                      <div className="flex items-start gap-2">
                        {statusIcon(f.status)}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[9px] font-mono text-muted-foreground/60 uppercase">{f.standardId}</span>
                            <span className="text-xs font-medium truncate">{f.standardName}</span>
                          </div>
                          <p className="text-[10px] text-muted-foreground mt-0.5 leading-relaxed">{f.finding}</p>
                          {f.recommendation && (
                            <p className="text-[10px] text-primary/70 mt-0.5 flex items-start gap-1">
                              <Info className="w-2.5 h-2.5 shrink-0 mt-0.5" /> {f.recommendation}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* CRTA receipt */}
              <div className="pt-1 border-t border-border/30">
                <CrtaReceipt hash={latestScan!.crtaReceiptHash} />
              </div>
            </>
          )}

          {/* History count */}
          {scans && scans.length > 1 && (
            <p className="text-[10px] font-mono text-muted-foreground/50">
              {scans.length - 1} earlier scan{scans.length > 2 ? "s" : ""} on record.
            </p>
          )}
        </CardContent>
      )}
    </Card>
  );
}

export default function ContactDetail() {
  const [, params] = useRoute("/contacts/:id");
  const [, setLocation] = useLocation();
  const [showDelete, setShowDelete] = useState(false);
  const contactId = Number(params?.id);
  const validId = Number.isSafeInteger(contactId) && contactId > 0;
  const queryClient = useQueryClient();

  const { data: contact, isLoading: contactLoading, isError: contactError, error, refetch } = useGetCrmContact(contactId, {
    query: { queryKey: getGetCrmContactQueryKey(contactId), enabled: validId }
  });
  
  const { data: deals, isLoading: dealsLoading, isError: dealsError } = useListCrmDeals(
    { contactId }, 
    { query: { queryKey: getListCrmDealsQueryKey({ contactId }), enabled: validId } }
  );
  
  const [historyPage, setHistoryPage] = useState({ contactId: 0, page: 0 });
  const page = historyPage.contactId === contactId ? historyPage.page : 0;
  const historyParams = { contactId, limit: 50, offset: page * 50 };
  const { data: activities, isLoading: activitiesLoading, isError: activitiesError, isFetching: activitiesFetching, refetch: refetchActivities } = useListCrmActivities(
    historyParams,
    { query: { queryKey: getListCrmActivitiesQueryKey(historyParams), enabled: validId,
      staleTime: 15000, refetchInterval: 30000 } }
  );

  const updateContact = useUpdateCrmContact();

  if (!validId || contactError || (!contactLoading && !contact)) {
    const notFound = error && "status" in error && error.status === 404;
    return (
      <div className="space-y-4 p-6" role="alert">
        <p>{!validId ? "Invalid contact link." : notFound ? "Contact not found." : "Unable to load this contact. Please retry."}</p>
        <div className="flex gap-4 items-center">
          <Link href="/contacts">Back to contacts</Link>
          {validId && <Button variant="outline" onClick={() => void refetch()}>Retry</Button>}
        </div>
      </div>
    );
  }

  if (contactLoading || !contact) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-primary font-mono animate-pulse">DECRYPTING IDENTITY RECORD...</div>
      </div>
    );
  }

  const handleStageChange = (newStage: any) => {
    updateContact.mutate({ id: contactId, data: { stage: newStage } }, {
      onSuccess: () => {
        void queryClient.invalidateQueries({ queryKey: getGetCrmContactQueryKey(contactId) });
        void queryClient.invalidateQueries({ queryKey: getListCrmContactsQueryKey() });
      },
    });
  };

  return (
    <div className="space-y-6 min-h-full flex flex-col">
      <DeleteContactDialog
        contact={contact}
        open={showDelete}
        onOpenChange={setShowDelete}
        onDeleted={() => setLocation("/contacts")}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-4">
          <Link href="/contacts" className="text-sm text-primary hover:underline">Back to contacts</Link>
          <Link href={`/follow-ups?contactId=${contact.id}`} className="text-sm text-primary hover:underline" data-testid="link-contact-follow-ups">Follow-up reminders</Link>
        </div>
        <div className="flex items-center gap-2">
          <EditContactButton key={contact.id} contact={contact} />
          <Button
            type="button"
            variant="outline"
            className="font-mono rounded-none gap-1.5 text-red-400 border-red-700/40 hover:bg-red-950/30 hover:text-red-300"
            onClick={() => setShowDelete(true)}
            data-testid="button-delete-contact"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            Delete Contact
          </Button>
        </div>
      </div>
      <JourneyLinks contactId={contact.id} compact />
      <div className="text-sm text-muted-foreground">
        Assigned to: <span className="text-foreground">{contact.assignedTo || "Unassigned"}</span>
      </div>
      {/* Header Profile */}
      <div className="flex flex-col lg:flex-row gap-6 items-start justify-between shrink-0 border border-border bg-card p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row gap-6 items-start min-w-0 w-full">
          <div className="w-20 h-20 shrink-0 bg-sidebar-accent border border-border flex items-center justify-center text-2xl font-mono text-muted-foreground uppercase tracking-widest hidden sm:flex">
            {contact.firstName[0]}{contact.lastName[0]}
          </div>
          <div className="min-w-0 w-full">
            <div className="flex items-center gap-3 mb-1 flex-wrap">
              <h1 className="text-3xl font-bold tracking-tight truncate">{contact.firstName} {contact.lastName}</h1>
              <CmmcBadge posture={contact.cmmcPosture} />
            </div>
            <p className="text-lg text-muted-foreground flex items-center gap-2 truncate">
              <Building2 className="w-4 h-4 shrink-0" />
              <span className="truncate">{contact.title} {contact.company ? `at ${contact.company}` : ''}</span>
            </p>
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-4 mt-3">
              <div className="flex items-center gap-1.5 text-sm text-muted-foreground truncate">
                <Mail className="w-4 h-4 shrink-0" />
                <a href={`mailto:${contact.email}`} className="hover:text-primary transition-colors truncate">{contact.email || 'NO_EMAIL'}</a>
              </div>
              <div className="flex items-center gap-1.5 text-sm text-muted-foreground truncate">
                <Phone className="w-4 h-4 shrink-0" />
                <a href={`tel:${contact.phone}`} className="hover:text-primary transition-colors truncate">{contact.phone || 'NO_PHONE'}</a>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col items-end gap-3 w-full sm:w-auto sm:min-w-[250px]">
          <div className="w-full bg-card/50 border border-border p-3 space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-xs font-mono text-muted-foreground uppercase">Network Ω Score</span>
              <OmegaScore score={contact.omegaScore} showBar={false} />
            </div>
            <div className="h-1 w-full bg-muted overflow-hidden">
              <div 
                className="h-full bg-primary transition-all duration-500" 
                style={{ width: `${Math.min(contact.omegaScore * 100, 100)}%` }}
              />
            </div>
            <div className="flex justify-between items-center pt-2">
              <span className="text-xs font-mono text-muted-foreground uppercase">CRTA Anchor</span>
              <CrtaReceipt hash={contact.crtaReceiptHash} />
            </div>
          </div>

          <div className="w-full flex items-center gap-2">
            <Select defaultValue={contact.stage} onValueChange={handleStageChange}>
              <SelectTrigger className="w-full font-mono uppercase bg-sidebar border-border rounded-none h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="font-mono uppercase rounded-none border-border">
                <SelectItem value="prospect">Prospect</SelectItem>
                <SelectItem value="qualified">Qualified</SelectItem>
                <SelectItem value="proposal">Proposal</SelectItem>
                <SelectItem value="negotiation">Negotiation</SelectItem>
                <SelectItem value="closed_won">Closed Won</SelectItem>
                <SelectItem value="closed_lost">Closed Lost</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 flex-1">
        {/* Left Column: Details & Deals */}
        <div className="lg:col-span-1 min-w-0 flex flex-col gap-6">
          <Card className="bg-card/30 border-border/50 rounded-none" data-testid="card-contact-tags">
            <CardHeader className="py-3 px-4">
              <CardTitle className="text-xs font-mono text-muted-foreground uppercase tracking-wider flex items-center gap-2">
                <Tag className="w-3 h-3" /> Classification Tags
              </CardTitle>
            </CardHeader>
            <CardContent className="px-4 pb-4">
              <ContactTagsEditor contactId={contact.id} label="Tags" />
            </CardContent>
          </Card>

          {contact.notes && (
            <Card className="bg-card/30 border-border/50 rounded-none">
              <CardHeader className="py-3 px-4">
                <CardTitle className="text-xs font-mono text-muted-foreground uppercase tracking-wider flex items-center gap-2">
                  <MapPin className="w-3 h-3" /> Intelligence Notes
                </CardTitle>
              </CardHeader>
              <CardContent className="px-4 pb-4">
                <p className="text-sm whitespace-pre-wrap">{contact.notes}</p>
              </CardContent>
            </Card>
          )}

          <LeadStrategyPanel key={`strategy-${contact.id}`} contact={contact} />

          {/* GP Compliance Scan Panel */}
          <GpComplianceScanPanel contactId={contactId} />

          <Card className="bg-card/30 border-border/50 rounded-none flex-1 flex flex-col">
            <CardHeader className="py-3 px-4 flex flex-row items-center justify-between border-b border-border/50">
              <CardTitle className="text-xs font-mono text-muted-foreground uppercase tracking-wider">
                Opportunities
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0 flex-1 overflow-y-auto">
              {dealsLoading ? (
                <div className="p-4 text-center font-mono text-xs text-primary animate-pulse">SCANNING...</div>
              ) : dealsError ? (
                <div role="alert" className="p-4 text-sm text-red-400">Unable to load linked opportunities.</div>
              ) : deals?.length === 0 ? (
                <div className="p-4 text-center font-mono text-xs text-muted-foreground border-b border-border/50 border-dashed m-4">NO LINKED OPERATIONS</div>
              ) : (
                <div className="divide-y divide-border/50">
                  {deals?.map(deal => (
                    <Link key={deal.id} href={`/deals/${deal.id}?contactId=${contactId}&dealId=${deal.id}`} className="block p-4 hover:bg-sidebar-accent/30 transition-colors group">
                      <div className="flex justify-between items-start mb-1">
                        <span className="font-medium text-sm group-hover:text-primary transition-colors">{deal.title}</span>
                        <div className="font-mono text-sm">{formatCurrency(deal.value)}</div>
                      </div>
                      <div className="flex justify-between items-center mt-2">
                        <StageBadge stage={deal.stage} />
                        <OmegaScore score={deal.omegaScore} showBar={false} className="text-xs" />
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Activity Timeline */}
        <div className="lg:col-span-2 min-w-0 flex flex-col gap-4">
          <ContactMeetingHistory contactId={contactId} />
          <Card className="bg-card/30 border-border/50 rounded-none flex-1 flex flex-col">
            <CardHeader className="py-3 px-4 flex flex-row items-center justify-between border-b border-border/50">
              <CardTitle className="text-xs font-mono text-muted-foreground uppercase tracking-wider flex items-center gap-2">
                <ActivityIcon className="w-3 h-3" /> Cryptographic Audit Trail
              </CardTitle>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <ContactOpportunityButton key={`opportunity-${contact.id}`} contactId={contact.id}
                  contactName={`${contact.firstName} ${contact.lastName}`} contactStage={contact.stage}
                  onSaved={() => setHistoryPage({ contactId, page: 0 })} />
                <LogContactEventButton key={contact.id} contactId={contact.id}
                contactName={`${contact.firstName} ${contact.lastName}`}
                onSaved={() => setHistoryPage({ contactId, page: 0 })} />
              </div>
            </CardHeader>
            <CardContent className="p-0 flex-1 overflow-y-auto">
              {activitiesLoading ? (
                <div className="p-4 text-center font-mono text-xs text-primary animate-pulse">RETRIEVING LEDGER...</div>
              ) : activitiesError ? (
                <div role="alert" className="p-4 text-sm text-red-400">
                  Unable to load contact activity.{" "}
                  <Button variant="outline" size="sm" onClick={() => void refetchActivities()}>Retry event history</Button>
                </div>
              ) : activities?.length === 0 ? (
                <div className="p-8 text-center font-mono text-sm text-muted-foreground border border-dashed border-border/50 m-4">
                  {page ? "NO EARLIER EVENTS ON THIS PAGE" : "NO AUDIT EVENTS DETECTED"}
                </div>
              ) : (
                <div className="relative p-6">
                  {/* Timeline connecting line */}
                  <div className="absolute left-10 top-6 bottom-6 w-px bg-border/50" />
                  
                  <div className="space-y-6 relative z-10">
                    {activities?.map((activity) => (
                      <div key={activity.id} className="flex gap-4">
                        <div className="w-8 h-8 rounded-none bg-sidebar border border-border flex items-center justify-center flex-shrink-0 shadow-sm relative z-10">
                          <ActivityIcon className="w-3 h-3 text-primary" />
                        </div>
                        <div className="flex-1 bg-background border border-border/50 p-4 space-y-2 group hover:border-primary/30 transition-colors">
                          <div className="flex justify-between items-start">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-mono px-1.5 py-0.5 bg-muted text-muted-foreground uppercase border border-border/50">
                                {activity.type}
                              </span>
                              <h4 className="font-medium text-sm">{activity.subject}</h4>
                            </div>
                            <span className="text-xs font-mono text-muted-foreground">
                              {new Date(activity.createdAt).toLocaleString()}
                            </span>
                          </div>
                          
                          {activity.body && (
                            <p className="text-sm text-muted-foreground mt-2 border-l-2 border-border/50 pl-3">
                              {activity.body}
                            </p>
                          )}
                          
                          {activity.outcome && (
                            <div className="text-xs font-mono text-primary mt-2">
                              OUTCOME: {activity.outcome}
                            </div>
                          )}

                          <div className="flex items-center justify-between mt-3 pt-3 border-t border-border/30">
                            <CrtaReceipt hash={activity.crtaReceiptHash} />
                            <GovRndCoSig signature={activity.govRndCoSig} />
                            {activity.dealId && <Link href={`/deals/${activity.dealId}?contactId=${contactId}&dealId=${activity.dealId}`} className="text-xs text-primary hover:underline">Open opportunity</Link>}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/50 p-4">
                <Button variant="outline" size="sm" disabled={page === 0 || activitiesFetching}
                  onClick={() => setHistoryPage({ contactId, page: page - 1 })}>Newer events</Button>
                <span className="text-xs text-muted-foreground">History page {page + 1}</span>
                <Button variant="outline" size="sm" disabled={activitiesFetching || activitiesError || (activities?.length ?? 0) < 50}
                  onClick={() => setHistoryPage({ contactId, page: page + 1 })}>Older events</Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
