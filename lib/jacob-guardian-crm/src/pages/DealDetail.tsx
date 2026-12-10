import { useRoute, Link, useLocation, useSearch } from "wouter";
import { useEffect } from "react";
import { parseJourneyContext } from "@/lib/journey";
import { 
  useGetCrmDeal,
  useListCrmActivities,
  useUpdateCrmDeal,
  getGetCrmDealQueryKey,
  getListCrmActivitiesQueryKey,
} from "@workspace/api-client-react";
import { formatCurrency } from "@/lib/utils";
import { OmegaScore } from "@/components/ui/OmegaScore";
import { CmmcBadge } from "@/components/ui/CmmcBadge";
import { StageBadge } from "@/components/ui/StageBadge";
import { CrtaReceipt } from "@/components/ui/CrtaReceipt";
import { GovRndCoSig } from "@/components/ui/GovRndCoSig";
import { Button } from "@/components/ui/button";
import { EditOpportunityButton } from "@/components/ContactOpportunityButton";
import { JourneyLinks } from "@/components/ContactJourney";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Briefcase, Calendar, Activity as ActivityIcon, Users } from "lucide-react";

export default function DealDetail() {
  const [, params] = useRoute("/deals/:id");
  const dealId = params?.id ? parseInt(params.id, 10) : 0;

  const { data: deal, isLoading: dealLoading } = useGetCrmDeal(dealId, { 
    query: { queryKey: getGetCrmDealQueryKey(dealId), enabled: !!dealId }
  });
  
  const { data: activities, isLoading: activitiesLoading } = useListCrmActivities(
    { dealId }, 
    { query: { queryKey: getListCrmActivitiesQueryKey({ dealId }), enabled: !!dealId } }
  );

  const updateDeal = useUpdateCrmDeal();
  const search = useSearch();
  const [location, navigate] = useLocation();
  const loadedContactId = deal && deal.id === dealId ? deal.contactId : null;

  // Sync verified deal context into the URL so the sidebar hands it off.
  useEffect(() => {
    if (!loadedContactId) return;
    const ctx = parseJourneyContext(search);
    if (ctx.contactId === loadedContactId && ctx.dealId === dealId) return;
    navigate(`${location}?contactId=${loadedContactId}&dealId=${dealId}`, { replace: true });
  }, [loadedContactId, dealId, search, location, navigate]);

  if (dealLoading || !deal) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-primary font-mono animate-pulse">VERIFYING OPERATION LEDGER...</div>
      </div>
    );
  }

  const handleStageChange = (newStage: any) => {
    updateDeal.mutate({ id: dealId, data: { stage: newStage } });
  };

  return (
    <div className="space-y-6 h-full flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {deal.contactId ? <JourneyLinks contactId={deal.contactId} dealId={deal.id} compact /> : <span />}
        <EditOpportunityButton deal={deal} />
      </div>
      {/* Header Profile */}
      <div className="flex flex-col lg:flex-row gap-6 items-start justify-between shrink-0 border border-border bg-card p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row gap-4 items-start min-w-0 w-full">
          <div className="w-16 h-16 shrink-0 bg-primary/10 border border-primary/30 flex items-center justify-center text-primary hidden sm:flex">
            <Briefcase className="w-8 h-8" />
          </div>
          <div className="min-w-0 w-full">
            <div className="flex items-center gap-3 mb-1 flex-wrap">
              <h1 className="text-3xl font-bold tracking-tight truncate">{deal.title}</h1>
              <CmmcBadge posture={deal.cmmcRequired} />
            </div>
            <div className="text-xl font-mono text-primary my-2">
              {formatCurrency(deal.value)}
            </div>
            <p className="text-sm text-muted-foreground flex items-center gap-2 truncate">
              <Users className="w-4 h-4 shrink-0" />
              Principal: <Link href={`/contacts/${deal.contactId}`} className="text-primary hover:underline truncate">{deal.contactName}</Link>
            </p>
          </div>
        </div>

        <div className="flex flex-col items-end gap-3 w-full sm:w-auto sm:min-w-[280px]">
          <div className="w-full bg-card/50 border border-border p-3 space-y-3">
            <div>
              <div className="flex justify-between items-center mb-1">
                <span className="text-xs font-mono text-muted-foreground uppercase">Operation Ω Score</span>
                <OmegaScore score={deal.omegaScore} showBar={false} />
              </div>
              <div className="h-1 w-full bg-muted overflow-hidden">
                <div 
                  className="h-full bg-primary transition-all duration-500" 
                  style={{ width: `${Math.min(deal.omegaScore * 100, 100)}%` }}
                />
              </div>
            </div>
            
            <div>
              <div className="flex justify-between items-center mb-1">
                <span className="text-xs font-mono text-muted-foreground uppercase">Probability</span>
                <span className="text-sm font-mono">{deal.probability}%</span>
              </div>
              <div className="h-1 w-full bg-muted overflow-hidden">
                <div 
                  className="h-full bg-sidebar-foreground/50 transition-all duration-500" 
                  style={{ width: `${deal.probability}%` }}
                />
              </div>
            </div>

            <div className="flex justify-between items-center pt-2 border-t border-border/50">
              <span className="text-xs font-mono text-muted-foreground uppercase">State Anchor</span>
              <CrtaReceipt hash={deal.crtaReceiptHash} />
            </div>
          </div>

          <div className="w-full flex items-center gap-2">
            <Select defaultValue={deal.stage} onValueChange={handleStageChange}>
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

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 flex-1 overflow-hidden">
        {/* Left Column: Details */}
        <div className="lg:col-span-1 flex flex-col gap-6 overflow-y-auto pr-2">
          <Card className="bg-card/30 border-border/50 rounded-none">
            <CardHeader className="py-3 px-4">
              <CardTitle className="text-xs font-mono text-muted-foreground uppercase tracking-wider flex items-center gap-2">
                <Calendar className="w-3 h-3" /> Timeline
              </CardTitle>
            </CardHeader>
            <CardContent className="px-4 pb-4 space-y-4">
              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">Target Close</span>
                <span className="font-mono text-sm">{deal.closeDate ? new Date(deal.closeDate).toLocaleDateString() : 'TBD'}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">Initiated</span>
                <span className="font-mono text-sm">{new Date(deal.createdAt).toLocaleDateString()}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">Last Update</span>
                <span className="font-mono text-sm">{new Date(deal.updatedAt).toLocaleDateString()}</span>
              </div>
            </CardContent>
          </Card>

          {deal.description && (
            <Card className="bg-card/30 border-border/50 rounded-none flex-1">
              <CardHeader className="py-3 px-4">
                <CardTitle className="text-xs font-mono text-muted-foreground uppercase tracking-wider flex items-center gap-2">
                  <Briefcase className="w-3 h-3" /> Operation Parameters
                </CardTitle>
              </CardHeader>
              <CardContent className="px-4 pb-4">
                <p className="text-sm whitespace-pre-wrap">{deal.description}</p>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Right Column: Activity Timeline */}
        <div className="lg:col-span-2 flex flex-col overflow-hidden">
          <Card className="bg-card/30 border-border/50 rounded-none flex-1 flex flex-col">
            <CardHeader className="py-3 px-4 flex flex-row items-center justify-between border-b border-border/50">
              <CardTitle className="text-xs font-mono text-muted-foreground uppercase tracking-wider flex items-center gap-2">
                <ActivityIcon className="w-3 h-3" /> Cryptographic Audit Trail
              </CardTitle>
              <Button variant="outline" size="sm" className="h-6 text-xs font-mono rounded-none">LOG EVENT</Button>
            </CardHeader>
            <CardContent className="p-0 flex-1 overflow-y-auto">
              {activitiesLoading ? (
                <div className="p-4 text-center font-mono text-xs text-primary animate-pulse">RETRIEVING LEDGER...</div>
              ) : activities?.length === 0 ? (
                <div className="p-8 text-center font-mono text-sm text-muted-foreground border border-dashed border-border/50 m-4">
                  NO AUDIT EVENTS DETECTED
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
                          <div className="flex justify-between items-start gap-2 flex-wrap sm:flex-nowrap">
                            <div className="flex items-center gap-2 flex-wrap min-w-0">
                              <span className="text-xs font-mono px-1.5 py-0.5 bg-muted text-muted-foreground uppercase border border-border/50 shrink-0">
                                {activity.type}
                              </span>
                              <h4 className="font-medium text-sm truncate">{activity.subject}</h4>
                            </div>
                            <span className="text-xs font-mono text-muted-foreground shrink-0">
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
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
