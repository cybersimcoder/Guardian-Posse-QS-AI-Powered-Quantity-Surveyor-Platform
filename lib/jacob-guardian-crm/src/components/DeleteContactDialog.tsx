import { useState, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { crmFetch } from "@/lib/crm-api";

export type DeletableContact = {
  id: number;
  firstName: string;
  lastName: string;
  email?: string | null;
  company?: string | null;
};

export function DeleteContactDialog({
  contact,
  open,
  onOpenChange,
  onDeleted,
}: {
  contact: DeletableContact | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted?: () => void;
}) {
  const qc = useQueryClient();
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) setError(null);
  }, [open, contact?.id]);

  async function handleDelete() {
    if (!contact) return;
    setDeleting(true);
    setError(null);
    try {
      const res = await crmFetch(`/api/crm/contacts/${contact.id}`, { method: "DELETE" });
      if (!res.ok) {
        const body = await res.json().catch(() => ({})) as { error?: string };
        setError(body.error ?? `Unable to delete contact (HTTP ${res.status}).`);
        return;
      }
      await qc.invalidateQueries({
        predicate: q => Array.isArray(q.queryKey) && typeof q.queryKey[0] === "string" && q.queryKey[0].startsWith("/api/crm/"),
      });
      onOpenChange(false);
      onDeleted?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to delete contact. Please try again.");
    } finally {
      setDeleting(false);
    }
  }

  const fullName = contact ? `${contact.firstName} ${contact.lastName}`.trim() : "";

  return (
    <Dialog open={open} onOpenChange={next => { if (!deleting) onOpenChange(next); }}>
      <DialogContent className="max-w-md border-border rounded-none">
        <DialogHeader className="text-left">
          <DialogTitle className="text-sm font-bold font-mono tracking-wider uppercase flex items-center gap-2 text-red-400">
            <Trash2 className="w-4 h-4" aria-hidden="true" />
            Delete Contact
          </DialogTitle>
          <DialogDescription className="text-xs font-mono text-muted-foreground">
            Remove a duplicate or unneeded contact record from Contacts.
          </DialogDescription>
        </DialogHeader>

        {contact && (
          <div className="space-y-3 text-sm">
            <div className="border border-border/60 bg-background/50 p-3 space-y-0.5">
              <div className="font-medium text-foreground">{fullName}</div>
              {contact.email && <div className="text-xs font-mono text-muted-foreground">{contact.email}</div>}
              {contact.company && <div className="text-xs text-muted-foreground">{contact.company}</div>}
            </div>

            <p className="text-xs text-muted-foreground leading-relaxed">
              This permanently deletes this contact and records <span className="font-mono">contact.deleted</span> in the CRM audit log.
              Contacts with linked deals, meetings, or work orders are protected from deletion.
            </p>

            {error && (
              <div role="alert" className="text-xs text-red-400 font-mono border border-red-700/40 bg-red-950/30 p-2.5">
                {error}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={deleting}
                className="font-mono rounded-none"
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                onClick={() => void handleDelete()}
                disabled={deleting}
                data-testid="button-confirm-delete-contact"
                className="font-mono rounded-none gap-2"
              >
                {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                {deleting ? "Deleting…" : "Delete Contact"}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
