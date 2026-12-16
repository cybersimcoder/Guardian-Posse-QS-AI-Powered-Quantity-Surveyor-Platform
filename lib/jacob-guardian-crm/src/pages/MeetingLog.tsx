import { useState, useEffect } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import {
  Video, Calendar, FileText, AlertCircle,
  Loader2, Plus, ChevronRight, Search, Check, Zap,
} from "lucide-react";
import { useGpAuthState } from "@/lib/gp-auth";
import { crmFetch } from "@/lib/crm-api";
import CalendlySchedule from "@/components/CalendlySchedule";
import ContactJourney, { authScope, useJourneyContext, useContactDeals } from "@/components/ContactJourney";
import { relationshipError } from "@/lib/journey";
import { getListCrmActivitiesQueryKey } from "@workspace/api-client-react";
import { toast } from "@/hooks/use-toast";

// ── Types ─────────────────────────────────────────────────────────────────────

interface Meeting {
  id: number;
  contactId?: number | null;
  dealId?: number | null;
  workOrderId?: number | null;
  title: string;
  meetingType: string;
  heldAt: string;
  durationMinutes?: number | null;
  attendees?: string | null;
  location?: string | null;
  notes?: string | null;
  transcriptText?: string | null;
  transcriptFileKey?: string | null;
  transcriptFilename?: string | null;
  outcome?: string | null;
  followUpRequired?: boolean | null;
  contactName?: string | null;
  contactCompany?: string | null;
  dealTitle?: string | null;
}

interface Contact { id: number; firstName: string; lastName: string; company?: string | null; }

// ── Helpers ───────────────────────────────────────────────────────────────────

function getApiBase() {
  const base = import.meta.env.BASE_URL ?? "/";
  const parts = base.replace(/\/$/, "").split("/");
  parts.pop();
  return parts.join("/") || "";
}

const TYPE_META: Record<string, { label: string; color: string }> = {
  discovery:   { label: "Discovery",    color: "text-blue-400 border-blue-700/40 bg-blue-900/10" },
  demo:        { label: "Demo",         color: "text-purple-400 border-purple-700/40 bg-purple-900/10" },
  followup:    { label: "Follow-up",    color: "text-yellow-400 border-yellow-700/40 bg-yellow-900/10" },
  kickoff:     { label: "Kickoff",      color: "text-emerald-400 border-emerald-700/40 bg-emerald-900/10" },
  review:      { label: "Review",       color: "text-orange-400 border-orange-700/40 bg-orange-900/10" },
  checkin:     { label: "Check-in",     color: "text-teal-400 border-teal-700/40 bg-teal-900/10" },
  debrief:     { label: "Debrief",      color: "text-rose-400 border-rose-700/40 bg-rose-900/10" },
  closeout:    { label: "Close-out",    color: "text-muted-foreground border-border/40 bg-card/20" },
  onboarding:  { label: "Onboarding",   color: "text-sky-400 border-sky-700/40 bg-sky-900/10" },
  meeting:     { label: "Meeting",      color: "text-primary border-primary/40 bg-primary/5" },
};

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}
function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

// ── Create Modal ──────────────────────────────────────────────────────────────

