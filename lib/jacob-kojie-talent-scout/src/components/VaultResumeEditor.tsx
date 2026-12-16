import { useEffect, useRef, useState } from "react";
import { Pencil, Trash2, Loader2 } from "lucide-react";
import { ownerKey } from "@/lib/recruiting-forward-plan";
import {
  updateVaultResumeMetadata, deleteVaultResume,
  type VaultSource, type VaultResumeMetadata, type VaultResumeDeletion,
} from "@/lib/api";

export function VaultResumeEditor({ source, id, filename, notes, onSaved, onDeleted }: {
  source: VaultSource; id: number | string; filename: string; notes: string;
  onSaved: (m: VaultResumeMetadata) => void; onDeleted: (r: VaultResumeDeletion) => void;
}) {
  const [name, setName] = useState(filename);
  const [text, setText] = useState(notes);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const owner = ownerKey();
  const ownerRef = useRef(owner);
  ownerRef.current = owner;
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const trimmed = name.trim();
  const dirty = name !== filename || text !== notes;
  const invalid = trimmed.length === 0 || trimmed.length > 200 || text.length > 8000;
  const busy = saving || deleting;

  async function save() {
    if (invalid || busy) return;
    const startOwner = ownerRef.current;
    setSaving(true); setSaveError(null); setSaved(false);
    const input: { filename?: string; notes?: string } = {};
    if (trimmed !== filename) input.filename = trimmed;
    if (text !== notes) input.notes = text;
    try {
      const r = await updateVaultResumeMetadata(source, id, input);
      if (!mounted.current || ownerRef.current !== startOwner) return;
      setName(r.metadata.filename); setText(r.metadata.notes); setSaved(true);
      onSaved(r.metadata);
    } catch (e: any) {
      if (mounted.current && ownerRef.current === startOwner) setSaveError(e?.message ?? "Could not save changes");
    } finally {
      if (mounted.current) setSaving(false);
    }
  }

  async function remove() {
    if (busy) return;
    const startOwner = ownerRef.current;
    setDeleting(true); setDeleteError(null);
    try {
      const r = await deleteVaultResume(source, id);
      if (!mounted.current || ownerRef.current !== startOwner) return;
      onDeleted(r);
    } catch (e: any) {
      if (mounted.current && ownerRef.current === startOwner) setDeleteError(e?.message ?? "Could not remove this document");
    } finally {
      if (mounted.current) setDeleting(false);
    }
  }

  return (
    <div className="space-y-3" data-testid="vault-editor">
      <label className="block text-xs text-muted-foreground">
        Vault display name
        <input data-testid="input-vault-name" value={name} maxLength={200}
          onChange={(e) => { setName(e.target.value); setSaved(false); }}
          className="mt-1 w-full rounded border border-border bg-background px-2 py-1.5 text-sm text-foreground" />
      </label>
      <p className="text-[11px] text-muted-foreground/70">Changes only the name shown in the Vault, not historical submission names.</p>
      <label className="block text-xs text-muted-foreground">
        Saved notes
        <textarea data-testid="input-vault-notes" value={text} rows={4} maxLength={8000}
          onChange={(e) => { setText(e.target.value); setSaved(false); }}
          className="mt-1 w-full rounded border border-border bg-background px-2 py-1.5 text-sm text-foreground" />
      </label>
      {saveError && <div role="alert" data-testid="error-vault-save" className="p-2 rounded border border-destructive/40 bg-destructive/10 text-sm text-destructive">{saveError}</div>}
      {saved && !dirty && <div data-testid="text-vault-saved" className="text-xs text-teal-400">Saved.</div>}
      <div className="flex items-center gap-2">
        <button data-testid="button-vault-save" onClick={save} disabled={!dirty || invalid || busy}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-primary text-primary-foreground text-sm disabled:opacity-50">
          {saving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Pencil className="w-3 h-3" />} Save
        </button>
        {!confirming && (
          <button data-testid="button-vault-delete" onClick={() => { setConfirming(true); setDeleteError(null); }} disabled={busy}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-destructive/40 text-destructive text-sm disabled:opacity-50">
            <Trash2 className="w-3 h-3" /> Delete
          </button>
        )}
      </div>
      {confirming && (
        <div role="alertdialog" data-testid="confirm-vault-delete" className="p-3 rounded border border-destructive/40 bg-destructive/10 text-sm space-y-2">
          <p className="text-foreground">This removes this Vault document. Candidate and application history and any separately retained copies are kept.</p>
          {deleteError && <div role="alert" data-testid="error-vault-delete" className="text-destructive">{deleteError}</div>}
          <div className="flex gap-2">
            <button data-testid="button-vault-delete-confirm" onClick={remove} disabled={busy}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-destructive text-destructive-foreground text-sm disabled:opacity-50">
              {deleting && <Loader2 className="w-3 h-3 animate-spin" />} Remove from Vault
            </button>
            <button data-testid="button-vault-delete-cancel" onClick={() => setConfirming(false)} disabled={busy}
              className="px-3 py-1.5 rounded border border-border text-sm">Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}
