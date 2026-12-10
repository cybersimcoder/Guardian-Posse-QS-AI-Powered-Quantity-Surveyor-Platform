import { useState } from "react";
import { useRoute, useLocation } from "wouter";
import { useGetClients, useGetClientDetail, useCreateInvoice, type Invoice, type CrmClient } from "../hooks/use-clients";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { OmegaScore } from "@/components/ui/OmegaScore";
import { CmmcBadge } from "@/components/ui/CmmcBadge";
import { CrtaReceipt } from "@/components/ui/CrtaReceipt";
import { StageBadge } from "@/components/ui/StageBadge";
import { formatCurrency } from "@/lib/utils";
import {
  Search,
  Building2,
  Phone,
  Mail,
  Activity as ActivityIcon,
  Video,
  MessageSquare,
  Briefcase,
  Plus,
  Loader2,
  X,
  CreditCard,
  AlertTriangle
} from "lucide-react";
import { format } from "date-fns";
import ContactTagsEditor from "@/components/tags/ContactTagsEditor";

function InvoiceStatusBadge({ status }: { status: Invoice["status"] }) {
  if (status === "paid") {
    return <span className="px-1.5 py-0.5 text-[9px] font-mono border border-emerald-700/40 bg-emerald-900/20 text-emerald-400 uppercase">Paid</span>;
  }
  if (status === "overdue") {
    return <span className="px-1.5 py-0.5 text-[9px] font-mono border border-red-700/40 bg-red-900/20 text-red-400 uppercase">Overdue</span>;
  }
  if (status === "sent") {
    return <span className="px-1.5 py-0.5 text-[9px] font-mono border border-yellow-700/40 bg-yellow-900/20 text-yellow-400 uppercase">Sent</span>;
  }
  if (status === "void") {
    return <span className="px-1.5 py-0.5 text-[9px] font-mono border border-border/40 bg-muted/20 text-muted-foreground uppercase">Void</span>;
  }
  if (status === "partially_paid") {
    return <span className="px-1.5 py-0.5 text-[9px] font-mono border border-blue-700/40 bg-blue-900/20 text-blue-400 uppercase">Partial</span>;
  }
  return <span className="px-1.5 py-0.5 text-[9px] font-mono border border-primary/40 bg-primary/10 text-primary uppercase">Draft</span>;
}

