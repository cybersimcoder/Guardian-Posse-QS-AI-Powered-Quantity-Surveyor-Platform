import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useSearch } from 'wouter';
import {
  useListFpeProjects,
  useCreateFpeProject,
  useImportFpeFile,
  useDeleteFpeProject,
  getListFpeProjectsQueryKey,
  ImportFpeFileBodyFileType,
} from '@/lib/api';
import { useQueryClient, useMutation } from '@tanstack/react-query';
import { PageHeader } from '@/components/fpe/shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { TableSkeleton, FpeEmptyState, FpeErrorState } from '@/components/fpe/states';
import { useToast } from '@/hooks/use-toast';
import {
  Search,
  Plus,
  Upload,
  Trash2,
  FolderKanban,
  Loader2,
  FileUp,
  Sparkles,
} from 'lucide-react';
import { formatDate, projectStatusLabel, FILE_TYPE_LABELS } from '@/lib/fpe-format';
import { BackupWarnings } from '@/components/fpe/backup-warnings';

export default function ProjectsList() {
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [dataDate, setDataDate] = useState('');
  const [importTargetId, setImportTargetId] = useState<number | null>(null);
  const [fileType, setFileType] = useState<string>('xer');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [importProgress, setImportProgress] = useState(0);
  const [lastImportWarnings, setLastImportWarnings] = useState<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const qs = useSearch();

  // Pre-fill from AI recommendation (from_intel=1&p50_days=N&p50_budget=N&wbs_phases=N)
  useEffect(() => {
    if (!qs) return;
    const params = new URLSearchParams(qs);
    if (!params.get('from_intel')) return;
    const p50Days   = Math.round(Number(params.get('p50_days')   ?? 0));
    const p50Budget = Math.round(Number(params.get('p50_budget') ?? 0));
    const wbsPhases = Math.round(Number(params.get('wbs_phases') ?? 0));
    const parts: string[] = [];
    if (p50Days   > 0) parts.push(`P50 schedule: ${p50Days} days`);
    if (p50Budget > 0) {
      const bLabel = p50Budget >= 1_000_000
        ? `$${(p50Budget / 1_000_000).toFixed(1)}M`
        : `$${(p50Budget / 1_000).toFixed(0)}K`;
      parts.push(`P50 budget: ${bLabel}`);
    }
    if (wbsPhases > 0) parts.push(`${wbsPhases}-phase WBS from AI recommendation`);
    if (parts.length > 0) setDescription(parts.join(' · '));
    setCreateOpen(true);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qs]);

  const { data, isLoading, isError, refetch } = useListFpeProjects();
  const createProject = useCreateFpeProject();
  const importFile = useImportFpeFile();
  const deleteProject = useDeleteFpeProject();

  const seedDemo = useMutation({
    mutationFn: async (projectId?: number) => {
      const res = await fetch(`${window.location.origin}/api/fpe/seed-gp-demo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(projectId ? { projectId } : {}),
      });
      if (!res.ok) throw new Error(`Seed failed: ${res.status}`);
      return res.json() as Promise<{ projectId: number; name: string; activitiesSeeded: number }>;
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: getListFpeProjectsQueryKey() });
      toast({
        title: 'Guardian Posse Demo loaded',
        description: `"${result.name}" — ${result.activitiesSeeded} activities seeded across 7 D&D subprojects. Monte Carlo simulation pre-run.`,
      });
      setLocation(`/projects/${result.projectId}`);
    },
    onError: () => {
      toast({ title: 'Seed failed', description: 'Could not load demo data. Make sure you are signed in.', variant: 'destructive' });
    },
  });

  const filtered = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    if (!q) return data;
    return data.filter(
      (p) => p.name.toLowerCase().includes(q) || (p.description ?? '').toLowerCase().includes(q),
    );
  }, [data, search]);

  const showSample = useMemo(() => {
    const q = search.trim().toLowerCase();
    return !q || 'x-326 x326 demolition historical sample read-only'.includes(q);
  }, [search]);

  function handleCreate() {
    if (!name.trim()) return;
    createProject.mutate(
      { data: { name: name.trim(), description: description.trim() || undefined, dataDate: dataDate || undefined } },
      {
        onSuccess: (project) => {
          queryClient.invalidateQueries({ queryKey: getListFpeProjectsQueryKey() });
          setCreateOpen(false);
          setName('');
          setDescription('');
          setDataDate('');
          toast({ title: 'Project created', description: `${project.name} is ready for import.` });
          setLocation(`/projects/${project.id}`);
        },
        onError: () => {
          toast({ title: 'Failed to create project', variant: 'destructive' });
        },
      },
    );
  }

  function handleFileSelected(id: number, file: File) {
    setImportTargetId(id);
    setSelectedFile(file);
    if (/\.(bkcp|bak)$/i.test(file.name)) setFileType('cobra_backup');
    else if (fileType === 'cobra_backup') {
      const ext = file.name.split('.').pop()?.toLowerCase();
      setFileType(ext === 'xer' ? 'xer' : ext === 'xml' ? 'p6xml' : ext === 'json' ? 'json' : ext === 'xlsx' || ext === 'xls' ? 'excel' : 'csv_schedule');
    }
  }

  function runImport() {
    if (!importTargetId || !selectedFile) return;
    setImportProgress(12);
    const tick = setInterval(() => {
      setImportProgress((p) => (p < 85 ? p + Math.random() * 18 : p));
    }, 220);
    importFile.mutate(
      {
        id: importTargetId,
        data: { file: selectedFile, fileType: fileType as ImportFpeFileBodyFileType },
      },
      {
        onSuccess: (result) => {
          clearInterval(tick);
          setImportProgress(100);
          setLastImportWarnings(fileType === 'cobra_backup' || /\.(bkcp|bak)$/i.test(selectedFile.name) ? result.warnings ?? [] : []);
          queryClient.invalidateQueries({ queryKey: getListFpeProjectsQueryKey() });
          toast({
            title: 'Import complete',
            description: `${result.activitiesImported} activities parsed across ${result.subprojectsFound.length} subprojects.`,
          });
          setTimeout(() => {
            setImportTargetId(null);
            setSelectedFile(null);
            setImportProgress(0);
          }, 700);
        },
        onError: () => {
          clearInterval(tick);
          setImportProgress(0);
          toast({ title: 'Import failed', description: 'Check the file format and try again.', variant: 'destructive' });
        },
      },
    );
  }

  function handleDelete(id: number) {
    deleteProject.mutate(
      { id },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListFpeProjectsQueryKey() });
          toast({ title: 'Project deleted' });
        },
        onError: () => toast({ title: 'Failed to delete project', variant: 'destructive' }),
      },
    );
  }

  return (
    <div className="flex-1 overflow-y-auto pb-16">
      <BackupWarnings pattern={{ source_warnings: lastImportWarnings }} />
      <PageHeader
        eyebrow="Portfolio"
        title="Projects"
        description="Every schedule and cost dataset under Forward Plan Engine control."
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              onClick={() => {
                const firstId = data?.[0]?.id;
                seedDemo.mutate(firstId);
              }}
              disabled={seedDemo.isPending}
              data-testid="button-seed-gp-demo"
              className="border-amber-500/30 text-amber-400 hover:bg-amber-500/10 hover:border-amber-500/50"
            >
              {seedDemo.isPending
                ? <Loader2 className="h-4 w-4 animate-spin" />
                : <Sparkles className="h-4 w-4" />}
              Load GP Demo
            </Button>
          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger asChild>
              <Button data-testid="button-new-project">
                <Plus className="h-4 w-4" />
                New Project
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Create Forward Plan Project</DialogTitle>
                <DialogDescription>
                  Establish the project shell, then import a schedule or cost file to populate the activity register.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-2">
                <div className="space-y-1.5">
                  <Label htmlFor="project-name">Project Name</Label>
                  <Input
                    id="project-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Hanford Tank Farm C-104 Retrieval"
                    data-testid="input-project-name"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="project-description">Description</Label>
                  <Textarea
                    id="project-description"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Scope, contract vehicle, or site notes"
                    data-testid="input-project-description"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="project-data-date">Data Date</Label>
                  <Input
                    id="project-data-date"
                    type="date"
                    value={dataDate}
                    onChange={(e) => setDataDate(e.target.value)}
                    data-testid="input-project-data-date"
                  />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setCreateOpen(false)} data-testid="button-cancel-create">
                  Cancel
                </Button>
                <Button
                  onClick={handleCreate}
                  disabled={!name.trim() || createProject.isPending}
                  data-testid="button-confirm-create"
                >
                  {createProject.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                  Create Project
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          </div>
        }
      />

      <div className="space-y-4 px-4 py-6 md:px-8">
        <div className="relative max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search projects..."
            className="pl-9"
            data-testid="input-search-projects"
          />
        </div>

        {showSample && (
          <div className="rounded-lg border border-card-border bg-card px-4 py-3" data-testid="row-sample-x326">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <Link href="/samples/x326" className="font-semibold hover:text-primary" data-testid="link-sample-x326">
                  X-326 Demolition - Historical Sample
                </Link>
                <div className="text-xs text-muted-foreground">685 work packages, 20 control accounts. Read-only published case.</div>
              </div>
              <Badge variant="outline" className="font-mono text-[10px] uppercase">Sample</Badge>
            </div>
          </div>
        )}

        {isError && <FpeErrorState testId="error-projects" onRetry={() => refetch()} />}
        {!isError && isLoading && <TableSkeleton rows={6} cols={5} />}

        {!isError && !isLoading && filtered.length === 0 && (
          <FpeEmptyState
            icon={FolderKanban}
            title={search ? 'No matching projects' : 'No projects yet'}
            description={
              search
                ? 'Adjust your search terms or clear the filter.'
                : 'Create your first project to begin importing schedule and cost data.'
            }
            actionLabel={search ? undefined : 'New Project'}
            onAction={search ? undefined : () => setCreateOpen(true)}
            testId="empty-projects"
          />
        )}

        {!isError && !isLoading && filtered.length > 0 && (
          <div className="overflow-hidden rounded-lg border border-card-border bg-card">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th className="px-4 py-2.5 font-semibold">Project</th>
                  <th className="px-4 py-2.5 font-semibold">Status</th>
                  <th className="px-4 py-2.5 font-semibold">Activities</th>
                  <th className="px-4 py-2.5 font-semibold">Data Date</th>
                  <th className="px-4 py-2.5 font-semibold">Subprojects</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => (
                  <tr key={p.id} className="border-b border-border last:border-0 hover-elevate" data-testid={`row-project-${p.id}`}>
                    <td className="px-4 py-3">
                      <Link href={`/projects/${p.id}`} className="font-semibold text-foreground hover:text-primary" data-testid={`link-project-name-${p.id}`}>
                        {p.name}
                      </Link>
                      {p.description && (
                        <div className="mt-0.5 max-w-xs truncate text-xs text-muted-foreground">{p.description}</div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant="outline" className="font-mono text-[10px] uppercase">
                        {projectStatusLabel(p.status)}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums">{p.totalActivities.toLocaleString()}</td>
                    <td className="px-4 py-3 font-mono text-xs">{formatDate(p.dataDate)}</td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {p.subprojects.length > 0 ? p.subprojects.slice(0, 2).join(', ') + (p.subprojects.length > 2 ? ` +${p.subprojects.length - 2}` : '') : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <Dialog
                          open={importTargetId === p.id}
                          onOpenChange={(open) => {
                            if (!open) {
                              setImportTargetId(null);
                              setSelectedFile(null);
                              setImportProgress(0);
                            } else {
                              setImportTargetId(p.id);
                            }
                          }}
                        >
                          <DialogTrigger asChild>
                            <Button size="sm" variant="outline" data-testid={`button-import-${p.id}`}>
                              <Upload className="h-3.5 w-3.5" />
                              Import
                            </Button>
                          </DialogTrigger>
                          <DialogContent>
                            <DialogHeader>
                              <DialogTitle>Import File — {p.name}</DialogTitle>
                              <DialogDescription>
                                Upload a P6 XER/XML, cost CSV, Excel, JSON, or Cobra backup to populate the activity register.
                              </DialogDescription>
                            </DialogHeader>
                            <div className="space-y-4 py-2">
                              <div className="space-y-1.5">
                                <Label>File Type</Label>
                                <Select value={fileType} onValueChange={setFileType}>
                                  <SelectTrigger data-testid="select-file-type">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {Object.entries(FILE_TYPE_LABELS).map(([k, v]) => (
                                      <SelectItem key={k} value={k}>
                                        {v}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </div>
                              <div className="space-y-1.5">
                                <Label>File</Label>
                                <button
                                  type="button"
                                  onClick={() => fileInputRef.current?.click()}
                                  className="flex w-full items-center gap-2 rounded-md border border-dashed border-input px-3 py-4 text-sm text-muted-foreground hover-elevate"
                                  data-testid="button-choose-file"
                                >
                                  <FileUp className="h-4 w-4" />
                                  {selectedFile ? selectedFile.name : 'Choose a file to upload'}
                                </button>
                                <input
                                  ref={fileInputRef}
                                  type="file"
                                  accept=".xer,.xml,.csv,.xlsx,.xls,.json,.bkcp,.bak"
                                  className="hidden"
                                  onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    if (f) handleFileSelected(p.id, f);
                                  }}
                                  data-testid="input-file"
                                />
                              </div>
                              {(fileType === 'cobra_backup' || /\.(bkcp|bak)$/i.test(selectedFile?.name ?? '')) && (
                                <p className="rounded-md border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-muted-foreground" role="note" data-testid="cobra-import-notice">
                                  Read-only Cobra extraction; no database restore. Imports parent control accounts without adding their work-package budgets twice.
                                  This is a historical cost/EVM snapshot, not an approved linked schedule. No dependencies, critical path or PERT estimates are invented.
                                  Keep the original backup for exact financial reconciliation. SQL Server .bak files are not supported.
                                </p>
                              )}
                              {importFile.isPending && (
                                <div className="space-y-1.5">
                                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                                    <div
                                      className="h-full bg-primary transition-all"
                                      style={{ width: `${importProgress}%` }}
                                    />
                                  </div>
                                  <div className="font-mono text-[11px] text-muted-foreground">
                                    Parsing schedule file — {Math.round(importProgress)}%
                                  </div>
                                </div>
                              )}
                            </div>
                            <DialogFooter>
                              <Button
                                onClick={runImport}
                                disabled={!selectedFile || importFile.isPending}
                                data-testid="button-run-import"
                              >
                                {importFile.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                                Import File
                              </Button>
                            </DialogFooter>
                          </DialogContent>
                        </Dialog>

                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button size="sm" variant="ghost" data-testid={`button-delete-${p.id}`}>
                              <Trash2 className="h-3.5 w-3.5 text-destructive" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Delete {p.name}?</AlertDialogTitle>
                              <AlertDialogDescription>
                                This permanently removes the project, all activities, and simulation results. This action cannot be undone.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel data-testid="button-cancel-delete">Cancel</AlertDialogCancel>
                              <AlertDialogAction
                                onClick={() => handleDelete(p.id)}
                                className="bg-destructive text-destructive-foreground"
                                data-testid="button-confirm-delete"
                              >
                                Delete
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
