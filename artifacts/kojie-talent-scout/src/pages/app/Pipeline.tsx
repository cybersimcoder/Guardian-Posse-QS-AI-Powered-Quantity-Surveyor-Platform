import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { API_BASE, recruitingHeaders as apiHeaders } from "@/lib/recruitingApi";
import {
  teal, gold, bg, card, border, muted, text,
  inpStyle, selStyle, btnPrimary, btnSecondary,
} from "@/lib/jobsShared";

const STAGES = ["new", "contacted", "qualified", "interview", "offer", "hired", "rejected"];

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
  const [rows, setRows] = useState<any[]>([]);
  const [contacts, setContacts] = useState<any[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ contactId: "", stage: "new", ownerEmail: "" });
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [dragOverStage, setDragOverStage] = useState<string | null>(null);
  const [announce, setAnnounce] = useState("");

  const reload = () => {
    fetch(`${API_BASE}/api/recruiting/pipeline`, { headers: apiHeaders() }).then((r) => r.json()).then((d) => setRows(Array.isArray(d) ? d : [])).catch(() => {});
    fetch(`${API_BASE}/api/recruiting/contacts`, { headers: apiHeaders() }).then((r) => r.json()).then((d) => setContacts(Array.isArray(d) ? d : [])).catch(() => {});
  };
  useEffect(() => { reload(); }, []);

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
                background: isDropTarget ? "#00c8a008" : card,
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
                      <div style={{ fontSize: 12.5, fontWeight: 600 }}>{r.contactName}</div>
                      <div style={{ fontSize: 11, color: muted, marginTop: 2 }}>
                        {[r.contactTitle, r.contactCompany].filter(Boolean).join(" · ")}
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
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
