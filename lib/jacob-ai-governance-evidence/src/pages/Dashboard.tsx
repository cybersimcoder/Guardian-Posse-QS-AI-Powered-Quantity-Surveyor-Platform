import { EvidenceIntakeActions } from '@workspace/jacob-shell';
import React, { useState, useEffect, useRef } from 'react';
import RouteGuide from '@/components/RouteGuide';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Shield, CheckCircle2, AlertCircle, Loader2, RefreshCw,
  ExternalLink, Activity, ClipboardList, BookOpen, Hash,
  TrendingUp, AlertTriangle, Clock, ChevronDown, ChevronRight,
  MessageSquare, User, Send, Lock, ArrowDownToLine, FileSpreadsheet,
} from 'lucide-react';
import { buildPoamWorkbook, downloadPoamWorkbook, type PoamRow } from '@/lib/poamXlsx';
import { apiHeaders, getApiBase } from '@/lib/api';
import { Link } from 'wouter';
import { CatalogAuthorityRecovery } from '@/components/CatalogAuthorityRecovery';
import { PilotSetupPanel } from '@/components/PilotSetupPanel';
import { CybersecuritySourcesPanel } from '@/components/CybersecuritySourcesPanel';
import { SourceChainPanel } from '@/components/governance/SourceChainPanel';
import { ProjectHostEvidenceCollector } from '@/components/ProjectHostEvidenceCollector';
import { CmmcExecutiveReportButton } from '@/components/CmmcExecutiveReportButton';
import { useSessionScope } from '@/lib/cyberSourcesApi';
import { useEvidenceProjectScope } from '@/lib/evidenceProjectScope';
import { useCollectionProjects } from '@/pages/NuclearCompliance/api';
import { parsePostureResponse, type PostureData, type ControlFamily, type OpenPoam } from '@/lib/postureResponse';

// ── Fetcher ───────────────────────────────────────────────────────────────────

