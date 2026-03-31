import { useState, useCallback, useRef, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Database, Plus, Play, Save, Trash2, ChevronRight, ChevronDown,
  CheckCircle2, AlertCircle, Loader2, Table2, Eye, Columns,
  RefreshCw, X, Settings, Copy, Download, PlugZap,
} from "lucide-react";
import { apiHeaders, getApiBase } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const API = getApiBase();

/* ─── Types ─────────────────────────────────────────────────────────────── */
interface DbConnection {
  id: number; name: string; dbType: string; host: string; port: number;
  databaseName: string; username: string; options: Record<string, any>;
  notes?: string; createdAt: string;
}
interface SchemaColumn { name: string; dataType: string; nullable: boolean; }
interface SchemaTable { schema: string; table: string; type: "TABLE" | "VIEW"; columns: SchemaColumn[]; }
interface QueryResult { columns: string[]; rows: any[][]; rowCount: number; durationMs: number; }
interface SavedQuery { id: number; connectionId: number; name: string; sql: string; description?: string; createdAt: string; }

const DB_TYPE_LABELS: Record<string, { label: string; color: string; defaultPort: number }> = {
  mssql:    { label: "SQL Server",  color: "text-blue-400 bg-blue-500/10 border-blue-500/20",   defaultPort: 1433 },
  postgres: { label: "PostgreSQL",  color: "text-sky-400 bg-sky-500/10 border-sky-500/20",       defaultPort: 5432 },
  mysql:    { label: "MySQL",       color: "text-orange-400 bg-orange-500/10 border-orange-500/20", defaultPort: 3306 },
};

