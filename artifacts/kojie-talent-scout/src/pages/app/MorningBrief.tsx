import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Download, RefreshCw, Sunrise } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { AppLayout } from "@/components/layout/AppLayout";
import { API_BASE, recruitingHeaders } from "@/lib/recruitingApi";
import { getDailyActionBrief } from "@/lib/api";
import { getBriefSchedule, saveBriefSchedule } from "@/lib/dailyBriefSchedule";
import { useSession } from "@/lib/auth";
import { ownerKey } from "@/lib/recruiting-forward-plan";
import { ScoutPriorityBoard } from "@/components/ScoutPriorityBoard";
import { RecruitingKpiPanel } from "@/components/RecruitingKpiPanel";
import { bg, border, btnPrimary, btnSecondary, card, gold, inpStyle, muted, selStyle, teal, text } from "@/lib/jobsShared";

type PipelineRow = {
  id: number;
  contactId: number;
  stage: string;
  ownerEmail?: string | null;
  lastActivityAt?: string | null;
  contactName?: string | null;
  contactCompany?: string | null;
  contactTitle?: string | null;
  contactEmail?: string | null;
  linkedinUrl?: string | null;
  sequenceName?: string | null;
  roleTitle?: string | null;
  lastMsgStatus?: string | null;
  lastMsgSentAt?: string | null;
  bemScore?: number | null;
  topTags?: string[];
};

type Contact = {
  id: number;
  phone?: string | null;
  location?: string | null;
  source?: string | null;
  emailConfidence?: number | null;
  emailStatus?: string | null;
  createdAt?: string | null;
  enrichmentRaw?: Record<string, unknown> | null;
};

type BriefRow = PipelineRow & {
  contact?: Contact;
  clearance: string;
  nextAction: string;
  dueAt: Date;
  priority: "due" | "soon" | "monitor";
};

type SchedulerRun = {
  runId: string;
  trigger: string;
  businessDate: string;
  timeZone: string;
  status: "running" | "completed" | "partial" | "failed";
  jobs: number;
  boardsOk: number;
  boardsTotal: number;
  rowErrors: number;
  boardResults: Array<{ source: string; boardToken: string; status: "ok" | "failed"; jobs: number; rowErrors: number; error?: string }>;
  startedAt: string;
  completedAt?: string | null;
};

const DAY = 86_400_000;

function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function deriveAction(row: PipelineRow): { action: string; dueAt: Date } {
  const activity = new Date(row.lastActivityAt || row.lastMsgSentAt || Date.now());
  const base = Number.isFinite(activity.getTime()) ? activity : new Date();
  if (row.stage === "new") return { action: "Research fit; send first touch or request warm intro", dueAt: base };
  if (row.stage === "contacted") return { action: "Send one short follow-up; park after the third touch", dueAt: new Date(base.getTime() + 4 * DAY) };
  if (row.stage === "replied") return { action: "Screen or send the approved job one-pager", dueAt: base };
  if (row.stage === "qualified") return { action: "Schedule hiring-manager screen", dueAt: new Date(base.getTime() + DAY) };
  if (row.stage === "interview") return { action: "Record disposition and next interview step", dueAt: new Date(base.getTime() + DAY) };
  if (row.stage === "offer") return { action: "Confirm offer status and candidate questions", dueAt: new Date(base.getTime() + DAY) };
  if (row.stage === "rejected") return { action: "Record reason; park or mark do-not-contact", dueAt: new Date(base.getTime() + 30 * DAY) };
  return { action: "No action required", dueAt: new Date(base.getTime() + 30 * DAY) };
}

function deriveClearance(row: PipelineRow, contact?: Contact): string {
  const raw = JSON.stringify(contact?.enrichmentRaw ?? {}).toLowerCase();
  const tags = (row.topTags ?? []).join(" ").toLowerCase();
  const haystack = `${raw} ${tags}`;
  if (/\bq clearance\b|\bdoe q\b/.test(haystack)) return "Q (public/profile signal — unverified)";
  if (/\btop secret\b|\bts\/sci\b/.test(haystack)) return "TS (public/profile signal — unverified)";
  if (/\bsecret clearance\b/.test(haystack)) return "Secret (public/profile signal — unverified)";
  return "Unknown";
}

