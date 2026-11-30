import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { isLocalOperatorAccessEnabled, type CmmcDocumentationInput } from "@workspace/api-client-react";
import { apiHeaders, getApiBase } from "@/lib/api";

export type EvidenceArtifact = {
  id: string; filename: string; mimeType: string; sizeBytes: number; sha256: string;
  sourceType: string; description?: string | null; reviewRequired?: boolean;
  links?: Array<{ controlId: string; state: string }>;
};
type Implementation = { controlId: string; narrative: string };
type Finding = { controlId: string; weakness: string; correctiveAction: string; responsibleOwner: string; targetDate: string; evidenceArtifactIds: string[] };
type Recommendation = { controlId: string; text: string };
type Saved = { id: string; status: string; documents: Array<{ id: string; title: string; reportType: string; htmlSha256: string }>; evidenceCount: number; findingsCount: number; packetSha256: string; evidenceIndexSha256: string; zoStatus?: string };
type Prepared = { packet: unknown; packetSha256: string; status: string; rawEvidenceTransferred: boolean };

const CONTROL_RE = /^[A-Z]{2}\.L[1-3]-3\.\d{1,2}\.\d{1,2}$/;
const ZO_MAX_ENTRIES = 110;
const ZO_MAX_TEXT = 4000;
/** Control IDs with an accepted (reviewed) mapping on the selected evidence. */
export function acceptedControlIds(selected: EvidenceArtifact[]): string[] {
  return Array.from(new Set(selected.flatMap(a => (a.links ?? []).filter(l => l.state === "accepted").map(l => l.controlId)))).sort();
}
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const inputCls = "mt-1 w-full border rounded bg-background p-2 text-sm";

export function validateCmmcInput(i: { organization: string; system: string; boundary: string; classification: string; evidenceArtifactIds: string[]; implementations: Implementation[]; findings: Finding[]; attest: boolean; requireNarrative?: boolean; acceptedControls?: string[] }): string[] {
  const e: string[] = [];
  if (i.requireNarrative) {
    if (i.implementations.length < 1) e.push("Compilation requires at least one implementation narrative tied to an accepted, reviewed evidence mapping.");
    if (i.acceptedControls) i.implementations.forEach((m, n) => { if (CONTROL_RE.test(m.controlId.trim()) && !i.acceptedControls!.includes(m.controlId.trim())) e.push(`Implementation ${n + 1}: ${m.controlId.trim()} has no accepted mapping on the selected evidence.`); });
  }
  if (!i.organization.trim() || !i.system.trim() || !i.boundary.trim() || !i.classification.trim()) e.push("Organization, system, boundary and classification are required.");
  if (i.evidenceArtifactIds.length < 1) e.push("Select at least one retained evidence artifact.");
  if (i.evidenceArtifactIds.length > 100) e.push("Select at most 100 evidence artifacts.");
  i.implementations.forEach((m, n) => { if (!CONTROL_RE.test(m.controlId.trim()) || !m.narrative.trim()) e.push(`Implementation ${n + 1}: control ID (for example AC.L1-3.1.1) and narrative are required.`); });
  i.findings.forEach((f, n) => {
    if (!CONTROL_RE.test(f.controlId.trim()) || !f.weakness.trim() || !f.correctiveAction.trim() || !f.responsibleOwner.trim()) e.push(`Finding ${n + 1}: control ID (for example AC.L1-3.1.1), weakness, corrective action and owner are required.`);
    if (!DATE_RE.test(f.targetDate)) e.push(`Finding ${n + 1}: target date must be YYYY-MM-DD.`);
    if (f.evidenceArtifactIds.length < 1) e.push(`Finding ${n + 1}: link at least one selected artifact.`);
  });
  if (i.findings.length > 0 && !i.attest) e.push("Confirm that findings were reviewed by an operator.");
  return e;
}

async function readJson(r: Response) { return r.json().catch(() => ({})) as Promise<Record<string, any>>; }
function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type })); const a = document.createElement("a");
  a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url);
}