/* ─── Connection Form Dialog ─────────────────────────────────────────────── */
function ConnectionDialog({
  open, onClose, existing,
}: { open: boolean; onClose: () => void; existing?: DbConnection }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [form, setForm] = useState({
    name: existing?.name ?? "",
    dbType: existing?.dbType ?? "mssql",
    host: existing?.host ?? "",
    port: existing?.port?.toString() ?? "1433",
    databaseName: existing?.databaseName ?? "",
    username: existing?.username ?? "",
    password: "",
    notes: existing?.notes ?? "",
    trustServerCertificate: existing?.options?.trustServerCertificate ?? true,
    ssl: existing?.options?.ssl ?? false,
  });
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);

  function setType(t: string) {
    setForm(f => ({ ...f, dbType: t, port: DB_TYPE_LABELS[t]?.defaultPort.toString() ?? f.port }));
  }

  const save = useMutation({
    mutationFn: async () => {
      const url = existing ? `${API}/api/db-connections/${existing.id}` : `${API}/api/db-connections`;
      const method = existing ? "PATCH" : "POST";
      const body = {
        name: form.name, dbType: form.dbType, host: form.host,
        port: Number(form.port), databaseName: form.databaseName,
        username: form.username,
        ...(form.password ? { password: form.password } : {}),
        notes: form.notes,
        options: { trustServerCertificate: form.trustServerCertificate, ssl: form.ssl },
      };
      const r = await fetch(url, { method, headers: { ...apiHeaders(), "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!r.ok) { const e = await r.json(); throw new Error(e.error ?? "Save failed"); }
      return r.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["db-connections"] });
      toast({ title: existing ? "Connection updated" : "Connection created" });
      onClose();
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  async function handleTest() {
    if (!existing) { toast({ description: "Save the connection first, then test it." }); return; }
    setTesting(true); setTestResult(null);
    try {
      const r = await fetch(`${API}/api/db-connections/${existing.id}/test`, { method: "POST", headers: apiHeaders() });
      const d = await r.json();
      setTestResult(d.ok ? { ok: true, msg: `Connected in ${d.latencyMs} ms` } : { ok: false, msg: d.error });
    } catch (e: any) { setTestResult({ ok: false, msg: e.message }); }
    finally { setTesting(false); }
  }

  return (
    <Dialog open={open} onOpenChange={v => !v && onClose()}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Database className="w-4 h-4 text-primary" />
            {existing ? "Edit Connection" : "New Remote Connection"}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <Label className="text-xs">Connection Name</Label>
              <Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="Production P6 Database" className="mt-1" />
            </div>
            <div className="col-span-2">
              <Label className="text-xs">Database Type</Label>
              <Select value={form.dbType} onValueChange={setType}>
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(DB_TYPE_LABELS).map(([k, v]) => (
                    <SelectItem key={k} value={k}>{v.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Host / IP</Label>
              <Input value={form.host} onChange={e => setForm(f => ({ ...f, host: e.target.value }))} placeholder="192.168.1.100" className="mt-1 font-mono text-sm" />
            </div>
            <div>
              <Label className="text-xs">Port</Label>
              <Input value={form.port} onChange={e => setForm(f => ({ ...f, port: e.target.value }))} placeholder="1433" className="mt-1 font-mono text-sm" type="number" />
            </div>
            <div>
              <Label className="text-xs">Database Name</Label>
              <Input value={form.databaseName} onChange={e => setForm(f => ({ ...f, databaseName: e.target.value }))} placeholder="PMDB" className="mt-1 font-mono text-sm" />
            </div>
            <div>
              <Label className="text-xs">Username</Label>
              <Input value={form.username} onChange={e => setForm(f => ({ ...f, username: e.target.value }))} placeholder="readonly_user" className="mt-1 font-mono text-sm" />
            </div>
            <div className="col-span-2">
              <Label className="text-xs">Password {existing && <span className="text-muted-foreground">(leave blank to keep current)</span>}</Label>
              <Input value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} type="password" placeholder="••••••••" className="mt-1 font-mono text-sm" />
            </div>
            {form.dbType === "mssql" && (
              <div className="col-span-2 flex items-center gap-2">
                <input type="checkbox" id="tsc" checked={form.trustServerCertificate}
                  onChange={e => setForm(f => ({ ...f, trustServerCertificate: e.target.checked }))}
                  className="rounded" />
                <label htmlFor="tsc" className="text-xs text-muted-foreground cursor-pointer">Trust Server Certificate (required for self-signed / internal SQL Server)</label>
              </div>
            )}
            {form.dbType === "postgres" && (
              <div className="col-span-2 flex items-center gap-2">
                <input type="checkbox" id="ssl" checked={form.ssl}
                  onChange={e => setForm(f => ({ ...f, ssl: e.target.checked }))}
                  className="rounded" />
                <label htmlFor="ssl" className="text-xs text-muted-foreground cursor-pointer">Use SSL/TLS</label>
              </div>
            )}
            <div className="col-span-2">
              <Label className="text-xs">Notes (optional)</Label>
              <Input value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} placeholder="e.g. Customer production Primavera P6 database" className="mt-1" />
            </div>
          </div>

          {/* Security note */}
          <div className="rounded-lg bg-primary/5 border border-primary/20 p-3 text-xs text-muted-foreground">
            <span className="font-semibold text-primary">Encrypted storage</span> — credentials are encrypted with AES-256-GCM before storage and never transmitted to your browser after saving. All queries execute server-side only.
          </div>

          {/* Test result */}
          {testResult && (
            <div className={`rounded-lg px-3 py-2 text-xs flex items-center gap-2 ${testResult.ok ? "bg-green-500/10 border border-green-500/20 text-green-400" : "bg-red-500/10 border border-red-500/20 text-red-400"}`}>
              {testResult.ok ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> : <AlertCircle className="w-3.5 h-3.5 shrink-0" />}
              {testResult.msg}
            </div>
          )}
        </div>

        <DialogFooter className="flex-col sm:flex-row gap-2">
          {existing && (
            <Button variant="outline" size="sm" onClick={handleTest} disabled={testing} className="sm:mr-auto">
              {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" /> : <PlugZap className="w-3.5 h-3.5 mr-1" />}
              Test Connection
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={onClose}>Cancel</Button>
          <Button size="sm" onClick={() => save.mutate()} disabled={save.isPending || !form.name || !form.host || !form.databaseName || !form.username || (!existing && !form.password)}>
            {save.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" />}
            {existing ? "Save Changes" : "Create Connection"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ─── Schema Tree ────────────────────────────────────────────────────────── */
function SchemaTree({ connId, onInsert }: { connId: number; onInsert: (sql: string) => void }) {
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const { data: schema, isLoading, error, refetch } = useQuery<SchemaTable[]>({
    queryKey: ["db-schema", connId],
    queryFn: async () => {
      const r = await fetch(`${API}/api/db-connections/${connId}/schema`, { headers: apiHeaders() });
      if (!r.ok) { const e = await r.json(); throw new Error(e.error); }
      return r.json();
    },
    staleTime: 5 * 60 * 1000,
  });

  function toggle(key: string) {
    setExpanded(s => { const n = new Set(s); n.has(key) ? n.delete(key) : n.add(key); return n; });
  }

  if (isLoading) return <div className="p-3 text-xs text-muted-foreground flex items-center gap-1.5"><Loader2 className="w-3 h-3 animate-spin" />Loading schema…</div>;
  if (error) return (
    <div className="p-3 space-y-2">
      <p className="text-xs text-red-400">{(error as any).message}</p>
      <button onClick={() => refetch()} className="text-xs text-primary hover:underline flex items-center gap-1"><RefreshCw className="w-3 h-3" /> Retry</button>
    </div>
  );

  const grouped = new Map<string, SchemaTable[]>();
  for (const t of schema ?? []) {
    if (!grouped.has(t.schema)) grouped.set(t.schema, []);
    grouped.get(t.schema)!.push(t);
  }

  return (
    <div className="text-xs font-mono space-y-0.5">
      <div className="flex items-center justify-between px-2 py-1">
        <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Schema</span>
        <button onClick={() => refetch()} className="text-muted-foreground hover:text-foreground"><RefreshCw className="w-3 h-3" /></button>
      </div>
      {[...grouped.entries()].map(([schName, tables]) => (
        <div key={schName}>
          <button
            onClick={() => toggle(`schema:${schName}`)}
            className="w-full flex items-center gap-1 px-2 py-1 hover:bg-white/5 rounded text-left text-muted-foreground hover:text-foreground"
          >
            {expanded.has(`schema:${schName}`) ? <ChevronDown className="w-3 h-3 shrink-0" /> : <ChevronRight className="w-3 h-3 shrink-0" />}
            <Database className="w-3 h-3 shrink-0 text-primary/60" />
            <span className="truncate">{schName}</span>
            <span className="ml-auto text-[9px] text-muted-foreground/60">{tables.length}</span>
          </button>

          {expanded.has(`schema:${schName}`) && tables.map(t => {
            const key = `${t.schema}.${t.table}`;
            return (
              <div key={key} className="ml-3">
                <button
                  onClick={() => toggle(key)}
                  className="w-full flex items-center gap-1 px-2 py-1 hover:bg-white/5 rounded text-left group"
                >
                  {expanded.has(key) ? <ChevronDown className="w-3 h-3 shrink-0 text-muted-foreground" /> : <ChevronRight className="w-3 h-3 shrink-0 text-muted-foreground" />}
                  {t.type === "VIEW" ? <Eye className="w-3 h-3 shrink-0 text-secondary/70" /> : <Table2 className="w-3 h-3 shrink-0 text-primary/70" />}
                  <span className="truncate text-foreground">{t.table}</span>
                  <button
                    onClick={e => { e.stopPropagation(); onInsert(`SELECT TOP 100 *\nFROM [${t.schema}].[${t.table}]`); }}
                    className="ml-auto opacity-0 group-hover:opacity-100 text-[9px] text-primary hover:underline shrink-0 px-1"
                  >
                    SELECT
                  </button>
                </button>
                {expanded.has(key) && (
                  <div className="ml-5 space-y-0.5 pb-1">
                    {t.columns.map(col => (
                      <div key={col.name} className="flex items-center gap-1.5 px-2 py-0.5 text-muted-foreground hover:text-foreground">
                        <Columns className="w-2.5 h-2.5 shrink-0 opacity-50" />
                        <span className="truncate">{col.name}</span>
                        <span className="ml-auto text-[9px] opacity-50 shrink-0">{col.dataType}{col.nullable ? "" : " !"}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/* ─── Results Table ──────────────────────────────────────────────────────── */
function ResultsTable({ result }: { result: QueryResult }) {
  const { toast } = useToast();

  function copyAsCsv() {
    const header = result.columns.join(",");
    const body = result.rows.map(r => r.map(v => v === null ? "" : JSON.stringify(v)).join(",")).join("\n");
    navigator.clipboard.writeText(`${header}\n${body}`);
    toast({ title: "Copied as CSV" });
  }

  function download() {
    const header = result.columns.join(",");
    const body = result.rows.map(r => r.map(v => v === null ? "" : JSON.stringify(v)).join(",")).join("\n");
    const blob = new Blob([`${header}\n${body}`], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = "query-results.csv"; a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-border bg-card/50 shrink-0">
        <span className="text-xs text-muted-foreground font-mono">
          <span className="text-green-400 font-semibold">{result.rowCount}</span> row{result.rowCount !== 1 ? "s" : ""} in {result.durationMs} ms
          {result.rowCount === 500 && <span className="text-orange-400 ml-1">(capped at 500)</span>}
        </span>
        <div className="flex items-center gap-1.5">
          <button onClick={copyAsCsv} className="p-1 rounded hover:bg-white/10 text-muted-foreground hover:text-foreground transition-colors" title="Copy as CSV">
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button onClick={download} className="p-1 rounded hover:bg-white/10 text-muted-foreground hover:text-foreground transition-colors" title="Download CSV">
            <Download className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
      <div className="overflow-auto flex-1">
        <table className="w-full text-xs border-collapse min-w-max">
          <thead className="sticky top-0 z-10">
            <tr>
              {result.columns.map(col => (
                <th key={col} className="text-left text-[10px] uppercase tracking-wide text-muted-foreground font-semibold px-3 py-2 border-b border-border bg-card whitespace-nowrap">{col}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {result.rows.map((row, ri) => (
              <tr key={ri} className={ri % 2 === 0 ? "bg-transparent" : "bg-white/[0.02]"}>
                {row.map((val, ci) => (
                  <td key={ci} className="px-3 py-1.5 border-b border-border/30 font-mono whitespace-nowrap max-w-[240px] overflow-hidden text-ellipsis align-top">
                    {val === null ? <span className="text-muted-foreground/50 italic">NULL</span> : String(val)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ─── Save Query Dialog ──────────────────────────────────────────────────── */
function SaveQueryDialog({ open, onClose, connId, sql }: { open: boolean; onClose: () => void; connId: number; sql: string }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");

  const save = useMutation({
    mutationFn: async () => {
      const r = await fetch(`${API}/api/db-connections/${connId}/saved-queries`, {
        method: "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ name, sql, description: desc }),
      });
      if (!r.ok) { const e = await r.json(); throw new Error(e.error); }
      return r.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["db-saved-queries", connId] });
      toast({ title: "Query saved" });
      onClose();
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  return (
    <Dialog open={open} onOpenChange={v => !v && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader><DialogTitle>Save Query</DialogTitle></DialogHeader>
        <div className="space-y-3 py-2">
          <div>
            <Label className="text-xs">Query Name</Label>
            <Input value={name} onChange={e => setName(e.target.value)} placeholder="Active WBS elements" className="mt-1" />
          </div>
          <div>
            <Label className="text-xs">Description (optional)</Label>
            <Input value={desc} onChange={e => setDesc(e.target.value)} placeholder="Returns all active WBS codes from P6" className="mt-1" />
          </div>
          <pre className="text-[11px] font-mono bg-background/50 rounded-lg p-3 border border-border max-h-28 overflow-auto text-muted-foreground">{sql}</pre>
        </div>
        <DialogFooter>
          <Button variant="outline" size="sm" onClick={onClose}>Cancel</Button>
          <Button size="sm" onClick={() => save.mutate()} disabled={!name || save.isPending}>
            {save.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" />}
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ─── Main Page ──────────────────────────────────────────────────────────── */
export default function DatabaseIntelligence() {
  const qc = useQueryClient();
  const { toast } = useToast();

  const [selectedConn, setSelectedConn] = useState<DbConnection | null>(null);
  const [sql, setSql] = useState("SELECT TOP 100 *\nFROM -- your_table_here\n");
  const [result, setResult] = useState<QueryResult | null>(null);
  const [queryError, setQueryError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [showNewConn, setShowNewConn] = useState(false);
  const [editConn, setEditConn] = useState<DbConnection | null>(null);
  const [showSaveQuery, setShowSaveQuery] = useState(false);
  const [activeTab, setActiveTab] = useState<"connections" | "editor">("connections");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const { data: connections = [], isLoading: connLoading } = useQuery<DbConnection[]>({
    queryKey: ["db-connections"],
    queryFn: async () => {
      const r = await fetch(`${API}/api/db-connections`, { headers: apiHeaders() });
      if (!r.ok) throw new Error("Failed to load connections");
      return r.json();
    },
  });

  const { data: savedQueries = [] } = useQuery<SavedQuery[]>({
    queryKey: ["db-saved-queries", selectedConn?.id],
    queryFn: async () => {
      if (!selectedConn) return [];
      const r = await fetch(`${API}/api/db-connections/${selectedConn.id}/saved-queries`, { headers: apiHeaders() });
      return r.ok ? r.json() : [];
    },
    enabled: !!selectedConn,
  });

  const deleteConn = useMutation({
    mutationFn: async (id: number) => {
      await fetch(`${API}/api/db-connections/${id}`, { method: "DELETE", headers: apiHeaders() });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["db-connections"] });
      setSelectedConn(null);
      toast({ title: "Connection removed" });
    },
  });

  const deleteSavedQuery = useMutation({
    mutationFn: async (qid: number) => {
      if (!selectedConn) return;
      await fetch(`${API}/api/db-connections/${selectedConn.id}/saved-queries/${qid}`, { method: "DELETE", headers: apiHeaders() });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["db-saved-queries", selectedConn?.id] }),
  });

  const runQuery = useCallback(async () => {
    if (!selectedConn || !sql.trim()) return;
    setRunning(true); setResult(null); setQueryError(null);
    try {
      const r = await fetch(`${API}/api/db-connections/${selectedConn.id}/query`, {
        method: "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ sql }),
      });
      const d = await r.json();
      if (!r.ok || d.error) setQueryError(d.error ?? "Query failed");
      else { setResult(d); setActiveTab("editor"); }
    } catch (e: any) { setQueryError(e.message); }
    finally { setRunning(false); }
  }, [selectedConn, sql]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); runQuery(); }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [runQuery]);

  function selectConnection(c: DbConnection) {
    setSelectedConn(c);
    setSql("SELECT TOP 100 *\nFROM -- your_table_here\n");
    setResult(null); setQueryError(null);
    setActiveTab("editor");
  }

  const typeInfo = selectedConn ? DB_TYPE_LABELS[selectedConn.dbType] : null;

  return (
    <>
    <div className="flex flex-col h-[calc(100vh-4rem)] overflow-hidden">

        {/* Header */}
        <div className="shrink-0 px-4 sm:px-6 py-4 border-b border-border bg-card/30">
          <div className="flex items-center justify-between max-w-7xl mx-auto">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-xl bg-primary/10 border border-primary/20">
                <Database className="w-5 h-5 text-primary" />
              </div>
              <div>
                <h1 className="text-base font-bold text-foreground">Database Intelligence</h1>
                <p className="text-xs text-muted-foreground">Secure remote SQL connector · read-only · server-side execution</p>
              </div>
            </div>
            <Button size="sm" onClick={() => setShowNewConn(true)} className="gap-1.5">
              <Plus className="w-3.5 h-3.5" /> New Connection
            </Button>
          </div>
        </div>

        {/* Mobile tab switcher */}
        <div className="sm:hidden shrink-0 flex border-b border-border bg-card/30">
          <button
            onClick={() => setActiveTab("connections")}
            className={`flex-1 py-2.5 text-xs font-semibold transition-colors ${activeTab === "connections" ? "text-primary border-b-2 border-primary" : "text-muted-foreground"}`}
          >
            Connections
          </button>
          <button
            onClick={() => setActiveTab("editor")}
            className={`flex-1 py-2.5 text-xs font-semibold transition-colors ${activeTab === "editor" ? "text-primary border-b-2 border-primary" : "text-muted-foreground"}`}
          >
            SQL Editor
          </button>
        </div>

        {/* Main 2-panel layout */}
        <div className="flex flex-1 overflow-hidden max-w-7xl w-full mx-auto">

          {/* Left panel — Connections + Schema */}
          <div className={`flex flex-col border-r border-border bg-card/20 overflow-y-auto ${activeTab === "connections" ? "flex" : "hidden"} sm:flex w-full sm:w-72 shrink-0`}>

            {/* Connection list */}
            <div className="p-3 space-y-1">
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground px-1 mb-2">Connections</p>
              {connLoading && <div className="text-xs text-muted-foreground px-1">Loading…</div>}
              {!connLoading && connections.length === 0 && (
                <div className="text-xs text-muted-foreground px-1 py-3 text-center space-y-2">
                  <Database className="w-6 h-6 mx-auto opacity-30" />
                  <p>No connections yet.<br />Add your first SQL Server,<br />PostgreSQL, or MySQL database.</p>
                </div>
              )}
              {connections.map(c => {
                const ti = DB_TYPE_LABELS[c.dbType];
                return (
                  <div
                    key={c.id}
                    onClick={() => selectConnection(c)}
                    className={`group flex items-center gap-2 px-3 py-2.5 rounded-lg cursor-pointer transition-colors ${selectedConn?.id === c.id ? "bg-primary/10 border border-primary/20" : "hover:bg-white/5 border border-transparent"}`}
                  >
                    <div className={`w-1.5 h-1.5 rounded-full shrink-0 ${selectedConn?.id === c.id ? "bg-primary" : "bg-muted-foreground/30"}`} />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">{c.name}</p>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded-full border ${ti?.color}`}>{ti?.label}</span>
                        <span className="text-[10px] text-muted-foreground truncate">{c.host}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 shrink-0">
                      <button onClick={e => { e.stopPropagation(); setEditConn(c); }}
                        className="p-1 rounded hover:bg-white/10 text-muted-foreground hover:text-foreground">
                        <Settings className="w-3 h-3" />
                      </button>
                      <button onClick={e => { e.stopPropagation(); if (confirm(`Remove "${c.name}"?`)) deleteConn.mutate(c.id); }}
                        className="p-1 rounded hover:bg-red-500/10 text-muted-foreground hover:text-red-400">
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Schema browser */}
            {selectedConn && (
              <>
                <div className="border-t border-border mx-3" />
                <div className="flex-1 overflow-y-auto p-1 pt-2">
                  <SchemaTree connId={selectedConn.id} onInsert={s => { setSql(s); setActiveTab("editor"); }} />
                </div>
              </>
            )}

            {/* Saved queries */}
            {selectedConn && savedQueries.length > 0 && (
              <>
                <div className="border-t border-border mx-3" />
                <div className="p-3 space-y-1">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Saved Queries</p>
                  {savedQueries.map(q => (
                    <div key={q.id} className="group flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-white/5 cursor-pointer"
                      onClick={() => { setSql(q.sql); setActiveTab("editor"); }}>
                      <Save className="w-3 h-3 shrink-0 text-muted-foreground/50" />
                      <span className="text-xs text-foreground truncate flex-1">{q.name}</span>
                      <button onClick={e => { e.stopPropagation(); deleteSavedQuery.mutate(q.id); }}
                        className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:text-red-400 text-muted-foreground">
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Right panel — SQL Editor + Results */}
          <div className={`flex flex-col flex-1 overflow-hidden ${activeTab === "editor" || window.innerWidth >= 640 ? "flex" : "hidden"} sm:flex`}>
            {!selectedConn ? (
              <div className="flex-1 flex items-center justify-center text-center p-8 space-y-3">
                <div>
                  <Database className="w-10 h-10 mx-auto text-muted-foreground/30 mb-3" />
                  <p className="text-muted-foreground text-sm">Select a connection on the left to begin querying</p>
                  <p className="text-muted-foreground/60 text-xs mt-1">or add a new connection above</p>
                </div>
              </div>
            ) : (
              <>
                {/* Editor toolbar */}
                <div className="shrink-0 flex items-center gap-2 px-3 py-2 border-b border-border bg-card/30 flex-wrap">
                  <div className={`flex items-center gap-1.5 text-xs px-2 py-0.5 rounded-full border font-mono shrink-0 ${typeInfo?.color}`}>
                    <span>{typeInfo?.label}</span>
                    <span className="opacity-60">·</span>
                    <span className="opacity-80">{selectedConn.databaseName}@{selectedConn.host}</span>
                  </div>
                  <div className="flex-1" />
                  <button
                    onClick={() => setShowSaveQuery(true)}
                    disabled={!sql.trim()}
                    className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-border text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors disabled:opacity-40"
                  >
                    <Save className="w-3.5 h-3.5" /> Save Query
                  </button>
                  <button
                    onClick={runQuery}
                    disabled={running || !sql.trim()}
                    className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-primary text-primary-foreground font-semibold hover:opacity-90 transition-opacity disabled:opacity-50"
                  >
                    {running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                    {running ? "Running…" : "Run"} <span className="opacity-60 hidden sm:inline">Ctrl+↵</span>
                  </button>
                </div>

                {/* SQL textarea */}
                <div className="shrink-0 border-b border-border" style={{ minHeight: "160px", maxHeight: "40%" }}>
                  <textarea
                    ref={textareaRef}
                    value={sql}
                    onChange={e => setSql(e.target.value)}
                    className="w-full h-full resize-none bg-background font-mono text-sm text-foreground p-4 focus:outline-none placeholder:text-muted-foreground/40"
                    style={{ minHeight: "160px" }}
                    placeholder="SELECT TOP 100 * FROM your_table"
                    spellCheck={false}
                  />
                </div>

                {/* Error */}
                {queryError && (
                  <div className="shrink-0 flex items-start gap-2 px-4 py-3 bg-red-500/10 border-b border-red-500/20 text-red-400 text-sm">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span className="font-mono text-xs">{queryError}</span>
                  </div>
                )}

                {/* Results */}
                {result ? (
                  <ResultsTable result={result} />
                ) : !queryError && (
                  <div className="flex-1 flex items-center justify-center text-muted-foreground/40 text-sm">
                    Results will appear here
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Dialogs */}
      {showNewConn && <ConnectionDialog open onClose={() => setShowNewConn(false)} />}
      {editConn && <ConnectionDialog open onClose={() => setEditConn(null)} existing={editConn} />}
      {showSaveQuery && selectedConn && (
        <SaveQueryDialog open onClose={() => setShowSaveQuery(false)} connId={selectedConn.id} sql={sql} />
      )}
    </>
  );
}
