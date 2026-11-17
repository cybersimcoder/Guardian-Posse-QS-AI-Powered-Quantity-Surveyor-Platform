import { useState, useMemo } from "react";
import { useRoute, Link } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Layers, FileText, GitBranch, GitCommit, Tag as TagIcon, ScrollText, Plus,
  Download, ShieldCheck, Hash, Trash2, ArrowLeft, FilePlus2, CheckCircle2,
  GitMerge, AlertTriangle, FolderGit2, Loader2, Send, Activity,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { getApiBase } from "@/lib/api";
import { useCmRequest } from "@/hooks/use-cm-request";
import { useCmRead } from "@/hooks/use-cm-read";

const API_BASE = getApiBase();

function refreshCm(qc: ReturnType<typeof useQueryClient>, projectId: number) {
  void qc.invalidateQueries({ predicate: q =>
    typeof q.queryKey[0] === "string" && q.queryKey[0].startsWith("cm-") && q.queryKey[1] === projectId });
}

// ── Types ───────────────────────────────────────────────────────────────────
type ConfigItem = {
  id: number; ciNumber: string; ciType: string; title: string;
  description: string; classification: string; authorityLevel: string;
  currentRevId: number | null; currentRevLabel: string;
  status: string; ownerEmail: string | null; tags: any;
  createdAt: string;
};
type Revision = {
  id: number; ciId: number; revLabel: string; contentHash: string;
  parentRevId: number | null; message: string;
  authorEmail: string; authorName: string;
  payload: any; changeRequestId: number | null; baselineId: number | null;
  approvedBy: string | null; approvedAt: string | null;
  status: string; createdAt: string;
};
type Baseline = {
  id: number; baselineRef: string; name: string; description: string;
  baselineType: string; status: string; snapshot: any[];
  changeRequestId: number | null; approvedBy: string | null;
  approvedAt: string | null; releasedAt: string | null;
  createdBy: string; notes: string; createdAt: string;
};
type Repository = {
  id: number; name: string; kind: string; description: string;
  defaultBranch: string; headHash: string | null; createdBy: string;
  createdAt: string;
};
type Commit = {
  id: number; repositoryId: number; commitHash: string; parentHashes: string[];
  branchName: string; message: string; authorEmail: string; authorName: string;
  treeJson: any; changeRequestId: number | null;
  signedOffBy: string | null; createdAt: string;
};
type Branch = { id: number; name: string; headHash: string | null; isProtected: boolean; createdBy: string };
type Tag    = { id: number; name: string; commitHash: string; message: string; baselineId: number | null; taggedBy: string; createdAt: string };

