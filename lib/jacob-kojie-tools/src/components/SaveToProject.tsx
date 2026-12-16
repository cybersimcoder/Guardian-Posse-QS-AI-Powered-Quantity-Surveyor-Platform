import { useState, useEffect, useRef } from "react";
import {
  Save, CheckCircle2, Loader2, X, FolderOpen,
  ExternalLink, FileText, ChevronDown, Search, RefreshCw,
} from "lucide-react";
import { saveCalcSession, fetchUserProjects, CalcSessionPayload, GuardianProject } from "@/lib/calcSessions";
import { useCalcParams } from "@/lib/useCalcParams";

interface SaveToProjectProps {
  tool:      string;
  toolLabel: string;
  inputs:    Record<string, any>;
  outputs:   Record<string, any>;
  resultSummary?: string;
}

type State = "idle" | "open" | "saving" | "saved" | "error";

const LS_EMAIL   = "kojie_user_email";
const LS_PROJ_ID = "kojie_last_project_id";
const LS_PROJ_NM = "kojie_last_project_name";

function reportUrl(projId: string | number) {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  return `${origin}/guardian-qs/projects/${projId}/report`;
}

function ls(key: string) {
  try { return localStorage.getItem(key) ?? ""; } catch { return ""; }
}
function lsSet(key: string, val: string) {
  try { localStorage.setItem(key, val); } catch {}
}