async function fetchPosture(projectId: number | null, pilotId: number | null): Promise<PostureData> {
  const base = getApiBase();
  const query = new URLSearchParams();
  if (projectId !== null) query.set('projectId', String(projectId));
  if (pilotId !== null) query.set('pilotId', String(pilotId));
  const res = await fetch(`${base}/api/otcomply/intelligence/posture${query.size ? `?${query}` : ''}`, {
    headers: apiHeaders(),
  });
  if (!res.ok) {
    if (res.status === 401) throw new Error('Sign in is required to view evidence-backed posture.');
    if (res.status === 403) throw new Error('You do not have access to the requested project or pilot.');
    if (res.status === 400) throw new Error('The selected project or pilot is invalid.');
    throw new Error('Evidence-backed posture is temporarily unavailable.');
  }
  let payload: unknown;
  try { payload = await res.json(); }
  catch { throw new Error('The evidence posture service returned an unreadable response. Refresh to try again.'); }
  return parsePostureResponse(payload);
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function ScoreRing({ met, total }: { met: number; total: number }) {
  const pct = Math.round((met / total) * 1000) / 10;
  const r = 52;
  const circ = 2 * Math.PI * r;
  const fill = (pct / 100) * circ;
  const color = pct >= 95 ? '#10b981' : pct >= 80 ? '#f59e0b' : '#ef4444';

  return (
    <div className="relative inline-flex items-center justify-center">
      <svg width="140" height="140" className="-rotate-90">
        <circle cx="70" cy="70" r={r} fill="none" stroke="currentColor" strokeWidth="10" className="text-border" />
        <circle
          cx="70" cy="70" r={r} fill="none"
          stroke={color} strokeWidth="10"
          strokeDasharray={`${fill} ${circ}`}
          strokeLinecap="round"
          style={{ transition: 'stroke-dasharray 1s ease' }}
        />
      </svg>
      <div className="absolute text-center">
        <div className="text-3xl font-bold text-foreground">{pct}%</div>
        <div className="text-xs text-muted-foreground font-mono">{met}/{total}</div>
      </div>
    </div>
  );
}

function FamilyCard({ family }: { family: ControlFamily }) {
  const color = family.score >= 95 ? 'bg-emerald-500' : family.score >= 80 ? 'bg-yellow-500' : 'bg-red-500';
  const textColor = family.score >= 95 ? 'text-emerald-400' : family.score >= 80 ? 'text-yellow-400' : 'text-red-400';
  const borderColor = family.score >= 95 ? 'border-emerald-500/20' : family.score >= 80 ? 'border-yellow-500/20' : 'border-red-500/20';

  return (
    <div className={`bg-card border ${borderColor} rounded-lg p-4 hover:border-primary/30 transition-all`}>
      <div className="flex items-start justify-between mb-3">
        <div>
          <div className="font-mono text-sm font-bold text-primary">{family.abbrev}</div>
          <div className="text-xs text-muted-foreground mt-0.5 leading-tight">{family.name}</div>
        </div>
        <span className={`text-sm font-bold font-mono ${textColor}`}>{family.score}%</span>
      </div>
      <div className="h-1.5 bg-border/60 rounded-full overflow-hidden mb-2">
        <div className={`h-full rounded-full ${color} transition-all`} style={{ width: `${family.score}%` }} />
      </div>
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span className="font-mono">{family.met}/{family.practices} met</span>
        {family.poams > 0 && (
          <span className="flex items-center gap-1 text-yellow-400">
            <AlertTriangle className="w-3 h-3" />
            {family.poams} POAM
          </span>
        )}
      </div>
    </div>
  );
}

function PriorityBadge({ p }: { p: string }) {
  const cls = p === 'High'
    ? 'bg-red-900/40 text-red-400 border border-red-700/30'
    : p === 'Medium'
    ? 'bg-yellow-900/40 text-yellow-400 border border-yellow-700/30'
    : 'bg-blue-900/40 text-blue-400 border border-blue-700/30';
  return <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${cls}`}>{p}</span>;
}

function StaleBadge({ poam }: { poam: OpenPoam }) {
  const now        = new Date();
  const due        = new Date(poam.dueDate);
  const isPastDue  = due < now;
  const daysUntilDue = Math.ceil((due.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  const isStale    = poam.staleDays === null || poam.staleDays >= 30;
  const withinWindow = daysUntilDue <= 60;

  if (isPastDue) {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded bg-red-900/40 text-red-400 border border-red-700/30 whitespace-nowrap">
        <AlertTriangle className="w-2.5 h-2.5" /> Past due
      </span>
    );
  }
  if (isStale && withinWindow) {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded bg-yellow-900/40 text-yellow-400 border border-yellow-700/30 whitespace-nowrap">
        <Clock className="w-2.5 h-2.5" /> Stale — no update in 30d
      </span>
    );
  }
  return null;
}

function PercentBar({ pct }: { pct: number }) {
  const color = pct >= 80 ? 'bg-emerald-500' : pct >= 40 ? 'bg-yellow-500' : 'bg-red-500';
  return (
    <div className="flex items-center gap-2 min-w-[100px]">
      <div className="flex-1 h-1.5 bg-border/60 rounded-full overflow-hidden">
        <div className={`h-full rounded-full ${color} transition-all`} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-[10px] font-mono text-muted-foreground w-8 text-right">{pct}%</span>
    </div>
  );
}

// ── Admin probe ───────────────────────────────────────────────────────────────

function useIsAdmin(): boolean | null {
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);

  function probe() {
    const token = (import.meta.env.VITE_GP_AUTH_MODE === 'local' ? localStorage.getItem('platform_token') : null)
      ?? localStorage.getItem('gp_session_token')
      ?? '';
    if (!token) {
      setIsAdmin(false);
      return;
    }
    const base = getApiBase();
    fetch(`${base}/api/otcomply/intelligence/poams/admin-probe`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(r => setIsAdmin(r.ok))
      .catch(() => setIsAdmin(false));
  }

  useEffect(() => {
    probe();
    window.addEventListener('gp-auth-changed', probe);
    return () => window.removeEventListener('gp-auth-changed', probe);
  }, []);

  return isAdmin;
}

// ── Inline POAM note form ─────────────────────────────────────────────────────

interface NoteFormProps {
  poamId: string;
  currentPct: number;
  onSaved: () => void;
}

function PoamNoteForm({ poamId, currentPct, onSaved }: NoteFormProps) {
  const [note, setNote]       = useState('');
  const [author, setAuthor]   = useState('');
  const [pct, setPct]         = useState(currentPct);
  const [saving, setSaving]   = useState(false);
  const [error, setError]     = useState<string | null>(null);
  const [saved, setSaved]     = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!note.trim() || !author.trim()) {
      setError('Note and author are required.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const base = getApiBase();
      const res = await fetch(`${base}/api/otcomply/intelligence/poams/${poamId}/notes`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${(import.meta.env.VITE_GP_AUTH_MODE === 'local' ? localStorage.getItem('platform_token') : null) ?? localStorage.getItem('gp_session_token') ?? ''}`,
        },
        body: JSON.stringify({ note: note.trim(), author: author.trim(), percentComplete: pct }),
      });
      if (res.status === 401 || res.status === 403) {
        setError('Admin authentication required. Sign in with an admin account to add notes.');
        return;
      }
      if (!res.ok) {
        const body = await res.json().catch(() => ({})) as { error?: string };
        setError(body.error ?? `Server error (HTTP ${res.status})`);
        return;
      }
      setSaved(true);
      setNote('');
      setAuthor('');
      setTimeout(() => { setSaved(false); onSaved(); }, 1200);
    } catch {
      setError('Network error — could not reach the API.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-3 bg-card border border-primary/20 rounded-lg p-4 space-y-3"
    >
      <div className="text-[10px] font-mono text-primary uppercase tracking-wider flex items-center gap-1.5">
        <Send className="w-3 h-3" />
        Add Remediation Note
      </div>

      {/* Note textarea */}
      <div>
        <label className="block text-[10px] text-muted-foreground font-mono uppercase tracking-wider mb-1">
          Note
        </label>
        <textarea
          ref={textareaRef}
          value={note}
          onChange={e => setNote(e.target.value)}
          rows={3}
          maxLength={2000}
          placeholder="Describe the remediation progress, blockers, or next steps…"
          className="w-full bg-background border border-border/60 rounded px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground/50 resize-y focus:outline-none focus:border-primary/50 transition-colors"
          disabled={saving}
        />
      </div>

      {/* Author + slider row */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="flex-1">
          <label className="block text-[10px] text-muted-foreground font-mono uppercase tracking-wider mb-1">
            Author
          </label>
          <div className="relative">
            <User className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3 h-3 text-muted-foreground/50" />
            <input
              type="text"
              value={author}
              onChange={e => setAuthor(e.target.value)}
              maxLength={120}
              placeholder="engineer@company.example"
              className="w-full pl-7 pr-3 py-2 bg-background border border-border/60 rounded text-xs text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary/50 transition-colors"
              disabled={saving}
            />
          </div>
        </div>

        <div className="sm:w-56">
          <label className="block text-[10px] text-muted-foreground font-mono uppercase tracking-wider mb-1">
            Percent Complete — <span className="text-primary">{pct}%</span>
          </label>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={pct}
            onChange={e => setPct(Number(e.target.value))}
            className="w-full accent-primary"
            disabled={saving}
          />
          <div className="flex justify-between text-[9px] font-mono text-muted-foreground/50 mt-0.5">
            <span>0%</span><span>50%</span><span>100%</span>
          </div>
        </div>
      </div>

      {/* Error / success feedback */}
      {error && (
        <div className="flex items-start gap-2 text-xs text-red-400 bg-red-900/20 border border-red-700/30 rounded px-3 py-2">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          {error}
        </div>
      )}
      {saved && (
        <div className="flex items-center gap-2 text-xs text-emerald-400 bg-emerald-900/20 border border-emerald-700/30 rounded px-3 py-2">
          <CheckCircle2 className="w-3.5 h-3.5" />
          Note saved successfully.
        </div>
      )}

      {/* Submit */}
      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving || !note.trim() || !author.trim()}
          className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-primary text-primary-foreground rounded hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
        >
          {saving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
          {saving ? 'Saving…' : 'Save Note'}
        </button>
      </div>
    </form>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function Dashboard() {
  const [expandedPoam, setExpandedPoam] = useState<string | null>(null);
  const [poamExporting, setPoamExporting] = useState(false);
  const projectQuery = useCollectionProjects();
  const authorizedProjects = Array.isArray(projectQuery.data) ? projectQuery.data : projectQuery.data?.projects;
  const { projectId, select: setProjectId } = useEvidenceProjectScope(projectQuery.isError ? undefined : authorizedProjects);
  const [pilotSelection, setPilotSelection] = useState<{ projectId: number | null; scope: string; id: number | null } | null>(null);
  const [showSetup, setShowSetup] = useState(false);
  const [sourceRefresh, setSourceRefresh] = useState(0);
  const queryClient = useQueryClient();
  const isAdmin = useIsAdmin();
  const scope = useSessionScope();
  const pilotId = pilotSelection?.projectId === projectId && pilotSelection?.scope === scope ? pilotSelection.id : null;
  const setPilotId = (id: number | null, ownerProject = projectId) => setPilotSelection({ projectId: ownerProject, scope, id });
  // Identity change: drop selection and any pending/expanded state.
  useEffect(() => { setExpandedPoam(null); setShowSetup(false); }, [scope, projectId]);
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['otcomply-posture', scope, projectId, pilotId],
    queryFn: () => fetchPosture(projectId, pilotId),
    staleTime: 0,
    refetchInterval: 30_000,
    enabled: scope !== 'anonymous',
  });
  // A single active pilot is unambiguous; never silently choose among boundaries.
  useEffect(() => {
    if (projectId === null || pilotId !== null || data?.selection.projectId !== projectId) return;
    const active = data.available.pilots.filter(p => p.projectId === projectId && p.active);
    if (active.length === 1) setPilotId(active[0].id);
  }, [data, projectId, pilotId]);

  /** Export live POAM data in the official 6-sheet auditor template format */
  const handlePoamExport = async () => {
    setPoamExporting(true);
    try {
      const base = getApiBase();
      const res = await fetch(`${base}/api/otcomply/intelligence/poams`, { headers: apiHeaders(), credentials: 'include' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const payload = await res.json() as {
        open: Array<{
          id: string; control: string; title: string;
          priority: 'High' | 'Medium' | 'Low'; dueDate: string;
          owner: string; status: string; remediation?: string; gpReceipt: string;
          percentComplete: number;
        }>;
        closed: Array<{ id: string; control: string; title: string; closedDate: string; gpReceipt: string }>;
      };

      const todayStr = new Date().toISOString().slice(0, 10);
      const assessedBy = "CMMC L2 Self-Assessment — Guardian Posse, LLC";

      const openPoams: PoamRow[] = payload.open.map(p => ({
        itemIdentifier: p.id,
        weaknessOrDeficiency: p.title,
        securityControl: p.control,
        poc: p.owner || "Guardian Posse Platform Team",
        resourcesRequired: "Platform engineering + policy team (internal effort)",
        scheduledCompletionDate: p.dueDate,
        milestonesWithDates: p.remediation ?? "See remediation plan on file.",
        changesToMilestones: "",
        identifiedBy: assessedBy,
        riskLevel: p.priority,
        estimatedCost: "$0 (internal platform effort)",
        status: p.percentComplete > 0 ? `Ongoing (${p.percentComplete}% complete)` : "Ongoing",
        comments: `GP Receipt: ${p.gpReceipt}`,
      }));

      const closedPoams: PoamRow[] = payload.closed.map(p => ({
        itemIdentifier: p.id,
        weaknessOrDeficiency: p.title,
        securityControl: p.control,
        poc: "Guardian Posse Platform Team",
        resourcesRequired: "N/A",
        scheduledCompletionDate: p.closedDate,
        milestonesWithDates: "Completed — all milestones met.",
        changesToMilestones: "",
        identifiedBy: assessedBy,
        riskLevel: "N/A",
        estimatedCost: "N/A",
        status: `Completed ${p.closedDate}`,
        comments: `GP Receipt: ${p.gpReceipt}`,
      }));

      // Completed items tab mirrors closed for AO/SCA reporting per template note
      const completedPoams: PoamRow[] = closedPoams.map(r => ({ ...r }));

      const wb = buildPoamWorkbook({
        systemName: "Guardian Posse Platform",
        organizationName: "Guardian Posse, LLC",
        dateOfPoam: todayStr,
        dateOfLastUpdate: todayStr,
        issmName: "Guardian Posse Compliance Lead",
        issmEmail: "compliance@gpcybersecurity.com",
        isType: "Cloud / SaaS Platform",
        uid: "GP-OTC-L2",
        openPoams,
        closedPoams,
        completedPoams,
      });
      await downloadPoamWorkbook(wb, `gp-poam-${todayStr}.xlsx`);
    } catch (e) {
      console.error("POA&M export failed:", e);
      alert("POA&M export failed — check console.");
    } finally {
      setPoamExporting(false);
    }
  };

  return (
    <div className="min-h-screen pt-16">
      <div className="border-b border-primary/20 bg-primary/5">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm sm:px-6">
          <p><strong>Jacob Evidence</strong> · Choose your project here, then gather CMMC or FedRAMP evidence without moving existing records.</p>
          <Link href="/jacob" className="font-semibold text-primary underline underline-offset-4">Get evidence guidance from Jacob</Link>
        </div>
      </div>
      {/* Hero */}
      <section className="evidence-masthead py-8 sm:py-12 border-b border-border">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,28rem)]"
          >
            <div>
              <span className="inline-block px-3 py-1 rounded-full border border-primary/30 bg-primary/10 text-primary text-xs font-mono uppercase tracking-wider mb-3">
                OTComply Intelligence Layer
              </span>
              <h1 className="text-3xl sm:text-4xl font-bold tracking-tight mb-2">
                Evidence-backed <span className="text-primary italic" style={{ fontFamily: 'Georgia, serif' }}>self-assessment</span>
              </h1>
              <p className="text-muted-foreground text-sm max-w-xl">
                CMMC Level 2 evidence posture for a selected project and pilot. This is not certification; acceptance requires current, verified evidence and independent review.
              </p>
              <EvidenceIntakeActions />
              {projectQuery.isError && <p role="alert" className="mt-2 text-xs text-amber-300">Authorized projects could not be loaded. <button className="underline" onClick={() => void projectQuery.refetch()}>Retry projects</button></p>}
              <Link href="/project-governance" data-testid="link-dashboard-project-governance" className="inline-flex items-center gap-1 mt-4 text-sm text-primary underline-offset-4 hover:underline">
                Project &amp; file governance <ChevronRight className="w-3 h-3" />
              </Link>
              <CmmcExecutiveReportButton projectId={projectId} pilotId={pilotId} scope={scope}
                disabled={projectQuery.isError || !authorizedProjects?.some((project: { id: number }) => project.id === projectId)} />
            </div>
            <div className="min-w-0 rounded-xl border border-card-border bg-card p-4 sm:p-5">
              <h2 className="text-lg font-semibold">Project &amp; pilot scope</h2>
              <p className="mt-1 text-sm text-muted-foreground">Choose the authorized project and pilot for this dashboard.</p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <label className="min-w-0 space-y-1 text-sm font-medium">Project
                  <select data-testid="select-dashboard-project" aria-label="Project" value={projectId ?? ''} disabled={!authorizedProjects || projectQuery.isError} onChange={e => { setProjectId(e.target.value ? Number(e.target.value) : null); setPilotId(null); }} className="min-h-11 w-full rounded-md border border-input bg-background px-2 text-sm disabled:opacity-60">
                    <option value="">Select project</option>
                    {(authorizedProjects ?? []).map((project: { id: number; name: string }) => <option key={project.id} value={project.id}>{project.name}</option>)}
                  </select>
                </label>
                <label className="min-w-0 space-y-1 text-sm font-medium">Pilot
                  <select data-testid="select-dashboard-pilot" aria-label="Pilot" value={pilotId ?? ''} disabled={projectId === null || !data} onChange={e => setPilotId(e.target.value ? Number(e.target.value) : null)} className="min-h-11 w-full rounded-md border border-input bg-background px-2 text-sm disabled:opacity-60">
                    <option value="">Select pilot</option>
                    {data?.available.pilots.filter(pilot => pilot.projectId === projectId).map(pilot => <option key={pilot.id} value={pilot.id}>{pilot.systemName}</option>)}
                  </select>
                </label>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                {data && data.available.projects.length > 0 && (
                  <button data-testid="button-toggle-pilot-setup" onClick={() => setShowSetup(v => !v)}
                    className="px-3 py-2 text-xs border border-primary/40 text-primary rounded hover:bg-primary/10 transition-all">
                    {showSetup ? 'Close pilot setup' : 'New pilot'}
                  </button>
                )}
                {data?.otcomply && (
                  <div className={`flex items-center gap-2 px-3 py-2 rounded border text-xs font-mono ${
                    data.otcomply.synced
                      ? 'border-emerald-500/30 bg-emerald-900/20 text-emerald-400'
                      : 'border-yellow-500/30 bg-yellow-900/20 text-yellow-400'
                  }`}>
                    <Activity className="w-3.5 h-3.5" />
                    {data.otcomply.synced ? 'OTComply Synced' : 'Sync Pending'}
                  </div>
                )}
                <button
                  data-testid="button-refresh-dashboard"
                  onClick={() => { void refetch(); setSourceRefresh(value => value + 1); }}
                  className="flex items-center gap-1.5 px-3 py-2 text-xs text-muted-foreground border border-border/50 rounded hover:bg-muted/40 transition-all"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Refresh
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6"><RouteGuide path="/dashboard" /></div>

      {isLoading && (
        <div className="flex items-center justify-center py-32 gap-3 text-muted-foreground">
          <Loader2 className="w-6 h-6 animate-spin" />
          <span>Loading compliance intelligence…</span>
        </div>
      )}

      {isError && (
        <div className="max-w-6xl mx-auto px-4 py-16 text-center">
          <AlertCircle className="w-10 h-10 text-red-400 mx-auto mb-4" />
          <p className="text-muted-foreground">{error instanceof Error ? error.message : 'Failed to load dashboard data.'}</p>
          <button onClick={() => refetch()} className="mt-4 px-4 py-2 text-sm bg-primary text-primary-foreground rounded hover:bg-primary/90">
            Retry
          </button>
        </div>
      )}

      {projectId !== null && (
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 space-y-4" data-testid="dashboard-project-evidence">
          <div>
            <h2 className="text-xl font-bold">Project evidence and recorded activity</h2>
            <p className="text-sm text-muted-foreground mt-1">
              Project #{projectId} · Shared Guardian QS project identity, with separate evidence and assessment records.
              Retained artifacts, control links, report revisions and Governor receipts below are real stored records.
              They do not automatically satisfy the 110 controls. Device telemetry appears only when retained and linked to this project.
            </p>
          </div>
          <CybersecuritySourcesPanel selection={{ projectId, pilotId }} refreshSignal={sourceRefresh} />
          <section aria-label="Bounded RTOS receipt collection" className="rounded-lg border border-border p-4 text-sm space-y-2">
            <h3 className="font-semibold">Bounded RTOS receipt collection</h3>
            <p className="text-xs text-muted-foreground">Tailscale and SSH access are planned transport, not verified receipt evidence. No remote collection is initiated by selecting this project.</p>
            <p className="text-xs text-muted-foreground">Before remote receipts can support this inventory, confirm the source device, approved read-only scope, logged-in owner and project binding; retain the exact receipt bytes and independently verify their signatures and freshness. A reachable host alone does not establish RTOS timing qualification or accepted controls.</p>
          </section>
          <ProjectHostEvidenceCollector key={`collector:${scope}:${projectId}`} projectId={projectId} onCollected={() => setSourceRefresh(value => value + 1)} />
          <SourceChainPanel key={`provenance:${scope}:${projectId}`} projectId={projectId} refreshSignal={sourceRefresh} />
        </div>
      )}

      {data && (showSetup || data.available.projects.length === 0 || (projectId !== null && !data.available.pilots.some(p => p.projectId === projectId)) || (projectId === null && data.available.pilots.length === 0)) && (
        <div className="max-w-6xl mx-auto px-4 pt-10">
          <PilotSetupPanel
            projects={data.available.projects}
            pilots={data.available.pilots}
            projectId={projectId}
            onProjectChange={id => { setProjectId(id); setPilotId(null); }}
            onSelectExisting={(proj, pil) => { setProjectId(proj); setPilotId(pil, proj); setShowSetup(false); }}
            onRecheck={() => { void queryClient.invalidateQueries({ queryKey: ['otcomply-posture'] }); }}
            onCreated={async pilot => {
              setProjectId(pilot.projectId); setPilotId(pilot.id, pilot.projectId); setShowSetup(false);
              await queryClient.invalidateQueries({ queryKey: ['otcomply-posture'] });
            }}
          />
        </div>
      )}

      {data && !data.score && (
        <div className="max-w-6xl mx-auto px-4 py-12">
          <div className="bg-card border border-yellow-500/30 rounded-lg p-6">
            <h2 className="font-semibold text-foreground">Catalog authority unavailable</h2>
            <p className="mt-2 text-sm text-muted-foreground">{data.catalog.sourceAuthority.reason ?? 'No score is available until the official baseline is registered and re-verifiable.'}</p>
            <CatalogAuthorityRecovery isAdmin={isAdmin === true} onReverified={() => queryClient.invalidateQueries({ queryKey: ['otcomply-posture'] })} />
            <p className="mt-2 text-xs text-muted-foreground">Phase II is suspended July 13 2026. Phase I self-assessment remains. This is not certification.</p>
          </div>
        </div>
      )}

      {data?.score && data.selection.selectionRequired && (
        <div className="max-w-6xl mx-auto px-4 py-12">
          <div className="bg-card border border-primary/30 rounded-lg p-6">
            <h2 className="font-semibold text-foreground">Select a project and pilot</h2>
            <p className="mt-2 text-sm text-muted-foreground">Choose an authorized project and pilot above to view its evidence-backed posture. No assessment is shown before selection.</p>
            <ul className="mt-3 text-sm text-muted-foreground">
              {data.nextActions.map(action => <li key={action}>{action}</li>)}
            </ul>
          </div>
        </div>
      )}

      {data && data.score && data.stateCounts && data.otcomply && data.gpChainIntegrity && data.famOic && !data.selection.selectionRequired && (
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">

          {/* Score + sync strip */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="grid sm:grid-cols-3 gap-6"
          >
            {/* Score ring */}
            <div className="sm:col-span-1 bg-card border border-border rounded-lg p-6 flex flex-col items-center justify-center">
                <div className="text-xs text-muted-foreground uppercase tracking-wider font-mono mb-4">Accepted evidence posture</div>
              <ScoreRing met={data.score.met} total={data.score.total} />
              <div className="mt-4 text-center">
                <div className="text-sm font-semibold text-foreground">{data.score.accepted} accepted of {data.score.total} catalog controls</div>
                <div className="text-xs text-muted-foreground mt-1">Not certification · NIST SP 800-171 Rev. 2</div>
              </div>
            </div>

            {/* Stats strip */}
            <div className="sm:col-span-2 grid grid-cols-2 gap-4">
              {[
                { label: 'Accepted', value: String(data.stateCounts.accepted), icon: CheckCircle2, color: 'text-emerald-400' },
                { label: 'Missing / unassessed', value: String(data.stateCounts.missing), icon: AlertCircle, color: 'text-yellow-400' },
                { label: 'Stale / unsupported', value: `${data.stateCounts.stale} / ${data.stateCounts.unsupported}`, icon: AlertTriangle, color: 'text-red-400' },
                { label: 'Active / overdue POA&Ms', value: `${data.poams.active} / ${data.poams.overdue}`, icon: ClipboardList, color: 'text-yellow-400' },
              ].map((stat) => {
                const Icon = stat.icon;
                return (
                  <div key={stat.label} className="bg-card border border-border rounded-lg p-5 flex flex-col justify-between">
                    <div className="flex items-start justify-between">
                      <span className="text-xs text-muted-foreground uppercase tracking-wider font-mono">{stat.label}</span>
                      <Icon className={`w-4 h-4 ${stat.color}`} />
                    </div>
                    <div className={`text-3xl font-bold font-mono mt-3 ${stat.color}`}>{stat.value}</div>
                  </div>
                );
              })}
            </div>
          </motion.div>

          {/* OTComply + GP Chain integrity row */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.15 }}
            className="grid sm:grid-cols-2 gap-4"
          >
            <div className="bg-card border border-emerald-500/20 rounded-lg p-5">
              <div className="flex items-center gap-2 mb-3">
                <Activity className="w-4 h-4 text-emerald-400" />
                <span className="text-xs font-mono uppercase tracking-wider text-muted-foreground">OTComply Passthrough</span>
              </div>
              <div className="text-sm text-foreground font-medium mb-1">{data.otcomply.source}</div>
              <div className="text-xs text-muted-foreground font-mono">
                Last sync: {new Date(data.otcomply.lastSync).toLocaleString()}
              </div>
            </div>
            <div className="bg-card border border-primary/20 rounded-lg p-5">
              <div className="flex items-center gap-2 mb-3">
                <Hash className="w-4 h-4 text-primary" />
                <span className="text-xs font-mono uppercase tracking-wider text-muted-foreground">GP Chain Integrity</span>
              </div>
              <div className="font-mono text-xs text-primary/80 break-all mb-1">{data.gpChainIntegrity.chainRoot.slice(0, 48)}…</div>
              <div className="text-xs text-muted-foreground font-mono">
                Verified: {new Date(data.gpChainIntegrity.verifiedAt).toLocaleString()}
              </div>
            </div>
          </motion.div>

          {/* Control Family Heatmap */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.2 }}
          >
            <div className="flex items-center justify-between mb-5">
              <div>
                <h2 className="text-xl font-bold text-foreground">Control Family Heatmap</h2>
                <p className="text-xs text-muted-foreground mt-1">14 NIST SP 800-171 families · color = score tier</p>
              </div>
              <Link href="/registry" className="flex items-center gap-1.5 text-xs text-primary hover:underline font-mono">
                View Registry <ExternalLink className="w-3 h-3" />
              </Link>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3">
              {data.families.map((f) => (
                <FamilyCard key={f.abbrev} family={f} />
              ))}
            </div>
          </motion.div>

          <div className="bg-card border border-border rounded-lg p-5">
            <h2 className="text-lg font-bold text-foreground">Next evidence actions</h2>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              {data.nextActions.map(action => <li key={action} className="flex gap-2"><span className="text-primary">•</span>{action}</li>)}
            </ul>
          </div>

          {/* Open POAMs */}
          {data.poams.open.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.25 }}
            >
              <div className="flex flex-wrap items-center gap-2 mb-5">
                <ClipboardList className="w-5 h-5 text-yellow-400" />
                <h2 className="text-xl font-bold text-foreground">Open POAMs</h2>
                <span className="text-xs font-mono text-yellow-400 bg-yellow-900/20 border border-yellow-700/30 px-2 py-0.5 rounded">
                  {data.poams.open.length} active
                </span>
                {data.poams.closedCount > 0 && (
                  <span className="text-xs font-mono text-emerald-400 bg-emerald-900/20 border border-emerald-700/30 px-2 py-0.5 rounded">
                    {data.poams.closedCount} closed
                  </span>
                )}
                <button
                  onClick={handlePoamExport}
                  disabled={poamExporting}
                  className="ml-auto flex items-center gap-1.5 px-3 py-1.5 text-xs border border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/10 rounded transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                  title="Export POA&M to auditor-format XLSX (6-sheet template)"
                >
                  {poamExporting
                    ? <Loader2 className="w-3 h-3 animate-spin" />
                    : <FileSpreadsheet className="w-3 h-3" />}
                  {poamExporting ? "Exporting…" : "Export POA&M (.xlsx)"}
                </button>
              </div>
              <div className="bg-card border border-border rounded-lg overflow-hidden">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border/60 bg-muted/30">
                      <th className="text-left py-3 px-4 text-xs font-mono text-muted-foreground uppercase tracking-wider w-6"></th>
                      <th className="text-left py-3 px-4 text-xs font-mono text-muted-foreground uppercase tracking-wider">ID</th>
                      <th className="text-left py-3 px-4 text-xs font-mono text-muted-foreground uppercase tracking-wider">Control</th>
                      <th className="text-left py-3 px-4 text-xs font-mono text-muted-foreground uppercase tracking-wider hidden sm:table-cell">Title</th>
                      <th className="text-left py-3 px-4 text-xs font-mono text-muted-foreground uppercase tracking-wider">Priority</th>
                      <th className="text-left py-3 px-4 text-xs font-mono text-muted-foreground uppercase tracking-wider hidden md:table-cell">Due</th>
                      <th className="text-left py-3 px-4 text-xs font-mono text-muted-foreground uppercase tracking-wider hidden lg:table-cell">Progress</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.poams.open.map((poam, i) => {
                      const isOpen = expandedPoam === poam.id;
                      const isLast = i === data.poams.open.length - 1;
                      return (
                        <React.Fragment key={poam.id}>
                          <tr
                            onClick={() => setExpandedPoam(isOpen ? null : poam.id)}
                            className={`border-b border-border/30 hover:bg-muted/20 transition-colors cursor-pointer ${isLast && !isOpen ? 'border-b-0' : ''}`}
                          >
                            <td className="py-3 px-4 text-muted-foreground">
                              {isOpen
                                ? <ChevronDown className="w-3.5 h-3.5" />
                                : <ChevronRight className="w-3.5 h-3.5" />}
                            </td>
                            <td className="py-3 px-4 font-mono text-xs text-primary">{poam.id}</td>
                            <td className="py-3 px-4 font-mono text-xs text-foreground">{poam.control}</td>
                            <td className="py-3 px-4 text-xs text-muted-foreground hidden sm:table-cell">{poam.title}</td>
                            <td className="py-3 px-4"><PriorityBadge p={poam.priority} /></td>
                            <td className="py-3 px-4 hidden md:table-cell">
                              <div className="flex flex-col gap-1">
                                <span className="text-xs text-muted-foreground font-mono">{poam.dueDate}</span>
                                <StaleBadge poam={poam} />
                              </div>
                            </td>
                            <td className="py-3 px-4 hidden lg:table-cell">
                              <PercentBar pct={poam.percentComplete} />
                            </td>
                          </tr>
                          <AnimatePresence>
                            {isOpen && (
                              <tr key={`${poam.id}-notes`} className={`${isLast ? 'border-b-0' : 'border-b border-border/30'}`}>
                                <td colSpan={7} className="px-4 pb-4 pt-0 bg-muted/10">
                                  <motion.div
                                    initial={{ opacity: 0, height: 0 }}
                                    animate={{ opacity: 1, height: 'auto' }}
                                    exit={{ opacity: 0, height: 0 }}
                                    transition={{ duration: 0.2 }}
                                    className="overflow-hidden"
                                  >
                                    <div className="pt-3 space-y-3">
                                      {/* Remediation target */}
                                      <div className="text-xs text-muted-foreground bg-card border border-border/40 rounded p-3">
                                        <span className="font-mono text-primary/70 uppercase tracking-wider text-[10px]">Remediation Plan · </span>
                                        {(poam as any).remediation ?? '—'}
                                      </div>

                                      {/* Due date + staleness badge (md: column hidden on small screens) */}
                                      <div className="flex items-center gap-3 md:hidden">
                                        <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">Due</span>
                                        <span className="text-xs font-mono text-muted-foreground">{poam.dueDate}</span>
                                        <StaleBadge poam={poam} />
                                      </div>

                                      {/* Progress bar (lg visible here on mobile) */}
                                      <div className="flex items-center gap-3 lg:hidden">
                                        <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">Progress</span>
                                        <PercentBar pct={poam.percentComplete} />
                                      </div>

                                      {/* Notes list */}
                                      {poam.notes.length === 0 ? (
                                        <div className="flex items-center gap-2 text-xs text-muted-foreground/60 italic py-1">
                                          <MessageSquare className="w-3.5 h-3.5" />
                                          No remediation notes yet.
                                        </div>
                                      ) : (
                                        <div className="space-y-2">
                                          <div className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">
                                            Remediation Notes ({poam.notes.length})
                                          </div>
                                          {poam.notes.map((n) => (
                                            <div key={n.noteId} className="bg-card border border-border/40 rounded p-3 space-y-1">
                                              <div className="flex items-center justify-between gap-2">
                                                <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground font-mono">
                                                  <User className="w-3 h-3" />
                                                  {n.author}
                                                  <span className="text-muted-foreground/50">·</span>
                                                  {new Date(n.ts).toLocaleString()}
                                                </div>
                                                <div className="flex items-center gap-1.5">
                                                  <PercentBar pct={n.percentComplete} />
                                                </div>
                                              </div>
                                              <p className="text-xs text-foreground/80 leading-relaxed">{n.note}</p>
                                            </div>
                                          ))}
                                        </div>
                                      )}

                                      {/* Inline note form — admins only */}
                                      {isAdmin === null ? (
                                        <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground/50">
                                          <Loader2 className="w-3 h-3 animate-spin" />
                                          Checking permissions…
                                        </div>
                                      ) : isAdmin ? (
                                        <PoamNoteForm
                                          poamId={poam.id}
                                          currentPct={poam.percentComplete}
                                          onSaved={() => {
                                            queryClient.invalidateQueries({ queryKey: ['otcomply-posture'] });
                                          }}
                                        />
                                      ) : (
                                        <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground/50 border border-border/30 rounded px-3 py-2">
                                          <Lock className="w-3.5 h-3.5 shrink-0" />
                                          Notes are read-only — admin authentication required to add progress updates.
                                        </div>
                                      )}
                                    </div>
                                  </motion.div>
                                </td>
                              </tr>
                            )}
                          </AnimatePresence>
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-muted-foreground mt-2 font-mono">
                {data.poams.closedCount} POAMs closed · each sealed with OICPM-CR receipt · click a row to view remediation notes
              </p>
            </motion.div>
          )}

          {/* Legacy receipts are intentionally not posture evidence. */}
          {data.famOic.length > 0 && <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.3 }}
          >
            <div className="flex items-center gap-2 mb-5">
              <Shield className="w-5 h-5 text-primary" />
                <h2 className="text-xl font-bold text-foreground">Legacy receipt metadata</h2>
              <span className="text-xs font-mono text-primary bg-primary/10 border border-primary/20 px-2 py-0.5 rounded">
                GP-#1438–#1447
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {data.famOic.map((receipt) => (
                <div
                  key={receipt.id}
                  className="bg-card border border-primary/15 rounded-lg p-4 hover:border-primary/40 transition-all"
                >
                  <div className="font-mono text-xs font-bold text-primary mb-1">{receipt.id}</div>
                  <div className="text-[10px] text-muted-foreground mb-2 leading-snug">{receipt.desc}</div>
                  <div className="text-[10px] font-mono text-primary/60">{receipt.gp}</div>
                  <div className="text-[9px] font-mono text-muted-foreground/50 mt-1 break-all">{receipt.tag.slice(0, 16)}…</div>
                </div>
              ))}
            </div>
          </motion.div>}

          {/* CyberDocs CTA */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.35 }}
            className="bg-gradient-to-br from-card to-card/50 border border-primary/20 rounded-lg p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6"
          >
            <div>
              <div className="flex items-center gap-2 mb-3">
                <BookOpen className="w-5 h-5 text-primary" />
                <span className="text-xs font-mono uppercase tracking-wider text-muted-foreground">CyberDocs</span>
              </div>
              <h3 className="text-xl font-bold text-foreground mb-2">Cybersecurity Documentation Hub</h3>
              <p className="text-sm text-muted-foreground max-w-lg">
                Every CMMC L2 control maps to a CyberDoc policy, procedure, or evidence artifact. The CyberDocs hub in Guardian QS maintains the doc-to-control cross-reference sealed by OICCD-CR.
              </p>
            </div>
            <div className="flex flex-col gap-3 shrink-0">
              <Link
                href="/registry"
                className="flex items-center gap-2 px-5 py-2.5 bg-primary text-primary-foreground text-sm font-semibold rounded hover:bg-primary/90 transition-all whitespace-nowrap"
              >
                CMMC Evidence Registry <TrendingUp className="w-4 h-4" />
              </Link>
              <Link
                href="/evidence-collection-center"
                className="flex items-center gap-2 px-5 py-2.5 bg-card border border-border text-foreground text-sm font-medium rounded hover:bg-muted/50 transition-all whitespace-nowrap"
              >
                Collection Center <TrendingUp className="w-4 h-4" />
              </Link>
            </div>
          </motion.div>

          {/* Last sync note */}
          <div className="text-xs text-muted-foreground/60 text-center font-mono pb-4">
             Evidence-backed self-assessment · accepted evidence only · certification: false ·{' '}
             <span className="text-primary/60">{data.score.percent}% accepted applicable requirements</span>
          </div>
        </div>
      )}
    </div>
  );
}
