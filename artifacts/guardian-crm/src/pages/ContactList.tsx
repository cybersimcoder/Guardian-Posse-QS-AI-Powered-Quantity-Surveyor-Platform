import { useRef, useState } from "react";
import { useListCrmContacts, useCreateCrmContact, type CrmContactInput } from "@workspace/api-client-react";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { OmegaScore } from "@/components/ui/OmegaScore";
import { CmmcBadge } from "@/components/ui/CmmcBadge";
import { StageBadge } from "@/components/ui/StageBadge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Link } from "wouter";
import { Search, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useQueryClient } from "@tanstack/react-query";
import ContactImportDialog from "@/components/ContactImportDialog";

// ── Create Contact Modal ──────────────────────────────────────────────────────

const STAGES = ["prospect","qualified","proposal","negotiation","closed_won","closed_lost"];
const CMMC   = ["none","l1","l2","l3"];

function field(id: string, label: string, children: React.ReactNode) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">{label}</label>
      {children}
    </div>
  );
}

function CreateModal({ open, onOpenChange }: { open: boolean, onOpenChange: (open: boolean) => void }) {
  const qc = useQueryClient();
  const { mutateAsync, isPending } = useCreateCrmContact();
  const [form, setForm] = useState({
    firstName: "", lastName: "", email: "", phone: "",
    company: "", title: "", stage: "prospect",
    cmmcPosture: "none", notes: "",
  });
  const [err, setErr] = useState("");

  function set(k: string, v: string) { setForm(f => ({ ...f, [k]: v })); }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.firstName.trim() || !form.lastName.trim()) { setErr("First and last name required."); return; }
    setErr("");
    try {
      await mutateAsync({ data: form as CrmContactInput });
      await qc.invalidateQueries();
      onOpenChange(false);
    } catch {
      setErr("Failed to create contact. Please try again.");
    }
  }

  const inp = "w-full bg-background border border-border/60 px-2.5 py-1.5 text-sm font-mono focus:outline-none focus:border-primary rounded-none";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg p-0 gap-0 border-border rounded-none max-h-[100dvh] flex flex-col">
        <DialogHeader className="px-5 py-3 border-b border-border flex-shrink-0 text-left">
          <DialogTitle className="text-sm font-bold font-mono tracking-wider">INITIALIZE CONTACT</DialogTitle>
          <DialogDescription className="text-[10px] font-mono text-muted-foreground">
            CRTA receipt will be minted on save
          </DialogDescription>
        </DialogHeader>

        <div className="overflow-y-auto flex-1">
          <form onSubmit={submit} className="p-4 sm:p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {field("f-fname", "First Name *", <input id="f-fname" className={inp} value={form.firstName} onChange={e => set("firstName", e.target.value)} placeholder="Jane" />)}
              {field("f-lname", "Last Name *",  <input id="f-lname" className={inp} value={form.lastName}  onChange={e => set("lastName",  e.target.value)} placeholder="Smith" />)}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {field("f-email", "Email",   <input id="f-email" className={inp} type="email" value={form.email}   onChange={e => set("email",   e.target.value)} placeholder="jane@example.com" />)}
              {field("f-phone", "Phone Number", <input id="f-phone" name="phone" autoComplete="tel" className={inp} type="tel" value={form.phone} onChange={e => set("phone", e.target.value)} placeholder="+1 865 555 0100 ext. 12" />)}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {field("f-company", "Company", <input id="f-company" className={inp} value={form.company} onChange={e => set("company", e.target.value)} placeholder="Acme Corp" />)}
              {field("f-title", "Title",   <input id="f-title" className={inp} value={form.title}   onChange={e => set("title",   e.target.value)} placeholder="CISO" />)}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {field("f-stage", "Stage", (
                <select id="f-stage" className={inp} value={form.stage} onChange={e => set("stage", e.target.value)}>
                  {STAGES.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              ))}
              {field("f-cmmc", "CMMC Posture", (
                <select id="f-cmmc" className={inp} value={form.cmmcPosture} onChange={e => set("cmmcPosture", e.target.value)}>
                  {CMMC.map(c => <option key={c} value={c}>{c.toUpperCase()}</option>)}
                </select>
              ))}
            </div>
            {field("f-notes", "Notes", (
              <textarea id="f-notes" className={inp + " resize-none h-20 sm:h-16"} value={form.notes} onChange={e => set("notes", e.target.value)} placeholder="Meeting context, source, notes…" />
            ))}

            {err && <p className="text-xs text-red-400 font-mono">{err}</p>}

            <div className="flex gap-2 pt-2 pb-2">
              <Button type="submit" disabled={isPending} className="font-mono rounded-none gap-2 flex-1 h-11 sm:h-9">
                {isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {isPending ? "MINTING RECEIPT…" : "INITIALIZE"}
              </Button>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="font-mono rounded-none h-11 sm:h-9">CANCEL</Button>
            </div>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function ContactList() {
  const [search, setSearch] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const importTriggerRef = useRef<HTMLButtonElement>(null);
  const { data: contacts, isLoading } = useListCrmContacts({ search });

  return (
    <div className="space-y-6 h-full flex flex-col">
      <CreateModal open={showCreate} onOpenChange={setShowCreate} />
      <ContactImportDialog open={showImport} onOpenChange={setShowImport} returnFocusRef={importTriggerRef} />
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 flex-shrink-0">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Contact Registry</h1>
          <p className="text-sm text-muted-foreground font-mono">CRYPTOGRAPHICALLY VERIFIED ENTITIES</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
          <Button ref={importTriggerRef} variant="outline" className="font-mono rounded-none w-full sm:w-auto h-11 sm:h-9" onClick={() => setShowImport(true)} data-testid="button-open-import">
            IMPORT CSV
          </Button>
          <Button className="font-mono rounded-none w-full sm:w-auto h-11 sm:h-9" onClick={() => setShowCreate(true)}>
            INITIALIZE CONTACT
          </Button>
        </div>
      </div>

      <div className="relative flex-shrink-0">
        <label htmlFor="f-search" className="sr-only">Search</label>
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
        <Input 
          id="f-search"
          placeholder="SEARCH REGISTRY..." 
          className="pl-10 font-mono bg-card/50 border-border/50 rounded-none focus-visible:ring-primary h-11 sm:h-9"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="flex-1 overflow-auto border border-border/50 bg-card/30">
        <Table>
          <TableHeader className="bg-sidebar sticky top-0 z-10">
            <TableRow className="border-border/50 hover:bg-transparent">
              <TableHead className="font-mono text-xs text-muted-foreground uppercase">Identity</TableHead>
              <TableHead className="font-mono text-xs text-muted-foreground uppercase">Organization</TableHead>
              <TableHead className="font-mono text-xs text-muted-foreground uppercase">Status</TableHead>
              <TableHead className="font-mono text-xs text-muted-foreground uppercase">Compliance</TableHead>
              <TableHead className="font-mono text-xs text-muted-foreground uppercase text-right">Ω Score</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={5} className="h-24 text-center font-mono text-primary animate-pulse">
                  SCANNING REGISTRY...
                </TableCell>
              </TableRow>
            ) : contacts?.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="h-24 text-center font-mono text-muted-foreground border-dashed">
                  NO ENTITIES FOUND
                </TableCell>
              </TableRow>
            ) : (
              contacts?.map((contact) => (
                <TableRow key={contact.id} className="border-border/50 hover:bg-sidebar-accent/30 group">
                  <TableCell>
                    <Link href={`/contacts/${contact.id}`} className="block">
                      <div className="font-medium group-hover:text-primary transition-colors">
                        {contact.firstName} {contact.lastName}
                      </div>
                      <div className="text-xs text-muted-foreground font-mono">{contact.email}</div>
                    </Link>
                  </TableCell>
                  <TableCell>
                    <div className="text-sm">{contact.company || "-"}</div>
                    <div className="text-xs text-muted-foreground">{contact.title}</div>
                  </TableCell>
                  <TableCell>
                    <StageBadge stage={contact.stage} />
                  </TableCell>
                  <TableCell>
                    <CmmcBadge posture={contact.cmmcPosture} />
                  </TableCell>
                  <TableCell className="text-right">
                    <OmegaScore score={contact.omegaScore} className="justify-end" showBar={false} />
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