/** Local Hub only. Nothing here sends data anywhere; Zo exchange is manual file handoff. */
export default function CmmcZoDocumentation({ onCreated }: { onCreated: (id: string) => Promise<void> }) {
  const local = isLocalOperatorAccessEnabled();
  const [load, setLoad] = useState<"loading" | "ready" | "failed">("loading");
  const [loadError, setLoadError] = useState("");
  const [artifacts, setArtifacts] = useState<EvidenceArtifact[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [organization, setOrganization] = useState(""); const [system, setSystem] = useState("");
  const [boundary, setBoundary] = useState(""); const [classification, setClassification] = useState("");
  const [implementations, setImplementations] = useState<Implementation[]>([]);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [attest, setAttest] = useState(false);
  const [prepared, setPrepared] = useState<(Prepared & { key: string }) | null>(null);
  const [reviewed, setReviewed] = useState(false);
  const [zoText, setZoText] = useState(""); const [zo, setZo] = useState<Recommendation[] | null>(null);
  const [busy, setBusy] = useState(""); const [error, setError] = useState(""); const [problems, setProblems] = useState<string[]>([]);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    setLoad("loading"); setLoadError("");
    try {
      const r = await fetch(`${getApiBase()}/api/cmmc-hub/evidence/artifacts`, { headers: apiHeaders(), credentials: "include" });
      const b = await readJson(r);
      if (!r.ok || !Array.isArray(b.artifacts)) throw new Error(b.error || `Evidence list failed (${r.status}).`);
      setArtifacts(b.artifacts as EvidenceArtifact[]); setLoad("ready");
    } catch (e) { setLoadError(e instanceof Error ? e.message : "Evidence list failed."); setLoad("failed"); }
  }, []);
  useEffect(() => { if (local) void refresh(); }, [local, refresh]);

  const selectedArtifacts = useMemo(() => artifacts.filter(a => selected.includes(a.id)), [artifacts, selected]);
  const accepted = useMemo(() => acceptedControlIds(selectedArtifacts), [selectedArtifacts]);
  const evidenceKey = useMemo(() => JSON.stringify(selectedArtifacts.map(a => [a.id, a.sha256, a.sizeBytes, a.filename]).sort()), [selectedArtifacts]);
  const body = useMemo((): CmmcDocumentationInput => {
    const impl = implementations.map(m => ({ controlId: m.controlId.trim(), narrative: m.narrative.trim() }));
    const out: CmmcDocumentationInput = { organization: organization.trim(), system: system.trim(), boundary: boundary.trim(), classification: classification.trim(), evidenceArtifactIds: selected };
    if (impl.length) out.implementations = impl;
    if (findings.length) { out.findings = findings.map(f => ({ ...f, controlId: f.controlId.trim(), weakness: f.weakness.trim(), correctiveAction: f.correctiveAction.trim(), responsibleOwner: f.responsibleOwner.trim() })); out.attestFindingsReviewed = attest; }
    return out;
  }, [organization, system, boundary, classification, selected, implementations, findings, attest]);
  const key = evidenceKey;
  const packetCurrent = prepared?.key === key;

  if (!local) return <section className="mb-6 rounded-xl border border-border bg-card p-5 space-y-2" data-testid="cmmc-zo-cloud">
    <h2 className="text-lg font-bold">CMMC Level 2 evidence-to-document workflow</h2>
    <p className="text-sm text-muted-foreground">A local Hub is required. Packet preparation and SSP/POA&amp;M generation read retained local evidence and are enforced server-side for loopback operators only. This cloud view does not generate documents. Open the local Hub to continue; saved packages can still be reopened from the workspace list.</p>
  </section>;

  const toggle = (id: string) => setSelected(s => s.includes(id) ? s.filter(x => x !== id) : [...s, id]);
  const check = (forSave = false) => { const p = validateCmmcInput({ organization, system, boundary, classification, evidenceArtifactIds: selected, implementations, findings, attest, requireNarrative: forSave, acceptedControls: accepted }); setProblems(p); return p.length === 0; };

  const prepare = async () => {
    setError(""); setNotice(""); if (!check(false)) return;
    setBusy("prepare");
    try {
      const r = await fetch(`${getApiBase()}/api/governance-report-workspaces/cmmc-collaboration/packet`, { method: "POST", headers: apiHeaders(), credentials: "include", body: JSON.stringify(body) });
      const b = await readJson(r);
      if (!r.ok) throw new Error(b.error || `Packet preparation failed (${r.status}).`);
      if (b.status !== "PREPARED_NOT_SENT" || b.rawEvidenceTransferred !== false || typeof b.packetSha256 !== "string") throw new Error("The Hub returned an unverified packet acknowledgement.");
      setPrepared({ ...(b as Prepared), key }); setReviewed(false); setZo(null);
    } catch (e) { setError(e instanceof Error ? e.message : "Packet preparation failed."); } finally { setBusy(""); }
  };
  const downloadPacket = () => {
    if (!prepared || !packetCurrent || !reviewed) return;
    download(`cmmc-zo-packet-${prepared.packetSha256.slice(0, 12)}.json`, JSON.stringify({ packet: prepared.packet, packetSha256: prepared.packetSha256 }, null, 2), "application/json");
    setNotice("Packet and packetSha256 downloaded to this device; Zo must return the same packetSha256. Nothing was sent. Handoff to Zo is manual and outside this application.");
  };
  const importZo = () => {
    setError(""); setZo(null);
    try {
      const j = JSON.parse(zoText);
      if (!prepared || !packetCurrent) throw new Error("Prepare a packet for the current evidence selection before importing a return.");
      if (j?.packetSha256 !== prepared.packetSha256) throw new Error("Return file is bound to a different packet hash and was rejected.");
      if (!Array.isArray(j.recommendations) || j.recommendations.length === 0 || j.recommendations.length > ZO_MAX_ENTRIES || !j.recommendations.every((x: any) => x && typeof x.controlId === "string" && typeof x.text === "string" && x.controlId.trim() && x.text.trim() && x.text.length <= ZO_MAX_TEXT)) throw new Error(`recommendations must be 1 to ${ZO_MAX_ENTRIES} entries of {controlId, text} with text up to ${ZO_MAX_TEXT} characters.`);
      setZo(j.recommendations.map((x: any) => ({ controlId: x.controlId.trim(), text: x.text.trim() })));
    } catch (e) { setError(e instanceof SyntaxError ? "Return file is not valid JSON." : e instanceof Error ? e.message : "Import failed."); }
  };
  const save = async () => {
    setError(""); setNotice(""); if (!check(true)) return;
    setBusy("save");
    try {
      const payload: CmmcDocumentationInput = { ...body };
      if (zo && prepared && packetCurrent) payload.zoContribution = { packetSha256: prepared.packetSha256, recommendations: zo };
      const r = await fetch(`${getApiBase()}/api/governance-report-workspaces/cmmc-collaboration`, { method: "POST", headers: apiHeaders(), credentials: "include", body: JSON.stringify(payload) });
      const b = await readJson(r);
      if (!r.ok) throw new Error(b.error || `Save failed (${r.status}).`);
      if (typeof b.id !== "string" || b.status !== "DRAFT" || !Array.isArray(b.documents) || b.documents.length === 0) throw new Error("The Hub returned an invalid save acknowledgement.");
      setSaved(b as Saved);
      await onCreated(b.id);
    } catch (e) { setError(e instanceof Error ? e.message : "Save was not confirmed."); } finally { setBusy(""); }
  };
  const fetchDownload = async (path: string, name: string, type: string) => {
    setError("");
    try {
      const r = await fetch(`${getApiBase()}${path}`, { headers: apiHeaders(), credentials: "include" });
      if (!r.ok) throw new Error(`Download failed (${r.status}); hash verification may have refused the file.`);
      download(name, await r.text(), type);
    } catch (e) { setError(e instanceof Error ? e.message : "Download failed."); }
  };

  const setImpl = (i: number, p: Partial<Implementation>) => setImplementations(l => l.map((x, n) => n === i ? { ...x, ...p } : x));
  const setFind = (i: number, p: Partial<Finding>) => setFindings(l => l.map((x, n) => n === i ? { ...x, ...p } : x));

  return <section className="mb-6 rounded-xl border border-primary/30 bg-card p-5 space-y-5" data-testid="cmmc-zo-documentation" aria-label="CMMC evidence-to-document workflow">
    <header className="space-y-1">
      <h2 className="text-lg font-bold">CMMC Level 2 · retained evidence to SSP and POA&amp;M</h2>
      <p className="text-sm text-muted-foreground">Compile drafts from evidence artifacts retained in this Hub. Output is a draft for human review: it does not assert any practice is met and is not a certification or assessment. All 110 Rev. 2 practices remain unchanged. Do not enter CUI in narrative fields.</p>
    </header>

    <div className="space-y-2">
      <div className="flex items-center justify-between"><h3 className="text-sm font-semibold">1. Retained evidence ({selected.length}/100 selected)</h3>
        <button type="button" onClick={() => void refresh()} className="text-xs underline">Reload</button></div>
      {load === "loading" && <p aria-live="polite" className="text-sm text-muted-foreground">Loading retained evidence from the Hub...</p>}
      {load === "failed" && <div data-testid="cmmc-zo-load-error" className="text-sm text-red-600">Could not load evidence: {loadError} <button type="button" className="underline" onClick={() => void refresh()}>Retry</button></div>}
      {load === "ready" && artifacts.length === 0 && <div data-testid="cmmc-zo-no-evidence" className="rounded border border-dashed p-4 text-sm">
        <p>No retained evidence artifacts exist in this Hub, so compilation is disabled. Nothing is simulated.</p>
        <Link className="underline font-semibold" href="/evidence-collection-center">Upload or collect evidence in the Evidence Collection Center</Link></div>}
      {artifacts.length > 0 && <ul className="max-h-56 overflow-auto rounded border divide-y">
        {artifacts.map(a => <li key={a.id}><label className="flex items-start gap-2 p-2 text-sm cursor-pointer">
          <input type="checkbox" className="mt-1" checked={selected.includes(a.id)} onChange={() => toggle(a.id)} aria-label={`Select ${a.filename}`} />
          <span className="min-w-0"><span className="font-medium break-all">{a.filename}</span>
            <span className="block text-xs text-muted-foreground font-mono break-all">{a.sourceType} · {a.sizeBytes.toLocaleString()} bytes · sha256 {a.sha256}</span>
            {a.reviewRequired && <span className="text-xs text-amber-600">Control mapping suggestions await review</span>}
            {a.links && a.links.length > 0 && <span className="block text-xs text-muted-foreground">Mapped: {a.links.map(l => `${l.controlId} (${l.state})`).join(", ")}</span>}</span></label></li>)}
      </ul>}
    </div>

    <div className="space-y-2"><h3 className="text-sm font-semibold">2. Document context (operator-supplied)</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm">Organization<input maxLength={160} className={inputCls} value={organization} onChange={e => setOrganization(e.target.value)} /></label>
        <label className="text-sm">System<input maxLength={160} className={inputCls} value={system} onChange={e => setSystem(e.target.value)} /></label>
        <label className="text-sm">Classification<input maxLength={120} className={inputCls} value={classification} onChange={e => setClassification(e.target.value)} /></label>
        <label className="text-sm">Boundary<input maxLength={500} className={inputCls} value={boundary} onChange={e => setBoundary(e.target.value)} /></label>
      </div></div>

    <div className="space-y-2"><div className="flex items-center justify-between"><h3 className="text-sm font-semibold">3. Implementation narratives (required to compile)</h3>
      <button type="button" className="text-xs underline" onClick={() => setImplementations(l => [...l, { controlId: "", narrative: "" }])}>Add narrative</button></div>
      <p className="text-xs text-muted-foreground">Narratives are operator-authored and must cite a practice with an accepted, reviewed mapping on the selected evidence. Packet preparation does not need them.</p>
      <datalist id="cmmc-accepted-controls">{accepted.map(c => <option key={c} value={c} />)}</datalist>
      <p className="text-xs" data-testid="accepted-controls">{selected.length === 0 ? "Select evidence to see practices with accepted mappings." : accepted.length ? `Accepted mappings on selection: ${accepted.join(", ")}` : "The selected evidence has no accepted mappings yet. Review mappings in the CMMC evidence hub before compiling."}</p>
      {implementations.map((m, i) => <div key={i} className="grid gap-2 sm:grid-cols-[10rem_1fr_auto] items-start">
        <input aria-label={`Implementation ${i + 1} control ID`} placeholder="AC.L1-3.1.1" list="cmmc-accepted-controls" className={inputCls} value={m.controlId} onChange={e => setImpl(i, { controlId: e.target.value })} />
        <textarea aria-label={`Implementation ${i + 1} narrative`} rows={2} className={inputCls} value={m.narrative} onChange={e => setImpl(i, { narrative: e.target.value })} />
        <button type="button" className="text-xs underline mt-2" onClick={() => setImplementations(l => l.filter((_, n) => n !== i))}>Remove</button></div>)}</div>

    <div className="space-y-2"><div className="flex items-center justify-between"><h3 className="text-sm font-semibold">4. Confirmed findings for POA&amp;M (optional)</h3>
      <button type="button" className="text-xs underline" onClick={() => setFindings(l => [...l, { controlId: "", weakness: "", correctiveAction: "", responsibleOwner: "", targetDate: "", evidenceArtifactIds: [] }])}>Add finding</button></div>
      <p className="text-xs text-muted-foreground">Findings are operator-confirmed weaknesses, separate from unassessed practice gaps.</p>
      {findings.map((f, i) => <fieldset key={i} className="rounded border p-3 grid gap-2 sm:grid-cols-2">
        <legend className="text-xs px-1">Finding {i + 1}</legend>
        <label className="text-sm">Control ID<input className={inputCls} value={f.controlId} onChange={e => setFind(i, { controlId: e.target.value })} /></label>
        <label className="text-sm">Responsible owner<input className={inputCls} value={f.responsibleOwner} onChange={e => setFind(i, { responsibleOwner: e.target.value })} /></label>
        <label className="text-sm">Weakness<textarea rows={2} className={inputCls} value={f.weakness} onChange={e => setFind(i, { weakness: e.target.value })} /></label>
        <label className="text-sm">Corrective action<textarea rows={2} className={inputCls} value={f.correctiveAction} onChange={e => setFind(i, { correctiveAction: e.target.value })} /></label>
        <label className="text-sm">Target date<input type="date" className={inputCls} value={f.targetDate} onChange={e => setFind(i, { targetDate: e.target.value })} /></label>
        <div className="text-sm">Supporting artifacts (from selection)
          <div className="mt-1 max-h-24 overflow-auto">{selected.length === 0 && <span className="text-xs text-muted-foreground">Select evidence above first.</span>}
            {selected.map(id => { const a = artifacts.find(x => x.id === id); return <label key={id} className="flex gap-2 text-xs"><input type="checkbox" checked={f.evidenceArtifactIds.includes(id)} onChange={() => setFind(i, { evidenceArtifactIds: f.evidenceArtifactIds.includes(id) ? f.evidenceArtifactIds.filter(x => x !== id) : [...f.evidenceArtifactIds, id] })} />{a?.filename ?? id}</label>; })}</div></div>
        <button type="button" className="text-xs underline justify-self-start" onClick={() => setFindings(l => l.filter((_, n) => n !== i))}>Remove finding</button>
      </fieldset>)}
      {findings.length > 0 && <label className="flex gap-2 text-sm"><input type="checkbox" checked={attest} onChange={e => setAttest(e.target.checked)} />I reviewed these findings and confirm they are accurate.</label>}</div>

    {problems.length > 0 && <ul role="alert" className="text-sm text-red-600 list-disc pl-5">{problems.map(p => <li key={p}>{p}</li>)}</ul>}

    <div className="space-y-2 rounded border p-3"><h3 className="text-sm font-semibold">5. Optional manual exchange with Zo</h3>
      <p className="text-xs text-muted-foreground">The packet contains hashes and control IDs only; raw evidence is not included. This application makes no call to Zo. Downloading and sharing is your manual decision.</p>
      <button type="button" disabled={busy !== "" || artifacts.length === 0} onClick={() => void prepare()} className="rounded border border-primary px-3 py-1.5 text-sm disabled:opacity-50">{busy === "prepare" ? "Preparing..." : "Prepare packet (not sent)"}</button>
      {prepared && <div className="space-y-2 text-sm">
        <p className="font-mono text-xs break-all" data-testid="packet-hash">Packet SHA-256: {prepared.packetSha256} · {prepared.status} · raw evidence transferred: {String(prepared.rawEvidenceTransferred)}</p>
        {!packetCurrent && <p role="alert" className="text-amber-600 text-xs">Selected evidence changed after preparation. Prepare again; this packet is stale.</p>}
        <details><summary className="cursor-pointer text-xs">Review packet contents</summary><pre className="max-h-48 overflow-auto text-[11px] bg-muted/30 p-2 rounded">{JSON.stringify(prepared.packet, null, 2)}</pre></details>
        <label className="flex gap-2"><input type="checkbox" checked={reviewed} disabled={!packetCurrent} onChange={e => setReviewed(e.target.checked)} />I reviewed this packet and confirm it may be shared with an external Zo operator.</label>
        <button type="button" disabled={!reviewed || !packetCurrent} onClick={downloadPacket} className="rounded border px-3 py-1.5 text-sm disabled:opacity-50">Download packet JSON</button>
      </div>}
      <label className="block text-sm">Import returned JSON ({"{packetSha256, recommendations:[{controlId,text}]}"})
        <textarea rows={3} className={inputCls + " font-mono text-xs"} value={zoText} onChange={e => setZoText(e.target.value)} /></label>
      <button type="button" disabled={!zoText.trim()} onClick={importZo} className="rounded border px-3 py-1.5 text-sm disabled:opacity-50">Validate and import return</button>
      {zo && <div data-testid="zo-imported" className="text-sm rounded border border-amber-500/40 bg-amber-500/5 p-2">
        <p className="font-semibold">Operator-imported suggestions - unverified drafting assistance, not evidence ({zo.length}).</p>
        <ul className="list-disc pl-5">{zo.map((r, i) => <li key={i}><span className="font-mono">{r.controlId}</span>: {r.text}</li>)}</ul></div>}
    </div>

    <div className="flex flex-wrap gap-3 items-center">
      <button type="button" disabled={busy !== "" || artifacts.length === 0} onClick={() => void save()} className="rounded border border-primary px-4 py-2 text-sm font-semibold disabled:opacity-50">{busy === "save" ? "Saving..." : "Compile and save SSP + POA&M drafts"}</button>
      {artifacts.length === 0 && load === "ready" && <span className="text-xs text-muted-foreground">Compilation needs at least one retained artifact.</span>}
    </div>
    {error && <p role="alert" className="text-sm text-red-600 break-words">{error}</p>}
    {notice && <p role="status" className="text-sm">{notice}</p>}

    {saved && <div role="status" data-testid="cmmc-zo-saved" className="rounded border p-3 space-y-2 text-sm">
      <p className="font-semibold">Saved as {saved.status}. Review required before any use. {saved.evidenceCount} evidence item(s), {saved.findingsCount} finding(s); Zo status: {saved.zoStatus ?? "none"}.</p>
      <p className="font-mono text-xs break-all">Packet {saved.packetSha256}<br />Evidence index {saved.evidenceIndexSha256}</p>
      <ul className="space-y-1">{saved.documents.map(d => <li key={d.id} className="flex flex-wrap gap-2 items-center">
        <span>{d.title} ({d.reportType})</span><span className="font-mono text-xs break-all">{d.htmlSha256}</span>
        <button type="button" className="underline text-xs" onClick={() => void fetchDownload(`/api/governance-report-workspaces/${encodeURIComponent(d.id)}/export`, `${d.reportType.replace(/\W+/g, "_")}_${d.id}.html`, "text/html")}>Download verified HTML</button>
        <Link className="underline text-xs" href={`/report-studio?workspace=${encodeURIComponent(d.id)}`}>Open</Link></li>)}</ul>
      <button type="button" className="underline text-xs" onClick={() => void fetchDownload(`/api/governance-report-workspaces/${encodeURIComponent(saved.documents[0].id)}/cmmc-evidence-index`, `cmmc-evidence-index-${saved.evidenceIndexSha256.slice(0, 12)}.json`, "application/json")}>Download evidence index JSON</button>
    </div>}
  </section>;
}