function csvValue(value: unknown): string {
  const s = value == null ? "" : String(value);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function formatDate(value?: Date | string | null): string {
  if (!value) return "";
  const d = value instanceof Date ? value : new Date(value);
  return Number.isFinite(d.getTime()) ? d.toISOString().slice(0, 10) : "";
}

export default function MorningBriefPage() {
  return <AppLayout><MorningBrief /></AppLayout>;
}

function MorningBrief() {
  const session = useSession();
  void session;
  const actor = ownerKey();
  const actorRef = useRef(actor);
  actorRef.current = actor;
  const abortRef = useRef<AbortController | null>(null);
  const [store, setStore] = useState<{ actor: string; pipeline: PipelineRow[]; contacts: Contact[]; runs: SchedulerRun[]; at: Date } | null>(null);
  // Display is bound to the actor that fetched it, immediately, before any cleanup effect.
  const mine = store && store.actor === actor ? store : null;
  const pipeline = mine?.pipeline ?? [];
  const contacts = mine?.contacts ?? [];
  const schedulerRuns = mine?.runs ?? [];
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [view, setView] = useState<"today" | "overdue" | "all">("today");
  const [stage, setStage] = useState("active");
  const [query, setQuery] = useState("");
  const queryClient = useQueryClient();
  const [scheduleTime, setScheduleTime] = useState("08:00");
  const [scheduleZone, setScheduleZone] = useState("America/New_York");
  const [scheduleMessage, setScheduleMessage] = useState("");
  const scheduleQ = useQuery({
    queryKey: ["recruiting", "daily-brief-schedule", actor],
    queryFn: getBriefSchedule,
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
  useEffect(() => {
    if (!scheduleQ.data) return;
    setScheduleTime(scheduleQ.data.schedule.local_time);
    setScheduleZone(scheduleQ.data.schedule.time_zone);
  }, [scheduleQ.data?.schedule.local_time, scheduleQ.data?.schedule.time_zone]);
  const scheduleMutation = useMutation({
    mutationFn: saveBriefSchedule,
    onSuccess: () => {
      setScheduleMessage("Schedule saved.");
      void queryClient.invalidateQueries({ queryKey: ["recruiting", "daily-brief-schedule", actorRef.current] });
    },
    onError: () => setScheduleMessage("Could not save the schedule."),
  });
  const dailyQ = useQuery({
    queryKey: ["recruiting", "daily-action-brief", actor],
    queryFn: getDailyActionBrief,
    staleTime: 30_000,
    refetchInterval: 60_000,
  });

  const load = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const forActor = actorRef.current;
    const opts = { headers: recruitingHeaders(), signal: controller.signal };
    setLoading(true);
    setError("");
    try {
      const [pipelineRes, contactsRes, runsRes] = await Promise.all([
        fetch(`${API_BASE}/api/recruiting/pipeline`, opts),
        fetch(`${API_BASE}/api/recruiting/contacts`, opts),
        fetch(`${API_BASE}/api/recruiting/scheduler-runs`, opts),
      ]);
      if (!pipelineRes.ok || !contactsRes.ok || !runsRes.ok) throw new Error("Recruiting data or scheduler evidence is temporarily unavailable.");
      const [pipelineJson, contactsJson, runsJson] = await Promise.all([pipelineRes.json(), contactsRes.json(), runsRes.json()]);
      if (controller.signal.aborted || actorRef.current !== forActor) return;
      setStore({
        actor: forActor,
        pipeline: Array.isArray(pipelineJson) ? pipelineJson : [],
        contacts: Array.isArray(contactsJson) ? contactsJson : [],
        runs: Array.isArray(runsJson?.runs) ? runsJson.runs : [],
        at: new Date(),
      });
    } catch (e) {
      if (controller.signal.aborted || actorRef.current !== forActor) return;
      setError(e instanceof Error ? e.message : "Morning brief could not be loaded.");
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    setError("");
    void load();
    return () => abortRef.current?.abort();
  }, [load, actor]);

  const rows = useMemo<BriefRow[]>(() => {
    const contactById = new Map(contacts.map((contact) => [Number(contact.id), contact]));
    const today = startOfToday();
    const tomorrow = new Date(today.getTime() + DAY);
    return pipeline.map((row) => {
      const contact = contactById.get(Number(row.contactId));
      const { action, dueAt } = deriveAction(row);
      const priority = dueAt < today ? "due" : dueAt < tomorrow ? "soon" : "monitor";
      return { ...row, contact, clearance: deriveClearance(row, contact), nextAction: action, dueAt, priority };
    });
  }, [contacts, pipeline]);

  const filtered = useMemo(() => {
    const today = startOfToday();
    const tomorrow = new Date(today.getTime() + DAY);
    const q = query.trim().toLowerCase();
    return rows.filter((row) => {
      const viewMatch = view === "all" || (view === "overdue" ? row.dueAt < today : row.dueAt < tomorrow);
      const stageMatch = stage === "all" || (stage === "active" ? !["hired", "rejected"].includes(row.stage) : row.stage === stage);
      const textMatch = !q || [row.contactName, row.contactTitle, row.contactCompany, row.roleTitle, row.sequenceName, row.ownerEmail, row.clearance].some((v) => String(v ?? "").toLowerCase().includes(q));
      return viewMatch && stageMatch && textMatch;
    }).sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime() || (b.bemScore ?? -1) - (a.bemScore ?? -1));
  }, [query, rows, stage, view]);

  const exportCsv = () => {
    const headers = ["Full_Name", "LinkedIn_URL", "Email", "Phone", "Clearance", "Location", "Employer", "Target_Roles", "Tags", "Source", "Date_Added", "Last_Contact", "Status", "Owner", "Next_Action", "Next_Action_Due", "Fit_Score", "Email_Status", "Notes"];
    const values = filtered.map((row) => [
      row.contactName, row.linkedinUrl, row.contactEmail, row.contact?.phone, row.clearance, row.contact?.location,
      row.contactCompany, row.roleTitle || row.sequenceName, (row.topTags ?? []).join(" | "), row.contact?.source,
      formatDate(row.contact?.createdAt), formatDate(row.lastActivityAt || row.lastMsgSentAt), row.stage, row.ownerEmail,
      row.nextAction, formatDate(row.dueAt), row.bemScore, row.contact?.emailStatus,
      row.contactEmail ? "" : "Contact data not yet earned; do not invent.",
    ]);
    const csv = [headers, ...values].map((line) => line.map(csvValue).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `talent-scout-morning-brief-${formatDate(new Date())}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const due = rows.filter((row) => row.priority === "due" && !["hired", "rejected"].includes(row.stage)).length;
  const replies = rows.filter((row) => row.stage === "replied").length;
  const missingContact = rows.filter((row) => !row.contactEmail).length;
  const latestRun = schedulerRuns[0];
  const failedBoards = latestRun?.boardResults?.filter((board) => board.status === "failed") ?? [];

  return (
    <div style={{ background: bg, color: text, minHeight: "100%" }}>
      <RecruitingKpiPanel />
      <header style={{ display: "flex", justifyContent: "space-between", gap: 16, alignItems: "flex-start", marginBottom: 18, flexWrap: "wrap" }}>
        <div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", color: teal, fontSize: 11, letterSpacing: "0.18em" }}><Sunrise size={15} /> MORNING BRIEF</div>
          <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 30, fontWeight: 500, margin: "6px 0 4px" }}>Today’s recruiter working list</h1>
          <div style={{ color: muted, fontSize: 12 }}>Requisition-first priorities. One candidate, one owner, one dated next action.</div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button onClick={() => { void load(); void dailyQ.refetch(); void scheduleQ.refetch(); }} disabled={loading} style={btnSecondary}><RefreshCw size={13} /> Refresh</button>
          <button onClick={exportCsv} disabled={filtered.length === 0} style={btnPrimary}><Download size={13} /> Export visible CSV</button>
        </div>
      </header>

      <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10, marginBottom: 14 }}>
        {[[due, "Overdue actions", "#f87171"], [replies, "Replies awaiting screen", gold], [missingContact, "Contact details not earned", muted], [rows.length, "Total tracked candidates", teal]].map(([value, label, color]) => (
          <div key={String(label)} style={{ background: card, border: `1px solid ${border}`, borderRadius: 10, padding: 14 }}>
            <div style={{ color: String(color), fontSize: 24, fontWeight: 700 }}>{value}</div>
            <div style={{ color: muted, fontSize: 11, marginTop: 3 }}>{label}</div>
          </div>
        ))}
      </section>

      <ScoutPriorityBoard />

      <section aria-label="Morning brief schedule" style={{ background: card, border: `1px solid ${border}`, borderRadius: 10, padding: 16, marginBottom: 14 }}>
        <h2 style={{ color: teal, fontSize: 16, margin: 0 }}>Prepare my brief each morning</h2>
        <p style={{ color: muted, fontSize: 11, margin: "6px 0 12px" }}>
          Opt in to a saved, read-only brief prepared by the server even while Talent Scout is closed. It will be waiting here when you return; this does not email you or send candidate outreach.
        </p>
        {scheduleQ.isPending ? <div role="status" style={{ color: muted, fontSize: 12 }}>Loading your schedule…</div>
          : scheduleQ.error ? <div role="alert" style={{ color: "#fca5a5", fontSize: 12 }}>Could not load the schedule: {(scheduleQ.error as Error).message}</div>
          : scheduleQ.data && (
            <>
              <div style={{ display: "flex", gap: 10, alignItems: "end", flexWrap: "wrap" }}>
                <label style={{ color: muted, fontSize: 11 }}>Local time
                  <input aria-label="Brief preparation time" type="time" value={scheduleTime} onChange={(e) => setScheduleTime(e.target.value)} style={{ ...inpStyle, display: "block", marginTop: 4, width: 130 }} />
                </label>
                <label style={{ color: muted, fontSize: 11 }}>Time zone
                  <select aria-label="Brief time zone" value={scheduleZone} onChange={(e) => setScheduleZone(e.target.value)} style={{ ...selStyle, display: "block", marginTop: 4 }}>
                    {Array.from(new Set([scheduleZone, "America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "UTC", Intl.DateTimeFormat().resolvedOptions().timeZone])).map((zone) =>
                      <option key={zone} value={zone}>{zone.replaceAll("_", " ")}</option>)}
                  </select>
                </label>
                <button disabled={scheduleMutation.isPending || !scheduleTime} onClick={() => {
                  setScheduleMessage("");
                  scheduleMutation.mutate({ enabled: !scheduleQ.data.schedule.enabled, localTime: scheduleTime, timeZone: scheduleZone });
                }} style={scheduleQ.data.schedule.enabled ? btnSecondary : btnPrimary}>
                  {scheduleQ.data.schedule.enabled ? "Turn off daily preparation" : "Enable daily preparation"}
                </button>
                {scheduleQ.data.schedule.enabled && <button disabled={scheduleMutation.isPending || !scheduleTime} onClick={() => {
                  setScheduleMessage("");
                  scheduleMutation.mutate({ enabled: true, localTime: scheduleTime, timeZone: scheduleZone });
                }} style={btnSecondary}>Save time</button>}
              </div>
              {scheduleMessage && <div role="status" style={{ color: scheduleMutation.isError ? "#fca5a5" : teal, fontSize: 11, marginTop: 8 }}>{scheduleMessage}</div>}
              <div style={{ color: muted, fontSize: 11, marginTop: 10 }}>
                {scheduleQ.data.latest?.status === "completed"
                  ? <>Last prepared brief: {String(scheduleQ.data.latest.business_date).slice(0, 10)} · {scheduleQ.data.latest.snapshot?.counts.tracked ?? 0} tracked candidates · prepared {scheduleQ.data.latest.generated_at ? new Date(scheduleQ.data.latest.generated_at).toLocaleString() : "date unavailable"}. This is a rules-only saved snapshot, not AI output; the action plan below is live.</>
                  : scheduleQ.data.latest?.status === "failed"
                    ? <>The last preparation failed. The server retries a limited number of times; your live action plan remains available below.</>
                    : scheduleQ.data.latest?.status === "running"
                      ? <>Your morning brief is being prepared.</>
                      : <>No scheduled brief has been prepared yet.</>}
              </div>
              {scheduleQ.data.latest?.status === "completed" && scheduleQ.data.latest.snapshot && (
                <details style={{ marginTop: 10, fontSize: 12 }}>
                  <summary style={{ color: teal, cursor: "pointer" }}>View saved brief ({scheduleQ.data.latest.snapshot.proposals.length} proposed actions)</summary>
                  {scheduleQ.data.latest.snapshot.truncated && <p style={{ color: gold }}>The source list was limited to 500 candidates.</p>}
                  {scheduleQ.data.latest.snapshot.proposals.length === 0
                    ? <p style={{ color: muted }}>No actions were proposed when this brief was prepared.</p>
                    : <ul style={{ display: "grid", gap: 6, marginTop: 10, paddingLeft: 20 }}>
                      {scheduleQ.data.latest.snapshot.proposals.map((proposal) => (
                        <li key={proposal.id}><strong>{proposal.candidateName}</strong> · {proposal.action} · due {new Date(proposal.dueAt).toLocaleDateString()}</li>
                      ))}
                    </ul>}
                </details>
              )}
            </>
          )}
      </section>

      <section aria-label="Daily action plan" style={{ background: card, border: `1px solid ${border}`, borderRadius: 10, padding: 16, marginBottom: 14 }}>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <h2 style={{ color: teal, fontSize: 16, margin: 0 }}>Daily action plan</h2>
          {dailyQ.data && <span style={{ color: muted, fontSize: 11 }}>{dailyQ.data.businessDate} · checked {new Date(dailyQ.data.generatedAt).toLocaleTimeString()}</span>}
        </div>
        <p style={{ color: muted, fontSize: 11, margin: "5px 0 12px" }}>
          Live, rules-based suggestions from your own recruiting records. Nothing here sends outreach or changes a candidate. Updates every minute while this page is open.
        </p>
        {dailyQ.isPending ? <div role="status" style={{ color: muted }}>Checking your action queue…</div>
          : dailyQ.error ? <div role="alert" style={{ color: "#fca5a5" }}>Could not check the action queue: {(dailyQ.error as Error).message}</div>
          : dailyQ.data && (
            <>
              <div style={{ color: muted, fontSize: 12, marginBottom: 10 }}>
                {dailyQ.data.counts.drafts} draft{dailyQ.data.counts.drafts === 1 ? "" : "s"} for review · {dailyQ.data.counts.overdue} overdue · {dailyQ.data.counts.replies} replies to screen
                {dailyQ.data.truncated && <strong style={{ color: gold }}> · Showing a limited window; counts may be incomplete.</strong>}
                {dailyQ.data.proposalsLimited && <strong style={{ color: gold }}> · Showing the first 20 proposed actions.</strong>}
              </div>
              {dailyQ.data.proposals.length === 0 ? <div style={{ color: muted, fontSize: 12 }}>No actions proposed from the current records.</div> : (
                <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8 }}>
                  {dailyQ.data.proposals.map((proposal) => (
                    <li key={proposal.id} style={{ border: `1px solid ${border}`, borderRadius: 8, padding: "9px 12px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                      <div>
                        <div style={{ fontSize: 12, fontWeight: 600 }}>{proposal.candidateName} <span style={{ color: muted, fontWeight: 400 }}>· {proposal.roleTitle || "Role not specified"}</span></div>
                        <div style={{ color: muted, fontSize: 11, marginTop: 3 }}>{proposal.action} · due {formatDate(proposal.dueAt)}</div>
                      </div>
                      {proposal.kind === "draft" ? (
                        session?.isAdmin
                          ? <Link href={`/app/reviews?draft=${proposal.draftMessageId}`} style={{ color: teal, fontSize: 11 }}>Request draft review</Link>
                          : <span style={{ color: gold, fontSize: 11 }}>Recruiter approval required</span>
                      ) : <Link href="/app/pipeline" style={{ color: teal, fontSize: 11 }}>Open pipeline</Link>}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
      </section>

      <section
        aria-label="Job board refresh status"
        style={{
          background: latestRun?.status === "completed" ? "#052f2a" : latestRun ? "#3b2508" : card,
          border: `1px solid ${latestRun?.status === "completed" ? "#0f766e" : latestRun ? "#a16207" : border}`,
          borderRadius: 10,
          padding: 12,
          marginBottom: 12,
          display: "flex",
          gap: 12,
          alignItems: "flex-start",
        }}
      >
        {latestRun?.status === "completed" ? <CheckCircle2 size={17} color={teal} /> : <AlertTriangle size={17} color={gold} />}
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 12, fontWeight: 700 }}>
            {latestRun
              ? `Job-board run ${latestRun.status}: ${latestRun.boardsOk}/${latestRun.boardsTotal} boards, ${latestRun.jobs} jobs`
              : "No durable job-board run has been recorded yet"}
          </div>
          <div style={{ color: muted, fontSize: 10, marginTop: 3 }}>
            {latestRun
              ? `${new Date(latestRun.completedAt || latestRun.startedAt).toLocaleString()} · ${latestRun.trigger} · ${latestRun.timeZone}${latestRun.rowErrors ? ` · ${latestRun.rowErrors} row errors` : ""}`
              : "The next scheduler run will create the first freshness record."}
          </div>
          {failedBoards.length > 0 && (
            <div style={{ color: "#fca5a5", fontSize: 10, marginTop: 5 }}>
              Failed: {failedBoards.map((board) => `${board.source}/${board.boardToken}${board.error ? ` — ${board.error}` : ""}`).join("; ")}
            </div>
          )}
        </div>
      </section>

      <section style={{ background: card, border: `1px solid ${border}`, borderRadius: 10, padding: 12, marginBottom: 12, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <select value={view} onChange={(e) => setView(e.target.value as typeof view)} style={selStyle} aria-label="Due-date view">
          <option value="today">Due today + overdue</option><option value="overdue">Overdue only</option><option value="all">All dates</option>
        </select>
        <select value={stage} onChange={(e) => setStage(e.target.value)} style={selStyle} aria-label="Candidate stage">
          <option value="active">Active stages</option><option value="all">All stages</option>
          {["new", "contacted", "replied", "qualified", "interview", "offer", "hired", "rejected"].map((value) => <option key={value} value={value}>{value}</option>)}
        </select>
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search candidate, role, company, owner…" style={{ ...inpStyle, minWidth: 280, flex: 1 }} />
        <span style={{ color: muted, fontSize: 11 }}>Showing {filtered.length} of {rows.length} · {mine ? `refreshed ${mine.at.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : "not refreshed"}</span>
      </section>

      {error && <div role="alert" style={{ color: "#fca5a5", border: "1px solid #7f1d1d", background: "#450a0a55", padding: 12, borderRadius: 8, marginBottom: 12 }}>{error}</div>}

      <div style={{ overflowX: "auto", border: `1px solid ${border}`, borderRadius: 10 }}>
        <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 1320, background: card, fontSize: 11 }}>
          <thead><tr>{["Priority", "Candidate", "Target role / scout", "Fit", "Stage", "Clearance", "Last touch", "Next action", "Due", "Owner", "Contact status", "Source"].map((heading) => <th key={heading} style={{ textAlign: "left", color: muted, fontWeight: 600, padding: "10px 9px", borderBottom: `1px solid ${border}`, whiteSpace: "nowrap" }}>{heading}</th>)}</tr></thead>
          <tbody>
            {!loading && filtered.length === 0 && <tr><td colSpan={12} style={{ color: muted, textAlign: "center", padding: 30 }}>No candidates match this morning view.</td></tr>}
            {filtered.map((row) => (
              <tr key={row.id} style={{ borderBottom: `1px solid ${border}` }}>
                <td style={{ padding: 9, color: row.priority === "due" ? "#f87171" : row.priority === "soon" ? gold : muted, fontWeight: 700 }}>{row.priority.toUpperCase()}</td>
                <td style={{ padding: 9 }}><div style={{ fontWeight: 650 }}>{row.contactName || "Unnamed"}</div><div style={{ color: muted }}>{[row.contactTitle, row.contactCompany].filter(Boolean).join(" · ") || "—"}</div></td>
                <td style={{ padding: 9, color: teal }}>{row.roleTitle || row.sequenceName || "Unassigned"}</td>
                <td style={{ padding: 9, fontFamily: "ui-monospace, monospace" }}>{row.bemScore ?? "—"}</td>
                <td style={{ padding: 9, textTransform: "capitalize" }}>{row.stage}</td>
                <td style={{ padding: 9, maxWidth: 180 }}>{row.clearance}</td>
                <td style={{ padding: 9, whiteSpace: "nowrap" }}>{formatDate(row.lastActivityAt || row.lastMsgSentAt) || "Never"}</td>
                <td style={{ padding: 9, minWidth: 250 }}>{row.nextAction}</td>
                <td style={{ padding: 9, whiteSpace: "nowrap" }}>{formatDate(row.dueAt)}</td>
                <td style={{ padding: 9 }}>{row.ownerEmail || "Unassigned"}</td>
                <td style={{ padding: 9, color: row.contactEmail ? teal : gold }}>{row.contactEmail ? `${row.contact?.emailStatus || "known"}${row.contact?.emailConfidence != null ? ` · ${row.contact.emailConfidence}%` : ""}` : "Not yet earned"}</td>
                <td style={{ padding: 9 }}>{row.contact?.source || "Unknown"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p style={{ color: muted, fontSize: 10, marginTop: 10 }}>Clearance labels are never inferred as verified. Public/profile signals remain explicitly unverified; missing email and phone fields stay blank.</p>
    </div>
  );
}