import { useRoute, Link } from "wouter";
import { 
  useGetCrmContact, 
  useListCrmDeals, 
  useListCrmActivities,
  useUpdateCrmContact
} from "@workspace/api-client-react";
import { formatCurrency } from "@/lib/utils";
import { OmegaScore } from "@/components/ui/OmegaScore";
import { CmmcBadge } from "@/components/ui/CmmcBadge";
import { StageBadge } from "@/components/ui/StageBadge";
import { CrtaReceipt } from "@/components/ui/CrtaReceipt";
import { GovRndCoSig } from "@/components/ui/GovRndCoSig";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Building2, Mail, Phone, MapPin, Tag, Activity as ActivityIcon } from "lucide-react";

export default function ContactDetail() {
  const [, params] = useRoute("/contacts/:id");
  const contactId = params?.id ? parseInt(params.id, 10) : 0;

  const { data: contact, isLoading: contactLoading } = useGetCrmContact(contactId, { 
    query: { queryKey: [], enabled: !!contactId } 
  });
  
  const { data: deals, isLoading: dealsLoading } = useListCrmDeals(
    { contactId }, 
    { query: { queryKey: [], enabled: !!contactId } }
  );
  
  const { data: activities, isLoading: activitiesLoading } = useListCrmActivities(
    { contactId }, 
    { query: { queryKey: [], enabled: !!contactId } }
  );

  const updateContact = useUpdateCrmContact();

  if (contactLoading || !contact) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-primary font-mono animate-pulse">DECRYPTING IDENTITY RECORD...</div>
      </div>
    );
  }

  const handleStageChange = (newStage: any) => {
    updateContact.mutate({ id: contactId, data: { stage: newStage } });
  };

  return (
    <div className="space-y-6 h-full flex flex-col">
      {/* Header Profile */}
      <div className="flex flex-col md:flex-row gap-6 items-start justify-between flex-shrink-0">
        <div className="flex gap-6 items-start">
          <div className="w-20 h-20 bg-sidebar-accent border border-border flex items-center justify-center text-2xl font-mono text-muted-foreground uppercase tracking-widest">
            {contact.firstName[0]}{contact.lastName[0]}
          </div>
          <div>
            <div className="flex items-center gap-3 mb-1">
              <h1 className="text-3xl font-bold tracking-tight">{contact.firstName} {contact.lastName}</h1>
              <CmmcBadge posture={contact.cmmcPosture} />
            </div>
            <p className="text-lg text-muted-foreground flex items-center gap-2">
              <Building2 className="w-4 h-4" />
              {contact.title} {contact.company ? `at ${contact.company}` : ''}
            </p>
            <div className="flex items-center gap-4 mt-3">
              <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Mail className="w-4 h-4" />
                <a href={`mailto:${contact.email}`} className="hover:text-primary transition-colors">{contact.email || 'NO_EMAIL'}</a>
              </div>
              <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Phone className="w-4 h-4" />
                <a href={`tel:${contact.phone}`} className="hover:text-primary transition-colors">{contact.phone || 'NO_PHONE'}</a>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col items-end gap-3 min-w-[250px]">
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

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 flex-1 overflow-hidden">
        {/* Left Column: Details & Deals */}
        <div className="lg:col-span-1 flex flex-col gap-6 overflow-y-auto pr-2">
          {contact.tags.length > 0 && (
            <Card className="bg-card/30 border-border/50 rounded-none">
              <CardHeader className="py-3 px-4">
                <CardTitle className="text-xs font-mono text-muted-foreground uppercase tracking-wider flex items-center gap-2">
                  <Tag className="w-3 h-3" /> Classification Tags
                </CardTitle>
              </CardHeader>
              <CardContent className="px-4 pb-4">
                <div className="flex flex-wrap gap-2">
                  {contact.tags.map(tag => (
                    <span key={tag} className="px-2 py-0.5 border border-border bg-muted/50 text-xs font-mono text-muted-foreground uppercase">
                      {tag}
                    </span>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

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

          <Card className="bg-card/30 border-border/50 rounded-none flex-1 flex flex-col">
            <CardHeader className="py-3 px-4 flex flex-row items-center justify-between border-b border-border/50">
              <CardTitle className="text-xs font-mono text-muted-foreground uppercase tracking-wider">
                Active Operations
              </CardTitle>
              <Button variant="outline" size="sm" className="h-6 text-xs font-mono rounded-none">ADD</Button>
            </CardHeader>
            <CardContent className="p-0 flex-1 overflow-y-auto">
              {dealsLoading ? (
                <div className="p-4 text-center font-mono text-xs text-primary animate-pulse">SCANNING...</div>
              ) : deals?.length === 0 ? (
                <div className="p-4 text-center font-mono text-xs text-muted-foreground border-b border-border/50 border-dashed m-4">NO LINKED OPERATIONS</div>
              ) : (
                <div className="divide-y divide-border/50">
                  {deals?.map(deal => (
                    <Link key={deal.id} href={`/deals/${deal.id}`} className="block p-4 hover:bg-sidebar-accent/30 transition-colors group">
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
