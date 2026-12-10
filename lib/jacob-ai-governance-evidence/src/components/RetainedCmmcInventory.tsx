import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { apiHeaders, getApiBase } from "@/lib/api";

type Retained = { id: string; projectId: string; sourceHash: string; htmlHash: string };
export function RetainedCmmcInventory({ projectId }: { projectId: string }) {
  const qc = useQueryClient();
  const currentProject = useRef(projectId);
  currentProject.current = projectId;
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<Retained | null>(null);
  const [error, setError] = useState<{ projectId: string; message: string } | null>(null);
  async function save() {
    if (!projectId || busy) return;
    const requestedProject = projectId;
    setBusy(true); setError(null);
    try {
      const response = await fetch(`${getApiBase()}/api/governance-report-workspaces/cmmc-inventory`, {
        method: "POST", headers: { ...apiHeaders(), "Content-Type": "application/json" },
        credentials: "omit", body: JSON.stringify({ projectId: Number(requestedProject) }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? `Retention unavailable (${response.status}).`);
      if (result.status !== "DRAFT" || result.scope !== "local-owner-project" ||
          typeof result.id !== "string" || !/^[a-f0-9-]{36}$/i.test(result.id) ||
          typeof result.sourceSnapshotSha256 !== "string" || !/^[a-f0-9]{64}$/.test(result.sourceSnapshotSha256) ||
          typeof result.htmlSha256 !== "string" || !/^[a-f0-9]{64}$/.test(result.htmlSha256))
        throw new Error("The server did not confirm an owner-scoped retained draft.");
      if (currentProject.current !== requestedProject) return;
      setSaved({ id: result.id, projectId: requestedProject, sourceHash: result.sourceSnapshotSha256, htmlHash: result.htmlSha256 });
      await qc.invalidateQueries({ queryKey: ["governance-report-workspaces"] });
    } catch (e) {
      setError({ projectId: requestedProject, message: e instanceof Error ? e.message : "Draft retention was not confirmed." });
    } finally { setBusy(false); }
  }
  async function download() {
    if (!saved || saved.projectId !== projectId || busy) return;
    const requestedProject = projectId;
    setBusy(true); setError(null);
    try {
      const response = await fetch(`${getApiBase()}/api/governance-report-workspaces/${encodeURIComponent(saved.id)}/export`, {
        headers: apiHeaders(), credentials: "omit", cache: "no-store",
      });
      if (!response.ok) throw new Error(`Retained export unavailable (${response.status}).`);
      if (!response.headers.get("content-type")?.startsWith("text/html")) throw new Error("Unexpected retained document type.");
      const bytes = await response.arrayBuffer();
      const digest = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
        .map(byte => byte.toString(16).padStart(2, "0")).join("");
      if (digest !== saved.htmlHash) throw new Error("Retained document checksum mismatch; download blocked.");
      if (currentProject.current !== requestedProject) return;
      const url = URL.createObjectURL(new Blob([bytes], { type: "text/html" }));
      const link = document.createElement("a");
      link.href = url; link.download = `cmmc-retained-inventory-${saved.id}.html`;
      document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url);
    } catch (e) {
      setError({ projectId: requestedProject, message: e instanceof Error ? e.message : "Retained export unavailable." });
    } finally { setBusy(false); }
  }
  return <section className="w-full space-y-2 text-xs" aria-label="Retained local CMMC inventory">
    <button type="button" onClick={save} disabled={!projectId || busy}
      className="rounded border border-border px-3 py-2 disabled:opacity-50">
      {busy ? "Processing retained draft…" : "Retain local evidence draft"}
    </button>
    <p className="text-muted-foreground">Requires the verified local Hub installation-operator session. Retains only this owner's project evidence metadata and review states, not a compliance determination.</p>
    {saved?.projectId === projectId && <div role="status">
      <p>Local inventory retained as DRAFT — NOT ASSESSED.</p>
      <p className="break-all">Source snapshot SHA-256: {saved.sourceHash}</p>
      <button type="button" onClick={download} disabled={busy} className="underline">Download retained draft</button>
    </div>}
    {error?.projectId === projectId && <p role="alert" className="text-red-300">{error.message}</p>}
  </section>;
}
