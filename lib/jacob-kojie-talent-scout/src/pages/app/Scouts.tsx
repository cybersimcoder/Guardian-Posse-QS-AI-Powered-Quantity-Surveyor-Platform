import { useEffect, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Plus, Search, Loader2, Play, AlertCircle, Mail, Activity } from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogTrigger,
} from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import {
  listScouts, createScout, seedSampleScout, getScout, getScoutWeights, getScoutBEM, listScoutRuns,
  createScoutRun, searchApolloForRun, listMessages, listAllScoutMessages, draftJdWithAi, draftJdFromFile, updateScout,
  uploadScoutResume,
  getMyResume, uploadMyResume, deleteMyResume, applyMyResumeToScout,
  type Scout, type BemCellCode, type JdWriterProposal, type UserResume,
} from "@/lib/api";
import { Sparkles, Wand2, BookOpen, FileUp, Pencil, Save, X, Users, Upload, FileText, Trash2, Target, Star, ExternalLink, Copy } from "lucide-react";
import { Link, useLocation } from "wouter";
import { API_BASE } from "@/lib/recruitingApi";
import { CandidateCareerWorkspace } from "@/components/CandidateCareerWorkspace";
import { ScoutBulkImport } from "@/components/ScoutBulkImport";
import { ScoutPipelineTags, useScoutTracking } from "@/components/ScoutPipelineTags";
import { ScoutVaultMatches } from "@/components/ScoutVaultMatches";
import { verticalLabel, compareVerticalGroups } from "@/lib/verticals";

// Cell colour mapping. Individual cells take the brand teal family;
// Environment cells take the gold family — visually reinforces Gilbert's
// 2-axis split (Individual vs Environment).
const BEM_CELL_COLOR: Record<BemCellCode, string> = {
  K: "border-[#00e5ff]/40 text-[#00e5ff]",
  C: "border-[#00e5ff]/60 text-[#00e5ff] bg-[#00e5ff]/10",
  M: "border-[#00e5ff]/40 text-[#00e5ff]",
  I: "border-[#f2a900]/30 text-[#f2a900]/70",
  T: "border-[#f2a900]/40 text-[#f2a900]",
  E: "border-[#f2a900]/40 text-[#f2a900]",
};

// ─────────────────────────────────────────────────────────────────────────────
//  Scouts page — list + create dialog + inline detail panel.
//
//  This page is the operator surface for the agent loop. We deliberately
//  show "no scouts yet" and "no runs yet" honestly when arrays are empty,
//  and surface 503/502 errors verbatim from the API (e.g. Apollo not
//  configured) instead of pretending the agent ran.
// ─────────────────────────────────────────────────────────────────────────────

function formatRelative(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  const diffSec = Math.round((Date.now() - d.getTime()) / 1000);
  if (diffSec < 60) return `${diffSec}s ago`;
  if (diffSec < 3600) return `${Math.round(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.round(diffSec / 3600)}h ago`;
  return d.toLocaleDateString();
}

