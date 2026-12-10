import { useState, useEffect } from "react";
import { Mail, CheckCircle, Loader2, X } from "lucide-react";

const BASE = (import.meta as any).env?.BASE_URL?.replace(/\/$/, "") ?? "";
const API_BASE = import.meta.env.PROD ? "" : BASE.replace("/kojie-tools", "/api-server");

interface Props {
  hasResult: boolean;
  source: string;
}

export default function CalcLeadCapture({ hasResult, source }: Props) {
  const [visible, setVisible] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");

  useEffect(() => {
    if (!hasResult || dismissed) return;
    const key = `kojie_lead_shown_${source}`;
    if (sessionStorage.getItem(key)) return;
    const t = setTimeout(() => {
      setVisible(true);
      sessionStorage.setItem(key, "1");
    }, 1800);
    return () => clearTimeout(t);
  }, [hasResult, dismissed, source]);

  if (!visible || dismissed) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;
    setStatus("loading");
    try {
      const res = await fetch(`${API_BASE}/api/leads`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, source: `calc_${source}` }),
      });
      if (!res.ok) throw new Error("Failed");
      if (typeof (window as any).fbq === "function") {
        (window as any).fbq("track", "Lead");
      }
      setStatus("success");
    } catch {
      setStatus("error");
    }
  };

  if (status === "success") {
    return (
      <div className="mt-6 flex items-center gap-3 p-4 rounded-xl bg-primary/5 border border-primary/20 animate-in fade-in slide-in-from-bottom-2 duration-400">
        <CheckCircle className="w-5 h-5 text-primary shrink-0" />
        <div>
          <p className="text-sm font-bold text-foreground">You're on the list.</p>
          <p className="text-xs text-muted-foreground">We'll be in touch with platform news, new tools, and engineering updates.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-6 p-4 rounded-xl bg-primary/5 border border-primary/20 animate-in fade-in slide-in-from-bottom-2 duration-400">
      <div className="flex items-start justify-between gap-2 mb-3">
        <div>
          <p className="text-sm font-bold text-foreground flex items-center gap-1.5">
            <Mail className="w-3.5 h-3.5 text-primary" />
            Want to save this result?
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">
            Request commercial access to the platform and calculator bundle, and receive engineering updates.
          </p>
        </div>
        <button
          onClick={() => setDismissed(true)}
          className="text-muted-foreground hover:text-foreground transition-colors shrink-0 mt-0.5"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          type="email"
          required
          placeholder="your@email.com"
          value={email}
          onChange={e => setEmail(e.target.value)}
          className="flex-1 px-3 py-2 rounded-lg bg-background border border-border text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary/60 transition-colors"
        />
        <button
          type="submit"
          disabled={status === "loading"}
          className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-bold hover:opacity-90 transition-opacity disabled:opacity-60 flex items-center gap-1.5 whitespace-nowrap"
        >
          {status === "loading" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />}
          Get Updates
        </button>
      </form>
      {status === "error" && <p className="text-xs text-red-400 mt-1">Something went wrong — try again.</p>}
    </div>
  );
}
