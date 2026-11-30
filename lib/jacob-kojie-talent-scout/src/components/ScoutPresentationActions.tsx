import { useState } from "react";
import { Link } from "wouter";
import { Printer, PackagePlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { API_BASE, recruitingHeaders } from "@/lib/recruitingApi";
import { loadScoutSnapshot, scoutSnapshotText, scoutPrintHtml } from "@/lib/scoutPresentation";

type Pack = { id: number; name: string; description: string | null; role_title: string | null };
async function packRequest(path = "", init: RequestInit = {}) {
  const response = await fetch(`${API_BASE}/api/recruiting/candidate-packs${path}`, {
    ...init, credentials: "include", headers: { ...recruitingHeaders(), ...init.headers },
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || `Request failed (${response.status})`);
  return body;
}

export function ScoutPresentationActions({ scoutId }: { scoutId: number }) {
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [packs, setPacks] = useState<Pack[]>([]);
  const [selected, setSelected] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [importedId, setImportedId] = useState<number | null>(null);

  async function print() {
    setError(""); setMessage("");
    const win = window.open("", "_blank");
    if (!win) { setError("Allow pop-ups for this site, then try Print again."); return; }
    win.opener = null;
    win.document.body.textContent = "Loading the complete saved scout…";
    setBusy(true);
    try {
      const snapshot = await loadScoutSnapshot(scoutId);
      win.document.open(); win.document.write(scoutPrintHtml(snapshot)); win.document.close();
      win.focus(); win.print();
      setMessage("Print view opened. Choose Save as PDF in your print dialog if needed.");
    } catch (e) {
      win.close(); setError(e instanceof Error ? e.message : "Could not load the complete scout.");
    } finally { setBusy(false); }
  }

  async function choosePack() {
    setError(""); setMessage(""); setBusy(true);
    try {
      setPacks(await packRequest()); setSelected(""); setOpen(true);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load presentation packs."); }
    finally { setBusy(false); }
  }

  async function importScout() {
    if (!selected) return;
    setBusy(true); setError(""); setImportedId(null);
    try {
      // Refetch the destination before appending and condition the update on its
      // exact description so another session's edits cannot silently disappear.
      const [pack, snapshot] = await Promise.all([
        packRequest(`/${selected}`) as Promise<Pack>, loadScoutSnapshot(scoutId),
      ]);
      const description = [pack.description, scoutSnapshotText(snapshot)].filter(Boolean).join("\n\n");
      await packRequest(`/${selected}`, { method: "PUT", body: JSON.stringify({
        description, expected_description: pack.description,
        ...(pack.role_title ? {} : { role_title: snapshot.scout.roleTitle }),
      }) });
      setImportedId(Number(selected)); setOpen(false);
      setMessage("Saved scout snapshot imported. Existing candidates and notes were preserved.");
    } catch (e) { setError(e instanceof Error ? e.message : "Scout import failed."); }
    finally { setBusy(false); }
  }

  return <section className="mb-5 rounded-lg border border-border p-4" aria-label="Scout presentation tools">
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" disabled={busy} onClick={print}><Printer className="mr-2 h-4 w-4" />Print scout / PDF</Button>
      <Button variant="outline" disabled={busy} onClick={choosePack}><PackagePlus className="mr-2 h-4 w-4" />Import into presentation pack</Button>
    </div>
    <p className="mt-2 text-xs text-muted-foreground">Uses saved scout data across all tabs. Save your edits first. Imports are dated snapshots, not live links, and do not copy candidate resumes.</p>
    {message && <p role="status" className="mt-2 text-sm">{message} {importedId && <Link href={`/app/candidate-packs/${importedId}`} className="underline">Open presentation pack</Link>}</p>}
    {!open && error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
    <Dialog open={open} onOpenChange={value => { if (!busy) setOpen(value); }}>
      <DialogContent><DialogHeader><DialogTitle>Import saved scout</DialogTitle>
        <DialogDescription>Append the role brief, performance description, accomplishments, qualifications, weights and interview bank to a pack. Existing content stays intact. Review before sharing with a client.</DialogDescription></DialogHeader>
        {packs.length ? <>
          <label htmlFor="scout-pack">Presentation pack</label>
          <select id="scout-pack" className="w-full rounded border bg-background p-2" value={selected} onChange={e => setSelected(e.target.value)} disabled={busy}>
            <option value="">Choose a pack</option>{packs.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <Button onClick={importScout} disabled={busy || !selected}>{busy ? "Importing…" : "Import scout snapshot"}</Button>
        </> : <p>No presentation packs yet. <Link href="/app/candidate-packs" className="underline">Create a pack</Link>, then return here.</p>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </DialogContent>
    </Dialog>
  </section>;
}