export default function SaveToProject({ tool, toolLabel, inputs, outputs, resultSummary }: SaveToProjectProps) {
  const params         = useCalcParams();
  const linkedProjId   = params.projectId ?? "";
  const linkedProjName = params.projectName ?? "";
  const isLinked       = !!linkedProjId;

  const [state,      setState]      = useState<State>("idle");
  const [email,      setEmail]      = useState(() => ls(LS_EMAIL));
  const [label,      setLabel]      = useState(resultSummary ?? "");
  const [projects,   setProjects]   = useState<GuardianProject[]>([]);
  const [loading,    setLoading]    = useState(false);
  const [fetchedFor, setFetchedFor] = useState("");
  const [dropOpen,   setDropOpen]   = useState(false);
  const [search,     setSearch]     = useState("");
  const dropRef = useRef<HTMLDivElement>(null);

  const [selId,   setSelId]   = useState(() => isLinked ? linkedProjId   : ls(LS_PROJ_ID));
  const [selName, setSelName] = useState(() => isLinked ? linkedProjName : ls(LS_PROJ_NM));

  async function loadProjects(forEmail: string) {
    if (!forEmail.trim() || forEmail === fetchedFor) return;
    setLoading(true);
    const list = await fetchUserProjects(forEmail);
    setProjects(list);
    setFetchedFor(forEmail);
    setLoading(false);

    if (list.length > 0 && !selId) {
      const first = list[0];
      setSelId(String(first.id));
      setSelName(first.name);
    }
  }

  useEffect(() => {
    if (state === "open" && email && !isLinked) {
      loadProjects(email);
    }
  }, [state]);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (dropRef.current && !dropRef.current.contains(e.target as Node)) {
        setDropOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  function pickProject(p: GuardianProject) {
    setSelId(String(p.id));
    setSelName(p.name);
    setDropOpen(false);
    setSearch("");
    lsSet(LS_PROJ_ID, String(p.id));
    lsSet(LS_PROJ_NM, p.name);
  }

  async function handleSave() {
    const projId = isLinked ? linkedProjId : selId;
    if (!projId || isNaN(Number(projId))) {
      alert("Select a project — or enter your email to load your Guardian QS projects.");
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
      if (email.trim()) lsSet(LS_EMAIL, email.trim());
      setState("saved");
      setTimeout(() => setState("idle"), 8000);
    } else {
      setState("error");
      setTimeout(() => setState("idle"), 3000);
    }
  }

  if (state === "saved") {
    const savedId = isLinked ? linkedProjId : selId;
    return (
      <div className="rounded-xl border border-green-500/30 bg-green-500/5 p-4 space-y-3">
        <div className="flex items-center gap-2 text-green-400 text-sm font-mono">
          <CheckCircle2 className="w-4 h-4" />
          Saved to Calculation Report — {selName || `Project #${savedId}`}
        </div>
        <a
          href={reportUrl(savedId)}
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
        Save failed — check your project selection and try again.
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
    const filtered = projects.filter(p =>
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      (p.clientName ?? "").toLowerCase().includes(search.toLowerCase())
    );

    return (
      <div className="rounded-xl border border-primary/30 bg-card p-5 space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="space-y-0.5">
            <span className="text-sm font-mono tracking-widest text-primary uppercase">Save to Calculation Report</span>
            <p className="text-[13px] text-muted-foreground">Builds a printable professional engineering report in Guardian QS.</p>
          </div>
          <button onClick={() => setState("idle")} className="text-muted-foreground hover:text-foreground">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3">
          {/* Project selector */}
          {isLinked ? (
            <div className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg bg-primary/8 border border-primary/25">
              <FolderOpen className="w-4 h-4 text-primary flex-shrink-0" />
              <div>
                <p className="text-sm font-bold text-foreground leading-tight">
                  {linkedProjName || `Project #${linkedProjId}`}
                </p>
                {linkedProjName && (
                  <p className="text-[13px] text-muted-foreground font-mono">Project #{linkedProjId}</p>
                )}
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-xs text-muted-foreground mb-1.5">
                Project <span className="text-red-400">*</span>
              </label>

              {projects.length > 0 ? (
                <div className="relative" ref={dropRef}>
                  <button
                    onClick={() => setDropOpen(o => !o)}
                    className="w-full flex items-center justify-between px-3 py-2.5 bg-input border border-border rounded-lg text-sm text-foreground hover:border-primary/50 transition-colors"
                  >
                    <span className={selName ? "text-foreground" : "text-muted-foreground/50"}>
                      {selName
                        ? <span className="flex items-center gap-2"><FolderOpen className="w-3.5 h-3.5 text-primary" />{selName}</span>
                        : "Select a project…"
                      }
                    </span>
                    <ChevronDown className={`w-3.5 h-3.5 text-muted-foreground transition-transform ${dropOpen ? "rotate-180" : ""}`} />
                  </button>

                  {dropOpen && (
                    <div className="absolute z-50 mt-1 w-full rounded-xl border border-border bg-card shadow-2xl overflow-hidden">
                      <div className="p-2 border-b border-border">
                        <div className="flex items-center gap-2 px-2 py-1.5 rounded-lg bg-input border border-border">
                          <Search className="w-3.5 h-3.5 text-muted-foreground" />
                          <input
                            autoFocus
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            placeholder="Search projects…"
                            className="flex-1 text-xs bg-transparent outline-none text-foreground placeholder:text-muted-foreground/50"
                          />
                        </div>
                      </div>
                      <div className="max-h-48 overflow-y-auto">
                        {filtered.length === 0 ? (
                          <p className="px-4 py-3 text-xs text-muted-foreground">No projects match</p>
                        ) : filtered.map(p => (
                          <button
                            key={p.id}
                            onClick={() => pickProject(p)}
                            className={`w-full text-left px-4 py-2.5 hover:bg-muted/60 transition-colors flex items-center gap-2.5 ${
                              String(p.id) === selId ? "bg-primary/10" : ""
                            }`}
                          >
                            <FolderOpen className={`w-3.5 h-3.5 flex-shrink-0 ${String(p.id) === selId ? "text-primary" : "text-muted-foreground"}`} />
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-foreground leading-tight truncate">{p.name}</p>
                              <p className="text-[13px] text-muted-foreground font-mono">
                                #{p.id}{p.clientName ? ` · ${p.clientName}` : ""} · {p.status}
                              </p>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <p className="text-xs text-muted-foreground flex-1">
                    {loading
                      ? "Loading your projects…"
                      : fetchedFor
                        ? "No projects found — enter your email to try again"
                        : "Enter your email below to auto-load projects"
                    }
                  </p>
                  {loading && <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />}
                  {!loading && fetchedFor && (
                    <button
                      onClick={() => { setFetchedFor(""); loadProjects(email); }}
                      className="text-[13px] text-primary hover:underline flex items-center gap-1"
                    >
                      <RefreshCw className="w-3 h-3" /> Retry
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Email */}
          <div>
            <label className="block text-xs text-muted-foreground mb-1">Your Email</label>
            <div className="flex gap-2">
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                onBlur={() => { if (email && email !== fetchedFor) loadProjects(email); }}
                placeholder="name@example.com"
                className="flex-1 bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50"
              />
              {email && email !== fetchedFor && !loading && (
                <button
                  onClick={() => loadProjects(email)}
                  className="px-3 py-2 rounded-lg bg-primary/10 border border-primary/30 text-primary text-xs font-bold hover:bg-primary/20 transition-colors whitespace-nowrap"
                >
                  Load Projects
                </button>
              )}
              {loading && (
                <div className="px-3 py-2 flex items-center">
                  <Loader2 className="w-4 h-4 animate-spin text-primary" />
                </div>
              )}
            </div>
            <p className="text-[13px] text-muted-foreground mt-1">Shown as analyst on report. Used to auto-load your Guardian QS projects.</p>
          </div>

          {/* Label */}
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
        </div>

        <button
          onClick={handleSave}
          disabled={!isLinked && !selId}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-primary text-background text-sm font-bold hover:bg-primary/90 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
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
        : selName
          ? `Add to Report — ${selName}`
          : "Save to Calculation Report"
      }
    </button>
  );
}