// ── Visual configs ──────────────────────────────────────────────────────────
const CI_TYPE_CFG: Record<string, { label: string; cls: string }> = {
  document:  { label: "Document",  cls: "border-blue-500/30 bg-blue-500/10 text-blue-300" },
  drawing:   { label: "Drawing",   cls: "border-cyan-500/30 bg-cyan-500/10 text-cyan-300" },
  photo:     { label: "Photo",     cls: "border-violet-500/30 bg-violet-500/10 text-violet-300" },
  spec:      { label: "Spec",      cls: "border-orange-500/30 bg-orange-500/10 text-orange-300" },
  procedure: { label: "Procedure", cls: "border-yellow-500/30 bg-yellow-500/10 text-yellow-300" },
  software:  { label: "Software",  cls: "border-green-500/30 bg-green-500/10 text-green-300" },
  firmware:  { label: "Firmware",  cls: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" },
  hardware:  { label: "Hardware",  cls: "border-zinc-500/30 bg-zinc-500/10 text-zinc-300" },
};
const STATUS_CFG: Record<string, string> = {
  draft:       "border-zinc-500/30 bg-zinc-500/10 text-zinc-400",
  "in-review": "border-yellow-500/30 bg-yellow-500/10 text-yellow-300",
  released:    "border-green-500/30 bg-green-500/10 text-green-300",
  superseded:  "border-orange-500/30 bg-orange-500/10 text-orange-300",
  obsolete:    "border-red-500/30 bg-red-500/10 text-red-300",
  proposed:    "border-blue-500/30 bg-blue-500/10 text-blue-300",
  approved:    "border-green-500/30 bg-green-500/10 text-green-300",
  recalled:    "border-red-500/30 bg-red-500/10 text-red-300",
};
const BL_TYPE_CFG: Record<string, string> = {
  functional:  "border-blue-500/30 bg-blue-500/10 text-blue-300",
  allocated:   "border-violet-500/30 bg-violet-500/10 text-violet-300",
  product:     "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  operational: "border-orange-500/30 bg-orange-500/10 text-orange-300",
};
const REPO_KIND_CFG: Record<string, { label: string; cls: string }> = {
  software: { label: "Software", cls: "border-green-500/30 bg-green-500/10 text-green-300" },
  firmware: { label: "Firmware", cls: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" },
  config:   { label: "Config",   cls: "border-blue-500/30 bg-blue-500/10 text-blue-300" },
  iac:      { label: "IaC",      cls: "border-orange-500/30 bg-orange-500/10 text-orange-300" },
  data:     { label: "Data",     cls: "border-violet-500/30 bg-violet-500/10 text-violet-300" },
};

// ────────────────────────────────────────────────────────────────────────────
export default function CMVault() {
  const [, params] = useRoute("/projects/:id/cm-vault");
  const projectId = Number(params?.id ?? 0);
  const qc = useQueryClient();
  const { toast } = useToast();
  const read = useCmRead();
  const [activeTab, setActiveTab] = useState<"items" | "baselines" | "repos" | "records" | "audit">("items");

  // ── Data ─────────────────────────────────────────────────────────────────
  const ciQ = useQuery<ConfigItem[]>({
    queryKey: ["cm-cis", projectId, read.scope], enabled: read.enabled,
    queryFn: ({ signal }) => read.json(`${API_BASE}/api/projects/${projectId}/cm/config-items`, "array", signal),
  });
  const blQ = useQuery<Baseline[]>({
    queryKey: ["cm-baselines", projectId, read.scope], enabled: read.enabled,
    queryFn: ({ signal }) => read.json(`${API_BASE}/api/projects/${projectId}/cm/baselines`, "array", signal),
  });
  const repoQ = useQuery<Repository[]>({
    queryKey: ["cm-repos", projectId, read.scope], enabled: read.enabled,
    queryFn: ({ signal }) => read.json(`${API_BASE}/api/projects/${projectId}/cm/repositories`, "array", signal),
  });

  const cis       = ciQ.data ?? [];
  const baselines = blQ.data ?? [];
  const repos     = repoQ.data ?? [];

  // ── Header KPI strip ─────────────────────────────────────────────────────
  const kpis = useMemo(() => {
    const released = cis.filter(c => c.status === "released").length;
    const inReview = cis.filter(c => c.status === "in-review" || c.status === "draft").length;
    const approved = baselines.filter(b => b.status === "approved").length;
    return [
      { label: "Configuration Items", value: ciQ.error ? "Unknown" : ciQ.isLoading ? "…" : cis.length, sub: ciQ.error ? "Read unavailable; not an empty register" : `${released} released · ${inReview} in review`, icon: FileText, cls: "text-primary" },
      { label: "Baselines", value: blQ.error ? "Unknown" : blQ.isLoading ? "…" : baselines.length, sub: blQ.error ? "Read unavailable" : `${approved} approved`, icon: Layers, cls: "text-emerald-400" },
      { label: "Repositories", value: repoQ.error ? "Unknown" : repoQ.isLoading ? "…" : repos.length, sub: repoQ.error ? "Read unavailable" : "git-style metadata history", icon: FolderGit2, cls: "text-blue-400" },
      { label: "Records assurance",    value: "Not assessed",   sub: "workflow evidence is not compliance approval", icon: ShieldCheck, cls: "text-violet-400" },
    ];
  }, [cis, baselines, repos, ciQ.error, blQ.error, repoQ.error, ciQ.isLoading, blQ.isLoading, repoQ.isLoading]);

  if (!read.enabled) return <ReadError error={new Error("CM records require a ready, verified account session.")} />;

  return (
    <div className="p-4 sm:p-6 space-y-4 max-w-[1400px] mx-auto">
      {/* Breadcrumb */}
      <div className="flex items-center justify-between">
        <Link
          href={`/projects/${projectId}`}
          className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
        >
          <ArrowLeft className="w-3 h-3" /> Back to project
        </Link>
        <RecordsDownload projectId={projectId} label="Export Records Plan (.md)" />
      </div>

      {/* Title */}
      <div className="rounded-xl border border-primary/30 bg-primary/5 p-4">
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <Layers className="w-5 h-5 text-primary" />
          CMII Configuration Management Vault
        </h1>
        <p className="text-xs text-muted-foreground mt-1 leading-relaxed max-w-3xl">
          Project configuration items, revision history, baselines and repository metadata support records review.
          The export is a configuration-status report, not an approved retention schedule, legal hold,
          disposition authorization, independent signature verification or certification against CMII or regulatory requirements.
        </p>
        <p className="text-xs text-muted-foreground mt-2">
          CM submissions retain operation IDs in this tab before sending. After an uncertain response, restore the
          unchanged inputs and submit explicitly to reconcile. No automatic retry; changing inputs is blocked
          while that target has an unresolved operation. Closing the tab or clearing browser storage loses this custody.
        </p>
      </div>

      {/* KPI strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {kpis.map(k => (
          <div key={k.label} className="rounded-xl border border-border/50 bg-card/40 p-3">
            <div className="flex items-center gap-2 mb-1">
              <k.icon className={cn("w-4 h-4", k.cls)} />
              <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">{k.label}</span>
            </div>
            <div className={cn("text-2xl font-mono font-bold", k.cls)}>{k.value}</div>
            <div className="text-[10px] text-muted-foreground mt-0.5">{k.sub}</div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={v => setActiveTab(v as any)} className="w-full">
        <TabsList className="grid grid-cols-2 sm:grid-cols-5 h-auto gap-1 w-full max-w-3xl">
          <TabsTrigger value="items">    <FileText  className="w-3 h-3 mr-1" /> Config Items </TabsTrigger>
          <TabsTrigger value="baselines"><Layers    className="w-3 h-3 mr-1" /> Baselines    </TabsTrigger>
          <TabsTrigger value="repos">    <FolderGit2 className="w-3 h-3 mr-1" /> Software Repos </TabsTrigger>
          <TabsTrigger value="records">  <ScrollText className="w-3 h-3 mr-1" /> Records Plan </TabsTrigger>
          <TabsTrigger value="audit">    <Activity   className="w-3 h-3 mr-1" /> Audit Trail </TabsTrigger>
        </TabsList>

        <TabsContent value="items">
          <ConfigItemsTab projectId={projectId} cis={cis} loading={ciQ.isLoading} error={ciQ.error} qc={qc} toast={toast} />
        </TabsContent>
        <TabsContent value="baselines">
          <BaselinesTab projectId={projectId} baselines={baselines} cis={cis} loading={blQ.isLoading} error={blQ.error ?? ciQ.error} qc={qc} toast={toast} />
        </TabsContent>
        <TabsContent value="repos">
          <ReposTab projectId={projectId} repos={repos} loading={repoQ.isLoading} error={repoQ.error} qc={qc} toast={toast} baselines={baselines} />
        </TabsContent>
        <TabsContent value="records">
          <RecordsTab projectId={projectId} />
        </TabsContent>
        <TabsContent value="audit">
          <AuditTab projectId={projectId} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// CONFIG ITEMS TAB
// ════════════════════════════════════════════════════════════════════════════
function ConfigItemsTab({ projectId, cis, loading, error, qc, toast }: any) {
  const cmRequest = useCmRequest();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    ciNumber: "", ciType: "document", title: "", description: "",
    classification: "non-safety", authorityLevel: "project",
  });
  const [revFor, setRevFor] = useState<ConfigItem | null>(null);

  const createMut = useMutation({
    networkMode: "always",
    retry: false,
    mutationFn: async () => {
      return cmRequest(`${API_BASE}/api/projects/${projectId}/cm/config-items`, {
        method: "POST", body: JSON.stringify(form),
      });
    },
    onSuccess: result => {
      refreshCm(qc, projectId);
      setShowForm(false);
      setForm({ ciNumber: "", ciType: "document", title: "", description: "", classification: "non-safety", authorityLevel: "project" });
      toast({ title: result.cleanupWarning ? "CM committed; local key cleanup needs review" : result.reconciled ? "Previously committed operation confirmed; records refreshed" : "Configuration item created" });
    },
    onError: (e: any) => toast({ title: "CM creation needs review", description: e?.message, variant: "destructive" }),
  });

  const delMut = useMutation({
    networkMode: "always",
    retry: false,
    mutationFn: async (id: number) => {
      return cmRequest(`${API_BASE}/api/projects/${projectId}/cm/config-items/${id}`, {
        method: "DELETE",
      });
    },
    onSuccess: result => {
      refreshCm(qc, projectId);
      toast({ title: result.cleanupWarning ? "CM committed; local key cleanup needs review" : result.reconciled ? "Previously committed deletion confirmed; records refreshed" : "Configuration item deleted" });
    },
    onError: (e: Error) => toast({ title: "CM deletion needs review", description: e.message, variant: "destructive" }),
  });

  return (
    <div className="space-y-3 mt-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold flex items-center gap-2">
          <FileText className="w-4 h-4 text-primary" /> Configuration Items
          <span className="text-xs text-muted-foreground font-normal">({cis.length})</span>
        </h3>
        <Button size="sm" onClick={() => setShowForm(true)}>
          <Plus className="w-3.5 h-3.5 mr-1" /> New CI
        </Button>
      </div>

      {error ? <ReadError error={error} /> : loading ? (
        <div className="text-sm text-muted-foreground py-6 text-center">Loading…</div>
      ) : cis.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No Configuration Items yet"
          desc="A Configuration Item (CI) is any document, drawing, photo, spec, procedure, or piece of software whose change must be controlled. Each CI gets a unique CI number, classification, and revision history."
        />
      ) : (
        <div className="rounded-xl border border-border/50 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-muted/30 text-[10px] uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="text-left px-3 py-2">CI #</th>
                <th className="text-left px-3 py-2">Type</th>
                <th className="text-left px-3 py-2">Title</th>
                <th className="text-left px-3 py-2">Class</th>
                <th className="text-left px-3 py-2">Status</th>
                <th className="text-center px-3 py-2">Rev</th>
                <th className="text-left px-3 py-2">Owner</th>
                <th className="text-right px-3 py-2 w-32">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              {cis.map((ci: ConfigItem) => {
                const tcfg = CI_TYPE_CFG[ci.ciType] ?? CI_TYPE_CFG.document;
                return (
                  <tr key={ci.id} className="hover:bg-muted/10">
                    <td className="px-3 py-2 font-mono font-bold text-primary">{ci.ciNumber}</td>
                    <td className="px-3 py-2">
                      <span className={cn("text-[9px] font-mono px-1.5 py-0.5 rounded border", tcfg.cls)}>{tcfg.label}</span>
                    </td>
                    <td className="px-3 py-2">{ci.title}</td>
                    <td className="px-3 py-2 text-[10px] text-muted-foreground font-mono">{ci.classification}</td>
                    <td className="px-3 py-2">
                      <span className={cn("text-[9px] font-mono px-1.5 py-0.5 rounded border uppercase", STATUS_CFG[ci.status] ?? "")}>{ci.status}</span>
                    </td>
                    <td className="px-3 py-2 text-center font-mono text-primary font-bold">{ci.currentRevLabel}</td>
                    <td className="px-3 py-2 text-[10px] text-muted-foreground">{ci.ownerEmail ?? "—"}</td>
                    <td className="px-3 py-2 text-right">
                      <div className="flex gap-1 justify-end">
                        <button
                          onClick={() => setRevFor(ci)}
                          title="View / add revision"
                          className="px-2 py-1 rounded border border-primary/40 bg-primary/10 text-primary hover:bg-primary/20 text-[10px] font-mono font-bold inline-flex items-center gap-1"
                        >
                          <FilePlus2 className="w-2.5 h-2.5" /> Revs
                        </button>
                        <button
                          onClick={() => { if (confirm(`Delete CI ${ci.ciNumber}?`)) delMut.mutate(ci.id); }}
                          title="Delete"
                          className="px-2 py-1 rounded border border-red-500/30 bg-red-500/10 text-red-300 hover:bg-red-500/20"
                        >
                          <Trash2 className="w-2.5 h-2.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Create CI dialog */}
      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent className="max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto">
          <DialogHeader><DialogTitle>New Configuration Item</DialogTitle><DialogDescription>Register a project item; retain its reviewed content as revisions.</DialogDescription></DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">CI Number *</Label>
              <Input className="mt-1 h-8 text-xs font-mono" placeholder="CI-DOC-001" value={form.ciNumber} onChange={e => setForm(f => ({ ...f, ciNumber: e.target.value }))} />
            </div>
            <div>
              <Label className="text-xs">Type *</Label>
              <Select value={form.ciType} onValueChange={v => setForm(f => ({ ...f, ciType: v }))}>
                <SelectTrigger className="mt-1 h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(CI_TYPE_CFG).map(([k, v]) => (
                    <SelectItem key={k} value={k}>{v.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="col-span-2">
              <Label className="text-xs">Title *</Label>
              <Input className="mt-1 h-8 text-xs" placeholder="e.g. Decommissioning Plan, Rev A" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} />
            </div>
            <div className="col-span-2">
              <Label className="text-xs">Description</Label>
              <Textarea rows={2} className="mt-1 resize-none text-xs" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
            </div>
            <div>
              <Label className="text-xs">Safety Classification</Label>
              <Select value={form.classification} onValueChange={v => setForm(f => ({ ...f, classification: v }))}>
                <SelectTrigger className="mt-1 h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="non-safety">Non-Safety</SelectItem>
                  <SelectItem value="augmented">Augmented Quality</SelectItem>
                  <SelectItem value="safety-related">Safety-Related</SelectItem>
                  <SelectItem value="safety-significant">Safety-Significant</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Change Authority</Label>
              <Select value={form.authorityLevel} onValueChange={v => setForm(f => ({ ...f, authorityLevel: v }))}>
                <SelectTrigger className="mt-1 h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="project">Project CCB</SelectItem>
                  <SelectItem value="program">Program CCB</SelectItem>
                  <SelectItem value="program-office">Program Office</SelectItem>
                  <SelectItem value="dept-of-energy">DOE / NRC</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setShowForm(false)}>Cancel</Button>
            <Button onClick={() => createMut.mutate()} disabled={createMut.isPending || !form.ciNumber || !form.title}>
              {createMut.isPending && <Loader2 className="w-3 h-3 animate-spin mr-1" />}
              Create CI
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {revFor && <RevisionHistoryModal projectId={projectId} ci={revFor} onClose={() => setRevFor(null)} qc={qc} toast={toast} />}
    </div>
  );
}

// ── Revision History Modal ─────────────────────────────────────────────────
function RevisionHistoryModal({ projectId, ci, onClose, qc, toast }: any) {
  const cmRequest = useCmRequest();
  const read = useCmRead();
  const [revForm, setRevForm] = useState({ message: "", payloadText: "", scheme: "alpha", approve: true });

  const revQ = useQuery<Revision[]>({
    queryKey: ["cm-revs", projectId, ci.id, read.scope], enabled: read.enabled,
    queryFn: ({ signal }) => read.json(`${API_BASE}/api/projects/${projectId}/cm/config-items/${ci.id}/revisions`, "array", signal),
  });
  const newRevMut = useMutation({
    networkMode: "always",
    retry: false,
    mutationFn: async () => {
      return cmRequest(`${API_BASE}/api/projects/${projectId}/cm/config-items/${ci.id}/revisions`, {
        method: "POST",
        body: JSON.stringify({
          message: revForm.message,
          payload: { kind: "inline-text", value: revForm.payloadText, byteSize: revForm.payloadText.length },
          scheme: revForm.scheme,
          approve: revForm.approve,
        }),
      });
    },
    onSuccess: result => {
      refreshCm(qc, projectId);
      setRevForm({ message: "", payloadText: "", scheme: "alpha", approve: true });
      toast({ title: result.cleanupWarning ? "CM committed; local key cleanup needs review" : result.reconciled ? "Previously committed revision confirmed; records refreshed" : "Revision recorded" });
    },
    onError: (e: any) => toast({ title: "CM revision needs review", description: e?.message, variant: "destructive" }),
  });

  const revs = revQ.data ?? [];

  return (
    <Dialog open onOpenChange={v => !v && onClose()}>
      <DialogContent className="max-w-3xl max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Hash className="w-4 h-4 text-primary" /> Revision History — <span className="font-mono text-primary">{ci.ciNumber}</span>
          </DialogTitle>
          <DialogDescription>{ci.title}. Inspect retained content below; external references are not fetched.</DialogDescription>
        </DialogHeader>

        {/* New revision form */}
        <div className="rounded-lg border border-border/50 bg-muted/10 p-3 space-y-2">
          <p className="text-[10px] font-mono uppercase tracking-wider text-primary font-bold">+ Record New Revision</p>
          <Input
            placeholder="Change summary (e.g. Updated Section 4.2 per PCO-014)"
            className="text-xs h-8"
            value={revForm.message}
            onChange={e => setRevForm(f => ({ ...f, message: e.target.value }))}
          />
          <Textarea
            rows={3}
            placeholder="Payload — paste content snapshot, file reference, or notes proving what was reviewed/approved at this revision."
            className="text-xs resize-none font-mono"
            value={revForm.payloadText}
            onChange={e => setRevForm(f => ({ ...f, payloadText: e.target.value }))}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Label className="text-[10px]">Scheme:</Label>
            <Select value={revForm.scheme} onValueChange={v => setRevForm(f => ({ ...f, scheme: v }))}>
              <SelectTrigger className="h-7 text-[10px] w-32"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="alpha">Alpha (A,B,C)</SelectItem>
                <SelectItem value="numeric">Numeric (1,2,3)</SelectItem>
                <SelectItem value="semver">SemVer (1.0.0)</SelectItem>
              </SelectContent>
            </Select>
            <label className="flex items-center gap-1 text-[10px] ml-auto">
              <input type="checkbox" checked={revForm.approve} onChange={e => setRevForm(f => ({ ...f, approve: e.target.checked }))} />
              Mark released on save
            </label>
            <Button size="sm" disabled={!revForm.message || newRevMut.isPending} onClick={() => newRevMut.mutate()}>
              {newRevMut.isPending && <Loader2 className="w-3 h-3 animate-spin mr-1" />}
              Commit Revision
            </Button>
          </div>
        </div>

        {/* History */}
        {revQ.error ? <ReadError error={revQ.error} /> : revQ.isLoading ? <p>Loading revisions…</p> : revs.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-6 italic">No revisions yet — record the first revision above.</p>
        ) : (
          <div className="space-y-2">
            {revs.map(r => (
              <div key={r.id} className="rounded-lg border border-border/40 bg-card/40 p-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-mono font-bold text-primary">Rev {r.revLabel}</span>
                  <span className={cn("text-[9px] font-mono px-1.5 py-0.5 rounded border uppercase", STATUS_CFG[r.status] ?? "")}>{r.status}</span>
                  <span className="text-[10px] text-muted-foreground">{new Date(r.createdAt).toLocaleString()}</span>
                  <span className="text-[10px] text-muted-foreground ml-auto">by {r.authorEmail}</span>
                </div>
                {r.message && <p className="text-xs mt-2 text-foreground">{r.message}</p>}
                <details className="mt-2 text-xs">
                  <summary className="cursor-pointer text-primary">Recorded revision content</summary>
                  <pre className="mt-1 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded border border-border/40 p-2">{typeof r.payload?.value === "string" ? r.payload.value : JSON.stringify(r.payload ?? null, null, 2)}</pre>
                  <p className="text-[10px] text-muted-foreground">Stored readback, not independent content or signature verification.</p>
                </details>
                <div className="text-[10px] text-muted-foreground mt-1 font-mono break-all">
                  hash: <span className="text-primary">{r.contentHash.slice(0, 32)}…</span>
                  {r.changeRequestId && <span className="ml-3">CR #{r.changeRequestId}</span>}
                  {r.approvedBy && <span className="ml-3">approved by {r.approvedBy}</span>}
                </div>
              </div>
            ))}
          </div>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// BASELINES TAB
// ════════════════════════════════════════════════════════════════════════════
function BaselinesTab({ projectId, baselines, cis, loading, error, qc, toast }: any) {
  const cmRequest = useCmRequest();
  const [showForm, setShowForm] = useState(false);
  const [diffPair, setDiffPair] = useState<{ a: string; b: string }>({ a: "", b: "" });
  const [form, setForm] = useState({
    baselineRef: "", name: "", description: "", baselineType: "functional", notes: "", includeAllReleased: true,
  });

  const createMut = useMutation({
    networkMode: "always",
    retry: false,
    mutationFn: async () => {
      return cmRequest(`${API_BASE}/api/projects/${projectId}/cm/baselines`, {
        method: "POST",
        body: JSON.stringify(form),
      });
    },
    onSuccess: result => {
      refreshCm(qc, projectId);
      setShowForm(false);
      setForm({ baselineRef: "", name: "", description: "", baselineType: "functional", notes: "", includeAllReleased: true });
      toast({ title: result.cleanupWarning ? "CM committed; local key cleanup needs review" : result.reconciled ? "Previously committed baseline confirmed; records refreshed" : "Baseline created" });
    },
    onError: (e: any) => toast({ title: "CM creation needs review", description: e?.message, variant: "destructive" }),
  });

  const approveMut = useMutation({
    networkMode: "always",
    retry: false,
    mutationFn: async (id: number) => {
      return cmRequest(`${API_BASE}/api/projects/${projectId}/cm/baselines/${id}/approve`, {
        method: "POST",
      });
    },
    onSuccess: result => {
      refreshCm(qc, projectId);
      toast({ title: result.cleanupWarning ? "CM committed; local key cleanup needs review" : result.reconciled ? "Previously committed approval confirmed; records refreshed" : "Baseline approved & released" });
    },
    onError: (e: Error) => toast({ title: "CM approval needs review", description: e.message, variant: "destructive" }),
  });

  const releasedCount = cis.filter((c: ConfigItem) => c.currentRevId != null).length;

  return (
    <div className="space-y-3 mt-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold flex items-center gap-2">
          <Layers className="w-4 h-4 text-primary" /> Baselines
          <span className="text-xs text-muted-foreground font-normal">({baselines.length})</span>
        </h3>
        <Button size="sm" onClick={() => setShowForm(true)} disabled={releasedCount === 0}>
          <Plus className="w-3.5 h-3.5 mr-1" /> Freeze Baseline
        </Button>
      </div>
      {releasedCount === 0 && (
        <p className="text-[11px] text-yellow-300 bg-yellow-500/10 border border-yellow-500/30 rounded px-3 py-2">
          You need at least one <span className="font-bold">released</span> CI before you can freeze a baseline.
          Open a CI's revision history and check "Mark released on save" when committing.
        </p>
      )}

      {error ? <ReadError error={error} /> : loading ? (
        <div className="text-sm text-muted-foreground py-6 text-center">Loading…</div>
      ) : baselines.length === 0 ? (
        <EmptyState
          icon={Layers}
          title="No Baselines yet"
          desc="Freeze a proposed snapshot of specific CI revisions, then use the existing project approval flow. A snapshot or baseline type alone is not a release authorization or compliance determination."
        />
      ) : (
        <div className="space-y-2">
          {baselines.map((b: Baseline) => (
            <div key={b.id} className="rounded-xl border border-border/50 bg-card/40 p-3">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <span className="text-sm font-mono font-bold text-primary">{b.baselineRef}</span>
                    <span className="text-sm font-bold">{b.name}</span>
                    <span className={cn("text-[9px] font-mono px-1.5 py-0.5 rounded border uppercase", BL_TYPE_CFG[b.baselineType] ?? "border-border")}>{b.baselineType}</span>
                    <span className={cn("text-[9px] font-mono px-1.5 py-0.5 rounded border uppercase", STATUS_CFG[b.status] ?? "")}>{b.status}</span>
                  </div>
                  {b.description && <p className="text-xs text-muted-foreground mb-1">{b.description}</p>}
                  <p className="text-[10px] text-muted-foreground font-mono">
                    {(b.snapshot ?? []).length} items · created {new Date(b.createdAt).toLocaleString()}
                    {b.approvedBy && <> · approved by {b.approvedBy} on {new Date(b.approvedAt!).toLocaleDateString()}</>}
                  </p>
                </div>
                {b.status === "proposed" && (
                  <Button size="sm" variant="outline" onClick={() => approveMut.mutate(b.id)} disabled={approveMut.isPending}>
                    <CheckCircle2 className="w-3 h-3 mr-1" /> Approve & Release
                  </Button>
                )}
              </div>
              {/* Snapshot detail */}
              {(b.snapshot ?? []).length > 0 && (
                <details className="mt-2">
                  <summary className="text-[10px] font-mono text-muted-foreground cursor-pointer hover:text-foreground">
                    View {b.snapshot.length} snapshotted item{b.snapshot.length === 1 ? "" : "s"}
                  </summary>
                  <div className="mt-1 ml-2 grid grid-cols-1 sm:grid-cols-2 gap-1">
                    {b.snapshot.map((s: any, i: number) => (
                      <div key={i} className="text-[10px] font-mono text-muted-foreground bg-muted/20 rounded px-2 py-1 border border-border/40">
                        <span className="text-primary font-bold">{s.ciNumber}</span> @ Rev {s.revLabel}
                        <span className="ml-1 text-[9px] opacity-60">{(s.contentHash ?? "").slice(0, 10)}</span>
                      </div>
                    ))}
                  </div>
                </details>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Diff selector */}
      {baselines.length >= 2 && (
        <div className="rounded-xl border border-border/50 bg-muted/10 p-3 space-y-2">
          <p className="text-[10px] font-mono uppercase tracking-wider text-primary font-bold flex items-center gap-1">
            <GitMerge className="w-3 h-3" /> Compare Baselines
          </p>
          <div className="flex gap-2 items-center flex-wrap">
            <Select value={diffPair.a} onValueChange={v => setDiffPair(p => ({ ...p, a: v }))}>
              <SelectTrigger className="h-8 text-xs w-48"><SelectValue placeholder="From baseline" /></SelectTrigger>
              <SelectContent>{baselines.map((b: Baseline) => <SelectItem key={b.id} value={String(b.id)}>{b.baselineRef} — {b.name}</SelectItem>)}</SelectContent>
            </Select>
            <span className="text-xs text-muted-foreground">→</span>
            <Select value={diffPair.b} onValueChange={v => setDiffPair(p => ({ ...p, b: v }))}>
              <SelectTrigger className="h-8 text-xs w-48"><SelectValue placeholder="To baseline" /></SelectTrigger>
              <SelectContent>{baselines.map((b: Baseline) => <SelectItem key={b.id} value={String(b.id)}>{b.baselineRef} — {b.name}</SelectItem>)}</SelectContent>
            </Select>
            {diffPair.a && diffPair.b && diffPair.a !== diffPair.b && (
              <DiffPanel projectId={projectId} a={diffPair.a} b={diffPair.b} />
            )}
          </div>
        </div>
      )}

      {/* Create baseline */}
      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent className="max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto">
          <DialogHeader><DialogTitle>Freeze New Baseline</DialogTitle><DialogDescription>Pin released revision references for project baseline review.</DialogDescription></DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Baseline Ref *</Label>
              <Input className="mt-1 h-8 text-xs font-mono" placeholder="FBL-001" value={form.baselineRef} onChange={e => setForm(f => ({ ...f, baselineRef: e.target.value }))} />
            </div>
            <div>
              <Label className="text-xs">Type</Label>
              <Select value={form.baselineType} onValueChange={v => setForm(f => ({ ...f, baselineType: v }))}>
                <SelectTrigger className="mt-1 h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="functional">Functional (FBL)</SelectItem>
                  <SelectItem value="allocated">Allocated (ABL)</SelectItem>
                  <SelectItem value="product">Product (PBL)</SelectItem>
                  <SelectItem value="operational">Operational</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="col-span-2">
              <Label className="text-xs">Name *</Label>
              <Input className="mt-1 h-8 text-xs" placeholder="e.g. Pre-Decommissioning Functional Baseline" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
            </div>
            <div className="col-span-2">
              <Label className="text-xs">Description</Label>
              <Textarea rows={2} className="mt-1 resize-none text-xs" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
            </div>
            <div className="col-span-2">
              <Label className="text-xs">CCB Notes</Label>
              <Textarea rows={2} className="mt-1 resize-none text-xs" placeholder="Approving authority, meeting reference, etc." value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
            </div>
            <div className="col-span-2 flex items-center gap-2 text-xs">
              <input type="checkbox" id="incAll" checked={form.includeAllReleased} onChange={e => setForm(f => ({ ...f, includeAllReleased: e.target.checked }))} />
              <Label htmlFor="incAll" className="text-xs cursor-pointer">
                Snapshot all currently released CIs (recommended) — {releasedCount} items
              </Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setShowForm(false)}>Cancel</Button>
            <Button onClick={() => createMut.mutate()} disabled={createMut.isPending || !form.baselineRef || !form.name}>
              {createMut.isPending && <Loader2 className="w-3 h-3 animate-spin mr-1" />}
              Freeze Baseline
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function DiffPanel({ projectId, a, b }: { projectId: number; a: string; b: string }) {
  const read = useCmRead();
  const q = useQuery<any>({
    queryKey: ["cm-diff", projectId, a, b, read.scope], enabled: read.enabled,
    queryFn: ({ signal }) => read.json(`${API_BASE}/api/projects/${projectId}/cm/baselines/${a}/diff/${b}`, "object", signal),
  });
  if (q.error) return <ReadError error={q.error} />;
  if (q.isLoading) return <span className="text-[10px] text-muted-foreground ml-2">Computing diff…</span>;
  if (!q.data || q.data.error) return <span className="text-[10px] text-red-300 ml-2">Diff failed</span>;
  const { added = [], removed = [], changed = [], unchanged = [] } = q.data;
  return (
    <div className="basis-full mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
      <Stat label="Added"     count={added.length}     cls="text-green-400" />
      <Stat label="Removed"   count={removed.length}   cls="text-red-400" />
      <Stat label="Changed"   count={changed.length}   cls="text-yellow-400" />
      <Stat label="Unchanged" count={unchanged.length} cls="text-muted-foreground" />
      <p className="col-span-full text-muted-foreground">EVM bridge: {q.data.evmBridge?.changed ? "changed — review pinned bridge entries in the baselines/report" : "unchanged"}. CI counts exclude EVM bridge metadata.</p>
    </div>
  );
}
function Stat({ label, count, cls }: { label: string; count: number; cls: string }) {
  return (
    <div className="rounded border border-border/40 bg-card/40 px-2 py-1">
      <div className={cn("text-lg font-mono font-bold", cls)}>{count}</div>
      <div className="text-[9px] uppercase font-mono text-muted-foreground">{label}</div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// REPOS TAB (software CM)
// ════════════════════════════════════════════════════════════════════════════
function ReposTab({ projectId, repos, loading, error, qc, toast, baselines }: any) {
  const cmRequest = useCmRequest();
  const [showForm, setShowForm] = useState(false);
  const [openRepo, setOpenRepo] = useState<Repository | null>(null);
  const [form, setForm] = useState({ name: "", kind: "software", description: "", defaultBranch: "main" });

  const createMut = useMutation({
    networkMode: "always",
    retry: false,
    mutationFn: async () => {
      return cmRequest(`${API_BASE}/api/projects/${projectId}/cm/repositories`, {
        method: "POST", body: JSON.stringify(form),
      });
    },
    onSuccess: result => {
      refreshCm(qc, projectId);
      setShowForm(false);
      setForm({ name: "", kind: "software", description: "", defaultBranch: "main" });
      toast({ title: result.cleanupWarning ? "CM committed; local key cleanup needs review" : result.reconciled ? "Previously committed repository confirmed; records refreshed" : "Repository created" });
    },
    onError: (e: any) => toast({ title: "CM creation needs review", description: e?.message, variant: "destructive" }),
  });

  return (
    <div className="space-y-3 mt-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold flex items-center gap-2">
          <FolderGit2 className="w-4 h-4 text-primary" /> Software / Config Repositories
          <span className="text-xs text-muted-foreground font-normal">({repos.length})</span>
        </h3>
        <Button size="sm" onClick={() => setShowForm(true)}>
          <Plus className="w-3.5 h-3.5 mr-1" /> New Repo
        </Button>
      </div>

      {error ? <ReadError error={error} /> : loading ? (
        <div className="text-sm text-muted-foreground py-6 text-center">Loading…</div>
      ) : repos.length === 0 ? (
        <EmptyState
          icon={FolderGit2}
          title="No Repositories yet"
          desc="Track repository metadata, commits with parent links, branches and tags. A tag may link to a project baseline; that link alone is not release approval, a Git service or a complete content backup."
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {repos.map((r: Repository) => {
            const cfg = REPO_KIND_CFG[r.kind] ?? REPO_KIND_CFG.software;
            return (
              <button
                key={r.id}
                onClick={() => setOpenRepo(r)}
                className="text-left rounded-xl border border-border/50 bg-card/40 p-3 hover:border-primary/40 transition-colors"
              >
                <div className="flex items-center gap-2 mb-1">
                  <FolderGit2 className="w-4 h-4 text-primary" />
                  <span className="font-mono font-bold text-sm">{r.name}</span>
                  <span className={cn("ml-auto text-[9px] font-mono px-1.5 py-0.5 rounded border", cfg.cls)}>{cfg.label}</span>
                </div>
                <p className="text-[11px] text-muted-foreground truncate">{r.description || "—"}</p>
                <div className="text-[10px] text-muted-foreground mt-2 font-mono flex items-center gap-2">
                  <GitBranch className="w-3 h-3" /> {r.defaultBranch}
                  <span className="ml-auto text-primary">{(r.headHash ?? "(empty)").slice(0, 10)}</span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Create repo */}
      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent className="max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto">
          <DialogHeader><DialogTitle>New Repository</DialogTitle><DialogDescription>Register repository metadata; this does not provision a Git server.</DialogDescription></DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className="text-xs">Name *</Label>
              <Input className="mt-1 h-8 text-xs font-mono" placeholder="d-and-d-control-system" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs">Kind</Label>
                <Select value={form.kind} onValueChange={v => setForm(f => ({ ...f, kind: v }))}>
                  <SelectTrigger className="mt-1 h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(REPO_KIND_CFG).map(([k, v]) => (
                      <SelectItem key={k} value={k}>{v.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Default Branch</Label>
                <Input className="mt-1 h-8 text-xs font-mono" value={form.defaultBranch} onChange={e => setForm(f => ({ ...f, defaultBranch: e.target.value }))} />
              </div>
            </div>
            <div>
              <Label className="text-xs">Description</Label>
              <Textarea rows={2} className="mt-1 resize-none text-xs" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setShowForm(false)}>Cancel</Button>
            <Button onClick={() => createMut.mutate()} disabled={createMut.isPending || !form.name}>
              {createMut.isPending && <Loader2 className="w-3 h-3 animate-spin mr-1" />}
              Create Repo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {openRepo && <RepoDetailModal projectId={projectId} repo={openRepo} onClose={() => setOpenRepo(null)} qc={qc} toast={toast} baselines={baselines} />}
    </div>
  );
}

function RepoDetailModal({ projectId, repo, onClose, qc, toast, baselines }: any) {
  const cmRequest = useCmRequest();
  const read = useCmRead();
  const [commitForm, setCommitForm] = useState({ branch: repo.defaultBranch, message: "", treeText: "", signedOffBy: "" });
  const [tagForm, setTagForm] = useState({ name: "", commitHash: "", message: "", baselineId: "" });
  const [branchForm, setBranchForm] = useState({ name: "", fromBranch: repo.defaultBranch });

  const logQ = useQuery<Commit[]>({
    queryKey: ["cm-log", projectId, repo.id, read.scope], enabled: read.enabled,
    queryFn: ({ signal }) => read.json(`${API_BASE}/api/projects/${projectId}/cm/repositories/${repo.id}/log`, "array", signal),
  });
  const branchQ = useQuery<Branch[]>({
    queryKey: ["cm-branches", projectId, repo.id, read.scope], enabled: read.enabled,
    queryFn: ({ signal }) => read.json(`${API_BASE}/api/projects/${projectId}/cm/repositories/${repo.id}/branches`, "array", signal),
  });
  const tagQ = useQuery<Tag[]>({
    queryKey: ["cm-tags", projectId, repo.id, read.scope], enabled: read.enabled,
    queryFn: ({ signal }) => read.json(`${API_BASE}/api/projects/${projectId}/cm/repositories/${repo.id}/tags`, "array", signal),
  });

  const commitMut = useMutation({
    networkMode: "always",
    retry: false,
    mutationFn: async () => {
      let tree: any = {};
      if (commitForm.treeText.trim()) {
        try { tree = JSON.parse(commitForm.treeText); }
        catch { tree = { "notes.txt": { inline: commitForm.treeText, byteSize: commitForm.treeText.length, mimeType: "text/plain" } }; }
      }
      return cmRequest(`${API_BASE}/api/projects/${projectId}/cm/repositories/${repo.id}/commits`, {
        method: "POST",
        body: JSON.stringify({ branch: commitForm.branch, message: commitForm.message, treeJson: tree, signedOffBy: commitForm.signedOffBy || null }),
      });
    },
    onSuccess: result => {
      refreshCm(qc, projectId);
      setCommitForm({ branch: repo.defaultBranch, message: "", treeText: "", signedOffBy: "" });
      toast({ title: result.cleanupWarning ? "CM committed; local key cleanup needs review" : result.reconciled ? "Previously committed commit confirmed; records refreshed" : "Commit recorded" });
    },
    onError: (e: any) => toast({ title: "CM commit needs review", description: e?.message, variant: "destructive" }),
  });

  const branchMut = useMutation({
    networkMode: "always",
    retry: false,
    mutationFn: async () => {
      return cmRequest(`${API_BASE}/api/projects/${projectId}/cm/repositories/${repo.id}/branches`, {
        method: "POST",
        body: JSON.stringify({ name: branchForm.name, fromBranch: branchForm.fromBranch }),
      });
    },
    onSuccess: result => {
      refreshCm(qc, projectId);
      setBranchForm({ name: "", fromBranch: repo.defaultBranch });
      toast({ title: result.cleanupWarning ? "CM committed; local key cleanup needs review" : result.reconciled ? "Previously committed branch confirmed; records refreshed" : "Branch created" });
    },
    onError: (e: Error) => toast({ title: "CM branch needs review", description: e.message, variant: "destructive" }),
  });

  const tagMut = useMutation({
    networkMode: "always",
    retry: false,
    mutationFn: async () => {
      return cmRequest(`${API_BASE}/api/projects/${projectId}/cm/repositories/${repo.id}/tags`, {
        method: "POST",
        body: JSON.stringify({
          name: tagForm.name, commitHash: tagForm.commitHash, message: tagForm.message,
          baselineId: tagForm.baselineId ? Number(tagForm.baselineId) : null,
        }),
      });
    },
    onSuccess: result => {
      refreshCm(qc, projectId);
      setTagForm({ name: "", commitHash: "", message: "", baselineId: "" });
      toast({ title: result.cleanupWarning ? "CM committed; local key cleanup needs review" : result.reconciled ? "Previously committed tag confirmed; records refreshed" : "Tag created" });
    },
    onError: (e: Error) => toast({ title: "CM tag needs review", description: e.message, variant: "destructive" }),
  });

  const log      = logQ.data ?? [];
  const branches = branchQ.data ?? [];
  const tags     = tagQ.data ?? [];

  return (
    <Dialog open onOpenChange={v => !v && onClose()}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FolderGit2 className="w-4 h-4 text-primary" />
            <span className="font-mono">{repo.name}</span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-border bg-muted/20 text-muted-foreground uppercase">{repo.kind}</span>
          </DialogTitle>
          <DialogDescription>{repo.description || "Repository metadata history."} Inspect stored trees and baseline links; protected flags do not enforce a branch policy.</DialogDescription>
        </DialogHeader>

        {(logQ.error || branchQ.error || tagQ.error) && <ReadError error={logQ.error ?? branchQ.error ?? tagQ.error} />}
        {/* New Commit */}
        <div className="rounded-lg border border-border/50 bg-muted/10 p-3 space-y-2">
          <p className="text-[10px] font-mono uppercase tracking-wider text-primary font-bold flex items-center gap-1">
            <GitCommit className="w-3 h-3" /> New Commit
          </p>
          <div className="grid grid-cols-3 gap-2">
            <Select value={commitForm.branch} onValueChange={v => setCommitForm(f => ({ ...f, branch: v }))}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {branches.map(b => <SelectItem key={b.id} value={b.name}>{b.name}{b.isProtected ? " 🔒" : ""}</SelectItem>)}
              </SelectContent>
            </Select>
            <Input
              className="h-8 text-xs col-span-2"
              placeholder="Commit message…"
              value={commitForm.message}
              onChange={e => setCommitForm(f => ({ ...f, message: e.target.value }))}
            />
          </div>
          <Textarea
            rows={3}
            className="text-xs resize-none font-mono"
            placeholder="Tree (JSON map of path→{hash,inline,…}) or paste plain text — will be stored as notes.txt"
            value={commitForm.treeText}
            onChange={e => setCommitForm(f => ({ ...f, treeText: e.target.value }))}
          />
          <div className="flex gap-2 items-center">
            <Input
              className="h-8 text-xs flex-1"
              placeholder="Reviewer attribution (self-reported, not approval)"
              value={commitForm.signedOffBy}
              onChange={e => setCommitForm(f => ({ ...f, signedOffBy: e.target.value }))}
            />
            <Button size="sm" disabled={!commitForm.message || commitMut.isPending} onClick={() => commitMut.mutate()}>
              {commitMut.isPending && <Loader2 className="w-3 h-3 animate-spin mr-1" />}
              <Send className="w-3 h-3 mr-1" /> Commit
            </Button>
          </div>
        </div>

        {/* Branch + Tag forms */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          <div className="rounded-lg border border-border/50 bg-muted/10 p-3 space-y-2">
            <p className="text-[10px] font-mono uppercase tracking-wider text-primary font-bold flex items-center gap-1">
              <GitBranch className="w-3 h-3" /> Branches ({branches.length})
            </p>
            <div className="space-y-1 max-h-32 overflow-y-auto">
              {branches.map(b => (
                <div key={b.id} className="text-[11px] font-mono flex items-center gap-2">
                  <GitBranch className="w-2.5 h-2.5 text-blue-400" />
                  <span className={b.name === repo.defaultBranch ? "font-bold text-foreground" : "text-muted-foreground"}>{b.name}</span>
                  {b.isProtected && <span className="text-[9px]">🔒</span>}
                  <span className="ml-auto text-[10px] text-primary">{(b.headHash ?? "—").slice(0, 10)}</span>
                </div>
              ))}
            </div>
            <div className="flex gap-1">
              <Input className="h-7 text-[11px] font-mono flex-1" placeholder="new-branch-name" value={branchForm.name} onChange={e => setBranchForm(f => ({ ...f, name: e.target.value }))} />
              <Select value={branchForm.fromBranch} onValueChange={v => setBranchForm(f => ({ ...f, fromBranch: v }))}>
                <SelectTrigger className="h-7 text-[11px] w-28"><SelectValue /></SelectTrigger>
                <SelectContent>{branches.map(b => <SelectItem key={b.id} value={b.name}>{b.name}</SelectItem>)}</SelectContent>
              </Select>
              <Button size="sm" variant="outline" disabled={!branchForm.name || branchMut.isPending} onClick={() => branchMut.mutate()}>+</Button>
            </div>
          </div>

          <div className="rounded-lg border border-border/50 bg-muted/10 p-3 space-y-2">
            <p className="text-[10px] font-mono uppercase tracking-wider text-primary font-bold flex items-center gap-1">
              <TagIcon className="w-3 h-3" /> Tags ({tags.length})
            </p>
            <div className="space-y-1 max-h-32 overflow-y-auto">
              {tags.map(t => (
                <div key={t.id} className="text-[11px] font-mono flex flex-wrap items-center gap-2 break-all">
                  <TagIcon className="w-2.5 h-2.5 text-yellow-400" />
                  <span className="font-bold text-foreground">{t.name}</span>
                  <span className="text-[10px] text-primary ml-auto">{t.commitHash.slice(0, 10)}</span>
                  {t.baselineId && <span className="text-[9px] text-violet-400">Baseline {baselines.find((b: Baseline) => b.id === t.baselineId)?.baselineRef ?? `#${t.baselineId}`} (metadata link only)</span>}
                </div>
              ))}
            </div>
            <div className="space-y-1">
              <div className="flex gap-1">
                <Input className="h-7 text-[11px] font-mono flex-1" placeholder="v1.0.0" value={tagForm.name} onChange={e => setTagForm(f => ({ ...f, name: e.target.value }))} />
                <Select value={tagForm.commitHash} onValueChange={v => setTagForm(f => ({ ...f, commitHash: v }))}>
                  <SelectTrigger className="h-7 text-[11px] w-32"><SelectValue placeholder="commit" /></SelectTrigger>
                  <SelectContent>{log.map(c => <SelectItem key={c.id} value={c.commitHash}>{c.commitHash.slice(0, 10)}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="flex gap-1">
                <Select value={tagForm.baselineId || "none"} onValueChange={v => setTagForm(f => ({ ...f, baselineId: v === "none" ? "" : v }))}>
                  <SelectTrigger className="h-7 text-[11px] flex-1"><SelectValue placeholder="Pin to baseline (optional)" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None</SelectItem>
                    {(baselines ?? []).map((b: Baseline) => <SelectItem key={b.id} value={String(b.id)}>{b.baselineRef} {b.name}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Button size="sm" variant="outline" disabled={!tagForm.name || !tagForm.commitHash || tagMut.isPending} onClick={() => tagMut.mutate()}>+</Button>
              </div>
            </div>
          </div>
        </div>

        {/* Commit log */}
        <div className="space-y-2">
          <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground font-bold flex items-center gap-1">
            <GitCommit className="w-3 h-3" /> Commit Log ({log.length})
          </p>
          {log.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-4 italic">No commits yet — create the first commit above.</p>
          ) : (
            <div className="space-y-1 max-h-80 overflow-y-auto">
              {log.map(c => (
                <div key={c.id} className="rounded border border-border/40 bg-card/40 px-3 py-2 text-xs">
                  <div className="flex items-center gap-2 flex-wrap">
                    <GitCommit className="w-3 h-3 text-primary" />
                    <span className="font-mono font-bold text-primary">{c.commitHash.slice(0, 10)}</span>
                    <span className="text-[10px] font-mono text-blue-400">{c.branchName}</span>
                    {(c.parentHashes?.length ?? 0) > 1 && <span title="Merge" className="text-[10px] text-violet-400"><GitMerge className="inline w-3 h-3" /></span>}
                    <span className="text-[10px] text-muted-foreground ml-auto">{new Date(c.createdAt).toLocaleString()}</span>
                  </div>
                  <p className="text-foreground mt-1">{c.message}</p>
                  <details className="mt-2">
                    <summary className="cursor-pointer text-primary">Recorded commit tree</summary>
                    <pre className="mt-1 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded border border-border/40 p-2">{JSON.stringify(c.treeJson ?? null, null, 2)}</pre>
                  </details>
                  <div className="text-[10px] text-muted-foreground mt-1 flex flex-wrap gap-3">
                    <span>by {c.authorEmail}</span>
                    {c.changeRequestId && <span>CR #{c.changeRequestId}</span>}
                    {c.signedOffBy && <span className="text-green-300">✓ signed-off-by {c.signedOffBy}</span>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// RECORDS PLAN TAB
// ════════════════════════════════════════════════════════════════════════════
function RecordsTab({ projectId }: { projectId: number }) {
  const read = useCmRead();
  const previewQ = useQuery<{ markdown: string; counts: any }>({
    queryKey: ["cm-records-preview", projectId, read.scope], enabled: read.enabled,
    queryFn: ({ signal }) => read.json(`${API_BASE}/api/projects/${projectId}/cm/records-export?format=json`, "object", signal),
  });

  return (
    <div className="space-y-3 mt-4">
      <div className="rounded-xl border border-primary/30 bg-primary/5 p-4">
        <h3 className="font-semibold flex items-center gap-2 mb-1">
          <ScrollText className="w-4 h-4 text-primary" /> Records Management Plan Export
        </h3>
        <p className="text-xs text-muted-foreground leading-relaxed">
          Download a coherent project configuration-status report for records review.
          This report does not adopt a retention schedule, appoint a records custodian, place a legal hold,
          authorize destruction or prove complete audit capture. Retain it with your separately approved records policy.
        </p>
        {previewQ.data?.counts && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3">
            <Stat label="CIs"        count={previewQ.data.counts.cis}       cls="text-primary" />
            <Stat label="Baselines"  count={previewQ.data.counts.baselines} cls="text-emerald-400" />
            <Stat label="Repos"      count={previewQ.data.counts.repos}     cls="text-blue-400" />
            <Stat label="Change Reqs" count={previewQ.data.counts.changes}  cls="text-yellow-400" />
          </div>
        )}
        <div className="mt-3">
          <RecordsDownload projectId={projectId} label="Download .md" />
        </div>
      </div>

      {/* Live preview */}
      <div className="rounded-xl border border-border/50 bg-card/40 p-4">
        <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground font-bold mb-2">Live Preview</p>
        {previewQ.error ? <ReadError error={previewQ.error} /> : previewQ.isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : (
          <pre className="text-[10px] font-mono whitespace-pre-wrap leading-relaxed bg-background/50 p-3 rounded border border-border/40 max-h-[600px] overflow-y-auto">
            {previewQ.data?.markdown ?? "—"}
          </pre>
        )}
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// AUDIT TRAIL TAB — retained CM primary receipts and secondary events
// ════════════════════════════════════════════════════════════════════════════
type AuditEvent = {
  id: number;
  eventType: string;
  userEmail: string | null;
  metadata: Record<string, any>;
  createdAt: string;
};

const EVENT_CFG: Record<string, { label: string; cls: string; icon: any }> = {
  "cm.ci.created":            { label: "CI Created",           cls: "border-blue-500/30 bg-blue-500/10 text-blue-300",       icon: FileText },
  "cm.ci.updated":            { label: "CI Updated",           cls: "border-zinc-500/30 bg-zinc-500/10 text-zinc-300",       icon: FileText },
  "cm.ci.deleted":            { label: "CI Deleted",           cls: "border-red-500/30 bg-red-500/10 text-red-300",          icon: Trash2 },
  "cm.revision.released":     { label: "Revision Released",    cls: "border-green-500/30 bg-green-500/10 text-green-300",    icon: CheckCircle2 },
  "cm.revision.drafted":      { label: "Revision Drafted",     cls: "border-yellow-500/30 bg-yellow-500/10 text-yellow-300", icon: FilePlus2 },
  "cm.baseline.created":      { label: "Baseline Created",     cls: "border-violet-500/30 bg-violet-500/10 text-violet-300", icon: Layers },
  "cm.baseline.approved":     { label: "Baseline Approved",    cls: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300", icon: ShieldCheck },
  "cm.repo.created":          { label: "Repository Created",   cls: "border-blue-500/30 bg-blue-500/10 text-blue-300",       icon: FolderGit2 },
  "cm.commit.created":        { label: "Commit Created",       cls: "border-cyan-500/30 bg-cyan-500/10 text-cyan-300",       icon: GitCommit },
  "cm.branch.created":        { label: "Branch Created",       cls: "border-blue-500/30 bg-blue-500/10 text-blue-300",       icon: GitBranch },
  "cm.tag.created":           { label: "Tag Created",          cls: "border-orange-500/30 bg-orange-500/10 text-orange-300", icon: TagIcon },
};

function AuditTab({ projectId }: { projectId: number }) {
  const read = useCmRead();
  const auditQ = useQuery<AuditEvent[]>({
    queryKey: ["cm-audit", projectId, read.scope], enabled: read.enabled,
    queryFn: ({ signal }) => read.json(`${API_BASE}/api/projects/${projectId}/cm/audit?limit=200`, "array", signal),
    refetchInterval: 15000,
  });
  const events = auditQ.data ?? [];

  // Summary counters
  const counters = useMemo(() => {
    const c: Record<string, number> = {};
    for (const e of events) c[e.eventType] = (c[e.eventType] ?? 0) + 1;
    return c;
  }, [events]);

  return (
    <div className="space-y-3 mt-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold flex items-center gap-2">
          <Activity className="w-4 h-4 text-primary" /> CM Audit Trail
          <span className="text-xs text-muted-foreground font-normal">({events.length} events)</span>
        </h3>
        <span className="text-[10px] font-mono text-muted-foreground">
          Latest 200 records · auto-refresh 15s
        </span>
      </div>

      <p className="text-xs text-muted-foreground" role="note">
        Primary transaction receipts, separate attempt receipts and secondary best-effort events are distinct
        records, not distinct actions. Attempt capture can report denial, acknowledged rollback, commit or
        uncertainty; unmatched starts and missing capture remain unknown. Unverified project references are
        excluded here. This view does not verify signatures or prove complete capture.
      </p>
      {/* Counter strip */}
      {events.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {Object.entries(counters).map(([et, n]) => {
            const cfg = EVENT_CFG[et] ?? { label: et, cls: "border-zinc-500/30 bg-zinc-500/10 text-zinc-300", icon: Activity };
            const Icon = cfg.icon;
            return (
              <span key={et} className={cn("text-[10px] font-mono px-2 py-1 rounded border inline-flex items-center gap-1", cfg.cls)}>
                <Icon className="w-2.5 h-2.5" /> {cfg.label} · {n}
              </span>
            );
          })}
        </div>
      )}

      {auditQ.error ? <ReadError error={auditQ.error} /> : auditQ.isLoading ? (
        <div className="text-sm text-muted-foreground py-6 text-center">Loading…</div>
      ) : events.length === 0 ? (
        <EmptyState
          icon={Activity}
          title="No audit events yet"
          desc="No retained records were returned in this read window. Missing, failed or unconfigured capture cannot be inferred to mean no activity."
        />
      ) : (
        <div className="rounded-xl border border-border/50 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-muted/30 text-[10px] uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="text-left px-3 py-2 w-44">When</th>
                <th className="text-left px-3 py-2 w-44">Event</th>
                <th className="text-left px-3 py-2 w-48">Actor</th>
                <th className="text-left px-3 py-2">Subject</th>
                <th className="text-left px-3 py-2 w-28">Change Auth.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              {events.map((e) => {
                const governance = e.metadata?.governance;
                const attempt = e.metadata?.cmAttempt;
                const cfg = EVENT_CFG[e.eventType] ?? { label: governance ? `${governance.actionType} · ${governance.phase}` : e.eventType, cls: "border-zinc-500/30 bg-zinc-500/10 text-zinc-300", icon: Activity };
                const Icon = cfg.icon;
                const md = e.metadata ?? {};
                // Pull a useful "subject" string from common metadata fields
                const subjectParts: string[] = [];
                if (md.ciNumber)     subjectParts.push(`${md.ciNumber}`);
                if (md.revLabel)     subjectParts.push(`rev ${md.revLabel}`);
                if (md.baselineRef)  subjectParts.push(`${md.baselineRef}${md.baselineType ? ` (${md.baselineType})` : ""}`);
                if (md.repoName)     subjectParts.push(`repo ${md.repoName}`);
                if (md.commitHash)   subjectParts.push(`commit ${String(md.commitHash).slice(0, 8)}`);
                if (md.branchName && !md.commitHash) subjectParts.push(`branch ${md.branchName}`);
                if (md.tagName)      subjectParts.push(`tag ${md.tagName}`);
                if (md.title && subjectParts.length === 0) subjectParts.push(md.title);
                const subject = subjectParts.join(" · ") || "—";
                const cr = md.changeRequestId ?? null;
                const bridge = md.hasEvmBridge === true;
                return (
                  <tr key={e.id} className="hover:bg-muted/10 align-top">
                    <td className="px-3 py-2 font-mono text-[10px] text-muted-foreground">
                      {new Date(e.createdAt).toLocaleString()}
                    </td>
                    <td className="px-3 py-2">
                      <span className={cn("text-[10px] font-mono px-1.5 py-0.5 rounded border inline-flex items-center gap-1", cfg.cls)}>
                        <Icon className="w-2.5 h-2.5" /> {cfg.label}
                      </span>
                      <p className="text-[10px] text-muted-foreground mt-1">
                        {governance ? `Primary receipt · ${governance.outcome} · not verified here`
                          : attempt ? `Attempt receipt · ${attempt.outcome} · not verified here` : "Secondary event · best effort"}
                      </p>
                    </td>
                    <td className="px-3 py-2 text-[10px] text-muted-foreground font-mono break-all">{e.userEmail ?? governance?.actor ?? attempt?.actorHash ?? "not recorded"}</td>
                    <td className="px-3 py-2">
                      <div className="font-mono text-xs">{subject}</div>
                      {bridge && (
                        <div className="mt-1 text-[9px] font-mono text-emerald-400 inline-flex items-center gap-1">
                          <GitMerge className="w-2.5 h-2.5" /> EVM↔CMII bridge pinned
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2 text-center">
                      {cr ? (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-primary/40 bg-primary/10 text-primary inline-flex items-center gap-1">
                          <Hash className="w-2.5 h-2.5" /> CR #{cr}
                        </span>
                      ) : (
                        <span className="text-[10px] text-muted-foreground">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ── Empty state ────────────────────────────────────────────────────────────
function ReadError({ error }: { error: unknown }) {
  return <p role="alert" className="text-sm border border-amber-500/40 text-amber-200 p-3 rounded">
    {error instanceof Error ? error.message : "CM records unavailable. No empty result inferred."}
  </p>;
}

function RecordsDownload({ projectId, label }: { projectId: number; label: string }) {
  const read = useCmRead();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  return <Button size="sm" variant="outline" disabled={busy || !read.enabled} onClick={async () => {
    setBusy(true);
    try {
      const text = await read.markdown(`${API_BASE}/api/projects/${projectId}/cm/records-export`);
      const url = URL.createObjectURL(new Blob([text], { type: "text/markdown;charset=utf-8" }));
      try {
        const link = document.createElement("a");
        link.href = url; link.download = `records-mgmt-plan-project-${projectId}.md`;
        document.body.append(link); link.click(); link.remove();
      } finally { URL.revokeObjectURL(url); }
    } catch (error) {
      toast({ title: "Records export unavailable", description: error instanceof Error ? error.message : "No report downloaded.", variant: "destructive" });
    } finally { setBusy(false); }
  }}><Download className="w-3.5 h-3.5 mr-2" />{busy ? "Preparing report…" : label}</Button>;
}

function EmptyState({ icon: Icon, title, desc }: any) {
  return (
    <div className="rounded-xl border border-dashed border-border/60 bg-card/20 p-8 text-center">
      <Icon className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
      <p className="text-sm font-bold mb-1">{title}</p>
      <p className="text-xs text-muted-foreground max-w-md mx-auto leading-relaxed">{desc}</p>
    </div>
  );
}
