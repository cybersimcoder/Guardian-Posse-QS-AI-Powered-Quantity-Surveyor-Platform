import { useEffect, useRef, useState } from "react";
import { useSearch } from "wouter";
import { Plus, Sparkles, UserRound, X } from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { useSession } from "@/lib/auth";
import { ownerKey } from "@/lib/recruiting-forward-plan";
import { CandidatePlanPicker } from "@/components/CandidatePlanPanel";
import { PocketCandidateImports } from "@/components/PocketCandidateImports";
import { MoodBoardDialog } from "@/components/MoodBoardDialog";
import { API_BASE, recruitingHeaders as apiHeaders } from "@/lib/recruitingApi";
import {
  teal, gold, bg, card, border, muted, text,
  inpStyle, selStyle, btnPrimary, btnSecondary,
} from "@/lib/jobsShared";

// Order matches the server's monotonic-stage guard in recruiter-agent.ts.
// `replied` was missing here, so rows flipped by the mail-scheduler when an
// inbound reply landed had no column to render in and disappeared from the UI.
const STAGES = ["new", "contacted", "replied", "qualified", "interview", "offer", "hired", "rejected"];

// Server flips stages in the background (recruiter-mail-scheduler every 5m,
// follow-up sequencer every 24h). Without a poll the board only updates on
// manual reload, which is exactly what the user reported.
const POLL_MS = 15_000;

