import { useState } from "react";
import { useListCrmContacts, useCreateCrmContact, type CrmContactInput } from "@workspace/api-client-react";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { OmegaScore } from "@/components/ui/OmegaScore";
import { CmmcBadge } from "@/components/ui/CmmcBadge";
import { StageBadge } from "@/components/ui/StageBadge";
import { Link } from "wouter";
import { Search, X, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useQueryClient } from "@tanstack/react-query";

// ── Create Contact Modal ──────────────────────────────────────────────────────

const STAGES = ["prospect","qualified","proposal","negotiation","closed_won","closed_lost"];
const CMMC   = ["none","l1","l2","l3"];

function field(label: string, children: React.ReactNode) {
  return (
    <div className="space-y-1">
      <label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">{label}</label>
      {children}
    </div>
  );
}

function CreateModal({ onClose }: { onClose: () => void }) {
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
      onClose();
    } catch {
      setErr("Failed to create contact. Please try again.");
    }
  }

  const inp = "w-full bg-background border border-border/60 px-2.5 py-1.5 text-sm font-mono focus:outline-none focus:border-primary rounded-none";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
      <div className="bg-card border border-border w-full max-w-lg shadow-2xl">
        <div className="flex items-center justify-between px-5 py-3 border-b border-border">
          <div>
            <div className="text-sm font-bold font-mono tracking-wider">INITIALIZE CONTACT</div>
            <div className="text-[10px] font-mono text-muted-foreground">CRTA receipt will be minted on save</div>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={submit} className="p-5 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            {field("First Name *", <input className={inp} value={form.firstName} onChange={e => set("firstName", e.target.value)} placeholder="Jane" />)}
            {field("Last Name *",  <input className={inp} value={form.lastName}  onChange={e => set("lastName",  e.target.value)} placeholder="Smith" />)}
          </div>
          <div className="grid grid-cols-2 gap-3">
            {field("Email",   <input className={inp} type="email" value={form.email}   onChange={e => set("email",   e.target.value)} placeholder="jane@example.com" />)}
            {field("Phone",   <input className={inp} type="tel"   value={form.phone}   onChange={e => set("phone",   e.target.value)} placeholder="+1 555 000 0000" />)}
          </div>
          <div className="grid grid-cols-2 gap-3">
            {field("Company", <input className={inp} value={form.company} onChange={e => set("company", e.target.value)} placeholder="Acme Corp" />)}
            {field("Title",   <input className={inp} value={form.title}   onChange={e => set("title",   e.target.value)} placeholder="CISO" />)}
          </div>
          <div className="grid grid-cols-2 gap-3">
            {field("Stage", (
              <select className={inp} value={form.stage} onChange={e => set("stage", e.target.value)}>
                {STAGES.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            ))}
            {field("CMMC Posture", (
              <select className={inp} value={form.cmmcPosture} onChange={e => set("cmmcPosture", e.target.value)}>
                {CMMC.map(c => <option key={c} value={c}>{c.toUpperCase()}</option>)}
              </select>
            ))}
          </div>
          {field("Notes", (
            <textarea className={inp + " resize-none h-16"} value={form.notes} onChange={e => set("notes", e.target.value)} placeholder="Meeting context, source, notes…" />
          ))}

          {err && <p className="text-xs text-red-400 font-mono">{err}</p>}

          <div className="flex gap-2 pt-1">
            <Button type="submit" disabled={isPending} className="font-mono rounded-none gap-2 flex-1">
              {isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {isPending ? "MINTING RECEIPT…" : "INITIALIZE"}
            </Button>
            <Button type="button" variant="outline" onClick={onClose} className="font-mono rounded-none">CANCEL</Button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function ContactList() {
  const [search, setSearch] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const { data: contacts, isLoading } = useListCrmContacts({ search });

  return (
    <div className="space-y-6 h-full flex flex-col">
      {showCreate && <CreateModal onClose={() => setShowCreate(false)} />}
      <div className="flex items-center justify-between flex-shrink-0">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Contact Registry</h1>
          <p className="text-sm text-muted-foreground font-mono">CRYPTOGRAPHICALLY VERIFIED ENTITIES</p>
        </div>
        <Button className="font-mono rounded-none" onClick={() => setShowCreate(true)}>
          INITIALIZE CONTACT
        </Button>
      </div>

      <div className="relative flex-shrink-0">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input 
          placeholder="SEARCH REGISTRY..." 
          className="pl-10 font-mono bg-card/50 border-border/50 rounded-none focus-visible:ring-primary"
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
