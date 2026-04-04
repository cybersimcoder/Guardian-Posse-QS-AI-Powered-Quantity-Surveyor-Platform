import { useState } from "react";
import { Save, CheckCircle2, Loader2, X, FolderOpen, ExternalLink, FileText } from "lucide-react";
import { saveCalcSession, CalcSessionPayload } from "@/lib/calcSessions";
import { useCalcParams } from "@/lib/useCalcParams";

interface SaveToProjectProps {
  tool:      string;
  toolLabel: string;
  inputs:    Record<string, any>;
  outputs:   Record<string, any>;
  /** Auto-generated label, e.g. "C-14 PASS 56.8%" */
  resultSummary?: string;
}

type State = "idle" | "open" | "saving" | "saved" | "error";

function reportUrl(projId: string) {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  return `${origin}/guardian-qs/projects/${projId}/report`;
}

export default function SaveToProject({ tool, toolLabel, inputs, outputs, resultSummary }: SaveToProjectProps) {
  const params      = useCalcParams();
  const linkedProjId   = params.projectId ?? "";
  const linkedProjName = params.projectName ?? "";
  const isLinked = !!linkedProjId;

  const [state,    setState]    = useState<State>("idle");
  const [projId,   setProjId]   = useState(linkedProjId);
  const [email,    setEmail]    = useState(() => {
    try { return localStorage.getItem("kojie_user_email") ?? ""; } catch { return ""; }
  });
  const [label,    setLabel]    = useState(resultSummary ?? "");

  async function handleSave() {
    if (!projId || isNaN(Number(projId))) {
      alert("Enter a valid Project ID (found on your Guardian QS project page).");
      return;
    }
    setState("saving");

    const payload: CalcSessionPayload = {
      projectId:    Number(projId),
      userEmail:    email.trim(),
      tool,
      toolLabel,
      sessionLabel: label.trim() || resultSummary || toolLabel,
      inputs,
      outputs,
    };

    const result = await saveCalcSession(payload);
    if (result.ok) {
      if (email.trim()) {
        try { localStorage.setItem("kojie_user_email", email.trim()); } catch {}
      }
      setState("saved");
      setTimeout(() => setState("idle"), 8000);
    } else {
      setState("error");
      setTimeout(() => setState("idle"), 3000);
    }
  }

  if (state === "saved") {
    return (
      <div className="rounded-xl border border-green-500/30 bg-green-500/5 p-4 space-y-3">
        <div className="flex items-center gap-2 text-green-400 text-sm font-mono">
          <CheckCircle2 className="w-4 h-4" />
          Saved to Calculation Report — Project #{projId}
        </div>
        <a
          href={reportUrl(projId)}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2 w-full justify-center px-4 py-2 rounded-lg border border-green-500/40 bg-green-500/10 text-green-300 text-sm font-bold hover:bg-green-500/20 transition-colors"
        >
          <FileText className="w-4 h-4" />
          View &amp; Print Report
          <ExternalLink className="w-3 h-3 opacity-60" />
        </a>
      </div>
    );
  }

  if (state === "error") {
    return (
      <div className="flex items-center gap-2 px-4 py-2 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm font-mono">
        <X className="w-4 h-4" />
        Save failed — check your project ID and try again.
      </div>
    );
  }

  if (state === "saving") {
    return (
      <div className="flex items-center gap-2 px-4 py-2 rounded-lg border border-primary/20 bg-primary/5 text-primary text-sm font-mono">
        <Loader2 className="w-4 h-4 animate-spin" />
        Saving to report…
      </div>
    );
  }

  if (state === "open") {
    return (
      <div className="rounded-xl border border-primary/30 bg-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="space-y-0.5">
            <span className="text-sm font-mono tracking-widest text-primary uppercase">Save to Calculation Report</span>
            <p className="text-[10px] text-muted-foreground">Builds a printable professional engineering report in Guardian QS.</p>
          </div>
          <button onClick={() => setState("idle")} className="text-muted-foreground hover:text-foreground">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3">
          {isLinked ? (
            <div className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg bg-primary/8 border border-primary/25">
              <FolderOpen className="w-4 h-4 text-primary flex-shrink-0" />
              <div>
                <p className="text-sm font-bold text-foreground leading-tight">
                  {linkedProjName || `Project #${linkedProjId}`}
                </p>
                {linkedProjName && (
                  <p className="text-[10px] text-muted-foreground font-mono">Project #{linkedProjId}</p>
                )}
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Project ID <span className="text-red-400">*</span></label>
              <input
                type="number"
                value={projId}
                onChange={e => setProjId(e.target.value)}
                placeholder="e.g. 1"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50"
              />
              <p className="text-xs text-muted-foreground mt-1">Found in your Guardian QS project URL.</p>
            </div>
          )}

          <div>
            <label className="block text-xs text-muted-foreground mb-1">Entry Label</label>
            <input
              type="text"
              value={label}
              onChange={e => setLabel(e.target.value)}
              placeholder={resultSummary ?? toolLabel}
              className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50"
            />
          </div>

          <div>
            <label className="block text-xs text-muted-foreground mb-1">Your Email (optional — shown as analyst on report)</label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50"
            />
          </div>
        </div>

        <button
          onClick={handleSave}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-primary text-background text-sm font-bold hover:bg-primary/90 transition-colors"
        >
          <Save className="w-4 h-4" />
          Add to Report
        </button>
      </div>
    );
  }

  return (
    <button
      onClick={() => setState("open")}
      className="flex items-center gap-2 px-4 py-2 rounded-lg border border-primary/30 bg-primary/5 text-primary text-sm font-mono hover:bg-primary/10 transition-colors"
    >
      <FileText className="w-4 h-4" />
      {isLinked
        ? `Add to Report — ${linkedProjName || `Project #${linkedProjId}`}`
        : "Save to Calculation Report"}
    </button>
  );
}