function relTime(iso: string | Date | null | undefined): string {
  if (!iso) return "";
  const t = typeof iso === "string" ? Date.parse(iso) : iso.getTime();
  if (!Number.isFinite(t)) return "";
  const s = Math.max(0, Math.floor((Date.now() - t) / 1000));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)}d`;
  return new Date(t).toISOString().slice(0, 10);
}

function csvEscape(v: any): string {
  if (v == null) return "";
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function downloadCSV(filename: string, headers: string[], rows: any[][]) {
  const body = [headers, ...rows].map((r) => r.map(csvEscape).join(",")).join("\n");
  const blob = new Blob([body], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click();
  document.body.removeChild(a); URL.revokeObjectURL(url);
}

export default function PipelinePage() {
  return <AppLayout><Pipeline /></AppLayout>;
}

function Pipeline() {
  const search = useSearch();
  const openedContact = useRef<number | null>(null);
  const session = useSession();
  void session;
  const actor = ownerKey();
  const actorRef = useRef(actor);
  actorRef.current = actor;
  const [store, setStore] = useState<{ actor: string; rows: any[]; contacts: any[] }>({ actor, rows: [], contacts: [] });
  const mine = store.actor === actor ? store : null;
  const rows: any[] = mine?.rows ?? [];
  const contacts: any[] = mine?.contacts ?? [];
  const setRows = (next: any[]) => setStore((cur) => (cur.actor === actorRef.current ? { ...cur, rows: next } : cur));
  // Selections remember the actor that opened them and render only for that actor.
  const [selectionActor, setSelectionActor] = useState<string | null>(null);
  const selOk = selectionActor === actor;
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ contactId: "", stage: "new", ownerEmail: "" });
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [dragOverStage, setDragOverStage] = useState<string | null>(null);
  const [announce, setAnnounce] = useState("");
  const [moodBoard, setMoodBoard] = useState<{ contactId: number; contactName: string; scoutId: number | null } | null>(null);
  const [detailContact, setDetailContact] = useState<any | null>(null);
  const [detailError, setDetailError] = useState(false);
  const [planTarget, setPlanTarget] = useState<{ contactId: number; sequenceId: number | null; name: string; stage: string } | null>(null);

  const reload = (signal?: AbortSignal) => {
    const forActor = actorRef.current;
    const fresh = (rowsNext?: any[], contactsNext?: any[]) => setStore((cur) => {
      if (actorRef.current !== forActor || signal?.aborted) return cur;
      const base = cur.actor === forActor ? cur : { actor: forActor, rows: [], contacts: [] };
      return { actor: forActor, rows: rowsNext ?? base.rows, contacts: contactsNext ?? base.contacts };
    });
    fetch(`${API_BASE}/api/recruiting/pipeline`, { headers: apiHeaders(), signal }).then((r) => r.json()).then((d) => fresh(Array.isArray(d) ? d : [], undefined)).catch(() => {});
    fetch(`${API_BASE}/api/recruiting/contacts`, { headers: apiHeaders(), signal }).then((r) => r.json()).then((d) => fresh(undefined, Array.isArray(d) ? d : [])).catch(() => {});
  };
  useEffect(() => {
    const controller = new AbortController();
    setStore({ actor, rows: [], contacts: [] });
    setSelectionActor(null); setDetailContact(null); setMoodBoard(null); setPlanTarget(null); openedContact.current = null;
    const run = () => reload(controller.signal);
    run();
    const id = window.setInterval(run, POLL_MS);
    const onVis = () => { if (document.visibilityState === "visible") run(); };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      controller.abort();
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [actor]);
  useEffect(() => {
    const raw = new URLSearchParams(search).get("contactId");
    if (!raw || !/^\d+$/.test(raw)) return;
    const id = Number(raw);
    if (!Number.isSafeInteger(id) || id <= 0 || openedContact.current === id) return;
    openedContact.current = id;
    setSelectionActor(actor); setDetailContact({ id, fullName: "Loading candidate…" });
    setDetailError(false);
    fetch(`${API_BASE}/api/recruiting/contacts/${id}`, { headers: apiHeaders() })
      .then((response) => actorRef.current !== actor ? Promise.reject(new Error("actor_changed")) : response.ok ? response.json() : Promise.reject(new Error("detail_failed")))
      .then((payload) => setDetailContact((current: any) => current?.id === id ? payload.contact : current))
      .catch(() => setDetailError(true));
  }, [search]);

  const grouped: Record<string, any[]> = Object.fromEntries(STAGES.map((s) => [s, []]));
  rows.forEach((r) => { (grouped[r.stage] || (grouped[r.stage] = [])).push(r); });

  const submit = async () => {
    if (!form.contactId) return;
    const r = await fetch(`${API_BASE}/api/recruiting/pipeline`, {
      method: "POST", headers: apiHeaders(),
      body: JSON.stringify({
        contactId: Number(form.contactId), stage: form.stage,
        ownerEmail: form.ownerEmail || undefined,
      }),
    });
    if (r.ok) { setShowForm(false); setForm({ contactId: "", stage: "new", ownerEmail: "" }); reload(); }
    else alert("Failed to add to pipeline");
  };

  const setStage = async (id: number, stage: string) => {
    const prev = rows;
    const row = rows.find((x) => x.id === id);
    setRows(rows.map((r) => (r.id === id ? { ...r, stage } : r)));
    if (row) setAnnounce(`Moved ${row.contactName || "candidate"} to ${stage}`);
    const r = await fetch(`${API_BASE}/api/recruiting/pipeline/${id}`, {
      method: "PATCH", headers: apiHeaders(),
      body: JSON.stringify({ stage }),
    });
    if (!r.ok) { setRows(prev); setAnnounce(`Stage change failed`); alert("Stage change failed"); }
    else reload();
  };

  const moveByOffset = (id: number, currentStage: string, offset: number) => {
    const cur = STAGES.indexOf(currentStage);
    const next = STAGES[Math.max(0, Math.min(STAGES.length - 1, cur + offset))];
    if (next && next !== currentStage) setStage(id, next);
  };

  const exportCSV = () => {
    if (rows.length === 0) { alert("No pipeline rows to export."); return; }
    const ts = new Date().toISOString().slice(0, 10);
    downloadCSV(
      `recruiting-pipeline-${ts}.csv`,
      ["id", "contactName", "title", "company", "email", "stage", "ownerEmail", "lastActivityAt"],
      rows.map((r) => [r.id, r.contactName, r.contactTitle, r.contactCompany, r.contactEmail, r.stage, r.ownerEmail, r.lastActivityAt]),
    );
  };

  return (
    <div style={{ background: bg, color: text, padding: 0, minHeight: "100%" }}>
      <div style={{ marginBottom: 16 }}>
        <div style={{ fontSize: 11, letterSpacing: "0.2em", color: teal, marginBottom: 6 }}>PIPELINE</div>
        <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 28, fontWeight: 500, margin: 0 }}>
          Candidate stages &amp; flow
        </h1>
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, gap: 8, flexWrap: "wrap" }}>
        <div style={{ fontSize: 12, color: muted }}>{rows.length} candidates in pipeline · {contacts.length} contacts available · drag cards between columns to change stage</div>
        <div style={{ display: "flex", gap: 8 }}>
          <button onClick={exportCSV} style={btnSecondary} disabled={rows.length === 0} title="Download pipeline as CSV">Export CSV</button>
          <button onClick={() => setShowForm(!showForm)} style={btnPrimary}><Plus size={13} /> Add to pipeline</button>
        </div>
      </div>

      {showForm && (
        <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, padding: 14, marginBottom: 14, display: "grid", gap: 8 }}>
          <select value={form.contactId} onChange={(e) => setForm({ ...form, contactId: e.target.value })} style={selStyle}>
            <option value="">Select contact…</option>
            {contacts.map((c: any) => (
              <option key={c.id} value={c.id}>
                {c.fullName} {c.companyName ? `· ${c.companyName}` : ""}
              </option>
            ))}
          </select>
          <select value={form.stage} onChange={(e) => setForm({ ...form, stage: e.target.value })} style={selStyle}>
            {STAGES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <input placeholder="Owner email (optional)" value={form.ownerEmail} onChange={(e) => setForm({ ...form, ownerEmail: e.target.value })} style={inpStyle} />
          <button onClick={submit} style={btnPrimary} disabled={!form.contactId}>Add</button>
        </div>
      )}

      <div aria-live="polite" aria-atomic="true" style={{ position: "absolute", width: 1, height: 1, padding: 0, margin: -1, overflow: "hidden", clip: "rect(0,0,0,0)", whiteSpace: "nowrap", border: 0 }}>
        {announce}
      </div>

      <div role="list" aria-label="Pipeline stages" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10 }}>
        {STAGES.map((stage, stageIdx) => {
          const isDropTarget = dragOverStage === stage;
          const stageCount = (grouped[stage] || []).length;
          return (
            <div
              key={stage}
              role="listitem"
              aria-label={`${stage} column, ${stageCount} candidate${stageCount === 1 ? "" : "s"}. Drop target.`}
              onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; if (dragOverStage !== stage) setDragOverStage(stage); }}
              onDragLeave={(e) => { if (e.currentTarget === e.target) setDragOverStage(null); }}
              onDrop={(e) => {
                e.preventDefault();
                const idStr = e.dataTransfer.getData("text/plain");
                const id = Number(idStr);
                setDragOverStage(null); setDraggingId(null);
                if (!id) return;
                const row = rows.find((r) => r.id === id);
                if (row && row.stage !== stage) setStage(id, stage);
              }}
              style={{
                background: isDropTarget ? "#00e5ff08" : card,
                border: `1px solid ${isDropTarget ? teal : border}`,
                borderRadius: 12, padding: 12, minHeight: 200,
                transition: "border-color 120ms, background 120ms",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 10 }}>
                <div style={{
                  fontSize: 11, fontFamily: "ui-monospace, monospace", letterSpacing: "1px",
                  color: stage === "hired" ? teal : (stage === "rejected" ? muted : gold),
                }}>{stage.toUpperCase()}</div>
                <div style={{ fontSize: 11, color: muted }}>{stageCount}</div>
              </div>
              <div style={{ display: "grid", gap: 8 }}>
                {(grouped[stage] || []).map((r: any) => {
                  const canMoveLeft = stageIdx > 0;
                  const canMoveRight = stageIdx < STAGES.length - 1;
                  return (
                    <div
                      key={r.id}
                      draggable
                      role="group"
                      tabIndex={0}
                      aria-label={`${r.contactName || "Candidate"}, ${r.contactTitle || "no title"}, ${r.contactCompany || "no company"}, currently in ${stage}. Use left and right arrow keys or the stage menu to move.`}
                      onDragStart={(e) => { e.dataTransfer.setData("text/plain", String(r.id)); e.dataTransfer.effectAllowed = "move"; setDraggingId(r.id); }}
                      onDragEnd={() => { setDraggingId(null); setDragOverStage(null); }}
                      onKeyDown={(e) => {
                        if (e.key === "ArrowLeft")  { e.preventDefault(); moveByOffset(r.id, r.stage, -1); }
                        if (e.key === "ArrowRight") { e.preventDefault(); moveByOffset(r.id, r.stage, +1); }
                      }}
                      style={{
                        background: bg,
                        border: `1px solid ${border}`,
                        borderRadius: 8, padding: 10,
                        cursor: "grab",
                        opacity: draggingId === r.id ? 0.45 : 1,
                        userSelect: "none",
                        outline: "none",
                      }}
                      onFocus={(e) => { e.currentTarget.style.boxShadow = `0 0 0 2px ${teal}`; }}
                      onBlur={(e) => { e.currentTarget.style.boxShadow = "none"; }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 6 }}>
                        <div style={{ fontSize: 12.5, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.contactName || "Unnamed"}</div>
                        {typeof r.bemScore === "number" && (
                          <span
                            title={`BEM fit score: ${r.bemScore} — pure math: tag-overlap × role-cell weights, higher = better fit, no LLM`}
                            style={{
                              fontFamily: "ui-monospace, monospace", fontSize: 10, fontWeight: 700,
                              padding: "1px 6px", borderRadius: 999, flexShrink: 0,
                              color: r.bemScore >= 60 ? "#0a0e10" : (r.bemScore >= 30 ? gold : muted),
                              background: r.bemScore >= 60 ? teal : (r.bemScore >= 30 ? "#3a2f12" : card),
                              border: r.bemScore >= 60 ? "none" : `1px solid ${border}`,
                            }}
                          >{r.bemScore}</span>
                        )}
                      </div>
                      <div style={{ fontSize: 11, color: muted, marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {[r.contactTitle, r.contactCompany].filter(Boolean).join(" · ") || "—"}
                      </div>
                      {r.roleTitle && (
                        <div style={{ fontSize: 10, color: teal, marginTop: 3, letterSpacing: "0.04em", textTransform: "uppercase", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                             title={`Scout: ${r.sequenceName || r.roleTitle}`}>
                          ↳ {r.roleTitle}
                        </div>
                      )}
                      {Array.isArray(r.topTags) && r.topTags.length > 0 && (
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 3, marginTop: 5 }}>
                          {r.topTags.slice(0, 2).map((t: string) => (
                            <span key={t} title="Tag matched between scout brief and this contact's title/company"
                              style={{ fontSize: 9, padding: "1px 5px", borderRadius: 3, background: bg, color: muted, border: `1px solid ${border}`, fontFamily: "ui-monospace, monospace" }}>
                              {t}
                            </span>
                          ))}
                        </div>
                      )}
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 5, gap: 6 }}>
                        {r.lastMsgStatus && (
                          <span title={r.lastMsgSubject ? `Last subject: ${r.lastMsgSubject}` : ""}
                            style={{
                              fontSize: 9, fontFamily: "ui-monospace, monospace", padding: "1px 5px", borderRadius: 3,
                              color: r.lastMsgStatus === "sent" ? teal
                                : r.lastMsgStatus === "replied" ? "#7dd3fc"
                                : r.lastMsgStatus === "failed" ? "#f87171"
                                : r.lastMsgStatus === "inbound" ? "#7dd3fc"
                                : gold,
                              border: `1px solid ${border}`,
                            }}>
                            {r.lastMsgStatus}
                          </span>
                        )}
                        {r.lastActivityAt && (
                          <span style={{ fontSize: 9, color: muted, fontFamily: "ui-monospace, monospace" }}
                            title={new Date(r.lastActivityAt).toLocaleString()}>
                            {relTime(r.lastActivityAt)}
                          </span>
                        )}
                      </div>
                      <div style={{ display: "flex", gap: 4, marginTop: 6, alignItems: "center" }}>
                        <button
                          onClick={() => moveByOffset(r.id, r.stage, -1)}
                          disabled={!canMoveLeft}
                          aria-label={`Move ${r.contactName || "candidate"} to previous stage (${canMoveLeft ? STAGES[stageIdx - 1] : "none"})`}
                          style={{ ...btnSecondary, padding: "2px 6px", fontSize: 11, opacity: canMoveLeft ? 1 : 0.3 }}
                          title="Previous stage (← key)"
                        >‹</button>
                        <select
                          value={r.stage}
                          onChange={(e) => setStage(r.id, e.target.value)}
                          aria-label={`Stage for ${r.contactName || "candidate"}`}
                          style={{ ...selStyle, fontSize: 11, padding: "4px 6px", flex: 1 }}
                        >
                          {STAGES.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                        <button
                          onClick={() => moveByOffset(r.id, r.stage, +1)}
                          disabled={!canMoveRight}
                          aria-label={`Move ${r.contactName || "candidate"} to next stage (${canMoveRight ? STAGES[stageIdx + 1] : "none"})`}
                          style={{ ...btnSecondary, padding: "2px 6px", fontSize: 11, opacity: canMoveRight ? 1 : 0.3 }}
                          title="Next stage (→ key)"
                        >›</button>
                        <button
                          onClick={(e) => { e.stopPropagation(); setSelectionActor(actor); setMoodBoard({ contactId: r.contactId, contactName: r.contactName || "Candidate", scoutId: r.sequenceId ?? null }); }}
                          aria-label={`Open AI mood board for ${r.contactName || "candidate"}`}
                          style={{ ...btnSecondary, padding: "2px 6px", fontSize: 11, color: gold, borderColor: gold }}
                          title="Mood board — fast AI synthesis (Apollo + optional web)"
                        ><Sparkles size={11} /></button>
                        {<button
                          onClick={(e) => { e.stopPropagation(); setSelectionActor(actor); setPlanTarget({ contactId: Number(r.contactId), sequenceId: r.sequenceId == null ? null : Number(r.sequenceId), name: r.contactName || "Candidate", stage: r.stage }); }}
                          aria-label={`Open forward plan and history for ${r.contactName || "candidate"}`}
                          data-testid={`button-plan-${r.id}`}
                          style={{ ...btnSecondary, padding: "2px 6px", fontSize: 11 }}
                        >Plan</button>}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            const snapshot = contacts.find((c) => c.id === r.contactId) ?? {
                              id: r.contactId, fullName: r.contactName, title: r.contactTitle,
                              companyName: r.contactCompany, email: r.contactEmail, linkedinUrl: r.linkedinUrl,
                            };
                            // The contacts list is bounded and may not contain
                            // this card. Always hydrate from the owner-scoped
                            // live detail endpoint, retaining the row snapshot
                            // only while the request is in flight.
                            setDetailError(false);
                            setSelectionActor(actor); setDetailContact(snapshot);
                            fetch(`${API_BASE}/api/recruiting/contacts/${r.contactId}`, { headers: apiHeaders() })
                              .then((response) => actorRef.current !== actor ? Promise.reject(new Error("actor_changed")) : response.ok ? response.json() : Promise.reject(new Error("detail_failed")))
                              .then((payload) => {
                                if (payload?.contact) setDetailContact((current: any) =>
                                  current?.id === r.contactId ? payload.contact : current);
                              })
                              .catch(() => setDetailError(true));
                          }}
                          aria-label={`Open details for ${r.contactName || "candidate"}`}
                          style={{ ...btnSecondary, padding: "2px 6px", fontSize: 11 }}
                          title="Open candidate details"
                        ><UserRound size={11} /></button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      <MoodBoardDialog
        open={selOk && moodBoard !== null}
        onClose={() => setMoodBoard(null)}
        contactId={selOk ? moodBoard?.contactId ?? null : null}
        contactName={selOk ? moodBoard?.contactName ?? null : null}
        scoutId={moodBoard?.scoutId ?? null}
      />
      {selOk && planTarget && (
        <div role="dialog" aria-modal="true" aria-label={`Forward plan for ${planTarget.name}`} onClick={() => setPlanTarget(null)}
          style={{ position: "fixed", inset: 0, zIndex: 30, background: "#000b", display: "grid", placeItems: "center", padding: 20 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, width: "min(720px, 100%)", maxHeight: "85vh", overflow: "auto", padding: 18 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
              <div>
                <div style={{ color: teal, fontSize: 11, letterSpacing: "0.14em" }}>FORWARD PLAN</div>
                <h2 style={{ margin: "5px 0", fontSize: 20 }}>{planTarget.name}</h2>
                <div style={{ fontSize: 12, color: muted }}>Current stage: {planTarget.stage}. Plan dates are estimates; actual history below is what happened.</div>
              </div>
              <button onClick={() => setPlanTarget(null)} aria-label="Close forward plan" style={{ ...btnSecondary, padding: 6 }}><X size={15} /></button>
            </div>
            <div style={{ marginTop: 12 }}><CandidatePlanPicker key={planTarget.contactId} target={planTarget} /></div>
          </div>
        </div>
      )}
      {selOk && detailContact && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Candidate details for ${detailContact.fullName || "candidate"}`}
          onClick={() => setDetailContact(null)}
          style={{
            position: "fixed", inset: 0, zIndex: 30, background: "#000b",
            display: "grid", placeItems: "center", padding: 20,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ background: card, border: `1px solid ${border}`, borderRadius: 12, width: "min(620px, 100%)", maxHeight: "85vh", overflow: "auto", padding: 18 }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "start" }}>
              <div>
                <div style={{ color: teal, fontSize: 11, letterSpacing: "0.14em" }}>CANDIDATE DETAILS</div>
                <h2 style={{ margin: "5px 0 0", fontSize: 22 }}>{detailContact.fullName || "Unnamed candidate"}</h2>
              </div>
              <button onClick={() => setDetailContact(null)} aria-label="Close candidate details" style={{ ...btnSecondary, padding: 6 }}><X size={15} /></button>
            </div>
            {detailError && (
              <p role="alert" style={{ color: "#fda4af", fontSize: 12 }}>
                Could not refresh candidate details. Showing the pipeline card preview.
              </p>
            )}
            <div style={{ display: "grid", gap: 9, marginTop: 18, fontSize: 13 }}>
              {[
                ["Title", detailContact.title],
                ["Company", detailContact.companyName],
                ["Email", detailContact.email],
                ["Location", detailContact.location],
                ["LinkedIn", detailContact.linkedinUrl],
                ["Source", detailContact.source],
                ["Email status", detailContact.emailStatus],
              ].filter(([, value]) => value).map(([label, value]) => (
                <div key={label} style={{ display: "grid", gridTemplateColumns: "110px 1fr", gap: 10 }}>
                  <span style={{ color: muted }}>{label}</span>
                  <span style={{ overflowWrap: "anywhere" }}>
                    {label === "LinkedIn" ? <a href={String(value)} target="_blank" rel="noreferrer" style={{ color: teal }}>{String(value)}</a> : String(value)}
                  </span>
                </div>
              ))}
              {detailContact.enrichmentRaw && (
                <details style={{ marginTop: 6 }}>
                  <summary style={{ color: muted, cursor: "pointer" }}>Enrichment record</summary>
                  <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", fontSize: 11, color: muted, marginTop: 8 }}>
                    {JSON.stringify(detailContact.enrichmentRaw, null, 2)}
                  </pre>
                </details>
              )}
            </div>
            <div style={{ marginTop: 16 }}>
              <PocketCandidateImports key={detailContact.id} contactId={detailContact.id} candidateName={detailContact.fullName || "this candidate"} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
