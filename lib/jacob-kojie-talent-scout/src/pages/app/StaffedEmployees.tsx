import { useState } from "react";
import { Link } from "wouter";
import { UserPlus, UsersRound, Archive } from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { AddEmployeeDialog } from "@/components/employees/AddEmployeeDialog";
import { EmployeeDrawer } from "@/components/employees/EmployeeDrawer";
import { useEmployees } from "@/hooks/use-staffed-employees";
import { EMPLOYEE_STATUSES, STATUS_LABEL, filterEmployees, fmtDate, inView, isCurrentlyStaffed, type EmployeeStatus, type EmployeeView } from "@/lib/staffedEmployeesApi";

const VIEWS: { id: EmployeeView; label: string }[] = [
  { id: "active", label: "Currently staffed" }, { id: "needs_review", label: "Needs review" }, { id: "available", label: "Available" },
  { id: "past", label: "Past" }, { id: "archived", label: "Archived" },
];

function StaffedEmployees() {
  const { data, isLoading, error, refetch, isFetching } = useEmployees();
  const [view, setView] = useState<EmployeeView>("active");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<EmployeeStatus | "all">("all");
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);
  const all = data ?? [];
  const rows = filterEmployees(all, view, q, status);
  const staffed = new Set(all.filter(isCurrentlyStaffed).map(e => e.contactId)).size;

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-5" data-testid="page-staffed-employees">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-foreground">Staffed Employees</h1>
          <p className="text-sm text-muted-foreground max-w-xl">A private record of people already deployed to clients, with each person's resume history kept intact. Status is only what you confirm.</p>
        </div>
        <div className="flex gap-2">
          <Link href="/app/vault" className="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm hover:bg-accent" data-testid="link-resume-vault"><Archive className="w-4 h-4" />Resume Vault</Link>
          <Button onClick={() => setAdding(true)} data-testid="button-add-employee"><UserPlus className="w-4 h-4 mr-1.5" />Add employee</Button>
        </div>
      </div>
      <p className="text-sm" data-testid="text-staffed-count"><span className="text-2xl font-semibold">{staffed}</span> <span className="text-muted-foreground">people currently staffed (active assignments only)</span></p>
      <p className="text-xs text-muted-foreground">Each row is an assignment. A person working for more than one client is counted once above.</p>

      <div className="flex flex-wrap gap-1.5" role="tablist">
        {VIEWS.map((v) => (
          <button key={v.id} role="tab" aria-selected={view === v.id} data-testid={`tab-${v.id}`} onClick={() => setView(v.id)}
            className={`rounded-full border px-3 py-1 text-xs ${view === v.id ? "bg-primary text-primary-foreground border-primary" : "hover:bg-accent"}`}>
            {v.label} ({all.filter((e) => inView(e, v.id)).length})
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <input data-testid="input-search-employees" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, client, or role"
          className="flex-1 min-w-48 rounded-md border border-border bg-background px-3 py-1.5 text-sm" />
        <select data-testid="select-status-filter" value={status} onChange={(e) => setStatus(e.target.value as EmployeeStatus | "all")} className="rounded-md border border-border bg-background px-2 py-1.5 text-sm">
          <option value="all">All statuses</option>
          {EMPLOYEE_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
      </div>

      {isLoading && <div data-testid="employees-loading" className="space-y-2">{[0, 1, 2].map((i) => <div key={i} className="h-14 rounded-md bg-muted animate-pulse" />)}</div>}
      {error && (
        <div role="alert" data-testid="employees-error" className="rounded-md border border-destructive/40 p-3 text-sm text-destructive">
          {(error as Error).message} <Button size="sm" variant="outline" className="ml-2" onClick={() => refetch()} data-testid="button-retry-employees">Retry</Button>
        </div>
      )}
      {!isLoading && !error && all.length === 0 && (
        <div data-testid="employees-empty" className="rounded-lg border border-dashed p-10 text-center space-y-3">
          <UsersRound className="w-8 h-8 mx-auto text-muted-foreground" />
          <p className="font-medium">No staffed employees recorded yet</p>
          <p className="text-sm text-muted-foreground max-w-md mx-auto">Your roster lives outside Talent Scout, so nothing is pre-filled. Add each person manually, then attach their resumes.</p>
          <Button onClick={() => setAdding(true)} data-testid="button-add-first"><UserPlus className="w-4 h-4 mr-1.5" />Add the first employee</Button>
        </div>
      )}
      {!isLoading && !error && all.length > 0 && rows.length === 0 && <p data-testid="employees-no-match" className="text-sm text-muted-foreground">No records match this view and filter.</p>}
      {rows.length > 0 && (
        <ul className="divide-y rounded-lg border" data-testid="list-employees" aria-busy={isFetching}>
          {rows.map((e) => (
            <li key={e.id}>
              <button data-testid={`row-employee-${e.id}`} onClick={() => setOpenId(e.id)} className="w-full text-left px-4 py-3 hover:bg-accent/50 grid gap-1 sm:grid-cols-[1.2fr_1.5fr_auto] items-center">
                <span className="font-medium">{e.fullName}</span>
                <span className="text-sm text-muted-foreground">{e.roleTitle} at {e.clientName}{e.location ? `, ${e.location}` : ""}</span>
                <span className="text-xs text-muted-foreground">{e.archivedAt ? "Archived" : STATUS_LABEL[e.status]} · {fmtDate(e.startDate)} to {e.endDate ? fmtDate(e.endDate) : "end not recorded"}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <AddEmployeeDialog open={adding} onClose={() => setAdding(false)} onCreated={(e) => { setAdding(false); setOpenId(e.id); }} onOpenExisting={(id) => { setAdding(false); setOpenId(id); }} />
      <EmployeeDrawer id={openId} onClose={() => setOpenId(null)} />
    </div>
  );
}

export default function StaffedEmployeesPage() { return <AppLayout><StaffedEmployees /></AppLayout>; }