function CreateInvoiceModal({ 
  contactId, 
  deals,
  onClose 
}: { 
  contactId: number; 
  deals: any[];
  onClose: () => void 
}) {
  const { mutateAsync, isPending } = useCreateInvoice();
  const [form, setForm] = useState({
    dealId: "",
    invoiceNumber: "",
    description: "",
    amount: "",
    dueAt: "",
    notes: ""
  });
  const [err, setErr] = useState("");

  const set = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.description.trim() || !form.amount) {
      setErr("Description and amount required.");
      return;
    }
    const amountNum = parseFloat(form.amount);
    if (isNaN(amountNum) || amountNum <= 0) {
      setErr("Valid amount required.");
      return;
    }
    setErr("");
    
    try {
      await mutateAsync({
        contactId,
        dealId: form.dealId ? parseInt(form.dealId, 10) : undefined,
        invoiceNumber: form.invoiceNumber || undefined,
        description: form.description,
        amount: amountNum,
        dueAt: form.dueAt ? new Date(form.dueAt).toISOString() : undefined,
        notes: form.notes
      });
      onClose();
    } catch {
      setErr("Failed to create invoice.");
    }
  }

  const inp = "w-full bg-background border border-border/60 px-2.5 py-1.5 text-sm font-mono focus:outline-none focus:border-primary rounded-none placeholder:text-muted-foreground/30";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
      <div className="bg-card border border-border w-full max-w-md shadow-2xl">
        <div className="flex items-center justify-between px-5 py-3 border-b border-border">
          <div>
            <div className="text-sm font-bold font-mono tracking-wider">ISSUE INVOICE</div>
            <div className="text-[10px] font-mono text-muted-foreground">CRTA cryptographic receipt generated on issuance</div>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={submit} className="p-5 space-y-4">
          <div className="space-y-1">
            <label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Linked Operation (Optional)</label>
            <select className={inp} value={form.dealId} onChange={e => set("dealId", e.target.value)}>
              <option value="">No linked deal</option>
              {deals.map(d => (
                <option key={d.id} value={d.id}>{d.title}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Invoice # (Auto if blank)</label>
              <input className={inp} value={form.invoiceNumber} onChange={e => set("invoiceNumber", e.target.value)} placeholder="INV-2023-001" />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Due Date</label>
              <input type="date" className={inp} value={form.dueAt} onChange={e => set("dueAt", e.target.value)} />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2 space-y-1">
              <label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Description *</label>
              <input className={inp} value={form.description} onChange={e => set("description", e.target.value)} placeholder="Retainer Fee Q3" />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Amount ($) *</label>
              <input type="number" step="0.01" className={inp} value={form.amount} onChange={e => set("amount", e.target.value)} placeholder="15000.00" />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Notes (Internal)</label>
            <textarea className={inp + " resize-none h-16"} value={form.notes} onChange={e => set("notes", e.target.value)} placeholder="Wire transfer expected..." />
          </div>

          {err && <p className="text-xs text-red-400 font-mono">{err}</p>}

          <div className="flex gap-2 pt-2 border-t border-border/50">
            <Button type="submit" disabled={isPending} className="font-mono rounded-none gap-2 flex-1">
              {isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {isPending ? "ISSUING…" : "ISSUE INVOICE"}
            </Button>
            <Button type="button" variant="outline" onClick={onClose} className="font-mono rounded-none">CANCEL</Button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ClientDetailsPane({ id }: { id: number }) {
  const { data, isLoading } = useGetClientDetail(id);
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);

  if (isLoading || !data) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center border-l border-border bg-sidebar/10">
        <Loader2 className="w-6 h-6 text-primary animate-spin mb-2" />
        <div className="text-xs font-mono text-muted-foreground tracking-widest uppercase">Retrieving portfolio data...</div>
      </div>
    );
  }

  const { contact, deals, activities, meetings, communications, invoices, summary } = data;

  return (
    <div className="flex-1 flex flex-col border-l border-border bg-background min-w-0 overflow-hidden">
      {showInvoiceModal && (
        <CreateInvoiceModal 
          contactId={id} 
          deals={deals} 
          onClose={() => setShowInvoiceModal(false)} 
        />
      )}
      
      {/* Header Profile */}
      <div className="p-6 border-b border-border flex-shrink-0 bg-sidebar/20 flex flex-col md:flex-row items-start justify-between gap-6">
        <div className="flex gap-5 items-start min-w-0">
          <div className="w-16 h-16 bg-sidebar-accent border border-border flex items-center justify-center text-xl font-mono text-muted-foreground uppercase tracking-widest shrink-0 shadow-sm">
            {contact.firstName[0]}{contact.lastName[0]}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-3 mb-1">
              <h1 className="text-2xl font-bold tracking-tight truncate">{contact.firstName} {contact.lastName}</h1>
              <CmmcBadge posture={contact.cmmcPosture} />
            </div>
            <p className="text-sm text-muted-foreground flex items-center gap-2 truncate">
              <Building2 className="w-3.5 h-3.5" />
              {contact.title} {contact.company ? `at ${contact.company}` : ''}
            </p>
            <div className="flex items-center gap-4 mt-2">
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Mail className="w-3.5 h-3.5" />
                <span className="truncate">{contact.email || 'NO_EMAIL'}</span>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Phone className="w-3.5 h-3.5" />
                <span>{contact.phone || 'NO_PHONE'}</span>
              </div>
            </div>
          </div>
        </div>
        
        <div className="flex flex-col items-end gap-2 shrink-0">
          <div className="flex items-center gap-2">
             <span className="text-[10px] font-mono text-muted-foreground uppercase bg-muted/50 px-2 py-0.5 border border-border/50">
               {contact.stage.replace('_', ' ')}
             </span>
             <OmegaScore score={contact.omegaScore} showBar={false} className="text-xs" />
          </div>
          <CrtaReceipt hash={contact.crtaReceiptHash} />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        <Card className="bg-card/30 border-border/50 rounded-none" data-testid="card-client-tags">
          <CardContent className="p-4">
            <ContactTagsEditor contactId={contact.id} label="Client contact tags" />
          </CardContent>
        </Card>

        {/* Financial Summary */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-card/40 border border-border p-4 flex flex-col justify-between">
             <div className="text-[10px] font-mono uppercase text-muted-foreground mb-1">Total Invoiced</div>
             <div className="text-xl font-mono">{formatCurrency(summary.invoicedValue)}</div>
          </div>
          <div className="bg-card/40 border border-border p-4 flex flex-col justify-between relative overflow-hidden">
             <div className="absolute top-0 right-0 w-1 h-full bg-yellow-500/20" />
             <div className="text-[10px] font-mono uppercase text-muted-foreground mb-1">Pending</div>
             <div className="text-xl font-mono text-yellow-400">{formatCurrency(summary.outstandingValue)}</div>
          </div>
          <div className="bg-card/40 border border-border p-4 flex flex-col justify-between relative overflow-hidden">
             <div className="absolute top-0 right-0 w-1 h-full bg-emerald-500/20" />
             <div className="text-[10px] font-mono uppercase text-muted-foreground mb-1">Paid</div>
             <div className="text-xl font-mono text-emerald-400">{formatCurrency(summary.paidValue)}</div>
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {/* Invoices List */}
          <Card className="bg-card/30 border-border/50 rounded-none flex flex-col">
            <CardHeader className="py-3 px-4 flex flex-row items-center justify-between border-b border-border/50 shrink-0">
              <CardTitle className="text-xs font-mono text-muted-foreground uppercase tracking-wider flex items-center gap-2">
                <CreditCard className="w-3 h-3" /> Billing Records
              </CardTitle>
              <Button variant="outline" size="sm" className="h-6 text-[10px] font-mono rounded-none" onClick={() => setShowInvoiceModal(true)}>
                <Plus className="w-3 h-3 mr-1" /> ISSUE
              </Button>
            </CardHeader>
            <CardContent className="p-0 flex-1 overflow-y-auto max-h-[300px]">
              {invoices.length === 0 ? (
                <div className="p-6 text-center font-mono text-xs text-muted-foreground border-dashed">NO BILLING RECORDS</div>
              ) : (
                <div className="divide-y divide-border/50">
                  {invoices.map(inv => (
                    <div key={inv.id} className="p-3 hover:bg-sidebar-accent/20 transition-colors">
                      <div className="flex justify-between items-start mb-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs text-primary">{inv.invoiceNumber}</span>
                          <InvoiceStatusBadge status={inv.status} />
                        </div>
                        <span className="font-mono text-sm">{formatCurrency(inv.amount)}</span>
                      </div>
                      <div className="text-xs text-muted-foreground truncate">{inv.description}</div>
                      <div className="flex justify-between items-center mt-2">
                        <span className="text-[10px] font-mono text-muted-foreground/70">
                          {inv.dueAt ? `DUE: ${format(new Date(inv.dueAt), "MMM d, yyyy")}` : `ISSUED: ${format(new Date(inv.issuedAt), "MMM d, yyyy")}`}
                        </span>
                        <CrtaReceipt hash={inv.crtaReceiptHash} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Deals List */}
          <Card className="bg-card/30 border-border/50 rounded-none flex flex-col">
            <CardHeader className="py-3 px-4 flex flex-row items-center justify-between border-b border-border/50 shrink-0">
              <CardTitle className="text-xs font-mono text-muted-foreground uppercase tracking-wider flex items-center gap-2">
                <Briefcase className="w-3 h-3" /> Operations
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0 flex-1 overflow-y-auto max-h-[300px]">
              {deals.length === 0 ? (
                <div className="p-6 text-center font-mono text-xs text-muted-foreground border-dashed">NO LINKED OPERATIONS</div>
              ) : (
                <div className="divide-y divide-border/50">
                  {deals.map(deal => (
                    <div key={deal.id} className="p-3 hover:bg-sidebar-accent/20 transition-colors">
                      <div className="flex justify-between items-start mb-1">
                        <span className="text-sm font-medium">{deal.title}</span>
                        <span className="font-mono text-sm">{formatCurrency(deal.value)}</span>
                      </div>
                      <div className="flex items-center justify-between mt-2">
                        <StageBadge stage={deal.stage} />
                        <span className="text-[10px] font-mono text-muted-foreground">
                          {format(new Date(deal.createdAt), "MMM d, yyyy")}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Activity & Comm Log */}
        <Card className="bg-card/30 border-border/50 rounded-none flex flex-col">
          <CardHeader className="py-3 px-4 flex flex-row items-center justify-between border-b border-border/50 shrink-0">
            <CardTitle className="text-xs font-mono text-muted-foreground uppercase tracking-wider flex items-center gap-2">
              <ActivityIcon className="w-3 h-3" /> Client Interactions
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0 flex-1">
            {activities.length === 0 && communications.length === 0 && meetings.length === 0 ? (
              <div className="p-6 text-center font-mono text-xs text-muted-foreground border-dashed">NO LOGGED INTERACTIONS</div>
            ) : (
              <div className="divide-y divide-border/50 max-h-[400px] overflow-y-auto">
                {/* Aggregate and sort all interactions */}
                {[
                  ...activities.map(a => ({ ...a, _kind: 'activity', date: a.createdAt })),
                  ...communications.map(c => ({ ...c, _kind: 'communication', date: c.createdAt })),
                  ...meetings.map(m => ({ ...m, _kind: 'meeting', date: m.heldAt || m.createdAt }))
                ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
                 .map((item, i) => (
                  <div key={`${item._kind}-${item.id}-${i}`} className="p-4 flex gap-4 hover:bg-sidebar-accent/10 transition-colors group">
                    <div className="w-8 h-8 rounded-none bg-sidebar border border-border flex items-center justify-center shrink-0 mt-0.5">
                      {item._kind === 'activity' ? <ActivityIcon className="w-3.5 h-3.5 text-primary" /> :
                       item._kind === 'communication' ? <MessageSquare className="w-3.5 h-3.5 text-blue-400" /> :
                       <Video className="w-3.5 h-3.5 text-emerald-400" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex justify-between items-start">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[9px] font-mono px-1.5 py-0.5 bg-muted text-muted-foreground uppercase border border-border/50">
                            {item._kind === 'activity' ? item.type : item._kind === 'communication' ? item.channel : item.status}
                          </span>
                          <span className="text-sm font-medium">{item.subject || item.title || 'Untitled'}</span>
                        </div>
                        <span className="text-[10px] font-mono text-muted-foreground shrink-0 pl-2">
                          {format(new Date(item.date), "MMM d, yyyy HH:mm")}
                        </span>
                      </div>
                      
                      {(item.body || item.summary || item.notes) && (
                        <p className="text-xs text-muted-foreground mt-2 line-clamp-2 leading-relaxed">
                          {item.body || item.summary || item.notes}
                        </p>
                      )}
                      
                      {item.crtaReceiptHash && (
                        <div className="mt-3 opacity-50 group-hover:opacity-100 transition-opacity">
                          <CrtaReceipt hash={item.crtaReceiptHash} />
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function ClientList() {
  const [search, setSearch] = useState("");
  const [, params] = useRoute("/clients/:id");
  const [, setLocation] = useLocation();
  const selectedId = params?.id ? parseInt(params.id, 10) : null;
  
  const { data, isLoading } = useGetClients();

  // Group clients by company
  const groupedClients = (data?.clients || [])
    .filter(c => 
      !search || 
      `${c.firstName} ${c.lastName}`.toLowerCase().includes(search.toLowerCase()) ||
      (c.company && c.company.toLowerCase().includes(search.toLowerCase()))
    )
    .reduce((acc, client) => {
      const company = client.company || "Independent Contractors";
      if (!acc[company]) acc[company] = [];
      acc[company].push(client);
      return acc;
    }, {} as Record<string, CrmClient[]>);

  const companies = Object.keys(groupedClients).sort();

  return (
    <div className="h-full flex flex-col bg-background/50 -m-8">
      {/* Top Header */}
      <div className="h-16 border-b border-border flex items-center justify-between px-8 bg-background shrink-0">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Client Portfolio</h1>
          <div className="text-[10px] font-mono text-muted-foreground uppercase flex items-center gap-3">
            <span>CLOSED-WON ENTITIES</span>
            {data?.summary && (
              <>
                <span className="text-border">|</span>
                <span className="text-primary">{data.summary.clientCount} ACTIVE</span>
                <span className="text-border">|</span>
                <span className="text-emerald-400">{formatCurrency(data.summary.invoicedValue)} INVOICED</span>
                {data.summary.overdueInvoices > 0 && (
                  <>
                    <span className="text-border">|</span>
                    <span className="text-red-400 flex items-center gap-1"><AlertTriangle className="w-3 h-3" /> {data.summary.overdueInvoices} OVERDUE</span>
                  </>
                )}
              </>
            )}
          </div>
        </div>
        
        <div className="relative w-64">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input 
            placeholder="FILTER PORTFOLIO..." 
            className="pl-9 h-8 text-xs font-mono bg-card/50 border-border/50 rounded-none focus-visible:ring-primary"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <div className="flex-1 flex overflow-hidden">
        {/* Left pane: Client groups */}
        <div className="w-80 flex flex-col border-r border-border shrink-0 bg-sidebar/5 overflow-y-auto">
          {isLoading ? (
             <div className="p-8 text-center text-xs font-mono text-primary animate-pulse">SYNCING PORTFOLIO...</div>
          ) : companies.length === 0 ? (
             <div className="p-8 text-center text-xs font-mono text-muted-foreground">NO PORTFOLIO MATCHES</div>
          ) : (
             <div className="pb-8">
               {companies.map(company => (
                 <div key={company}>
                   <div className="px-4 py-2 bg-sidebar border-y border-border/50 text-[10px] font-mono font-bold tracking-widest text-sidebar-foreground sticky top-0 z-10 flex items-center gap-2 uppercase">
                     <Building2 className="w-3 h-3 text-primary" /> {company}
                     <span className="ml-auto text-muted-foreground/50">{groupedClients[company].length}</span>
                   </div>
                   <div className="divide-y divide-border/30">
                     {groupedClients[company].map(client => (
                       <button
                         key={client.id}
                         onClick={() => setLocation(`/clients/${client.id}`)}
                         className={`w-full text-left p-4 hover:bg-sidebar-accent/20 transition-colors flex flex-col gap-1.5
                           ${selectedId === client.id ? 'bg-sidebar-accent/30 border-l-2 border-l-primary' : 'border-l-2 border-l-transparent'}
                         `}
                       >
                         <div className="flex justify-between items-start w-full">
                           <span className={`text-sm font-medium ${selectedId === client.id ? 'text-primary' : ''}`}>
                             {client.firstName} {client.lastName}
                           </span>
                           <CmmcBadge posture={client.cmmcPosture} />
                         </div>
                         <div className="text-xs text-muted-foreground truncate w-full">{client.title || 'Contact'}</div>
                         <div className="flex justify-between items-center w-full mt-1">
                           <OmegaScore score={client.omegaScore} showBar={false} className="text-[10px]" />
                           <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" title="Active Client" />
                         </div>
                       </button>
                     ))}
                   </div>
                 </div>
               ))}
             </div>
          )}
        </div>

        {/* Right pane: Client Detail */}
        {selectedId ? (
          <ClientDetailsPane id={selectedId} />
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center bg-background border-l border-border/50 text-muted-foreground/50">
             <Building2 className="w-12 h-12 mb-4 opacity-20" />
             <div className="text-sm font-mono tracking-widest uppercase">SELECT AN ENTITY TO VIEW BREAKDOWN</div>
          </div>
        )}
      </div>
    </div>
  );
}
