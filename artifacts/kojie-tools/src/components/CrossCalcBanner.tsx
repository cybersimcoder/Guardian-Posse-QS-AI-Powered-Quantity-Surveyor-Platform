import { useState } from "react";
import { Link2, ArrowRight, X } from "lucide-react";

interface Props {
  tool: string;
  detail: string;
  onLoad: () => void;
  storageKey: string;
}

export default function CrossCalcBanner({ tool, detail, onLoad, storageKey }: Props) {
  const [dismissed, setDismissed] = useState(() => {
    try { return !!sessionStorage.getItem(storageKey); } catch { return false; }
  });

  if (dismissed) return null;

  function handleLoad() {
    onLoad();
    dismiss();
  }

  function dismiss() {
    try { sessionStorage.setItem(storageKey, "1"); } catch {}
    setDismissed(true);
  }

  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-secondary/10 border border-secondary/25 animate-in fade-in slide-in-from-top-2 duration-300 mb-4">
      <div className="flex items-center gap-2.5 flex-1 min-w-0">
        <Link2 className="w-3.5 h-3.5 text-secondary shrink-0" />
        <div className="min-w-0">
          <p className="text-xs font-bold text-foreground leading-tight">
            {tool} result available
          </p>
          <p className="text-xs text-muted-foreground truncate">{detail}</p>
        </div>
      </div>
      <div className="flex items-center gap-3 shrink-0">
        <button
          onClick={handleLoad}
          className="flex items-center gap-1 text-xs font-bold text-secondary hover:opacity-80 transition-opacity whitespace-nowrap"
        >
          Load <ArrowRight className="w-3 h-3" />
        </button>
        <button
          onClick={dismiss}
          className="text-muted-foreground hover:text-foreground transition-colors"
          aria-label="Dismiss"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
