import { useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/** Compact presentation only. The API remains the authority for every decision. */
export function ScopedActionDialog(props: {
  open: boolean; onClose: () => void; bindingKey: string; title: string;
  description: string; details: Record<string, string>; expiresAt: number;
  onAllow: () => Promise<void> | void; onDeny?: () => Promise<void> | void;
  allowLabel?: string; denyLabel?: string;
}) {
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const locked = useRef(false);
  const bound = useRef(props.bindingKey);
  useEffect(() => {
    if (!props.open) return;
    bound.current = props.bindingKey; setError(null); setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [props.open]); // bind the reviewed snapshot, never renew its deadline on rerender
  const invalid = !Number.isFinite(props.expiresAt) || now >= props.expiresAt || bound.current !== props.bindingKey;
  async function decide(allow: boolean) {
    if (locked.current || error || invalid || Date.now() >= props.expiresAt || bound.current !== props.bindingKey) return;
    locked.current = true; setBusy(true); setError(null);
    try {
      if (allow) await props.onAllow(); else await props.onDeny?.();
      props.onClose();
    } catch { setError("The outcome could not be confirmed. Refresh the retained status or receipt before trying again."); }
    finally { locked.current = false; setBusy(false); }
  }
  return <Dialog open={props.open} onOpenChange={open => { if (!open && !busy) props.onClose(); }}>
    <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
      <DialogHeader><DialogTitle>{props.title}</DialogTitle><DialogDescription>{props.description}</DialogDescription></DialogHeader>
      <p className="text-xs text-muted-foreground">One exact action · current permissions still apply · no blanket authorization</p>
      <details className="rounded border border-border p-3 text-xs">
        <summary className="cursor-pointer font-medium">Review action details</summary>
        <dl className="mt-3 space-y-2">{Object.entries(props.details).map(([label, value]) =>
          <div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="break-all">{value}</dd></div>)}</dl>
      </details>
      {invalid && <p role="alert" className="text-sm text-amber-500">This request expired or changed. Close it and review a fresh request.</p>}
      {error && <p role="alert" className="text-sm text-amber-500">{error}</p>}
      <DialogFooter>
        <button type="button" className="rounded border border-border px-4 py-2 text-sm" disabled={busy || invalid || !!error} onClick={() => void decide(false)}>{props.denyLabel ?? "Deny"}</button>
        <button type="button" className="rounded bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50" disabled={busy || invalid || !!error} onClick={() => void decide(true)}>{busy ? "Recording…" : props.allowLabel ?? "Allow once"}</button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
