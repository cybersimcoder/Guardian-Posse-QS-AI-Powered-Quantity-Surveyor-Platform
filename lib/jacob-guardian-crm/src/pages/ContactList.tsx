import { useMemo, useState } from "react";
import { useListCrmContacts, useCreateCrmContact, type CrmContactInput, type ListCrmContactsParams } from "@workspace/api-client-react";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { OmegaScore } from "@/components/ui/OmegaScore";
import { CmmcBadge } from "@/components/ui/CmmcBadge";
import { StageBadge } from "@/components/ui/StageBadge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Link, useSearchParams } from "wouter";
import { Search, Loader2, UserPlus, CalendarPlus, Trash2, ArrowRightLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { logMeetingHref } from "@/lib/journey";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import ContactImportDialog from "@/components/ContactImportDialog";
import CrmTagInput from "@/components/tags/CrmTagInput";
import ContactAssigneeSelect from "@/components/ContactAssigneeSelect";
import { PriorityBadge, priorityOf, PRIORITIES } from "@/components/LeadStrategy";
import { DeleteContactDialog, type DeletableContact } from "@/components/DeleteContactDialog";
import { crmFetch } from "@/lib/crm-api";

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
    assignedTo: "",
  });
  const [tags, setTags] = useState<string[]>([]);
  const [err, setErr] = useState("");

  function set(k: string, v: string) { setForm(f => ({ ...f, [k]: v })); }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.firstName.trim() || !form.lastName.trim()) { setErr("First and last name required."); return; }
    setErr("");
    try {
      await mutateAsync({ data: { ...form, ...(tags.length ? { tags } : {}) } as CrmContactInput });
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
            <ContactAssigneeSelect id="new-assigned-to" value={form.assignedTo} onChange={value => set("assignedTo", value)} disabled={isPending} />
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

            <CrmTagInput id="f-tags" label="Tags" value={tags} onChange={setTags} disabled={isPending} />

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

function findDuplicateContactIds(
  contacts: Array<{ id: number; firstName: string; lastName: string; email?: string | null }> | undefined,
): Set<number> {
  const duplicates = new Set<number>();
  if (!contacts || contacts.length < 2) return duplicates;
  const byName = new Map<string, number[]>();
  const byEmail = new Map<string, number[]>();
  for (const c of contacts) {
    const nameKey = `${c.firstName.trim().toLowerCase()}|${c.lastName.trim().toLowerCase()}`;
    if (nameKey !== "|") {
      const list = byName.get(nameKey) ?? [];
      list.push(c.id);
      byName.set(nameKey, list);
    }
    const emailKey = (c.email ?? "").trim().toLowerCase();
    if (emailKey) {
      const list = byEmail.get(emailKey) ?? [];
      list.push(c.id);
      byEmail.set(emailKey, list);
    }
  }
  for (const ids of [...byName.values(), ...byEmail.values()]) {
    if (ids.length > 1) ids.forEach(id => duplicates.add(id));
  }
  return duplicates;
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function ContactList() {
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const search = params.get("search") ?? "";
  function filter(name: string, value: string) {
    setParams(previous => {
      const next = new URLSearchParams(previous);
      if (value) next.set(name, value); else next.delete(name);
      return next;
    }, { replace: true });
  }
  const filters: ListCrmContactsParams = {
    search: search || undefined, stage: params.get("stage") || undefined,
    cmmcPosture: (params.get("cmmcPosture") || undefined) as ListCrmContactsParams["cmmcPosture"],
    company: params.get("company") || undefined, tag: params.get("tag") || undefined,
  };
  const [showCreate, setShowCreate] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DeletableContact | null>(null);
  const [syncingConvention, setSyncingConvention] = useState(false);
  const [conventionSyncNotice, setConventionSyncNotice] = useState<string | null>(null);
  const [conventionSyncError, setConventionSyncError] = useState<string | null>(null);
  const priority = params.get("priority") ?? "";
  const { data: allContacts, isLoading, isError, refetch, isFetching } = useListCrmContacts(filters);
  const contacts = priority ? allContacts?.filter(c => priorityOf(c) === priority) : allContacts;
  const duplicateIds = useMemo(() => findDuplicateContactIds(contacts), [contacts]);

  const { data: conventionSummary, refetch: refetchConventionSummary } = useQuery({
    queryKey: ["/api/convention/unlinked-summary"],
    queryFn: async () => {
      const res = await crmFetch("/api/convention/unlinked-summary");
      if (!res.ok) return null;
      return await res.json() as { totalNamed: number; linkedCount: number; unlinkedCount: number };
    },
    retry: false,
    staleTime: 30000,
  });

  async function handleSyncConventionContacts() {
    setSyncingConvention(true);
    setConventionSyncNotice(null);
    setConventionSyncError(null);
    try {
      const res = await crmFetch("/api/convention/sync-all-contacts", { method: "POST" });
      const body = await res.json().catch(() => ({})) as {
        error?: string;
        summary?: { created: number; updated: number; unchanged: number; skipped: number; needs_review: number };
      };
      if (!res.ok) {
        setConventionSyncError(body.error ?? `Unable to move convention contacts (HTTP ${res.status}).`);
        return;
      }
      const s = body.summary;
      setConventionSyncNotice(
        s
          ? `Convention contacts moved: ${s.created} created, ${s.updated} updated, ${s.unchanged} already linked${s.needs_review ? `, ${s.needs_review} need review` : ""}.`
          : "Convention contacts synced into Contacts.",
      );
      await Promise.all([
        qc.invalidateQueries({
          predicate: q => Array.isArray(q.queryKey) && typeof q.queryKey[0] === "string" && q.queryKey[0].startsWith("/api/crm/"),
        }),
        refetchConventionSummary(),
      ]);
    } catch (e) {
      setConventionSyncError(e instanceof Error ? e.message : "Unable to move convention contacts.");
    } finally {
      setSyncingConvention(false);
    }
  }

  return (
    <div className="space-y-6 min-h-full flex flex-col">
      <CreateModal open={showCreate} onOpenChange={setShowCreate} />
      <ContactImportDialog open={showImport} onOpenChange={setShowImport} />
      <DeleteContactDialog
        contact={deleteTarget}
        open={Boolean(deleteTarget)}
        onOpenChange={open => { if (!open) setDeleteTarget(null); }}
      />
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 shrink-0 border border-border bg-card p-4 sm:p-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Contact Registry</h1>
          <p className="text-sm text-muted-foreground">Manage contacts and record conversations.</p>
        </div>
        <div className="grid grid-cols-2 gap-2 lg:flex">
          <Button className="h-11 px-2" onClick={() => setShowCreate(true)} data-testid="button-new-contact">
            <UserPlus aria-hidden="true" /> New Contact
          </Button>
          <Button asChild variant="secondary" className="h-11 px-2">
            <Link href={logMeetingHref()} data-testid="link-log-meeting">
              <CalendarPlus aria-hidden="true" /> Log Meeting
            </Link>
          </Button>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
          <Button variant="outline" className="font-mono h-11 sm:h-9" onClick={() => setShowImport(true)} data-testid="button-open-import">
            IMPORT EXCEL / CSV
          </Button>
          <Link href="/strategy-import-review" className="inline-flex items-center justify-center border border-border px-3 font-mono text-sm h-11 sm:h-9 hover:border-primary hover:text-primary" data-testid="link-strategy-review">
            STRATEGY IMPORT REVIEW
          </Link>
          <Link href="/follow-ups" className="inline-flex items-center justify-center border border-border px-3 font-mono text-sm h-11 sm:h-9 hover:border-primary hover:text-primary" data-testid="link-follow-ups">
            FOLLOW-UPS
          </Link>
      </div>

      {((conventionSummary?.unlinkedCount ?? 0) > 0 || conventionSyncNotice || conventionSyncError) && (
        <div className="border border-primary/40 bg-card/80 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3" data-testid="banner-convention-sync">
          <div className="space-y-1 text-sm">
            {(conventionSummary?.unlinkedCount ?? 0) > 0 && (
              <p className="font-medium text-foreground">
                {conventionSummary!.unlinkedCount} convention tracker contact{conventionSummary!.unlinkedCount === 1 ? "" : "s"} ready to move into Contacts.
              </p>
            )}
            {conventionSyncNotice && (
              <p className="text-xs font-mono text-emerald-400" role="status">{conventionSyncNotice}</p>
            )}
            {conventionSyncError && (
              <p className="text-xs font-mono text-red-400" role="alert">{conventionSyncError}</p>
            )}
          </div>
          {(conventionSummary?.unlinkedCount ?? 0) > 0 && (
            <Button
              type="button"
              variant="outline"
              onClick={() => void handleSyncConventionContacts()}
              disabled={syncingConvention}
              data-testid="button-sync-convention-contacts"
              className="font-mono rounded-none gap-2 shrink-0"
            >
              {syncingConvention ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <ArrowRightLeft className="w-3.5 h-3.5" aria-hidden="true" />}
              {syncingConvention ? "Moving…" : "Move to Contacts"}
            </Button>
          )}
        </div>
      )}

      <div className="relative flex-shrink-0">
        <label htmlFor="f-search" className="sr-only">Search</label>
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
        <Input 
          id="f-search"
          placeholder="Search name, email, phone, company, title or tags"
          className="pl-10 font-mono bg-card/50 border-border/50 rounded-none focus-visible:ring-primary h-11 sm:h-9"
          value={search}
          onChange={(e) => filter("search", e.target.value)}
        />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div>
          <label htmlFor="filter-stage" className="text-xs font-mono">Stage filter</label>
          <select id="filter-stage" className="w-full border border-border bg-background p-2 text-sm" value={filters.stage ?? ""} onChange={e => filter("stage", e.target.value)}>
            <option value="">All stages</option>
            {STAGES.map(stage => <option key={stage} value={stage}>{stage.replaceAll("_", " ")}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="filter-cmmc" className="text-xs font-mono">CMMC filter</label>
          <select id="filter-cmmc" className="w-full border border-border bg-background p-2 text-sm" value={filters.cmmcPosture ?? ""} onChange={e => filter("cmmcPosture", e.target.value)}>
            <option value="">All postures</option>
            {CMMC.map(posture => <option key={posture} value={posture}>{posture.toUpperCase()}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="filter-priority" className="text-xs font-mono">Strategy priority</label>
          <select id="filter-priority" data-testid="select-filter-priority" className="w-full border border-border bg-background p-2 text-sm" value={priority} onChange={e => filter("priority", e.target.value)}>
            <option value="">All priorities</option>
            {PRIORITIES.map(p => <option key={p} value={p}>{p === "unrated" ? "Unrated" : `Tier ${p}`}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="filter-company" className="text-xs font-mono">Company filter</label>
          <Input id="filter-company" placeholder="Any company" value={filters.company ?? ""} onChange={e => filter("company", e.target.value)} />
        </div>
        <div>
          <label htmlFor="filter-tag" className="text-xs font-mono">Tag filter</label>
          <Input id="filter-tag" placeholder="Any tag" value={filters.tag ?? ""} onChange={e => filter("tag", e.target.value)} />
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 text-sm">
        <span role="status">{isError ? "Contact search unavailable." : isFetching ? "Searching contacts…" : `${contacts?.length ?? 0} contacts found`}</span>
        <Button variant="outline" onClick={() => setParams(new URLSearchParams(), { replace: true })} disabled={!priority && !Object.values(filters).some(Boolean)}>Clear filters</Button>
      </div>
      {isError && <div role="alert" className="text-sm text-red-400">
        Unable to load contacts. Your filters have been retained.{" "}
        <Button variant="outline" onClick={() => void refetch()}>Retry search</Button>
      </div>}

      <div className="flex-1 overflow-auto border border-border/50 bg-card/30">
        <Table>
          <TableHeader className="bg-sidebar sticky top-0 z-10">
            <TableRow className="border-border/50 hover:bg-transparent">
              <TableHead className="font-mono text-xs text-muted-foreground uppercase">Identity</TableHead>
              <TableHead className="font-mono text-xs text-muted-foreground uppercase">Organization</TableHead>
              <TableHead className="font-mono text-xs text-muted-foreground uppercase">Priority</TableHead>
              <TableHead className="font-mono text-xs text-muted-foreground uppercase">Status</TableHead>
              <TableHead className="font-mono text-xs text-muted-foreground uppercase">Compliance</TableHead>
              <TableHead className="font-mono text-xs text-muted-foreground uppercase text-right">Ω Score</TableHead>
              <TableHead className="font-mono text-xs text-muted-foreground uppercase text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isError ? (
              <TableRow><TableCell colSpan={7}>Contact results could not be loaded.</TableCell></TableRow>
            ) : isLoading ? (
              <TableRow>
                <TableCell colSpan={7} className="h-24 text-center font-mono text-primary animate-pulse">
                  SCANNING REGISTRY...
                </TableCell>
              </TableRow>
            ) : contacts?.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="h-24 text-center font-mono text-muted-foreground border-dashed">
                  NO ENTITIES FOUND
                </TableCell>
              </TableRow>
            ) : (
              contacts?.map((contact) => (
                <TableRow key={contact.id} className="border-border/50 hover:bg-sidebar-accent/30 group">
                  <TableCell>
                    <Link href={`/contacts/${contact.id}`} className="block">
                      <div className="font-medium group-hover:text-primary transition-colors flex items-center gap-2 flex-wrap">
                        <span>{contact.firstName} {contact.lastName}</span>
                        {duplicateIds.has(contact.id) && (
                          <span
                            className="text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 border border-amber-500/40 bg-amber-950/40 text-amber-300"
                            data-testid={`badge-duplicate-${contact.id}`}
                          >
                            Duplicate
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground font-mono">{contact.email}</div>
                    </Link>
                  </TableCell>
                  <TableCell>
                    <div className="text-sm">{contact.company || "-"}</div>
                    <div className="text-xs text-muted-foreground">{contact.title}</div>
                  </TableCell>
                  <TableCell>
                    <PriorityBadge priority={priorityOf(contact)} testId={`text-priority-${contact.id}`} />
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
                  <TableCell className="text-right">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground hover:text-red-400 hover:bg-red-950/30 rounded-none"
                      aria-label={`Delete ${contact.firstName} ${contact.lastName}`}
                      data-testid={`button-delete-contact-${contact.id}`}
                      onClick={() => setDeleteTarget({
                        id: contact.id,
                        firstName: contact.firstName,
                        lastName: contact.lastName,
                        email: contact.email,
                        company: contact.company,
                      })}
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </Button>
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