function StatusPill({ status }: { status: Scout["status"] }) {
  const map: Record<Scout["status"], string> = {
    active: "bg-primary/15 text-primary border-primary/30",
    paused: "bg-muted text-muted-foreground border-border",
    archived: "bg-destructive/10 text-destructive border-destructive/30",
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] uppercase tracking-widest font-mono border ${map[status]}`}>
      {status}
    </span>
  );
}

// ACORN test — Gilbert (1978) ch. 6. Five necessary properties of a well-stated
// accomplishment. The recruiter must attest to each before a Scout brief can be
// saved. This is a discipline gate, not a server-side field — the point is to
// force the thinking, not to audit it.
const ACORN_CHECKS = [
  {
    key: "accomplishment" as const,
    letter: "A",
    label: "Accomplishment is a noun",
    helper: "The brief names a deliverable (e.g. 'hired RPS', 'verified shortlist'), not just an activity ('source candidates').",
  },
  {
    key: "control" as const,
    letter: "C",
    label: "Within the recruiter's control",
    helper: "A reasonable recruiter using this brief can actually move the needle — not 'find a unicorn that doesn't exist'.",
  },
  {
    key: "overall" as const,
    letter: "O",
    label: "Serves the overall objective",
    helper: "Ties to the nuclear / decommissioning mission (or a deliberate adjacent placement), not a drive-by role.",
  },
  {
    key: "reconciled" as const,
    letter: "R",
    label: "Reconciled with other scouts",
    helper: "Doesn't poach from or overlap an existing active scout in a way that would burn the same contact pool.",
  },
  {
    key: "numbers" as const,
    letter: "N",
    label: "Measurable in numbers",
    helper: "You'll know when the scout has produced its accomplishment — a count (e.g. '3 verified shortlists' or '1 hire'), not a vibe.",
  },
];

type AcornKey = (typeof ACORN_CHECKS)[number]["key"];

// Exhortation vocabulary Gilbert's house tone forbids (mirrors the
// outreach-drafting rule in the api-server scoutDraftPrompt). Used purely
// for an ADVISORY brief lint below — it never blocks Create and never
// auto-ticks an ACORN box; the operator's attestation always governs.
const EXHORTATION_WORDS = [
  "rockstar", "rock star", "ninja", "guru", "superstar", "wizard", "unicorn",
  "passionate", "motivated", "energetic", "dynamic", "hungry", "driven",
  "go-getter", "self-starter", "results-driven", "world-class", "best-in-class",
  "fast-paced", "synergy", "synergize", "wear many hats",
];

// ─────────────────────────────────────────────────────────────────────────────
//  JD Writer dialog — AI-assisted Job Description drafter.
//
//  The agent is grounded in three things, all visible to the operator in
//  this dialog so they understand what it's "trained on":
//    • Gilbert (1978) house tone — same rules as outreach drafting + PD
//      auto-fill, listed in the footer for transparency.
//    • The uploaded JD corpus (~550 DOE-decommissioning entries) — the
//      proposal's "Sources" pill lists which titles informed this draft.
//    • The 4 most-recent scouts on this tenant — used as in-context
//      exemplars of "what a finished brief looks like here".
//
//  Read-only: clicking "Use this draft" fills the parent CreateScoutDialog
//  form fields and closes this sub-dialog. ACORN + Create are still the
//  gate to actually persisting a scout.
// ─────────────────────────────────────────────────────────────────────────────
function JdWriterDialog({
  open, onOpenChange, onUse,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onUse: (p: JdWriterProposal) => void;
}) {
  const { toast } = useToast();
  const [seedRoleTitle, setSeedRoleTitle] = useState("");
  const [seedNotes, setSeedNotes] = useState("");
  const [seedRequirements, setSeedRequirements] = useState("");
  const [proposal, setProposal] = useState<JdWriterProposal | null>(null);

  function reset() {
    setSeedRoleTitle(""); setSeedNotes(""); setSeedRequirements(""); setProposal(null);
  }

  const draft = useMutation({
    mutationFn: () => draftJdWithAi({ seedRoleTitle, seedNotes, seedRequirements }).then((r) => r.proposal),
    onSuccess: (p) => setProposal(p),
    onError: (err: Error) => {
      toast({ title: "Couldn't draft a JD", description: err.message, variant: "destructive" });
    },
  });

  // File upload path — same llmJdWriter on the server, just seeded from the
  // extracted text of an uploaded PDF/DOCX/TXT instead of a paste. Surfaces
  // a "truncated to 8k chars" notice when the source was longer so the
  // operator knows the model didn't see the full document.
  const fromFile = useMutation({
    mutationFn: (file: File) => draftJdFromFile({ file, seedRoleTitle, seedRequirements }),
    onSuccess: (r) => {
      setProposal(r.proposal);
      toast({
        title: `Parsed ${r.extractedChars.toLocaleString()} chars`,
        description: r.truncated
          ? "Source was longer than 8,000 chars — the model only saw the first 8k. Re-draft after editing if needed."
          : "Review the proposed brief below, then Use this draft.",
      });
    },
    onError: (err: Error) => {
      toast({ title: "Couldn't parse that file", description: err.message, variant: "destructive" });
    },
  });

  function handleOpenChange(next: boolean) {
    if (!next) reset();
    onOpenChange(next);
  }

  // Seed must have either a role title OR ≥30 chars of notes — same gate
  // the server enforces, mirrored here so the button disables instead of
  // 400-ing on click.
  const seedReady = seedRoleTitle.trim().length > 0 || seedNotes.trim().length >= 30;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display flex items-center gap-2">
            <Wand2 className="w-4 h-4 text-primary" />
            AI-assisted JD Writer
          </DialogTitle>
          <DialogDescription>
            Sketch the role in a sentence and the agent drafts a finished brief in the platform's Gilbert tone, grounded in the uploaded DOE-decommissioning JD corpus and your recent scouts.
          </DialogDescription>
        </DialogHeader>

        {/* ── Seed inputs ──────────────────────────────────────────── */}
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="jd-seed-role">Role title <span className="text-muted-foreground text-xs">(optional if notes are detailed)</span></Label>
            <Input
              id="jd-seed-role"
              placeholder="e.g. Senior Decommissioning Project Engineer"
              value={seedRoleTitle}
              onChange={(e) => setSeedRoleTitle(e.target.value)}
              maxLength={400}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="jd-seed-notes">Notes / paste-in <span className="text-muted-foreground text-xs">(min 30 chars if no role title)</span></Label>
            <Textarea
              id="jd-seed-notes"
              rows={4}
              placeholder="Bullets, a paragraph, or paste another JD here. The agent mirrors phrasing from the uploaded corpus and your recent scouts — it won't invent site names or certs you didn't mention."
              value={seedNotes}
              onChange={(e) => setSeedNotes(e.target.value)}
              maxLength={8000}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="jd-seed-reqs">Hard constraints <span className="text-muted-foreground text-xs">(optional — clearance, site, years)</span></Label>
            <Input
              id="jd-seed-reqs"
              placeholder="e.g. DOE Q clearance eligible, Hanford or SRS, 8+ yrs"
              value={seedRequirements}
              onChange={(e) => setSeedRequirements(e.target.value)}
              maxLength={400}
            />
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Button
              onClick={() => draft.mutate()}
              disabled={!seedReady || draft.isPending || fromFile.isPending}
              className="gap-1.5"
            >
              {draft.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              {proposal ? "Re-draft" : "Draft with AI"}
            </Button>
            {!seedReady && (
              <span className="text-[11px] text-muted-foreground/70 font-mono">
                Add a role title or 30+ chars of notes.
              </span>
            )}
          </div>

          {/* ── File upload path ─────────────────────────────────────
              An alternative seed: drop in an existing JD (PDF/DOCX/
              TXT/MD) and the server extracts the text and runs the
              same llmJdWriter the paste-in path uses. No DB write —
              still a read-only proposal until "Use this draft". */}
          <div className="rounded-md border border-dashed border-border/60 bg-background/40 p-2.5 space-y-1.5">
            <div className="flex items-center justify-between gap-3">
              <div className="text-xs leading-snug">
                <div className="font-mono uppercase tracking-widest text-muted-foreground text-[10px]">
                  Or upload a JD file
                </div>
                <div className="text-muted-foreground/80 mt-0.5 text-[11px]">
                  PDF, DOCX, TXT, MD — max 50 MB. The role title / hard constraints above are still applied.
                </div>
              </div>
              <label className="shrink-0">
                <input
                  type="file"
                  accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown"
                  className="hidden"
                  disabled={fromFile.isPending || draft.isPending}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) fromFile.mutate(f);
                    // Reset so picking the same file twice still fires onChange
                    e.target.value = "";
                  }}
                />
                <Button asChild size="sm" variant="outline" className="gap-1.5" disabled={fromFile.isPending || draft.isPending}>
                  <span className="cursor-pointer">
                    {fromFile.isPending
                      ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      : <FileUp className="w-3.5 h-3.5" />}
                    {fromFile.isPending ? "Parsing…" : "Upload JD"}
                  </span>
                </Button>
              </label>
            </div>
          </div>
        </div>

        {/* ── Proposal panel ───────────────────────────────────────── */}
        {proposal && (
          <div className="rounded-md border border-primary/30 bg-primary/5 p-4 space-y-3 mt-2">
            <div className="flex items-baseline justify-between gap-2">
              <div className="text-xs font-mono uppercase tracking-widest text-primary">
                Proposed brief
              </div>
              <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
                {proposal.brief.length} chars · {proposal.sourceTitles.length} sources
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Name</div>
              <div className="text-sm font-medium">{proposal.name}</div>
            </div>
            <div className="space-y-1.5">
              <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Role title</div>
              <div className="text-sm">{proposal.roleTitle}</div>
            </div>
            <div className="space-y-1.5">
              <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Brief</div>
              <div className="text-sm whitespace-pre-wrap leading-relaxed bg-background/60 rounded p-2.5 border border-border/60">
                {proposal.brief}
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Hard requirements</div>
              <div className="text-xs font-mono leading-relaxed bg-background/60 rounded p-2.5 border border-border/60">
                {proposal.requirements || <span className="text-muted-foreground italic">(none proposed)</span>}
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Why this draft</div>
              <div className="text-xs text-muted-foreground italic leading-snug">{proposal.rationale}</div>
            </div>
            {proposal.sourceTitles.length > 0 && (
              <div className="space-y-1.5 pt-1 border-t border-primary/20">
                <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground flex items-center gap-1">
                  <BookOpen className="w-3 h-3" /> Grounded in
                </div>
                <ul className="flex flex-wrap gap-1.5">
                  {proposal.sourceTitles.map((t, i) => (
                    <li key={i}>
                      <Badge variant="outline" className="text-[10px] font-mono">{t}</Badge>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        <DialogFooter className="flex-col sm:flex-row gap-2 sm:gap-0 items-stretch sm:items-center">
          <p className="text-[10px] text-muted-foreground/70 mr-auto font-mono leading-snug max-w-md">
            Tone is governed by Gilbert (1978) — accomplishment-noun framing, no exhortation, BEM-grounded. ACORN check still runs on Create.
          </p>
          <Button variant="ghost" onClick={() => handleOpenChange(false)}>Cancel</Button>
          <Button
            onClick={() => { if (proposal) { onUse(proposal); handleOpenChange(false); } }}
            disabled={!proposal}
          >
            Use this draft
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CreateScoutDialog({ onCreated }: { onCreated: (s: Scout) => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [roleTitle, setRoleTitle] = useState("");
  const [brief, setBrief] = useState("");
  const [requirements, setRequirements] = useState("");
  // Free-form vertical slug. Empty string = use API default ("nuclear").
  // Constrained to the same regex the API enforces (lowercase letters,
  // digits, hyphens, 1-32 chars) so the client can't construct a request
  // the server will reject.
  const [vertical, setVertical] = useState("");
  const verticalValid = vertical === "" || /^[a-z0-9-]{1,32}$/.test(vertical);
  const [acorn, setAcorn] = useState<Record<AcornKey, boolean>>({
    accomplishment: false,
    control: false,
    overall: false,
    reconciled: false,
    numbers: false,
  });
  const [jdWriterOpen, setJdWriterOpen] = useState(false);
  const { toast } = useToast();
  const qc = useQueryClient();

  // Apply a JD-Writer proposal into the form. We deliberately RESET the
  // ACORN ticks: the operator just got a new brief, they need to re-think
  // it through ACORN before committing — that's the entire point of the
  // gate. Carrying ticks across a re-draft would defeat Gilbert ch. 6.
  function applyJdProposal(p: JdWriterProposal) {
    setName(p.name);
    setRoleTitle(p.roleTitle);
    setBrief(p.brief);
    setRequirements(p.requirements);
    setAcorn({ accomplishment: false, control: false, overall: false, reconciled: false, numbers: false });
    toast({
      title: "Draft applied",
      description: "Review the brief, run ACORN, then Create when you're committed.",
    });
  }

  const acornPassed = ACORN_CHECKS.every((c) => acorn[c.key]);

  // ── Advisory brief lint (real, non-blocking) ────────────────────────────
  // ACORN is an operator attestation; these two checks make the form
  // genuinely READ the brief so the operator gets concrete signal, without
  // pretending to audit it. Both are advisory only — they never gate Create.
  const briefText = brief.trim();
  const briefHasNumber = /\d/.test(briefText);
  const briefExhortations = briefText
    ? Array.from(new Set(
        EXHORTATION_WORDS.filter((w) =>
          new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(briefText),
        ),
      ))
    : [];

  function resetForm() {
    setName(""); setRoleTitle(""); setBrief(""); setRequirements(""); setVertical("");
    setAcorn({ accomplishment: false, control: false, overall: false, reconciled: false, numbers: false });
  }

  const create = useMutation({
    mutationFn: () => createScout({
      name, roleTitle, brief,
      requirements: requirements || undefined,
      vertical: vertical.trim() || undefined,
    }),
    onSuccess: ({ sequence }) => {
      qc.invalidateQueries({ queryKey: ["scouts"] });
      onCreated(sequence);
      setOpen(false);
      resetForm();
      toast({ title: "Scout created", description: `"${sequence.name}" is ready to run.` });
    },
    onError: (err: Error) => {
      toast({ title: "Could not create scout", description: err.message, variant: "destructive" });
    },
  });

  // Reset on every close (Cancel, Escape, click-outside, or success that
  // already called resetForm). The pedagogical point of ACORN is that the
  // recruiter thinks through it on every brief — never carry boxes across.
  function handleOpenChange(next: boolean) {
    if (!next) resetForm();
    setOpen(next);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button size="sm" className="gap-1.5"><Plus className="w-4 h-4" />New scout</Button>
      </DialogTrigger>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display">New scout</DialogTitle>
          <DialogDescription>
            A scout is a saved sourcing brief. The agent will extract keywords from your brief, search Apollo on demand, and draft outreach for your approval.
          </DialogDescription>
        </DialogHeader>

        {/* ── AI-assisted JD writer entry point ────────────────────── */}
        <div className="flex items-center justify-between gap-3 rounded-md border border-primary/30 bg-primary/5 p-2.5 -mb-1">
          <div className="text-xs leading-snug">
            <div className="font-mono uppercase tracking-widest text-primary text-[10px]">
              Don't have a brief yet?
            </div>
            <div className="text-muted-foreground mt-0.5">
              Draft one with the AI — trained on the platform's Gilbert tone and the uploaded JD corpus.
            </div>
          </div>
          <Button size="sm" variant="outline" className="gap-1.5 shrink-0" onClick={() => setJdWriterOpen(true)}>
            <Wand2 className="w-3.5 h-3.5" />
            Draft with AI
          </Button>
        </div>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="name">Internal name</Label>
            <Input id="name" placeholder="e.g. Senior RPS for Sellafield" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="roleTitle">Role title</Label>
            <Input id="roleTitle" placeholder="e.g. Radiation Protection Supervisor" value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} maxLength={160} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="brief">Brief <span className="text-muted-foreground text-xs">(min 10 chars)</span></Label>
            <Textarea id="brief" rows={5} placeholder="What you're looking for, the project, dealbreakers." value={brief} onChange={(e) => setBrief(e.target.value)} maxLength={8000} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="requirements">Hard requirements <span className="text-muted-foreground text-xs">(optional)</span></Label>
            <Textarea id="requirements" rows={3} placeholder="SQEP, RPA, security clearance, etc." value={requirements} onChange={(e) => setRequirements(e.target.value)} maxLength={8000} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="vertical">
              Vertical <span className="text-muted-foreground text-xs">(optional · defaults to "nuclear")</span>
            </Label>
            <Input
              id="vertical"
              placeholder="nuclear, medical, legal, finance…"
              value={vertical}
              onChange={(e) => setVertical(e.target.value.toLowerCase())}
              maxLength={32}
              aria-invalid={!verticalValid}
            />
            <p className="text-[11px] text-muted-foreground/70 font-mono">
              Lowercase letters, digits, hyphens. Used to group scouts on the list and brand the agent's reasoning.
            </p>
            {!verticalValid && (
              <p className="text-[11px] text-destructive font-mono">Must match a-z, 0-9, hyphens (1–32 chars).</p>
            )}
          </div>

          {/* ── ACORN test — Gilbert (1978) ch. 6 ────────────────────────── */}
          <fieldset
            className="rounded-md border border-border bg-background/40 p-3 space-y-2"
            aria-describedby="acorn-intro"
          >
            <legend className="sr-only">ACORN test for a well-stated accomplishment</legend>
            <div className="flex items-baseline justify-between gap-2" aria-hidden="true">
              <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
                ACORN test · is this a well-stated accomplishment?
              </div>
              <span className={`text-[10px] font-mono uppercase tracking-widest ${acornPassed ? "text-primary" : "text-muted-foreground/60"}`}>
                {ACORN_CHECKS.filter((c) => acorn[c.key]).length} / {ACORN_CHECKS.length}
              </span>
            </div>
            <p id="acorn-intro" className="text-[11px] text-muted-foreground/80 leading-snug">
              Gilbert (1978): an accomplishment is only worth measuring if it passes all five. Tick each to confirm — and to commit to it.
            </p>
            <ul className="space-y-2 pt-1">
              {ACORN_CHECKS.map((c) => (
                <li key={c.key} className="flex items-start gap-2.5">
                  <Checkbox
                    id={`acorn-${c.key}`}
                    checked={acorn[c.key]}
                    onCheckedChange={(v) => setAcorn((prev) => ({ ...prev, [c.key]: v === true }))}
                    aria-describedby={`acorn-${c.key}-helper`}
                    className="mt-0.5"
                  />
                  <label htmlFor={`acorn-${c.key}`} className="text-sm cursor-pointer flex-1 leading-snug">
                    <span className="font-mono text-primary mr-1.5">{c.letter}</span>
                    <span className="font-medium">{c.label}</span>
                    <span id={`acorn-${c.key}-helper`} className="block text-[11px] text-muted-foreground/80 mt-0.5">
                      {c.helper}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            {briefText.length >= 10 && (
              <div className="rounded border border-border/60 bg-muted/30 p-2 mt-1 space-y-1">
                <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/70">
                  Brief lint · advisory (not part of your attestation)
                </div>
                {!briefHasNumber && (
                  <p className="text-[11px] text-amber-300/90 leading-snug">
                    <span className="font-mono mr-1">N</span>No number found in the brief yet — a count (e.g. &ldquo;3 verified shortlists&rdquo;) makes &ldquo;produced its accomplishment&rdquo; checkable.
                  </p>
                )}
                {briefExhortations.length > 0 && (
                  <p className="text-[11px] text-amber-300/90 leading-snug">
                    <span className="font-mono mr-1">Tone</span>Gilbert avoids exhortation — consider removing: {briefExhortations.join(", ")}.
                  </p>
                )}
                {briefHasNumber && briefExhortations.length === 0 && (
                  <p className="text-[11px] text-emerald-300/80 leading-snug">
                    No measurability or tone flags detected. Your ACORN attestation still governs.
                  </p>
                )}
              </div>
            )}
          </fieldset>
        </div>
        <DialogFooter className="flex-col sm:flex-row gap-2 sm:gap-0 items-stretch sm:items-center">
          {!acornPassed && (
            <p className="text-[11px] text-muted-foreground/70 mr-auto font-mono">
              Complete the ACORN test to enable Create.
            </p>
          )}
          <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
          <Button
            onClick={() => create.mutate()}
            disabled={
              create.isPending ||
              !name.trim() ||
              !roleTitle.trim() ||
              brief.trim().length < 10 ||
              !verticalValid ||
              !acornPassed
            }
          >
            {create.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Create scout"}
          </Button>
        </DialogFooter>
      </DialogContent>
      <JdWriterDialog open={jdWriterOpen} onOpenChange={setJdWriterOpen} onUse={applyJdProposal} />
    </Dialog>
  );
}

function ScoutDetail({ scoutId }: { scoutId: number }) {
  const { toast } = useToast();
  const detailTracking = useScoutTracking();
  const qc = useQueryClient();

  const scoutQ = useQuery({
    queryKey: ["scout", scoutId],
    queryFn: () => getScout(scoutId).then((r) => r.sequence),
  });
  const weightsQ = useQuery({
    queryKey: ["scout-weights", scoutId],
    queryFn: () => getScoutWeights(scoutId),
  });
  const bemQ = useQuery({
    queryKey: ["scout-bem", scoutId],
    queryFn: () => getScoutBEM(scoutId),
  });
  const runsQ = useQuery({
    queryKey: ["scout-runs", scoutId],
    queryFn: () => listScoutRuns(scoutId).then((r) => r.runs),
  });
  const draftsQ = useQuery({
    queryKey: ["scout-drafts", scoutId],
    queryFn: () => listMessages({ sequenceId: scoutId, status: "draft" }).then((r) => r.messages),
  });
  // All messages for this scout (no status filter) — used to dedupe into a
  // "Prospects found" roster shown right under Learned weights so the
  // recruiter can scan the people their scout has surfaced without
  // bouncing to the Inbox. Dedup by contactId; keep the highest-scoring
  // latest message per contact as the deeplink target.
  const prospectsQ = useQuery({
    queryKey: ["scout-prospects", scoutId],
    queryFn: () => listAllScoutMessages(scoutId),
  });

  // ── Editable brief ──────────────────────────────────────────────────────
  // Toggle between read mode (the existing Brief card) and edit mode with
  // Input(name + roleTitle) + Textarea(brief + requirements). Save calls
  // the existing PATCH /recruiter/sequences/:id via updateScout. We
  // initialise form state from server data inside an effect keyed on
  // scout.id so switching scouts in the left rail resets the form.
  const [editBrief, setEditBrief] = useState(false);
  const [briefForm, setBriefForm] = useState<{ name: string; roleTitle: string; brief: string; requirements: string }>({
    name: "", roleTitle: "", brief: "", requirements: "",
  });
  useEffect(() => {
    if (!scoutQ.data) return;
    setBriefForm({
      name: scoutQ.data.name,
      roleTitle: scoutQ.data.roleTitle,
      brief: scoutQ.data.brief,
      requirements: scoutQ.data.requirements ?? "",
    });
    setEditBrief(false);
  }, [scoutQ.data?.id]);
  const saveBrief = useMutation({
    mutationFn: () => updateScout(scoutId, {
      name: briefForm.name,
      roleTitle: briefForm.roleTitle,
      brief: briefForm.brief,
      requirements: briefForm.requirements.trim() === "" ? null : briefForm.requirements,
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["scout", scoutId] });
      qc.invalidateQueries({ queryKey: ["scouts"] });
      // Brief edits change the keyword set the agent extracts, so the BEM
      // rubric and learned weights are now stale relative to the new
      // brief. Force a refetch so the operator sees the new classification
      // immediately rather than after the next page reload.
      qc.invalidateQueries({ queryKey: ["scout-bem", scoutId] });
      qc.invalidateQueries({ queryKey: ["scout-weights", scoutId] });
      toast({ title: "Brief updated", description: "Next run will use the new brief." });
      setEditBrief(false);
    },
    onError: (err: Error) => {
      toast({ title: "Could not update brief", description: err.message, variant: "destructive" });
    },
  });

  const runMut = useMutation({
    mutationFn: async () => {
      const { run } = await createScoutRun(scoutId);
      // Immediately invoke the Apollo search for this run. Backend honestly
      // 503s if APOLLO_API_KEY is missing — we surface that to the user.
      return searchApolloForRun(run.id);
    },
    onSuccess: (r) => {
      toast({
        title: "Run complete",
        description: `${r.candidatesFound} candidates found · ${r.draftsCreated} drafts ready for review.`,
      });
      qc.invalidateQueries({ queryKey: ["scout-runs", scoutId] });
      qc.invalidateQueries({ queryKey: ["scout-drafts", scoutId] });
      qc.invalidateQueries({ queryKey: ["scout-prospects", scoutId] });
      qc.invalidateQueries({ queryKey: ["scout-weights", scoutId] });
    },
    onError: (err: Error) => {
      toast({ title: "Run failed", description: err.message, variant: "destructive" });
    },
  });

  if (scoutQ.isLoading) {
    return <div className="p-6 text-sm text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin inline mr-2" />Loading scout…</div>;
  }
  if (scoutQ.error) {
    return <div className="p-6 text-sm text-destructive flex gap-2"><AlertCircle className="w-4 h-4 mt-0.5" />{(scoutQ.error as Error).message}</div>;
  }
  const scout = scoutQ.data;
  if (!scout) return null;

  const weights = weightsQ.data?.weights ?? {};
  const sortedWeights = Object.entries(weights).sort((a, b) => b[1] - a[1]).slice(0, 12);
  const runs = runsQ.data ?? [];
  const drafts = draftsQ.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <Link href={`/app/scouts/${scout.id}`} className="text-2xl font-display font-bold hover:text-primary transition-colors">
              {scout.name}
            </Link>
            <StatusPill status={scout.status} />
          </div>
          <p className="text-sm text-muted-foreground font-mono uppercase tracking-wider">{scout.roleTitle}</p>
          <ScoutPipelineTags detail loading={detailTracking.isLoading}
            tracking={detailTracking.data?.tracking.find((t) => t.scoutId === scout.id)} />
          <div className="mt-1 flex gap-3 text-[11px] font-mono">
            <Link href="/app/vault" className="text-primary hover:underline">Resumes in vault</Link>
            <Link href="/app/pipeline" className="text-primary hover:underline">Pipeline</Link>
          </div>
          <Link href={`/app/scouts/${scout.id}`} className="text-[11px] font-mono text-primary hover:underline">
            Open selection workbench →
          </Link>
        </div>
        <Button onClick={() => runMut.mutate()} disabled={runMut.isPending || scout.status !== "active"} className="gap-1.5">
          {runMut.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
          Run now
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-lg border border-border bg-card p-4">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Brief</h3>
            {!editBrief ? (
              <Button size="sm" variant="ghost" className="h-6 px-2 gap-1 text-[11px]" onClick={() => setEditBrief(true)}>
                <Pencil className="w-3 h-3" /> Edit
              </Button>
            ) : (
              <div className="flex items-center gap-1">
                <Button
                  size="sm" variant="ghost" className="h-6 px-2 gap-1 text-[11px]"
                  onClick={() => {
                    // Discard local edits — snap back to server values
                    // before leaving edit mode so reopening shows ground
                    // truth, not stale unsaved input.
                    setBriefForm({
                      name: scout.name,
                      roleTitle: scout.roleTitle,
                      brief: scout.brief,
                      requirements: scout.requirements ?? "",
                    });
                    setEditBrief(false);
                  }}
                  disabled={saveBrief.isPending}
                >
                  <X className="w-3 h-3" /> Cancel
                </Button>
                <Button
                  size="sm" className="h-6 px-2 gap-1 text-[11px]"
                  onClick={() => saveBrief.mutate()}
                  disabled={saveBrief.isPending || briefForm.brief.trim().length === 0 || briefForm.roleTitle.trim().length === 0}
                >
                  {saveBrief.isPending
                    ? <Loader2 className="w-3 h-3 animate-spin" />
                    : <Save className="w-3 h-3" />}
                  Save
                </Button>
              </div>
            )}
          </div>
          {editBrief ? (
            <div className="space-y-3">
              <div className="space-y-1">
                <Label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Internal name</Label>
                <Input value={briefForm.name} onChange={(e) => setBriefForm((f) => ({ ...f, name: e.target.value }))} maxLength={120} />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Role title</Label>
                <Input value={briefForm.roleTitle} onChange={(e) => setBriefForm((f) => ({ ...f, roleTitle: e.target.value }))} maxLength={160} />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Brief</Label>
                <Textarea
                  rows={8}
                  value={briefForm.brief}
                  onChange={(e) => setBriefForm((f) => ({ ...f, brief: e.target.value }))}
                  maxLength={8000}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Hard requirements</Label>
                <Textarea
                  rows={4}
                  value={briefForm.requirements}
                  onChange={(e) => setBriefForm((f) => ({ ...f, requirements: e.target.value }))}
                  maxLength={8000}
                  placeholder="(optional — clearance, site, years, etc.)"
                />
              </div>
              <p className="text-[10px] text-muted-foreground/70 font-mono leading-snug">
                Saving will re-classify tags into the BEM rubric and refresh learned weights on the next run.
              </p>
            </div>
          ) : (
            <>
              <p className="text-sm whitespace-pre-wrap leading-relaxed">{scout.brief}</p>
              {scout.requirements && (
                <>
                  <h3 className="text-xs font-mono uppercase tracking-widest text-muted-foreground mt-4 mb-2">Hard requirements</h3>
                  <p className="text-sm whitespace-pre-wrap leading-relaxed">{scout.requirements}</p>
                </>
              )}
            </>
          )}
        </div>

        <div className="rounded-lg border border-border bg-card p-4">
          <h3 className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-2 flex items-center gap-1.5">
            <Activity className="w-3 h-3" />Learned weights
          </h3>
          {sortedWeights.length === 0 ? (
            <p className="text-xs text-muted-foreground italic">No feedback yet — every matching tag scores at the default weight of 1.0.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {sortedWeights.map(([tag, w]) => (
                <Badge key={tag} variant="outline" className={w >= 1 ? "border-primary/40 text-primary" : "border-border text-muted-foreground"}>
                  {tag} <span className="ml-1 font-mono opacity-70">{w.toFixed(2)}</span>
                </Badge>
              ))}
            </div>
          )}
          {weightsQ.data?.note && (
            <p className="text-[11px] text-muted-foreground/70 mt-3 leading-relaxed">{weightsQ.data.note}</p>
          )}

          {/* ── Prospects found ──────────────────────────────────────
              Deduped roster of every contact this scout has surfaced
              (any status). Sits under Learned weights so the recruiter
              can see WHO the weights are learning from without
              clicking into the Inbox. Top 12 by candidate score; click
              a row to jump to that specific message in the Inbox. */}
          {(() => {
            const all = prospectsQ.data ?? [];
            // Dedup by contactId — the endpoint is newest first, so the
            // first row is the candidate's current communication state.
            // Use m.id as fallback key when contactId is null (legacy/pre-fix rows)
            // so each message still appears rather than all collapsing to one slot.
            const byContact = new Map<number, typeof all[number]>();
            for (const m of all) {
              const key = m.contactId ?? -(m.id);
              if (!byContact.has(key)) byContact.set(key, m);
            }
            const candidates = Array.from(byContact.values())
              .sort((a, b) => (b.candidateScore ?? 0) - (a.candidateScore ?? 0));
            // Discovery rows across runs are not unique candidates. Show
            // the distinct roster count as the primary number.
            const totalFound = runs.reduce((sum, r) => sum + (r.candidatesFound ?? 0), 0);
            return (
              <div className="mt-4 pt-4 border-t border-border/60">
                <h4 className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-2 flex items-center gap-1.5">
                  <Users className="w-3 h-3" /> Candidates found
                  {candidates.length > 0 && (
                    <span className="text-[10px] font-mono text-muted-foreground/70">· {candidates.length} unique</span>
                  )}
                </h4>
                {prospectsQ.isLoading ? (
                  <p className="text-xs text-muted-foreground"><Loader2 className="w-3 h-3 animate-spin inline mr-1.5" />Loading…</p>
                ) : prospectsQ.isError ? (
                  <p className="text-xs text-destructive/80 font-mono">
                    Could not load candidates: {(prospectsQ.error as Error)?.message ?? "unknown error"}
                  </p>
                ) : candidates.length === 0 ? (
                  <p className="text-xs text-muted-foreground italic">
                    No candidates yet. Click &ldquo;Run now&rdquo; to source candidates from Apollo.
                  </p>
                ) : (
                  <>
                    {totalFound > 0 && totalFound !== candidates.length && (
                      <p className="text-[11px] text-muted-foreground mb-2">
                        {totalFound} discovery results across runs · {candidates.length} distinct people
                      </p>
                    )}
                    <ul className="text-sm divide-y divide-border/60 max-h-80 overflow-y-auto -mx-1 px-1">
                      {candidates.slice(0, 12).map((m) => (
                        <li key={m.id} className="py-1.5">
                          <Link
                            to={`/app/reviews?section=email&scoutId=${scoutId}&tab=found&messageId=${m.id}`}
                            className="block group"
                          >
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="font-medium text-sm truncate group-hover:text-primary transition-colors">
                                {m.contactFullName ?? "Unknown candidate"}
                              </span>
                              <span className="text-[11px] font-mono text-muted-foreground shrink-0">
                                {m.candidateScore == null ? "Not scored" : `${m.candidateScore}%`}
                              </span>
                            </div>
                            <div className="text-[11px] text-muted-foreground truncate">
                              {m.contactTitle ?? "—"}{m.contactCompanyName ? ` · ${m.contactCompanyName}` : ""}
                            </div>
                          </Link>
                        </li>
                      ))}
                    </ul>
                    {candidates.length > 0 && (
                      <Link
                        to={`/app/reviews?section=email&scoutId=${scoutId}&tab=found`}
                        className="text-[11px] font-mono uppercase tracking-wider text-primary hover:underline inline-flex items-center gap-1 mt-2"
                      >
                        Open all {candidates.length} candidates in Draft Reviews →
                      </Link>
                    )}
                  </>
                )}
              </div>
            );
          })()}
        </div>
      </div>

      {/* ── BEM Rubric — Gilbert (1978) Behavior Engineering Model ───────── */}
      <div className="rounded-lg border border-border bg-card p-4">
        <div className="flex items-baseline justify-between gap-3 flex-wrap mb-1">
          <h3 className="text-xs font-mono uppercase tracking-widest text-muted-foreground flex items-center gap-1.5">
            <Activity className="w-3 h-3" />BEM Rubric · Gilbert (1978)
          </h3>
          <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground/60">
            Worthy Performance · 6-cell breakdown
          </span>
        </div>
        {bemQ.isLoading ? (
          <p className="text-xs text-muted-foreground"><Loader2 className="w-3 h-3 animate-spin inline mr-1.5" />Classifying tags…</p>
        ) : !bemQ.data ? (
          <p className="text-xs text-muted-foreground italic">BEM rubric unavailable for this scout.</p>
        ) : (
          <>
            <div className="grid gap-2 sm:grid-cols-2 mt-3">
              {bemQ.data.cells.map((cell) => {
                const meta = bemQ.data!.cellMeta[cell];
                const weight = bemQ.data!.cellWeights[cell];
                const tagCount = bemQ.data!.perCellTagCount[cell] ?? 0;
                const tags = bemQ.data!.perCellTags[cell] ?? [];
                const isEnv = meta.axis === "environment";
                return (
                  <div
                    key={cell}
                    className={`rounded border p-2.5 ${BEM_CELL_COLOR[cell]} bg-card`}
                    data-testid={`bem-cell-${cell}`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="flex items-baseline gap-2 min-w-0">
                        <span className="font-mono text-xs font-bold">{cell}</span>
                        <span className="text-sm font-semibold text-foreground truncate">{meta.label}</span>
                        <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground/60 shrink-0">
                          {isEnv ? "env" : "ind"}
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-muted-foreground shrink-0">
                        w {weight.toFixed(2)} · {tagCount} tag{tagCount === 1 ? "" : "s"}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground/80 mt-1 leading-snug">{meta.oneLiner}</p>
                    {tags.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {tags.slice(0, 8).map((t) => (
                          <span key={t} className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-background/60 border border-border/60 text-foreground/80">
                            {t}
                          </span>
                        ))}
                        {tags.length > 8 && (
                          <span className="text-[10px] font-mono text-muted-foreground/60">+{tags.length - 8}</span>
                        )}
                      </div>
                    )}
                    {tagCount === 0 && (
                      <p className="text-[10px] font-mono italic text-muted-foreground/60 mt-1.5">
                        {cell === "I"
                          ? "Interview-only — cannot be inferred from a profile."
                          : "Brief covers no signals in this cell."}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
            <p className="text-[11px] text-muted-foreground/70 mt-3 leading-relaxed">
              {bemQ.data.note}
            </p>
            <p className="text-[10px] font-mono text-muted-foreground/50 mt-1.5 italic">
              {bemQ.data.citation}
            </p>
          </>
        )}
      </div>

      <div className="rounded-lg border border-border bg-card p-4">
        <h3 className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3">Recent runs</h3>
        {runsQ.isLoading ? (
          <p className="text-xs text-muted-foreground"><Loader2 className="w-3 h-3 animate-spin inline mr-1.5" />Loading…</p>
        ) : runs.length === 0 ? (
          <p className="text-xs text-muted-foreground italic">No runs yet. Click "Run now" to source candidates.</p>
        ) : (
          <ul className="text-sm divide-y divide-border">
            {runs.slice(0, 5).map((r) => (
              <li key={r.id} className="py-2 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs text-muted-foreground w-12">#{r.id}</span>
                  <span className={`text-xs font-mono uppercase tracking-widest ${r.status === "failed" ? "text-destructive" : r.status === "completed" ? "text-primary" : "text-muted-foreground"}`}>{r.status}</span>
                  {r.error && <span className="text-xs text-destructive truncate max-w-[20rem]" title={r.error}>{r.error}</span>}
                </div>
                <div className="text-xs text-muted-foreground font-mono">
                  {r.candidatesFound} found · {r.draftsCreated} drafts · {formatRelative(r.completedAt ?? r.createdAt)}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="rounded-lg border border-border bg-card p-4">
        <h3 className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3 flex items-center gap-1.5">
          <Mail className="w-3 h-3" />Drafts pending approval
        </h3>
        {draftsQ.isLoading ? (
          <p className="text-xs text-muted-foreground"><Loader2 className="w-3 h-3 animate-spin inline mr-1.5" />Loading…</p>
        ) : drafts.length === 0 ? (
          <p className="text-xs text-muted-foreground italic">
            No drafts pending. Approve and send drafts from Draft Reviews once you've run a scout.
          </p>
        ) : (
          <ul className="text-sm divide-y divide-border">
            {drafts.slice(0, 5).map((m) => (
              <li key={m.id} className="py-2 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-medium truncate">
                    {m.contactFullName ?? "Unknown candidate"}
                    {m.contactTitle && <span className="text-muted-foreground font-normal"> · {m.contactTitle}</span>}
                  </div>
                  <div className="text-xs text-muted-foreground truncate">{m.subject}</div>
                  <div className="text-[11px] text-muted-foreground/70 font-mono">
                    {m.contactCompanyName ?? "—"} · fit {m.candidateScore ?? 0}% · {formatRelative(m.createdAt)}
                  </div>
                </div>
                <Link
                  to={`/app/reviews?section=email&scoutId=${scoutId}&messageId=${m.id}`}
                  className="text-xs font-mono uppercase tracking-wider text-primary hover:underline shrink-0"
                >
                  Review →
                </Link>
              </li>
            ))}
          </ul>
        )}
        {drafts.length > 0 && (
          <div className="mt-3 pt-3 border-t border-border/60">
            <Link
              to={`/app/reviews?section=email&scoutId=${scoutId}`}
              className="text-xs font-mono uppercase tracking-wider text-primary hover:underline inline-flex items-center gap-1"
            >
              Open {drafts.length} draft{drafts.length === 1 ? "" : "s"} in Draft Reviews →
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}

// Upload-your-resume entry point. Uploads to the user's PRIMARY resume slot
// (server-side, keyed by signed-in account) so the resume persists across
// scouts and is reusable — no sample scout is seeded. The Scouts page shows
// the current primary resume in a "Your Resume" card and offers a per-scout
// "Score against this scout" action that reuses the stored parse.
const RESUME_FILE_ACCEPT = ".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown";
const RESUME_MAX_BYTES = 20 * 1024 * 1024;

function UploadResumeButton({
  variant = "outline",
  label = "Upload your resume",
}: {
  variant?: "outline" | "default";
  label?: string;
}) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const inputRef = useRef<HTMLInputElement | null>(null);

  const upload = useMutation({
    mutationFn: (file: File) => uploadMyResume(file),
    onSuccess: ({ resume }) => {
      qc.invalidateQueries({ queryKey: ["my-resume"] });
      toast({
        title: "Resume saved",
        description: resume
          ? `Parsed “${resume.filename}”. It now lives on your account and can be scored against any scout.`
          : "Resume uploaded.",
      });
    },
    onError: (err: Error) => {
      toast({ title: "Resume upload failed", description: err.message, variant: "destructive" });
    },
  });

  const handlePick = () => inputRef.current?.click();
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-picking the same file
    if (!file) return;
    if (file.size > RESUME_MAX_BYTES) {
      toast({ title: "File too large", description: "Resumes must be 20 MB or smaller.", variant: "destructive" });
      return;
    }
    upload.mutate(file);
  };

  return (
    <>
      <input ref={inputRef} type="file" accept={RESUME_FILE_ACCEPT} className="hidden" onChange={handleChange} />
      <Button size="sm" variant={variant} onClick={handlePick} disabled={upload.isPending} className="gap-1.5">
        {upload.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
        {upload.isPending ? "Uploading…" : label}
      </Button>
    </>
  );
}

// "Your Resume" card on the Scouts page. Shows the stored primary resume
// (filename, when uploaded, parsed name/title) or an empty state with an
// upload CTA. When a scout is selected, exposes a "Score against this scout"
// action that calls /me/resume/apply/:scoutId — no re-upload, no re-parse.
function YourResumeCard({ selectedScout }: { selectedScout: Scout | null }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const replaceInputRef = useRef<HTMLInputElement | null>(null);

  const meQ = useQuery({ queryKey: ["my-resume"], queryFn: getMyResume });
  const resume: UserResume | null = meQ.data?.resume ?? null;

  const replace = useMutation({
    mutationFn: (file: File) => uploadMyResume(file),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["my-resume"] });
      qc.invalidateQueries({ queryKey: ["career"] });
      qc.invalidateQueries({ queryKey: ["vault"] });
      toast({ title: "Primary resume updated", description: "Earlier versions remain in your career workspace." });
    },
    onError: (err: Error) => toast({ title: "Replace failed", description: err.message, variant: "destructive" }),
  });

  const remove = useMutation({
    mutationFn: () => deleteMyResume(),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["my-resume"] });
      qc.invalidateQueries({ queryKey: ["career"] });
      qc.invalidateQueries({ queryKey: ["vault"] });
      toast({ title: "Primary selection cleared", description: "Saved versions remain in your career workspace." });
    },
    onError: (err: Error) => toast({ title: "Remove failed", description: err.message, variant: "destructive" }),
  });

  const apply = useMutation({
    mutationFn: (scoutId: number) => applyMyResumeToScout(scoutId),
    onSuccess: ({ resume: r }, scoutId) => {
      qc.invalidateQueries({ queryKey: ["scout-resumes", scoutId] });
      toast({
        title: "Scored against scout",
        description: r.fitScore != null ? `Fit ${r.fitScore}/100. Opening scout…` : "Scored. Opening scout…",
      });
      setLocation(`/app/scouts/${scoutId}`);
    },
    onError: (err: Error) => toast({ title: "Could not score", description: err.message, variant: "destructive" }),
  });

  const handleReplaceChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > RESUME_MAX_BYTES) {
      toast({ title: "File too large", description: "Resumes must be 20 MB or smaller.", variant: "destructive" });
      return;
    }
    replace.mutate(file);
  };

  if (meQ.isLoading) {
    return (
      <div className="rounded-xl border border-border bg-card/30 p-4 mb-6 text-sm text-muted-foreground flex items-center gap-2">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading your resume…
      </div>
    );
  }

  if (!resume) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-card/30 p-5 mb-6 flex flex-col sm:flex-row sm:items-center gap-4">
        <div className="flex items-start gap-3 flex-1">
          <div className="w-10 h-10 rounded-lg bg-muted flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5 text-muted-foreground" />
          </div>
          <div>
            <div className="font-medium">Your resume isn't on file yet</div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Upload once — the agent will parse it and you can score it against any scout without re-uploading.
            </p>
          </div>
        </div>
        <UploadResumeButton variant="default" label="Upload your resume" />
      </div>
    );
  }

  const parsedName = resume.parsed?.fullName ?? null;
  const parsedTitle = resume.parsed?.currentTitle ?? null;
  const parsedCo = resume.parsed?.currentCompany ?? null;
  const sizeKB = resume.sizeBytes ? Math.max(1, Math.round(resume.sizeBytes / 1024)) : null;

  return (
    <div className="rounded-xl border border-border bg-card/40 p-5 mb-6">
      <div className="flex flex-col lg:flex-row lg:items-center gap-4">
        <div className="flex items-start gap-3 flex-1 min-w-0">
          <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5 text-primary" />
          </div>
          <div className="min-w-0">
            <div className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-0.5">Your resume</div>
            <div className="font-medium truncate">{resume.filename}</div>
            <div className="text-xs text-muted-foreground mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5">
              <span>Uploaded {formatRelative(resume.updatedAt)}</span>
              {sizeKB && <span>{sizeKB.toLocaleString()} KB</span>}
              {parsedName && <span className="truncate">Parsed as {parsedName}</span>}
              {(parsedTitle || parsedCo) && (
                <span className="truncate">{[parsedTitle, parsedCo].filter(Boolean).join(" @ ")}</span>
              )}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {selectedScout && (
            <Button
              size="sm"
              variant="default"
              onClick={() => apply.mutate(selectedScout.id)}
              disabled={apply.isPending}
              className="gap-1.5"
              title={`Score this resume against "${selectedScout.name}"`}
            >
              {apply.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Target className="w-4 h-4" />}
              {apply.isPending ? "Scoring…" : "Score against selected scout"}
            </Button>
          )}
          <input ref={replaceInputRef} type="file" accept={RESUME_FILE_ACCEPT} className="hidden" onChange={handleReplaceChange} />
          <Button size="sm" variant="outline" onClick={() => replaceInputRef.current?.click()} disabled={replace.isPending} className="gap-1.5">
            {replace.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            Replace
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              if (window.confirm("Clear your primary resume selection? Saved versions remain in your career workspace; nothing will be selected for personal matching.")) remove.mutate();
            }}
            disabled={remove.isPending}
            className="gap-1.5 text-muted-foreground hover:text-destructive"
            title="Clear primary resume selection (saved versions remain)"
            aria-label="Clear primary resume selection"
          >
            <Trash2 className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
//  Featured client — Brown Federal Services.
//
//  Same /api/recruiting/partner-bfs/featured endpoint the public Jobs page
//  uses. On Scouts, the framing is operator-facing: these are roles a real
//  partner is actively hiring for; the operator can copy a title to seed a
//  scout brief (clipboard + toast), or open Paycom to read the full JD
//  before drafting. Nothing here is gated — the panel always shows for
//  any signed-in operator who can reach this page.
// ─────────────────────────────────────────────────────────────────────────────
type BfsPartner = {
  source: string; boardToken: string; companyName: string;
  website: string; careersUrl: string; tagline: string; description: string;
};
type BfsJob = {
  id: number; externalId: string; title: string;
  department: string | null; location: string | null; workType: string | null;
  applyUrl: string; description: string | null;
};

// ─────────────────────────────────────────────────────────────────────────────
//  Welcome banner — greets a newly onboarded client on the Scouts landing
//  (the /app post-login page). Static + self-contained (no API). To welcome a
//  different client, update WELCOME_CLIENT / WELCOME_CONTACT below.
// ─────────────────────────────────────────────────────────────────────────────
const WELCOME_CLIENT = "vimanasearch.com";
const WELCOME_CONTACT = "Evan";

function WelcomeBanner() {
  return (
    <div className="mb-8 rounded-xl border-2 border-primary/50 bg-gradient-to-br from-primary/10 via-card to-card p-5">
      <div className="flex items-start gap-3">
        <div className="shrink-0 mt-0.5 rounded-lg bg-primary/15 border border-primary/30 p-2">
          <Sparkles className="w-5 h-5 text-primary" />
        </div>
        <div className="min-w-0">
          <div className="text-[11px] font-mono uppercase tracking-wider text-primary mb-1">
            New client · welcome aboard
          </div>
          <div className="font-display text-2xl font-bold leading-tight">
            Welcome, {WELCOME_CLIENT}
          </div>
          <p className="text-sm text-foreground/80 mt-1 max-w-2xl leading-relaxed">
            Great to have you, <span className="font-semibold text-foreground">{WELCOME_CONTACT}</span>.
            Your scouts are ready — brief a role and the agent drafts the outreach for your review.
            Nothing is ever sent without your approval.
          </p>
        </div>
      </div>
    </div>
  );
}

function FeaturedClientBFS() {
  const { toast } = useToast();
  const q = useQuery({
    queryKey: ["partner-bfs", "featured"],
    queryFn: async () => {
      const r = await fetch(`${API_BASE}/api/recruiting/partner-bfs/featured`);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json() as Promise<{ partner: BfsPartner | null; jobs: BfsJob[] }>;
    },
  });

  const copyTitle = async (title: string) => {
    try {
      await navigator.clipboard.writeText(title);
      toast({
        title: "Title copied",
        description: "Click \"New scout\" above to brief the agent — paste into Role title.",
      });
    } catch {
      toast({ title: "Couldn't copy", description: "Select the title manually.", variant: "destructive" });
    }
  };

  if (q.isLoading || !q.data?.partner) return null;
  const { partner, jobs } = q.data;

  return (
    <div className="mb-8 rounded-xl border-2 border-gold/50 bg-gradient-to-br from-gold/5 via-card to-card p-5">
      <div className="flex items-start justify-between gap-4 mb-3">
        <div className="min-w-0">
          <div className="text-[11px] font-mono uppercase tracking-wider text-gold mb-1.5 inline-flex items-center gap-1.5">
            <Star className="w-3 h-3" /> Featured client · open requisitions
          </div>
          <div className="font-display text-2xl font-bold leading-tight">
            {partner.companyName}
          </div>
          <div className="text-sm text-foreground/80 mt-0.5">{partner.tagline}</div>
        </div>
        <div className="shrink-0 flex flex-col items-end gap-1.5">
          <a
            href={partner.careersUrl}
            target="_blank" rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gold text-background text-xs font-medium hover:bg-gold/90 transition-colors"
          >
            BFS careers portal <ExternalLink className="w-3 h-3" />
          </a>
          <a
            href={partner.website}
            target="_blank" rel="noreferrer"
            className="text-[11px] text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
          >
            brownfederalservices.com <ExternalLink className="w-2.5 h-2.5" />
          </a>
        </div>
      </div>

      <p className="text-xs text-muted-foreground leading-relaxed mb-3">
        {partner.description}{" "}
        <span className="text-foreground/70">
          Use these as warm-starts for new scout briefs — copy the title, then click
          <span className="font-mono text-foreground/90"> New scout</span> above to draft a brief in Gilbert tone.
        </span>
      </p>

      {jobs.length === 0 ? (
        <div className="rounded-md border border-border bg-card/60 px-3 py-3 text-xs text-muted-foreground font-mono">
          No BFS roles curated yet — see all current openings on the
          <a href={partner.careersUrl} target="_blank" rel="noreferrer" className="text-primary hover:underline ml-1 inline-flex items-center gap-1">
            BFS careers portal <ExternalLink className="w-3 h-3" />
          </a>.
        </div>
      ) : (
        <div className="grid gap-1.5">
          {jobs.map((j) => (
            <div key={j.id} className="flex items-center gap-2 rounded-md bg-card/60 border border-border px-3 py-2">
              <span className="shrink-0 px-1.5 py-0.5 rounded text-[9.5px] font-mono tracking-widest bg-gold/15 text-gold border border-gold/40">
                BFS
              </span>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium truncate">{j.title}</div>
                <div className="text-[11px] text-muted-foreground truncate">
                  {[j.department, j.location, j.workType].filter(Boolean).join(" · ") || "Open requisition"}
                </div>
              </div>
              <button
                type="button"
                onClick={() => copyTitle(j.title)}
                className="shrink-0 inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground border border-border rounded px-2 py-1"
                title="Copy title to clipboard"
              >
                <Copy className="w-3 h-3" /> Seed scout
              </button>
              <a
                href={j.applyUrl}
                target="_blank" rel="noreferrer"
                className="shrink-0 text-[11.5px] text-primary hover:underline inline-flex items-center gap-1"
              >
                Apply <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
//  Featured client — Next Logical Solutions (NLS).
//
//  Static partner served by /api/recruiting/partner-nls/featured. Operator
//  framing matches FeaturedClientBFS: copy a title to seed a scout brief, or
//  open the partner careers page to read the full JD. Apply links email NLS.
// ─────────────────────────────────────────────────────────────────────────────
function FeaturedClientNLS() {
  const { toast } = useToast();
  const q = useQuery({
    queryKey: ["partner-nls", "featured"],
    queryFn: async () => {
      const r = await fetch(`${API_BASE}/api/recruiting/partner-nls/featured`);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json() as Promise<{ partner: BfsPartner | null; jobs: BfsJob[] }>;
    },
  });

  const copyTitle = async (title: string) => {
    try {
      await navigator.clipboard.writeText(title);
      toast({
        title: "Title copied",
        description: "Click \"New scout\" above to brief the agent — paste into Role title.",
      });
    } catch {
      toast({ title: "Couldn't copy", description: "Select the title manually.", variant: "destructive" });
    }
  };

  if (q.isLoading || !q.data?.partner) return null;
  const { partner, jobs } = q.data;

  return (
    <div className="mb-8 rounded-xl border-2 border-gold/50 bg-gradient-to-br from-gold/5 via-card to-card p-5">
      <div className="flex items-start justify-between gap-4 mb-3">
        <div className="min-w-0">
          <div className="text-[11px] font-mono uppercase tracking-wider text-gold mb-1.5 inline-flex items-center gap-1.5">
            <Star className="w-3 h-3" /> Featured client · open requisitions
          </div>
          <div className="font-display text-2xl font-bold leading-tight">
            {partner.companyName}
          </div>
          <div className="text-sm text-foreground/80 mt-0.5">{partner.tagline}</div>
        </div>
        <div className="shrink-0 flex flex-col items-end gap-1.5">
          <a
            href={partner.careersUrl}
            target="_blank" rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gold text-background text-xs font-medium hover:bg-gold/90 transition-colors"
          >
            NLS careers page <ExternalLink className="w-3 h-3" />
          </a>
          <a
            href={partner.website}
            target="_blank" rel="noreferrer"
            className="text-[11px] text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
          >
            nls.solutions <ExternalLink className="w-2.5 h-2.5" />
          </a>
        </div>
      </div>

      <p className="text-xs text-muted-foreground leading-relaxed mb-3">
        {partner.description}{" "}
        <span className="text-foreground/70">
          Use these as warm-starts for new scout briefs — copy the title, then click
          <span className="font-mono text-foreground/90"> New scout</span> above to draft a brief in Gilbert tone.
        </span>
      </p>

      {jobs.length > 0 && (
        <div className="grid gap-1.5">
          {jobs.map((j) => (
            <div key={j.id} className="flex items-center gap-2 rounded-md bg-card/60 border border-border px-3 py-2">
              <span className="shrink-0 px-1.5 py-0.5 rounded text-[9.5px] font-mono tracking-widest bg-gold/15 text-gold border border-gold/40">
                NLS
              </span>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium truncate">{j.title}</div>
                <div className="text-[11px] text-muted-foreground truncate">
                  {[j.department, j.location, j.workType].filter(Boolean).join(" · ") || "Open requisition"}
                </div>
              </div>
              <button
                type="button"
                onClick={() => copyTitle(j.title)}
                className="shrink-0 inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground border border-border rounded px-2 py-1"
                title="Copy title to clipboard"
              >
                <Copy className="w-3 h-3" /> Seed scout
              </button>
              <a
                href={j.applyUrl}
                target="_blank" rel="noreferrer"
                title="Open a pre-addressed email to NLS"
                className="shrink-0 text-[11.5px] text-primary hover:underline inline-flex items-center gap-1"
              >
                <Mail className="w-3 h-3" /> Email NLS
              </a>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function Scouts() {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  // Respect prefers-reduced-motion — stagger collapses to a flat opacity
  // crossfade with no translate so users with vestibular sensitivities
  // don't get the slide-in. Matches the pattern used on Home + Guardian QS.
  const reduceMotion = useReducedMotion();
  const trackingQ = useScoutTracking();
  const trackingById = new Map((trackingQ.data?.tracking ?? []).map((t) => [t.scoutId, t]));
  const scoutsQ = useQuery({
    queryKey: ["scouts"],
    queryFn: () => listScouts().then((r) => r.sequences),
  });

  // Archival preserves the underlying scout and its history, but removes it
  // from the working list and its vertical counts.
  const allScouts = (scoutsQ.data ?? []).filter(scout => scout.status !== "archived");
  // Group by vertical for the pill filter. Legacy rows surface as "nuclear"
  // via the DB default + migration. "all" is a synthetic value that bypasses
  // the filter so a multi-vertical recruiter can see everything at once.
  const verticalCounts = new Map<string, number>();
  for (const s of allScouts) {
    const v = (s.vertical ?? "nuclear").toLowerCase();
    verticalCounts.set(v, (verticalCounts.get(v) ?? 0) + 1);
  }
  const verticals = Array.from(verticalCounts.entries()).sort(compareVerticalGroups);
  const [activeVertical, setActiveVertical] = useState<string>("all");
  // If the selected vertical no longer matches any scouts (e.g. last scout
  // archived, recategorized via PATCH, or the seed composition changed),
  // gracefully fall back to "all" so the user is never stuck looking at an
  // empty list with no in-UI recovery path. Key the effect on the *set of
  // vertical slugs* — a composition change with an unchanged total count
  // (e.g. one nuclear archived + one medical added) was missed by the
  // earlier `allScouts.length` dependency.
  const verticalsKey = verticals.map(([v]) => v).join(",");
  useEffect(() => {
    if (activeVertical !== "all" && !verticalCounts.has(activeVertical)) {
      setActiveVertical("all");
    }
  }, [activeVertical, verticalsKey]);
  const scouts = activeVertical === "all"
    ? allScouts
    : allScouts.filter((s) => (s.vertical ?? "nuclear").toLowerCase() === activeVertical);
  const selectedScout = scouts.find((s) => s.id === selectedId) ?? null;

  // Group the (already pill-filtered) scouts into vertical sections so the
  // list reads as composed categories rather than a flat dump. When a single
  // vertical pill is active this naturally collapses to one section; when
  // "All" is active every discipline gets its own labelled block. Section
  // order mirrors the pill order (most-populated first) for muscle memory.
  const scoutsByVertical = (() => {
    const groups = new Map<string, typeof scouts>();
    for (const s of scouts) {
      const v = (s.vertical ?? "nuclear").toLowerCase();
      if (!groups.has(v)) groups.set(v, []);
      groups.get(v)!.push(s);
    }
    return Array.from(groups.entries())
      .sort(([av, a], [bv, b]) => compareVerticalGroups([av, a.length], [bv, b.length]));
  })();

  return (
    <AppLayout>
      <div className="mb-8 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold">Scouts</h1>
          <p className="text-muted-foreground mt-1 max-w-2xl">
            A scout is a saved sourcing brief — role, must-haves, deal-breakers — that the agent searches against. Drafts are never sent without your approval.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ScoutBulkImport onImported={(id) => { if (id != null) { setActiveVertical("all"); setSelectedId(id); } }} />
          <CreateScoutDialog onCreated={(s) => setSelectedId(s.id)} />
        </div>
      </div>

      <FeaturedClientBFS />
      <FeaturedClientNLS />

      <YourResumeCard selectedScout={selectedScout} />
      <CandidateCareerWorkspace scoutId={selectedScout?.id ?? null} />

      {verticals.length > 1 && (
        <div className="mb-6 flex flex-wrap items-center gap-2">
          <span className="text-xs uppercase tracking-wider text-muted-foreground mr-1">Vertical</span>
          <button
            type="button"
            onClick={() => setActiveVertical("all")}
            className={`text-xs rounded-full border px-3 py-1 transition-colors ${
              activeVertical === "all"
                ? "border-primary/60 bg-primary/10 text-primary"
                : "border-border bg-card hover:bg-card/70 text-muted-foreground"
            }`}
          >
            All <span className="opacity-60 ml-1">{allScouts.length}</span>
          </button>
          {verticals.map(([v, n]) => (
            <button
              key={v}
              type="button"
              onClick={() => setActiveVertical(v)}
              className={`text-xs rounded-full border px-3 py-1 transition-colors ${
                activeVertical === v
                  ? "border-primary/60 bg-primary/10 text-primary"
                  : "border-border bg-card hover:bg-card/70 text-muted-foreground"
              }`}
            >
              {verticalLabel(v)} <span className="opacity-60 ml-1">{n}</span>
            </button>
          ))}
        </div>
      )}

      {scoutsQ.isLoading ? (
        <div className="py-24 text-center text-sm text-muted-foreground">
          <Loader2 className="w-5 h-5 animate-spin inline mr-2" />Loading scouts…
        </div>
      ) : scoutsQ.error ? (
        <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-6 text-sm text-destructive flex gap-3">
          <AlertCircle className="w-5 h-5 mt-0.5 shrink-0" />
          <div>
            <div className="font-medium">Could not load scouts</div>
            <div className="text-xs mt-1 font-mono">{(scoutsQ.error as Error).message}</div>
          </div>
        </div>
      ) : scouts.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 text-center border border-border border-dashed rounded-xl bg-card/30">
          <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mb-6">
            <Search className="w-8 h-8 text-muted-foreground" />
          </div>
          <h3 className="text-xl font-display font-bold mb-2">No scouts yet</h3>
          <p className="text-muted-foreground max-w-md mx-auto mb-6">
            Create your first scout to brief the agent on a role you're sourcing. Your uploaded resume (above) can be scored against any scout you create — no re-upload required.
          </p>
          <div className="flex items-center justify-center gap-2">
            <CreateScoutDialog onCreated={(s) => setSelectedId(s.id)} />
          </div>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,18rem)_1fr]">
          {/* Scout list — staggered fade-up on mount so the column reads as
              composed rather than dumped. Each card has a thin left-bar
              that turns gold when active, echoing the Guardian QS "audited
              outcomes" treatment without leaning on heavy color fills. */}
          <motion.div
            className="space-y-5"
            initial="hidden"
            animate="show"
            variants={{
              hidden: {},
              show: { transition: { staggerChildren: reduceMotion ? 0 : 0.05 } },
            }}
          >
            {scoutsByVertical.map(([v, vScouts]) => (
              <motion.div
                key={v}
                className="space-y-2"
                variants={{
                  hidden: {},
                  show: { transition: { staggerChildren: reduceMotion ? 0 : 0.035 } },
                }}
              >
                {/* Vertical section header — gold rule echoes the active-card
                    accent so the category band reads as part of the same
                    grammar, not chrome bolted on top. */}
                <div className="flex items-center gap-2 px-1 pt-0.5">
                  <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#f2a900]">
                    {verticalLabel(v)}
                  </span>
                  <span className="text-[10px] font-mono text-muted-foreground/55">{vScouts.length}</span>
                  <div className="flex-1 h-px bg-gradient-to-r from-[#f2a900]/25 to-transparent" />
                </div>
                {vScouts.map((s) => {
                  const active = selectedId === s.id;
                  return (
                    <motion.button
                      key={s.id}
                      type="button"
                      onClick={() => setSelectedId(s.id)}
                      variants={{
                        hidden: reduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 },
                        show:   { opacity: 1, y: 0, transition: { duration: 0.32, ease: [0.22, 1, 0.36, 1] } },
                      }}
                      whileHover={reduceMotion ? undefined : { y: -1 }}
                      transition={{ type: "spring", stiffness: 320, damping: 28 }}
                      className={`group relative w-full text-left rounded-lg border p-3 pl-4 overflow-hidden transition-colors ${
                        active
                          ? "border-primary/40 bg-primary/[0.06] shadow-[0_1px_0_0_rgba(242,169,0,0.18)_inset]"
                          : "border-border bg-card hover:bg-card/70 hover:border-border/80"
                      }`}
                    >
                      {/* Left accent bar — gold when active, muted teal on
                          hover. The 1.5px width keeps it subtle; classy, not
                          bossy. */}
                      <span
                        aria-hidden
                        className={`absolute left-0 top-2 bottom-2 w-[2px] rounded-full transition-colors ${
                          active
                            ? "bg-[#f2a900]"
                            : "bg-transparent group-hover:bg-primary/40"
                        }`}
                      />
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <div className={`font-medium truncate ${active ? "text-foreground" : ""}`}>{s.name}</div>
                        <StatusPill status={s.status} />
                      </div>
                      <div className="text-xs text-muted-foreground font-mono uppercase tracking-wider truncate">{s.roleTitle}</div>
                      <ScoutPipelineTags tracking={trackingById.get(s.id)} loading={trackingQ.isLoading} />
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-[11px] text-muted-foreground/70">{formatRelative(s.updatedAt)}</span>
                      </div>
                    </motion.button>
                  );
                })}
              </motion.div>
            ))}
          </motion.div>

          {/* Right pane — crossfade between the empty hint and whichever
              scout is selected. `mode="wait"` ensures the outgoing card
              finishes before the next one fades in, so the column doesn't
              briefly double-up. */}
          <div>
            <AnimatePresence mode="wait" initial={false}>
              {selectedId !== null ? (
                <motion.div
                  key={`scout-${selectedId}`}
                  initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                  transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                >
                  <ScoutDetail scoutId={selectedId} />
                  <div className="mt-6"><ScoutVaultMatches scoutId={selectedId} /></div>
                </motion.div>
              ) : (
                <motion.div
                  key="scout-empty"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="rounded-xl border border-border border-dashed bg-card/30 p-12 text-center text-sm text-muted-foreground"
                >
                  Select a scout on the left to see its brief, learned weights, and recent runs.
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
