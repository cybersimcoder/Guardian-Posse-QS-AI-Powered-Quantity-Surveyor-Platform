import { useCallback, useEffect, useRef, useState } from "react";
import type { CalendlyMeeting, CalendlyMeetingPage } from "@workspace/api-client-react";
import {
  AlertCircle, CalendarClock, ChevronLeft, ChevronRight, ExternalLink,
  Loader2, RefreshCw, Users, WifiOff,
} from "lucide-react";
import { useGpAuthState } from "@/lib/gp-auth";
import { crmFetch } from "@/lib/crm-api";

type CalStatus = "active" | "canceled";
interface Filters { status: CalStatus; from: string | null; to: string | null }

const REFRESH_MS = 60_000;
const MAX_RANGE_DAYS = 366;
const DAY_MS = 86_400_000;

function getApiBase() {
  const base = import.meta.env.BASE_URL ?? "/";
  const parts = base.replace(/\/$/, "").split("/");
  parts.pop();
  return parts.join("/") || "";
}

const localTz = (() => {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "local time"; } catch { return "local time"; }
})();

function fmtDateTime(iso: string) {
  return new Date(iso).toLocaleString("en-US", {
    weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit",
  });
}
function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}
function toDateInput(iso: string) {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function isHttps(url: string | null | undefined): url is string {
  if (!url) return false;
  try { return new URL(url).protocol === "https:"; } catch { return false; }
}

function BookingCard({ m, now }: { m: CalendlyMeeting; now: number }) {
  const past = new Date(m.endTime).getTime() < now;
  const canceled = m.status === "canceled";
  return (
    <li className="border border-border/40 bg-card/20 px-4 py-3 space-y-2" data-testid={`card-calendly-${m.uri}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className={`text-sm font-mono ${canceled ? "line-through text-muted-foreground" : "text-foreground/90"}`} data-testid="text-calendly-title">{m.title}</div>
          <div className="text-[11px] font-mono text-muted-foreground">
            {fmtDateTime(m.startTime)} – {fmtTime(m.endTime)} <span className="opacity-60">({localTz})</span>
          </div>
          {m.location && <div className="text-[10px] font-mono text-muted-foreground/70 truncate">{m.location}</div>}
        </div>
        <div className="flex flex-wrap gap-1.5 text-[10px] font-mono">
          <span className={`px-1.5 py-0.5 border ${canceled ? "text-rose-400 border-rose-700/40 bg-rose-900/10" : "text-sky-400 border-sky-700/40 bg-sky-900/10"}`} data-testid="status-calendly-booking">
            {canceled ? "CANCELED BOOKING" : "ACTIVE BOOKING"}
          </span>
          {past && !canceled && (
            <span className="px-1.5 py-0.5 border border-border/50 text-muted-foreground" title="A booking time passing does not confirm anyone attended.">
              PAST · ATTENDANCE UNCONFIRMED
            </span>
          )}
        </div>
      </div>
      {canceled && m.cancellationReason && (
        <p className="text-[11px] font-mono text-rose-300/80">Reason: {m.cancellationReason}</p>
      )}
      <div className="text-[11px] font-mono">
        <div className="flex items-center gap-1.5 text-muted-foreground/70 text-[10px] uppercase tracking-wider mb-1">
          <Users className="w-3 h-3" /> Invitees ({m.invitees.length}{m.inviteesTruncated ? "+" : ""})
        </div>
        {m.invitees.length === 0 ? (
          <span className="text-muted-foreground/50">No invitees reported</span>
        ) : (
          <ul className="flex flex-wrap gap-1.5">
            {m.invitees.map((i, idx) => (
              <li key={`${i.email}-${idx}`} className="px-1.5 py-0.5 border border-border/40" data-testid="text-calendly-invitee">
                {i.name} <span className="text-muted-foreground/60">{i.email}</span>
                {i.status === "canceled" && <span className="text-rose-400"> · canceled</span>}
                {i.rescheduled && <span className="text-yellow-400"> · rescheduled</span>}
              </li>
            ))}
          </ul>
        )}
        {m.inviteesTruncated && (
          <p className="mt-1 text-[10px] text-yellow-400" data-testid="text-calendly-invitees-truncated">
            Showing the first 100 invitees only; more exist in Calendly.
          </p>
        )}
      </div>
      {isHttps(m.joinUrl) && !canceled && (
        <a href={m.joinUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[10px] font-mono text-primary hover:underline" data-testid="link-calendly-join">
          <ExternalLink className="w-3 h-3" /> JOIN LINK
        </a>
      )}
    </li>
  );
}

export default function CalendlySchedule() {
  const auth = useGpAuthState();
  const subjectKey = auth.status === "ready" ? (auth.subject ?? "platform") : null;

  const [filters, setFilters] = useState<Filters>({ status: "active", from: null, to: null });
  const [draftFrom, setDraftFrom] = useState("");
  const [draftTo, setDraftTo] = useState("");
  const [rangeError, setRangeError] = useState<string | null>(null);
  const [tokens, setTokens] = useState<(string | null)[]>([null]);
  const [page, setPage] = useState<CalendlyMeetingPage | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSuccess, setLastSuccess] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const reqId = useRef(0);
  const prevSubject = useRef<string | null>(subjectKey);
  // Effective bounds pinned from the first successful default-range response.
  const pinned = useRef<{ from: string; to: string } | null>(null);

  // Clear prior account data immediately when identity changes.
  if (prevSubject.current !== subjectKey) {
    prevSubject.current = subjectKey;
    reqId.current++;
    pinned.current = null;
    setPage(null); setError(null); setLastSuccess(null); setTokens([null]);
    setFilters({ status: "active", from: null, to: null }); setDraftFrom(""); setDraftTo("");
  }

  const pageToken = tokens[tokens.length - 1];

  useEffect(() => {
    if (!subjectKey) { setLoading(false); return; }
    const id = ++reqId.current;
    const controller = new AbortController();
    setLoading(true);
    const qs = new URLSearchParams({ status: filters.status });
    const from = filters.from ?? pinned.current?.from ?? null;
    const to = filters.to ?? pinned.current?.to ?? null;
    if (from) qs.set("from", from);
    if (to) qs.set("to", to);
    if (pageToken) qs.set("pageToken", pageToken);
    (async () => {
      try {
        const res = await crmFetch(`${getApiBase()}/api/crm/calendly/meetings?${qs}`, { signal: controller.signal });
        if (id !== reqId.current) return;
        if (!res.ok) {
          const body = await res.json().catch(() => ({})) as { error?: string };
          if (id !== reqId.current) return;
          throw new Error(body.error ?? `Calendly request failed (HTTP ${res.status}).`);
        }
        const data = await res.json() as CalendlyMeetingPage;
        if (id !== reqId.current) return;
        if (!data || !Array.isArray(data.meetings)) throw new Error("The Calendly response was malformed.");
        setPage(data); setError(null); setLastSuccess(data.fetchedAt);
        if (!filters.from && !filters.to && !pinned.current) {
          pinned.current = { from: data.from, to: data.to };
          setDraftFrom(toDateInput(data.from)); setDraftTo(toDateInput(data.to));
        }
      } catch (e) {
        if (id !== reqId.current || (e as Error)?.name === "AbortError") return;
        setError(e instanceof Error ? e.message : "Could not reach Calendly.");
      } finally {
        if (id === reqId.current) setLoading(false);
      }
    })();
    return () => controller.abort();
  }, [subjectKey, filters, pageToken, tick]);

  // 60-second refresh while the view is mounted and visible.
  useEffect(() => {
    if (!subjectKey) return;
    const t = setInterval(() => {
      if (typeof document === "undefined" || document.visibilityState !== "hidden") setTick(x => x + 1);
    }, REFRESH_MS);
    return () => clearInterval(t);
  }, [subjectKey]);

  const refresh = useCallback(() => setTick(x => x + 1), []);

  function setStatus(s: CalStatus) {
    if (s === filters.status) return;
    setTokens([null]);
    setFilters(f => ({ ...f, status: s }));
  }

  function applyRange(e: React.FormEvent) {
    e.preventDefault();
    if (!draftFrom || !draftTo) { setRangeError("Choose both a start and end date."); return; }
    const from = new Date(`${draftFrom}T00:00:00`);
    const to = new Date(`${draftTo}T23:59:59.999`);
    if (isNaN(from.getTime()) || isNaN(to.getTime())) { setRangeError("Invalid date."); return; }
    if (to <= from) { setRangeError("End date must be after start date."); return; }
    if (to.getTime() - from.getTime() > MAX_RANGE_DAYS * DAY_MS) { setRangeError(`Range cannot exceed ${MAX_RANGE_DAYS} days.`); return; }
    setRangeError(null);
    setTokens([null]);
    setFilters(f => ({ ...f, from: from.toISOString(), to: to.toISOString() }));
  }

  const now = Date.now();
  const inp = "bg-background border border-border/60 px-2.5 py-1.5 text-xs font-mono focus:outline-none focus:border-primary rounded-none";
  const btn = "flex items-center gap-1.5 px-2.5 py-1.5 border text-xs font-mono transition-colors disabled:opacity-40";

  return (
    <section className="space-y-4" data-testid="section-calendly-schedule">
      <div className="border border-sky-700/30 bg-sky-900/5 px-4 py-3 text-[11px] font-mono text-muted-foreground space-y-1" data-testid="text-calendly-disclaimer">
        <p className="text-sky-300 uppercase tracking-wider text-[10px]">Read-only Calendly source · not CRM records</p>
        <p>Bookings shown here are tracked from Calendly and are never synced into saved CRM logs. A booking, even one whose time has passed, is not proof a meeting was held or attended — log held meetings manually.</p>
        <p>No bookings or cancellations are made from this screen. Requires the online Calendly connector; if it is offline or failing, the saved CRM log remains fully usable.</p>
        {page && isHttps(page.schedulingUrl) && (
          <a href={page.schedulingUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline" data-testid="link-calendly-scheduling">
            <ExternalLink className="w-3 h-3" /> Manage your booking page in Calendly
          </a>
        )}
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <div className="flex border border-border/60" role="group" aria-label="Booking status">
          {(["active", "canceled"] as const).map(s => (
            <button key={s} type="button" onClick={() => setStatus(s)} aria-pressed={filters.status === s}
              data-testid={`button-calendly-status-${s}`}
              className={`px-3 py-1.5 text-xs font-mono uppercase ${filters.status === s ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>
              {s}
            </button>
          ))}
        </div>
        <form onSubmit={applyRange} className="flex flex-wrap items-end gap-2">
          <label className="text-[10px] font-mono uppercase text-muted-foreground">From
            <input type="date" className={inp + " block"} value={draftFrom} onChange={e => setDraftFrom(e.target.value)} data-testid="input-calendly-from" />
          </label>
          <label className="text-[10px] font-mono uppercase text-muted-foreground">To
            <input type="date" className={inp + " block"} value={draftTo} onChange={e => setDraftTo(e.target.value)} data-testid="input-calendly-to" />
          </label>
          <button type="submit" className={btn + " border-border/60 text-muted-foreground hover:border-primary"} data-testid="button-calendly-apply-range">APPLY RANGE</button>
        </form>
        <button type="button" onClick={refresh} disabled={!subjectKey || loading} className={btn + " border-primary/40 text-primary hover:bg-primary/10 ml-auto"} data-testid="button-calendly-refresh">
          <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} /> REFRESH
        </button>
      </div>
      {rangeError && <p className="text-xs font-mono text-red-400" role="alert" data-testid="text-calendly-range-error">{rangeError}</p>}

      <div className="flex flex-wrap justify-between gap-2 text-[10px] font-mono text-muted-foreground" data-testid="text-calendly-meta">
        <span>Times shown in {localTz}{page && page.timezone !== localTz ? ` (Calendly account: ${page.timezone})` : ""}</span>
        <span data-testid="text-calendly-last-success">
          {lastSuccess ? `Last successful refresh ${fmtDateTime(lastSuccess)}` : "Not yet loaded"} · auto-refresh every 60s
        </span>
      </div>
      {page && (
        <div className="text-[10px] font-mono text-muted-foreground/70" data-testid="text-calendly-range">
          {page.status.toUpperCase()} bookings · {fmtDateTime(page.from)} to {fmtDateTime(page.to)} · page {tokens.length}
        </div>
      )}

      {auth.status === "loading" ? (
        <div className="h-24 flex items-center justify-center gap-2 text-primary font-mono text-xs"><Loader2 className="w-4 h-4 animate-spin" /> ESTABLISHING SESSION…</div>
      ) : !subjectKey ? (
        <div className="h-24 flex items-center justify-center gap-2 border border-red-700/30 bg-red-900/10 text-red-400 font-mono text-xs" role="alert" data-testid="status-calendly-auth">
          <AlertCircle className="w-4 h-4" /> {auth.status === "error" ? (auth.error ?? "Could not establish an authenticated CRM session.") : "Sign in to view the Calendly schedule."}
        </div>
      ) : (
        <>
          {error && (
            <div className="flex flex-wrap items-center gap-3 border border-red-700/30 bg-red-900/10 px-4 py-3" role="alert" data-testid="status-calendly-error">
              <WifiOff className="w-4 h-4 text-red-400" />
              <div className="text-xs font-mono text-red-400 flex-1">
                {error}
                <div className="text-muted-foreground text-[10px]">{page ? "Showing the last successfully loaded page below; it may be stale." : "Calendly could not be reached. Manual meeting logs are unaffected."}</div>
              </div>
              <button type="button" onClick={refresh} className="text-primary text-xs font-mono border border-primary/40 px-3 py-1 hover:bg-primary/10" data-testid="button-calendly-retry">RETRY</button>
            </div>
          )}
          {loading && !page ? (
            <ul className="space-y-2" data-testid="status-calendly-loading" aria-busy="true">
              {[0, 1, 2].map(i => <li key={i} className="h-20 border border-border/30 bg-card/20 animate-pulse" />)}
            </ul>
          ) : page && page.meetings.length === 0 ? (
            <div className="h-28 flex flex-col items-center justify-center gap-2 border border-dashed border-border/30 text-muted-foreground font-mono text-xs" data-testid="status-calendly-empty">
              <CalendarClock className="w-6 h-6 opacity-30" />
              NO {filters.status.toUpperCase()} BOOKINGS IN THIS RANGE
            </div>
          ) : page ? (
            <ul className={`space-y-2 ${loading ? "opacity-60" : ""}`} data-testid="list-calendly-meetings">
              {page.meetings.map(m => <BookingCard key={m.uri} m={m} now={now} />)}
            </ul>
          ) : null}
          {page && (
            <div className="flex items-center justify-between">
              <button type="button" disabled={tokens.length <= 1 || loading} onClick={() => setTokens(t => t.slice(0, -1))} className={btn + " border-border/60 text-muted-foreground"} data-testid="button-calendly-prev">
                <ChevronLeft className="w-3 h-3" /> PREVIOUS
              </button>
              <button type="button" disabled={!page.nextPageToken || loading} onClick={() => { const n = page.nextPageToken; if (n) setTokens(t => [...t, n]); }} className={btn + " border-border/60 text-muted-foreground"} data-testid="button-calendly-next">
                NEXT <ChevronRight className="w-3 h-3" />
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
