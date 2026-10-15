import { useEffect, useMemo, useRef, useState } from "react";
import {
  Search, Archive, FileText, Mail, Phone, Loader2, X, Copy, Check,
  User, Briefcase, Star, ExternalLink,
} from "lucide-react";
import { ownerKey } from "@/lib/recruiting-forward-plan";
import { AppLayout } from "@/components/layout/AppLayout";
import { CandidateCareerWorkspace } from "@/components/CandidateCareerWorkspace";
import { ResumeIntake } from "@/components/ResumeIntake";
import { StageBadge } from "@/components/ScoutPipelineTags";
import { Link } from "wouter";
import { VaultResumeEditor } from "@/components/VaultResumeEditor";
import { ApplicationResumeLink } from "@/components/ApplicationResumeLink";
import {
  searchVault, getVaultResume, matchVaultResumeJobs,
  type VaultResult, type VaultResumeMetadata, type VaultResumeDeletion, type VaultRecord, type VaultSource, type CandidateJobMatch, type VaultJobMatchResponse,
} from "@/lib/api";

type PipeFact = { id: number; stage: string; jobTitle: string | null; lastActivityAt: string };
export const pipelineOf = (r: VaultResult): PipeFact[] => r.pipeline ?? [];
export const isPersonalResume = (r: VaultResult): boolean =>
  r.source !== "scout" || r.isSelfApply === true || /^applied to\b/i.test(r.context ?? "");

export function VaultPipelineTags({ r }: { r: VaultResult }) {
  if (r.source === "primary") return <span data-testid="tag-personal" className="text-[10px] font-mono uppercase text-amber-300">Personal resume, not a candidate</span>;
  if (r.source === "application" || isPersonalResume(r)) return <span data-testid="tag-personal" className="text-[10px] font-mono uppercase text-sky-300">Self-application, not a prospect</span>;
  const p = pipelineOf(r);
  if (p.length === 0) return <span data-testid="tag-untracked" className="text-[10px] font-mono uppercase text-muted-foreground">Not in pipeline</span>;
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5" data-testid="tag-pipeline">
      {p.map((x) => (
        <span key={x.id} className="inline-flex items-center gap-1 text-[10px] text-muted-foreground">
          <StageBadge stage={x.stage} />{x.jobTitle ?? "No job title"}
        </span>
      ))}
      <Link href="/app/pipeline" className="text-[10px] text-primary hover:underline" onClick={(e) => e.stopPropagation()}>Pipeline</Link>
    </span>
  );
}

export function filterByStage(rs: VaultResult[], stage: string): VaultResult[] {
  if (stage === "all") return rs;
  if (stage === "personal") return rs.filter(isPersonalResume);
  if (stage === "untracked") return rs.filter((r) => !isPersonalResume(r) && pipelineOf(r).length === 0);
  return rs.filter((r) => !isPersonalResume(r) && pipelineOf(r).some((p) => p.stage === stage));
}

export default function ResumeVaultPage() {
  return <AppLayout><ResumeVault /></AppLayout>;
}

const SOURCE_META: Record<VaultSource, { label: string; cls: string }> = {
  scout: { label: "Scout", cls: "bg-teal-500/15 text-teal-300 border-teal-500/30" },
  primary: { label: "Primary", cls: "bg-amber-500/15 text-amber-300 border-amber-500/30" },
  application: { label: "Applied", cls: "bg-sky-500/15 text-sky-300 border-sky-500/30" },
};

function relTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  const s = Math.max(0, Math.floor((Date.now() - t) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)}d ago`;
  return new Date(t).toISOString().slice(0, 10);
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={() => {
        navigator.clipboard?.writeText(value).then(() => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1500);
        }).catch(() => {});
      }}
      className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
      title={`Copy ${label}`}
    >
      {copied ? <Check className="w-3 h-3 text-teal-400" /> : <Copy className="w-3 h-3" />}
      {copied ? "Copied" : value}
    </button>
  );
}

function ResumeVault() {
  const [query, setQuery] = useState("");
  const [skillsOnly, setSkillsOnly] = useState(false);
  const [debounced, setDebounced] = useState("");
  const [results, setResults] = useState<VaultResult[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<VaultResult | null>(null);
  const [stage, setStage] = useState("all");
  const [cleanupNotice, setCleanupNotice] = useState<string | null>(null);
  const owner = ownerKey();
  const ownerRef = useRef(owner);
  const sameOwner = ownerRef.current === owner;
  const displayResults = sameOwner ? results : [];
  const stages = Array.from(new Set(displayResults.filter((r) => !isPersonalResume(r)).flatMap((r) => pipelineOf(r).map((p) => p.stage)))).sort();
  const shown = filterByStage(displayResults, stage);

  // Debounce the query so we don't fire a request per keystroke.
  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(query), 300);
    return () => window.clearTimeout(id);
  }, [query]);

  // Account namespace: results/selection are cleared when the signed-in owner changes.
  const [tick, setTick] = useState(0);
  const [stale, setStale] = useState(false);
  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 30_000);
    return () => window.clearInterval(id);
  }, []);
  useEffect(() => {
    if (ownerRef.current === owner) return;
    ownerRef.current = owner;
    reqSeq.current++;
    setResults([]); setTotal(0); setSelected(null); setStage("all"); setCleanupNotice(null); setError(null); setStale(false); setLoading(true);
  }, [owner]);

  // Guard against out-of-order responses (query, account, or poll): only the newest request wins.
  const reqSeq = useRef(0);
  const lastKey = useRef("");
  useEffect(() => {
    const key = `${owner}|${debounced}|${skillsOnly}`;
    const background = lastKey.current === key && tick > 0;
    lastKey.current = key;
    const seq = ++reqSeq.current;
    if (!background) { setLoading(true); setResults([]); setTotal(0); }
    setError(null);
    searchVault(debounced, skillsOnly)
      .then((r) => {
        if (seq !== reqSeq.current || ownerRef.current !== owner) return;
        setResults(r.results);
        setTotal(r.total);
        setStale(false);
      })
      .catch((e: any) => {
        if (seq !== reqSeq.current) return;
        setError(e?.message ?? "Search failed");
        if (background) setStale(true); else { setResults([]); setTotal(0); }
      })
      .finally(() => {
        if (seq === reqSeq.current) setLoading(false);
      });
  }, [debounced, skillsOnly, tick, owner]);

  return (
    <div>
      <div className="flex items-start gap-3 mb-2">
        <div className="p-2 rounded-lg bg-primary/10 text-teal-400">
          <Archive className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-2xl font-semibold text-foreground">Resume Vault</h1>
          <Link href="/app/employees" className="text-xs text-primary hover:underline" data-testid="link-staffed-employees">Staffed Employees: people already deployed to clients</Link>
          <p className="text-sm text-muted-foreground">
            Search every resume on file — candidate uploads, your primary resume, and
            job-board applications — by name, email, phone, skill, filename, or any text.
          </p>
        </div>
      </div>

      <ResumeIntake />

      <div className="relative my-5">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder='Try a name, email, or skill — e.g. "RCT" or jane@…'
          className="w-full pl-10 pr-10 py-3 rounded-lg bg-card border border-border text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-primary/40"
        />
        {query && (
          <button
            onClick={() => setQuery("")}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            title="Clear"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
      <label className="inline-flex items-center gap-2 mb-4 text-sm text-muted-foreground cursor-pointer select-none">
        <input
          type="checkbox"
          checked={skillsOnly}
          onChange={(e) => setSkillsOnly(e.target.checked)}
          className="accent-primary"
        />
        <span>Skills only</span>
        <span className="text-xs text-muted-foreground/70">(search parsed resume skills, not general text)</span>
      </label>

      <label className="flex items-center gap-2 mb-4 text-sm text-muted-foreground">
        <span>Pipeline stage</span>
        <select data-testid="select-stage-filter" value={stage} onChange={(e) => setStage(e.target.value)}
          className="rounded border border-border bg-card px-2 py-1 text-sm text-foreground">
          <option value="all">All resumes</option>
          {stages.map((st) => <option key={st} value={st}>{st}</option>)}
          <option value="untracked">Not in pipeline</option>
          <option value="personal">Personal / self-application</option>
        </select>
      </label>

      <div className="flex items-center justify-between mb-3 text-xs text-muted-foreground">
        <span>
          {loading || !sameOwner ? "Searching…" : `${total} ${total === 1 ? "resume" : "resumes"}`}
          {!loading && debounced ? ` matching ${skillsOnly ? "skill “" : "“"}${debounced}”` : !loading ? " on file (most recent first)" : ""}
        </span>
        {loading && <Loader2 className="w-4 h-4 animate-spin" />}
      </div>

      {sameOwner && cleanupNotice && (
        <div role="status" data-testid="notice-vault-cleanup" className="p-4 rounded-lg border border-amber-500/40 bg-amber-500/10 text-sm text-amber-300 mb-4 flex justify-between gap-3">
          <span>{cleanupNotice}</span>
          <button data-testid="button-dismiss-cleanup" onClick={() => setCleanupNotice(null)} title="Dismiss"><X className="w-4 h-4" /></button>
        </div>
      )}

      {sameOwner && error && (
        <div role="alert" className="p-4 rounded-lg border border-destructive/40 bg-destructive/10 text-sm text-destructive mb-4">
          <strong>Vault search failed.</strong> {error}
          {stale && <span data-testid="text-stale"> Showing the last results loaded; they may be out of date. Retrying every 30 seconds.</span>}
        </div>
      )}

      {!loading && !error && shown.length === 0 && (
        <div className="p-10 text-center text-muted-foreground border border-dashed border-border rounded-lg">
          <FileText className="w-8 h-8 mx-auto mb-3 opacity-50" />
          {debounced
            ? <>{skillsOnly ? "No resumes list that parsed skill. Try another skill." : <>No resumes match “{debounced}”. Try a different name, email, or skill.</>}</>
            : <>No resumes on file yet. Uploads from scouts and applications will appear here.</>}
        </div>
      )}

      <div className="space-y-2">
        {shown.map((r) => (
          <ResultRow key={r.key} r={r} skillsOnly={skillsOnly && !!debounced} onOpen={() => setSelected(r)} />
        ))}
      </div>

      {sameOwner && selected && (
        <DetailDrawer
          result={selected}
          onClose={() => setSelected(null)}
          onSaved={(metadata) => {
            if (ownerRef.current !== owner) return;
            reqSeq.current++;
            const key = selected.key;
            setResults((rs) => rs.map((r) => r.key === key ? { ...r, filename: metadata.filename } : r));
            setSelected((r) => r?.key === key ? { ...r, filename: metadata.filename } : r);
            setTick((t) => t + 1);
          }}
          onDeleted={(r) => {
            if (ownerRef.current !== owner) return;
            if (r.fileCleanupPending) setCleanupNotice("Some original-file cleanup remains pending in your Vault. Refresh the Vault to retry; candidate and application history is unaffected.");
            const k = `${selected.source}:${selected.id}`;
            setResults((rs) => rs.filter((x) => `${x.source}:${x.id}` !== k));
            setTotal((n) => Math.max(0, n - 1));
            setSelected(null);
            setTick((t) => t + 1);
          }}
        />
      )}
    </div>
  );
}

function ResultRow({ r, skillsOnly, onOpen }: { r: VaultResult; skillsOnly: boolean; onOpen: () => void }) {
  const meta = SOURCE_META[r.source];
  return (
    <button
      onClick={onOpen}
      className="w-full text-left p-4 rounded-lg bg-card border border-border hover:border-primary/40 hover:bg-muted/40 transition-colors"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-medium text-foreground truncate">
              {r.filename || r.candidateName || "Untitled resume"}
            </span>
            <span className={`text-[10px] font-mono uppercase tracking-wide px-1.5 py-0.5 rounded border ${meta.cls}`}>
              {r.source === "scout" && r.scoutId === null ? "Recruiter upload" : meta.label}
            </span>
            {skillsOnly && (
              <span className="text-[10px] font-mono uppercase tracking-wide px-1.5 py-0.5 rounded border bg-violet-500/15 text-violet-300 border-violet-500/30">
                Skill match
              </span>
            )}
            {typeof r.fitScore === "number" && (
              <span className="inline-flex items-center gap-1 text-[10px] font-mono text-amber-300">
                <Star className="w-3 h-3" /> {r.fitScore}
              </span>
            )}
          </div>
          <div className="mt-1 flex items-center gap-3 text-xs text-muted-foreground flex-wrap">
            {r.candidateName && <span className="inline-flex items-center gap-1"><User className="w-3 h-3" />Candidate: {r.candidateName}</span>}
            <span className="inline-flex items-center gap-1 truncate"><Briefcase className="w-3 h-3" />{r.context}</span>
            {r.email && <span className="inline-flex items-center gap-1 truncate"><Mail className="w-3 h-3" />{r.email}</span>}
            {r.phone && <span className="inline-flex items-center gap-1 truncate"><Phone className="w-3 h-3" />{r.phone}</span>}
          </div>
          <div className="mt-1.5"><VaultPipelineTags r={r} /></div>
          {r.skills.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {r.skills.slice(0, 8).map((s, i) => (
                <span key={i} className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground">{s}</span>
              ))}
            </div>
          )}
          {r.snippet && (
            <p className="mt-2 text-xs text-muted-foreground/80 italic line-clamp-2">…{r.snippet}…</p>
          )}
        </div>
        <div className="shrink-0 text-right text-[11px] text-muted-foreground/70 font-mono">
          <div className="truncate max-w-[140px]" title={r.filename}>{r.filename}</div>
          <div className="mt-1">{relTime(r.createdAt)}</div>
        </div>
      </div>
    </button>
  );
}

function DetailDrawer({ result, onClose, onSaved, onDeleted }: { result: VaultResult; onClose: () => void; onSaved: (metadata: VaultResumeMetadata) => void; onDeleted: (r: VaultResumeDeletion) => void }) {
  const [revision, setRevision] = useState(0);
  const [record, setRecord] = useState<VaultRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [jobMatches, setJobMatches] = useState<VaultJobMatchResponse | null>(null);
  const [jobMatchesLoading, setJobMatchesLoading] = useState(true);
  const [jobMatchesError, setJobMatchesError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    setLoading(true);
    setRecord(null);
    setError(null);
    getVaultResume(result.source, result.id)
      .then((r) => { if (live) setRecord(r.record); })
      .catch((e: any) => { if (live) setError(e?.message ?? "Failed to load resume"); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [result.source, result.id, revision]);

  useEffect(() => {
    let live = true;
    setJobMatches(null);
    setJobMatchesLoading(true);
    setJobMatchesError(null);
    matchVaultResumeJobs(result.source, result.id)
      .then((r) => { if (live) setJobMatches(r); })
      .catch((e: any) => { if (live) setJobMatchesError(e?.message ?? "Could not load job matches"); })
      .finally(() => { if (live) setJobMatchesLoading(false); });
    return () => { live = false; };
  }, [result.source, result.id, revision]);

  // Close on Escape.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const parsed = record?.parsed ?? null;
  const meta = SOURCE_META[result.source];

  const header = useMemo(
    () => record?.filename || result.filename || parsed?.fullName || record?.candidateName || result.candidateName,
    [parsed, record, result],
  );

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="relative w-full max-w-xl h-full bg-card border-l border-border shadow-2xl overflow-y-auto">
        <div className="sticky top-0 z-10 bg-card/95 backdrop-blur border-b border-border p-5 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className={`text-[10px] font-mono uppercase tracking-wide px-1.5 py-0.5 rounded border ${meta.cls}`}>{result.source === "scout" && result.scoutId === null ? "Recruiter upload" : meta.label}</span>
              <span className="text-xs text-muted-foreground truncate">{result.context}</span>
            </div>
            <h2 className="mt-1 text-lg font-semibold text-foreground truncate flex items-center gap-2">
              <User className="w-4 h-4 text-teal-400 shrink-0" />{header}
            </h2>
          </div>
          <button aria-label="Close resume details" onClick={onClose} className="text-muted-foreground hover:text-foreground shrink-0" title="Close">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {loading && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading resume…
            </div>
          )}
          {error && (
            <div className="p-3 rounded-lg border border-destructive/40 bg-destructive/10 text-sm text-destructive">{error}</div>
          )}

          {record && !loading && (
            <>
              <div className="grid grid-cols-1 gap-2 text-sm">
                <FieldRow icon={FileText} label="File" value={record.filename} />
                {(parsed?.email || record.email) && (
                  <div className="flex items-center gap-2">
                    <Mail className="w-4 h-4 text-muted-foreground shrink-0" />
                    <CopyButton value={(parsed?.email || record.email) as string} label="email" />
                  </div>
                )}
                {parsed?.phone && (
                  <div className="flex items-center gap-2">
                    <Phone className="w-4 h-4 text-muted-foreground shrink-0" />
                    <CopyButton value={parsed.phone} label="phone" />
                  </div>
                )}
                {parsed?.location && <FieldRow icon={User} label="Location" value={parsed.location} />}
                {(parsed?.currentTitle || parsed?.currentCompany) && (
                  <FieldRow
                    icon={Briefcase}
                    label="Current"
                    value={[parsed?.currentTitle, parsed?.currentCompany].filter(Boolean).join(" · ")}
                  />
                )}
                {typeof record.fitScore === "number" && (
                  <FieldRow icon={Star} label="Fit" value={`${record.fitScore} / 100`} />
                )}
                {record.applyUrl && (
                  <a
                    href={record.applyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-sm text-teal-400 hover:underline"
                  >
                    <ExternalLink className="w-4 h-4" /> View job posting
                  </a>
                )}
              </div>

              <Section title="Vault document">
                <VaultResumeEditor
                  key={`${result.source}:${result.id}`}
                  source={result.source}
                  id={result.id}
                  filename={record.filename}
                  notes={record.vaultNotes ?? ""}
                  onSaved={(m) => { setRecord((r) => (r ? { ...r, filename: m.filename, vaultNotes: m.notes } : r)); onSaved(m); }}
                  onDeleted={onDeleted}
                />
              </Section>

              <Section title="Open jobs matching this resume">
                <p className="text-xs text-muted-foreground mb-3">
                  Ranked with the existing deterministic job/resume keyword scorer. Matches are review suggestions only; no application is created or sent.
                </p>
                {jobMatchesLoading && (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="w-4 h-4 animate-spin" /> Checking open postings…
                  </div>
                )}
                {jobMatchesError && (
                  <div className="p-3 rounded-lg border border-destructive/40 bg-destructive/10 text-sm text-destructive" role="alert">
                    {jobMatchesError}
                  </div>
                )}
                {!jobMatchesLoading && !jobMatchesError && jobMatches && !jobMatches.available && (
                  <p className="text-sm text-muted-foreground">{jobMatches.unavailableReason}</p>
                )}
                {!jobMatchesLoading && !jobMatchesError && jobMatches?.available && jobMatches.matches.length === 0 && (
                  <p className="text-sm text-muted-foreground">
                    No open owned or approved public posting shares a recognized job signal with this resume.
                  </p>
                )}
                {jobMatches?.available && jobMatches.matches.length > 0 && (
                  <>
                    <div className="text-[10px] font-mono text-muted-foreground mb-1">
                      Scanned {jobMatches.scannedJobs} posting{jobMatches.scannedJobs === 1 ? "" : "s"}{jobMatches.truncated ? " · scan capped at 500" : ""}
                    </div>
                    <ul className="divide-y divide-border">
                      {jobMatches.matches.map((job: CandidateJobMatch) => (
                        <li key={job.jobId} className="py-3 flex items-start gap-3">
                          <span className="rounded border border-teal-500/30 bg-teal-500/10 px-2 py-1 text-xs font-semibold tabular-nums text-teal-300 shrink-0">
                            {job.score}%
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-medium text-foreground">{job.title}</div>
                            <div className="text-xs text-muted-foreground">
                              {[job.companyName, job.location, job.visibility === "owned" ? "Your posting" : "Public posting"].filter(Boolean).join(" · ")}
                            </div>
                            <div className="mt-1 text-xs">
                              <div className="text-emerald-400">Matched: {job.matched.join(", ")}</div>
                              {job.missing.length > 0 && (
                                <div className="text-muted-foreground">Not found: {job.missing.slice(0, 10).join(", ")}</div>
                              )}
                            </div>
                          </div>
                          {job.applyUrl && (
                            <a
                              href={job.applyUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs text-teal-400 hover:underline shrink-0"
                            >
                              <ExternalLink className="w-3 h-3" /> Posting
                            </a>
                          )}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </Section>

              {(result.source === "scout" || result.source === "primary") && (
                <Section title="Career workspace">
                  <CandidateCareerWorkspace
                    scoutId={null}
                    personal={result.source === "primary"}
                    initialResumeKey={result.source === "scout" ? `scout:${result.id}` : null}
                  />
                </Section>
              )}

              {result.source === "application" && (
                <Section title="Retained candidate copy">
                  <ApplicationResumeLink key={`${result.id}:${revision}`}
                    applicationId={result.id} retained={record.hasRetainedResume === true}
                    onChanged={() => setRevision(value => value + 1)} />
                </Section>
              )}

              {parsed?.summary && (
                <Section title="Summary">
                  <p className="text-sm text-muted-foreground whitespace-pre-wrap">{parsed.summary}</p>
                </Section>
              )}

              {parsed?.skills && parsed.skills.length > 0 && (
                <Section title="Skills">
                  <div className="flex flex-wrap gap-1.5">
                    {parsed.skills.map((s, i) => (
                      <span key={i} className="text-xs px-2 py-0.5 rounded bg-muted text-muted-foreground">{s}</span>
                    ))}
                  </div>
                </Section>
              )}

              {parsed?.experience && parsed.experience.length > 0 && (
                <Section title="Experience">
                  <div className="space-y-3">
                    {parsed.experience.map((x, i) => (
                      <div key={i} className="text-sm">
                        <div className="font-medium text-foreground">
                          {[x.title, x.company].filter(Boolean).join(" · ") || "Role"}
                        </div>
                        {(x.start || x.end) && (
                          <div className="text-xs text-muted-foreground">{[x.start, x.end].filter(Boolean).join(" – ")}</div>
                        )}
                        {x.bullets && x.bullets.length > 0 && (
                          <ul className="mt-1 list-disc list-inside text-xs text-muted-foreground space-y-0.5">
                            {x.bullets.slice(0, 6).map((b, j) => <li key={j}>{b}</li>)}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                </Section>
              )}

              {parsed?.education && parsed.education.length > 0 && (
                <Section title="Education">
                  <div className="space-y-1 text-sm text-muted-foreground">
                    {parsed.education.map((e, i) => (
                      <div key={i}>{[e.degree, e.school, e.year].filter(Boolean).join(" · ")}</div>
                    ))}
                  </div>
                </Section>
              )}

              {parsed?.certifications && parsed.certifications.length > 0 && (
                <Section title="Certifications">
                  <div className="flex flex-wrap gap-1.5">
                    {parsed.certifications.map((c, i) => (
                      <span key={i} className="text-xs px-2 py-0.5 rounded bg-muted text-muted-foreground">{c}</span>
                    ))}
                  </div>
                </Section>
              )}

              {record.notes && (
                <Section title="Candidate note">
                  <p className="text-sm text-muted-foreground whitespace-pre-wrap">{record.notes}</p>
                </Section>
              )}

              {record.extractedText && (
                <Section title="Full extracted text">
                  <pre className="text-xs text-muted-foreground whitespace-pre-wrap font-sans max-h-[40vh] overflow-y-auto p-3 rounded bg-muted/40 border border-border">
                    {record.extractedText}
                  </pre>
                </Section>
              )}

              {!parsed && !record.extractedText && (
                <p className="text-sm text-muted-foreground">
                  This is a job-board application record — the original resume text isn't stored here.
                  Use the contact details above to reach the candidate.
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function FieldRow({ icon: Icon, label, value }: { icon: any; label: string; value: string }) {
  return (
    <div className="flex items-center gap-2">
      <Icon className="w-4 h-4 text-muted-foreground shrink-0" />
      <span className="text-muted-foreground/70 text-xs uppercase tracking-wide">{label}</span>
      <span className="text-foreground truncate">{value}</span>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="text-xs font-mono uppercase tracking-widest text-muted-foreground/70 mb-2">{title}</h3>
      {children}
    </div>
  );
}
