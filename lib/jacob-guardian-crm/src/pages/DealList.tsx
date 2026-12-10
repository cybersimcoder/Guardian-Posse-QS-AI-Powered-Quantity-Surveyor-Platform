import { useState } from "react";
import { useCreateCrmDeal, useListCrmContacts, useListCrmDeals } from "@workspace/api-client-react";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { OmegaScore } from "@/components/ui/OmegaScore";
import { CmmcBadge } from "@/components/ui/CmmcBadge";
import { StageBadge } from "@/components/ui/StageBadge";
import { formatCurrency } from "@/lib/utils";
import { Link, useLocation } from "wouter";
import { Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function DealList() {
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    title: "",
    contactId: "",
    value: "",
    stage: "prospect",
    probability: "25",
    cmmcRequired: "none",
    description: "",
  });
  const [formError, setFormError] = useState("");
  const [, navigate] = useLocation();
  const { data: deals, isLoading, isError, refetch } = useListCrmDeals();
  const {
    data: contacts,
    isLoading: contactsLoading,
    isError: contactsError,
    refetch: refetchContacts,
  } = useListCrmContacts({});
  const createDeal = useCreateCrmDeal();

  const filteredDeals = deals?.filter(d => 
    d.title.toLowerCase().includes(search.toLowerCase()) || 
    (d.contactName && d.contactName.toLowerCase().includes(search.toLowerCase()))
  );

  async function submitDeal(event: React.FormEvent) {
    event.preventDefault();
    const contactId = Number(form.contactId);
    const value = Number(form.value);
    const probability = Number(form.probability);
    if (!form.title.trim() || !Number.isInteger(contactId)) {
      setFormError("Designation and principal are required.");
      return;
    }
    if (!Number.isFinite(value) || value < 0 || !Number.isFinite(probability) || probability < 0 || probability > 100) {
      setFormError("Value must be zero or greater and probability must be between 0 and 100.");
      return;
    }
    setFormError("");
    try {
      const created = await createDeal.mutateAsync({
        data: {
          title: form.title.trim(),
          contactId,
          value,
          stage: form.stage as "prospect" | "qualified" | "proposal" | "negotiation" | "closed_won" | "closed_lost",
          probability,
          cmmcRequired: form.cmmcRequired as "none" | "l1" | "l2" | "l3",
          description: form.description.trim() || undefined,
        },
      });
      await refetch();
      setCreateOpen(false);
      navigate(`/deals/${created.id}`);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Operation could not be created.");
    }
  }

  const fieldClass = "w-full bg-background border border-border/60 px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary rounded-none";

  return (
    <div className="space-y-6 h-full flex flex-col">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 flex-shrink-0">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Active Operations</h1>
          <p className="text-sm text-muted-foreground font-mono">PIPELINE INTEGRITY VERIFIED</p>
        </div>
        <Button type="button" onClick={() => setCreateOpen(true)} className="font-mono rounded-none w-full sm:w-auto h-11 sm:h-9">
          COMMENCE OPERATION
        </Button>
      </div>

      <div className="relative flex-shrink-0">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input 
          placeholder="SEARCH OPERATIONS..." 
          className="pl-10 font-mono bg-card/50 border-border/50 rounded-none focus-visible:ring-primary h-11 sm:h-9"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="flex-1 overflow-auto border border-border/50 bg-card/30">
        <Table>
          <TableHeader className="bg-sidebar sticky top-0 z-10">
            <TableRow className="border-border/50 hover:bg-transparent">
              <TableHead className="font-mono text-xs text-muted-foreground uppercase">Designation</TableHead>
              <TableHead className="font-mono text-xs text-muted-foreground uppercase">Principal</TableHead>
              <TableHead className="font-mono text-xs text-muted-foreground uppercase">Value</TableHead>
              <TableHead className="font-mono text-xs text-muted-foreground uppercase">Status</TableHead>
              <TableHead className="font-mono text-xs text-muted-foreground uppercase">Requirement</TableHead>
              <TableHead className="font-mono text-xs text-muted-foreground uppercase text-right">Ω Score</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center font-mono text-primary animate-pulse">
                  ACCESSING SECURE LEDGER...
                </TableCell>
              </TableRow>
            ) : isError ? (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center font-mono text-red-400 space-y-2">
                  <div>OPERATIONS LEDGER UNAVAILABLE</div>
                  <Button type="button" variant="outline" onClick={() => void refetch()} className="font-mono rounded-none">
                    RETRY
                  </Button>
                </TableCell>
              </TableRow>
            ) : filteredDeals?.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center font-mono text-muted-foreground border-dashed">
                  NO OPERATIONS DETECTED
                </TableCell>
              </TableRow>
            ) : (
              filteredDeals?.map((deal) => (
                <TableRow key={deal.id} className="border-border/50 hover:bg-sidebar-accent/30 group">
                  <TableCell>
                    <Link href={`/deals/${deal.id}`} className="block font-medium group-hover:text-primary transition-colors">
                      {deal.title}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <Link href={`/contacts/${deal.contactId}`} className="text-sm hover:underline">
                      {deal.contactName || "Unknown"}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <div className="font-mono text-sm">{formatCurrency(deal.value)}</div>
                    <div className="text-xs text-muted-foreground font-mono">PROB: {deal.probability}%</div>
                  </TableCell>
                  <TableCell>
                    <StageBadge stage={deal.stage} />
                  </TableCell>
                  <TableCell>
                    <CmmcBadge posture={deal.cmmcRequired} />
                  </TableCell>
                  <TableCell className="text-right">
                    <OmegaScore score={deal.omegaScore} className="justify-end" showBar={false} />
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-xl p-0 gap-0 border-border rounded-none">
          <DialogHeader className="px-5 py-4 border-b border-border text-left">
            <DialogTitle className="text-sm font-bold font-mono tracking-wider">COMMENCE OPERATION</DialogTitle>
            <DialogDescription className="text-[10px] font-mono text-muted-foreground">
              Create a real CRM opportunity and open its operating record.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitDeal} className="p-5 space-y-4">
            <div>
              <label htmlFor="deal-title" className="text-[10px] font-mono uppercase text-muted-foreground">Designation *</label>
              <input id="deal-title" className={fieldClass} value={form.title} onChange={e => setForm(v => ({ ...v, title: e.target.value }))} />
            </div>
            <div>
              <label htmlFor="deal-contact" className="text-[10px] font-mono uppercase text-muted-foreground">Principal *</label>
              <select id="deal-contact" className={fieldClass} value={form.contactId} onChange={e => setForm(v => ({ ...v, contactId: e.target.value }))}>
                <option value="">{contactsLoading ? "— loading contacts —" : "— select contact —"}</option>
                {contacts?.map(contact => <option key={contact.id} value={contact.id}>{contact.firstName} {contact.lastName} · {contact.company}</option>)}
              </select>
              {contactsError && (
                <div className="mt-1 flex items-center gap-2 text-[10px] text-red-400">
                  Principal list unavailable.
                  <button type="button" onClick={() => void refetchContacts()} className="underline">Retry</button>
                </div>
              )}
              {contacts?.length === 0 && <p className="mt-1 text-[10px] text-amber-400">Create a contact before commencing an operation.</p>}
            </div>
            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="deal-value" className="text-[10px] font-mono uppercase text-muted-foreground">Value</label>
                <input id="deal-value" type="number" min="0" step="0.01" className={fieldClass} value={form.value} onChange={e => setForm(v => ({ ...v, value: e.target.value }))} placeholder="0" />
              </div>
              <div>
                <label htmlFor="deal-probability" className="text-[10px] font-mono uppercase text-muted-foreground">Probability %</label>
                <input id="deal-probability" type="number" min="0" max="100" className={fieldClass} value={form.probability} onChange={e => setForm(v => ({ ...v, probability: e.target.value }))} />
              </div>
              <div>
                <label htmlFor="deal-cmmc" className="text-[10px] font-mono uppercase text-muted-foreground">Requirement</label>
                <select id="deal-cmmc" className={fieldClass} value={form.cmmcRequired} onChange={e => setForm(v => ({ ...v, cmmcRequired: e.target.value }))}>
                  <option value="none">None</option><option value="l1">CMMC L1</option><option value="l2">CMMC L2</option><option value="l3">CMMC L3</option>
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="deal-description" className="text-[10px] font-mono uppercase text-muted-foreground">Objective</label>
              <textarea id="deal-description" rows={3} className={`${fieldClass} resize-none`} value={form.description} onChange={e => setForm(v => ({ ...v, description: e.target.value }))} />
            </div>
            {formError && <p role="alert" className="text-xs font-mono text-red-400">{formError}</p>}
            <div className="flex gap-2">
              <Button type="submit" disabled={createDeal.isPending || contactsLoading || contactsError || !contacts?.length} className="font-mono rounded-none flex-1">
                {createDeal.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                {createDeal.isPending ? "COMMENCING…" : "CREATE OPERATION"}
              </Button>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)} className="font-mono rounded-none">CANCEL</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