function CreateModal({ open, onOpenChange, contacts, contactsError, retryContacts, onCreated, presetContactId, presetDealId }: {
  presetContactId?: number | null;
  presetDealId?: number | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contacts: Contact[];
  contactsError?: string | null;
  retryContacts: () => void;
  onCreated: (id: number) => void;
}) {
  const now = new Date();
  const localISO = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
    .toISOString().slice(0, 16);

  const [form, setForm] = useState({
    title: "", meetingType: "meeting", heldAt: localISO,
    durationMinutes: "", contactId: presetContactId ? String(presetContactId) : "", location: "", attendees: "", notes: "",
  });
  const dealId = presetDealId && form.contactId === String(presetContactId) ? presetDealId : null;
  const pairDeals = useContactDeals(dealId ? presetContactId ?? null : null);
  const pairErr = dealId ? relationshipError(presetContactId ?? null, dealId, pairDeals.data) : null;
  const pairPending = Boolean(dealId && !pairDeals.isSuccess && !pairDeals.isError);
  const pairUnavailable = Boolean(dealId && pairDeals.isError);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  function set(k: string, v: string) { setForm(f => ({ ...f, [k]: v })); }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (loading || pairPending || pairUnavailable || pairErr) return;
    if (!form.title.trim() || !form.heldAt) { setErr("Title and date/time required."); return; }
    setErr(""); setLoading(true);
    try {
      const base = getApiBase();
      const res = await crmFetch(`${base}/api/crm/meetings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: form.title.trim(),
          meetingType: form.meetingType,
          heldAt: new Date(form.heldAt).toISOString(),
          durationMinutes: form.durationMinutes ? parseInt(form.durationMinutes) : null,
          contactId: form.contactId ? parseInt(form.contactId) : null,
          dealId,
          location: form.location || null,
          attendees: form.attendees || null,
          notes: form.notes || null,
        }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({})) as { error?: string };
        setErr(`Meeting not saved. ${j.error ?? `Request failed (HTTP ${res.status}).`} Your entries are still here.`);
        return;
      }
      const created = await res.json();
      if (!Number.isSafeInteger(created?.id) || created.id <= 0) throw new Error("Invalid meeting response.");
      onCreated(created.id);
    } catch { setErr("Could not confirm the save. Check Saved Meetings before retrying. Your entries are still here."); }
    finally { setLoading(false); }
  }

  const inp = "w-full bg-background border border-border/60 px-2.5 py-1.5 text-sm font-mono focus:outline-none focus:border-primary rounded-none";
  const lbl = "block text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-1";

  return (
    <Dialog open={open} onOpenChange={next => { if (!loading) onOpenChange(next); }}>
      <DialogContent className="max-w-lg p-0 gap-0 border-border rounded-none max-h-[100dvh] flex flex-col">
        <DialogHeader className="pl-5 pr-16 py-3 border-b border-border bg-card shrink-0 text-left">
          <DialogTitle className="font-bold text-sm font-mono uppercase tracking-wider">Log Meeting</DialogTitle>
          <DialogDescription className="text-[10px] font-mono text-muted-foreground">
            Record a meeting that took place. This does not create a calendar booking.
          </DialogDescription>
        </DialogHeader>
        <div className="overflow-y-auto flex-1">
          <form onSubmit={submit} className="p-4 sm:p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="col-span-1 sm:col-span-2">
                <label htmlFor="f-title" className={lbl}>Meeting Title *</label>
                <input id="f-title" className={inp} value={form.title} onChange={e => set("title", e.target.value)} placeholder="Q3 Kickoff with Acme Corp" required />
              </div>
              <div>
                <label htmlFor="f-heldAt" className={lbl}>Date & Time *</label>
                <input id="f-heldAt" type="datetime-local" className={inp} value={form.heldAt} onChange={e => set("heldAt", e.target.value)} required />
              </div>
              <div>
                <label htmlFor="f-duration" className={lbl}>Duration (minutes)</label>
                <input id="f-duration" type="number" className={inp} value={form.durationMinutes} onChange={e => set("durationMinutes", e.target.value)} placeholder="60" min="1" />
              </div>
              <div>
                <label htmlFor="f-meetingType" className={lbl}>Meeting Type</label>
                <select id="f-meetingType" className={inp} value={form.meetingType} onChange={e => set("meetingType", e.target.value)}>
                  {Object.entries(TYPE_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="f-contactId" className={lbl}>Contact</label>
                <select id="f-contactId" className={inp} value={form.contactId} onChange={e => set("contactId", e.target.value)}>
                  <option value="">— No contact —</option>
                  {form.contactId && !contacts.some(c => String(c.id) === form.contactId) && (
                    <option value={form.contactId}>Contact #{form.contactId}</option>
                  )}
                  {contacts.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.firstName} {c.lastName}{c.company ? ` · ${c.company}` : ""}
                    </option>
                  ))}
                </select>
                {contactsError && (
                  <p role="alert" className="mt-1 text-xs text-yellow-400">
                    Could not load the contact list. <button type="button" className="underline" onClick={retryContacts}>Retry contacts</button>
                  </p>
                )}
              </div>
              <div className="col-span-1 sm:col-span-2" data-testid="field-meeting-deal">
                <span className={lbl}>Opportunity</span>
                {dealId ? (
                  <div className="px-2.5 py-1.5 border border-border/60 text-xs font-mono flex flex-wrap items-center gap-2">
                    <span data-testid="text-meeting-deal">{pairDeals.data?.find(d => d.id === dealId)?.title ?? `Opportunity #${dealId}`} (from page context)</span>
                    {pairErr && <span className="text-red-400" role="alert">{pairErr}</span>}
                    {pairPending && <span role="status">Checking opportunity…</span>}
                    {pairUnavailable && <span className="text-red-400" role="alert">Could not verify the opportunity.{" "}
                      <button type="button" className="underline" onClick={() => void pairDeals.refetch()}>Retry</button></span>}
                  </div>
                ) : (
                  <div className="text-[11px] text-muted-foreground font-mono">{presetDealId ? "Opportunity context dropped because the contact was changed." : "None. Select an opportunity in the journey panel to attach one."}</div>
                )}
              </div>
              <div>
                <label htmlFor="f-location" className={lbl}>Location / Platform</label>
                <input id="f-location" className={inp} value={form.location} onChange={e => set("location", e.target.value)} placeholder="Zoom / Teams / In-person" />
              </div>
              <div>
                <label htmlFor="f-attendees" className={lbl}>Attendees</label>
                <input id="f-attendees" className={inp} value={form.attendees} onChange={e => set("attendees", e.target.value)} placeholder="Names, roles…" />
              </div>
              <div className="col-span-1 sm:col-span-2">
                <label htmlFor="f-notes" className={lbl}>Notes</label>
                <textarea id="f-notes" className={inp + " resize-none h-20 sm:h-auto"} rows={3} value={form.notes} onChange={e => set("notes", e.target.value)} placeholder="Agenda, discussion points…" />
              </div>
            </div>
            {err && <p className="text-sm text-red-400" role="alert">{err}</p>}
            <div className="flex gap-2 pt-2 pb-2">
              <button type="submit" disabled={loading || pairPending || pairUnavailable || !!pairErr} className="flex-1 justify-center px-4 py-2 bg-primary text-primary-foreground text-xs font-mono font-bold hover:bg-primary/90 transition-colors disabled:opacity-50 flex items-center gap-2 h-11 sm:h-9">
                {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" /> : <Plus className="w-3.5 h-3.5 shrink-0" />}
                {loading ? "SAVING…" : "LOG MEETING"}
              </button>
              <button type="button" disabled={loading} onClick={() => onOpenChange(false)} className="px-4 py-2 border border-border/60 text-xs font-mono text-muted-foreground hover:border-border transition-colors h-11 sm:h-9">CANCEL</button>
            </div>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function MeetingLog() {
  const [, navigate] = useLocation();
  const searchParams = new URLSearchParams(useSearch());
  const logRequested = searchParams.get("log") === "1";
  const auth = useGpAuthState();
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [dataScope, setDataScope] = useState<string | null>(null);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [contactsScope, setContactsScope] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [contactsError, setContactsError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState("all");
  const [filterFollowUp, setFilterFollowUp] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [view, setView] = useState<"logs" | "calendly">("logs");
  const journey = useJourneyContext();
  const queryClient = useQueryClient();
  const scope = authScope(auth);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    const sameSubject = dataScope === scope;

    if ((auth.status === "loading" || auth.status === "error") && sameSubject) {
      setLoading(false);
      return () => { current = false; controller.abort(); };
    }

    if (!sameSubject) {
      setMeetings([]);
      setDataScope(null);
      setContacts([]);
      setShowCreate(false);
      setContactsError(null);
    }
    setLoadError(null);
    setContactsError(null);
    setLoading(auth.status === "loading" || auth.status === "ready");

    if (auth.status !== "ready") {
      if (auth.status === "error") setLoadError(auth.error ?? "Could not establish an authenticated CRM session.");
      if (auth.status === "signed-out") setLoadError("Sign in to view meetings.");
      if (auth.status !== "loading") setLoading(false);
      return () => { current = false; controller.abort(); };
    }

    const base = getApiBase();
    const options = { signal: controller.signal };
    async function loadData() {
      const [mResult, cResult] = await Promise.allSettled([
        crmFetch(`${base}/api/crm/meetings${journey.contactId ? `?contactId=${journey.contactId}${journey.dealId ? `&dealId=${journey.dealId}` : ""}` : ""}`, options),
        crmFetch(`${base}/api/crm/contacts`, options),
      ]);
      if (!current) return;

      if (mResult.status === "rejected") {
        if ((mResult.reason as Error)?.name !== "AbortError") {
          setLoadError((mResult.reason as Error)?.message ?? "Failed to load meetings.");
        }
      } else if (!mResult.value.ok) {
        const body = await mResult.value.json().catch(() => ({})) as { error?: string };
        if (current) setLoadError(body.error ?? `Meetings request failed (HTTP ${mResult.value.status}).`);
      } else {
        try {
          const data: unknown = await mResult.value.json();
          if (!Array.isArray(data)) throw new Error("The meetings response was not a list.");
          if (current) {
            setMeetings(data as Meeting[]);
            setDataScope(scope);
          }
        } catch (error) {
          if (current) setLoadError(error instanceof Error ? error.message : "Failed to parse meetings response.");
        }
      }

      if (cResult.status === "rejected") {
        if ((cResult.reason as Error)?.name !== "AbortError") {
          setContactsError((cResult.reason as Error)?.message ?? "Could not load contacts.");
        }
      } else if (!cResult.value.ok) {
        const body = await cResult.value.json().catch(() => ({})) as { error?: string };
        if (current) setContactsError(body.error ?? `Could not load contacts (HTTP ${cResult.value.status}).`);
      } else {
        try {
          const data: unknown = await cResult.value.json();
          if (!Array.isArray(data)) throw new Error("The contacts response was not a list.");
          if (current) {
            setContacts(data as Contact[]);
            setContactsScope(scope);
          }
        } catch (error) {
          if (current) setContactsError(error instanceof Error ? error.message : "Could not parse contacts response.");
        }
      }

      if (current) setLoading(false);
    }
    void loadData();
    return () => { current = false; controller.abort(); };
  }, [auth.status, auth.subject, auth.error, scope, reloadKey, journey.contactId, journey.dealId]);

  function load() {
    setReloadKey(key => key + 1);
  }

  function closeCreate() {
    setShowCreate(false);
    if (logRequested) {
      searchParams.delete("log");
      const rest = searchParams.toString();
      navigate(rest ? `/meetings?${rest}` : "/meetings", { replace: true });
    }
  }

  const safe = dataScope === scope && auth.status !== "signed-out" && Array.isArray(meetings)
    ? meetings
    : [];
  const filtered = safe.filter(m => {
    if (journey.contactId && m.contactId !== journey.contactId) return false;
    if (journey.dealId && m.dealId !== journey.dealId) return false;
    if (filterType !== "all" && m.meetingType !== filterType) return false;
    if (filterFollowUp && !m.followUpRequired) return false;
    if (search) {
      const q = search.toLowerCase();
      if (!m.title.toLowerCase().includes(q) &&
          !(m.contactName ?? "").toLowerCase().includes(q) &&
          !(m.contactCompany ?? "").toLowerCase().includes(q)) return false;
    }
    return true;
  });

  const now = new Date();
  const thisMonth = safe.filter(m => {
    const d = new Date(m.heldAt);
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  }).length;
  const withTranscript = safe.filter(m => m.transcriptText || m.transcriptFileKey).length;
  const followUpCount  = safe.filter(m => m.followUpRequired).length;

  const inp = "bg-background border border-border/60 px-2.5 py-1.5 text-xs font-mono focus:outline-none focus:border-primary rounded-none";

  return (
    <div className="space-y-6 min-h-full flex flex-col">
      {(showCreate || logRequested) && auth.status === "ready" && <CreateModal
        open
        onOpenChange={closeCreate}
        key={`${scope}-${journey.contactId ?? 0}-${journey.dealId ?? 0}`}
        presetContactId={journey.contactId}
        presetDealId={journey.dealId}
        contacts={contactsScope === scope ? contacts : []}
        contactsError={contactsError}
        retryContacts={load}
        onCreated={id => {
          void queryClient.invalidateQueries({ queryKey: ["/api/crm/meetings"] });
          void queryClient.invalidateQueries({ queryKey: getListCrmActivitiesQueryKey() });
          setShowCreate(false);
          toast({ title: "Meeting saved", description: "Your record is available in Saved Meetings." });
          navigate(`/meetings/${id}`, { replace: logRequested });
        }}
      />}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 shrink-0 border border-border bg-card p-4 sm:p-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Meeting Log</h1>
          <p className="text-sm text-muted-foreground">Record held meetings and review follow-ups.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/contacts" data-testid="link-meetings-contacts" className="inline-flex h-11 items-center border border-border px-3 text-sm hover:bg-accent">Contacts</Link>
          <button disabled={auth.status !== "ready"}
            onClick={() => setShowCreate(true)}
            className="flex flex-1 sm:flex-none items-center justify-center gap-2 px-4 py-2 bg-primary text-primary-foreground text-xs font-mono font-bold hover:bg-primary/90 transition-colors h-11 disabled:opacity-50"
          >
            <Plus className="w-4 h-4 shrink-0" /> LOG MEETING
          </button>
        </div>
      </div>

      <ContactJourney here="/meetings" title="Meeting context" />

      <div className="flex border-b border-border/40 flex-shrink-0" role="tablist">
        {([["logs", "Saved Meetings"], ["calendly", "Calendar Bookings · Not Held Logs"]] as const).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={view === k} onClick={() => setView(k)} data-testid={`tab-meetings-${k}`}
            className={`min-h-11 px-3 py-2 text-sm -mb-px border-b-2 transition-colors ${view === k ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
            {l}
          </button>
        ))}
      </div>

      {view === "calendly" ? <div className="flex-1 overflow-y-auto pb-2"><CalendlySchedule /></div> : <>
      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-shrink-0">
        {[
          { label: "Total Meetings",   value: safe.length,   icon: Video,        color: "text-primary" },
          { label: "This Month",       value: thisMonth,     icon: Calendar,     color: "text-emerald-300" },
          { label: "With Transcript",  value: withTranscript,icon: FileText,     color: "text-emerald-400" },
          { label: "Follow-up Needed", value: followUpCount, icon: AlertCircle,  color: "text-yellow-400" },
        ].map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="border border-border/40 bg-card/20 px-4 py-3 flex items-center gap-3">
            <Icon className={`w-4 h-4 shrink-0 ${color}`} />
            <div>
              <div className={`text-xl font-bold font-mono ${color}`}>{value}</div>
              <div className="text-[10px] font-mono text-muted-foreground uppercase">{label}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2 items-center flex-shrink-0">
        <Search className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
        <input
          className={inp + " w-48"}
          placeholder="Search title / contact…"
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
        <select className={inp} value={filterType} onChange={e => setFilterType(e.target.value)}>
          <option value="all">All Types</option>
          {Object.entries(TYPE_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
        <button
          onClick={() => setFilterFollowUp(f => !f)}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 border text-xs font-mono transition-colors ${
            filterFollowUp ? "border-yellow-600 bg-yellow-900/20 text-yellow-400" : "border-border/60 text-muted-foreground"
          }`}
        >
          <AlertCircle className="w-3 h-3" /> FOLLOW-UP ONLY
        </button>
        <span className="text-[10px] font-mono text-muted-foreground ml-auto">
          {filtered.length} of {safe.length}
        </span>
      </div>

      {/* Table */}
      <div className="flex-1 overflow-y-auto pb-2">
        {loading || auth.status === "loading" ? (
          <div className="flex items-center justify-center h-32 gap-2 text-primary font-mono text-sm animate-pulse">
            <Loader2 className="w-4 h-4 animate-spin" /> LOADING MEETINGS…
          </div>
        ) : loadError ? (
          <div className="flex flex-col items-center justify-center h-32 gap-3 border border-red-700/30 bg-red-900/10" role="alert" data-testid="status-meetings-load-error">
            <AlertCircle className="w-6 h-6 text-red-400 opacity-70" />
            <p className="text-xs text-red-400 font-mono">{loadError}</p>
            <button
              onClick={load}
              className="text-primary text-xs font-mono border border-primary/40 px-3 py-1 hover:bg-primary/10 transition-colors"
            >
              RETRY
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-32 gap-2 text-muted-foreground font-mono text-sm border border-dashed border-border/30">
            <Video className="w-8 h-8 opacity-20" />
            NO MEETINGS FOUND
            <button disabled={auth.status !== "ready"} onClick={() => setShowCreate(true)} className="text-primary text-xs mt-1 hover:underline">
              + Log your first meeting
            </button>
          </div>
        ) : (
          <div className="border border-border/60 overflow-x-auto" data-testid="list-meetings">
            <table className="w-full text-xs font-mono">
              <thead>
                <tr className="border-b border-border/40 bg-card/30">
                  {["Date & Time", "Title", "Contact", "Type", "Duration", "Transcript", "Follow-up", ""].map(h => (
                    <th key={h} className="px-3 py-2 text-left text-[10px] uppercase tracking-wider text-muted-foreground/60 font-normal">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map(m => {
                  const tm = TYPE_META[m.meetingType] ?? TYPE_META.meeting;
                  const hasTranscript = !!(m.transcriptText || m.transcriptFileKey);
                  return (
                    <tr
                      key={m.id}
                      className="border-b border-border/20 hover:bg-card/30 cursor-pointer transition-colors"
                      data-testid={`row-meeting-${m.id}`}
                      onClick={() => navigate(`/meetings/${m.id}`)}
                    >
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <div className="text-foreground/90">{fmtDate(m.heldAt)}</div>
                        <div className="text-muted-foreground/50 text-[10px]">{fmtTime(m.heldAt)}</div>
                      </td>
                      <td className="px-3 py-2.5 max-w-[200px]">
                        <Link href={`/meetings/${m.id}`} onClick={e => e.stopPropagation()} className="block truncate text-foreground hover:text-primary hover:underline">{m.title}</Link>
                        {m.location && <div className="text-muted-foreground/50 text-[10px] truncate">{m.location}</div>}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="truncate text-foreground/90">{m.contactName ?? "—"}</div>
                        {m.contactCompany && <div className="text-muted-foreground/50 text-[10px] truncate">{m.contactCompany}</div>}
                      </td>
                      <td className="px-3 py-2.5">
                        <span className={`px-1.5 py-0.5 border text-[10px] ${tm.color}`}>{tm.label}</span>
                      </td>
                      <td className="px-3 py-2.5 text-muted-foreground">
                        {m.durationMinutes ? `${m.durationMinutes}m` : "—"}
                      </td>
                      <td className="px-3 py-2.5">
                        {hasTranscript ? (
                          <span className="flex items-center gap-1 text-emerald-400">
                            <Check className="w-3 h-3" />
                            {m.transcriptFileKey ? "File" : "Text"}
                          </span>
                        ) : <span className="text-muted-foreground/40">—</span>}
                      </td>
                      <td className="px-3 py-2.5">
                        {m.followUpRequired
                          ? <span className="text-yellow-400 flex items-center gap-1"><AlertCircle className="w-3 h-3" /> Yes</span>
                          : <span className="text-muted-foreground/40">—</span>}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2">
                          {m.contactId && (
                            <button
                              title="Prepare Intelligence Brief"
                              onClick={e => { e.stopPropagation(); navigate(`/brief?contactId=${m.contactId}${m.dealId ? `&dealId=${m.dealId}` : ""}`); }}
                              className="flex items-center gap-1 px-2 py-0.5 border border-primary/40 bg-primary/5 text-primary text-[10px] font-mono hover:bg-primary/15 transition-colors"
                            >
                              <Zap className="w-3 h-3" /> BRIEF
                            </button>
                          )}
                          <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/40" />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      </>}
    </div>
  );
}
