import { EMPLOYEE_STATUSES, STATUS_LABEL, type EmployeeStatus } from "@/lib/staffedEmployeesApi";

export interface AssignmentForm { clientName: string; roleTitle: string; location: string; startDate: string; endDate: string; status: EmployeeStatus; notes: string }
export const emptyAssignment: AssignmentForm = { clientName: "", roleTitle: "", location: "", startDate: "", endDate: "", status: "needs_review", notes: "" };
const cls = "w-full rounded-md border border-border bg-background px-2.5 py-1.5 text-sm";

export function AssignmentFields({ value, onChange, prefix }: { value: AssignmentForm; onChange: (v: AssignmentForm) => void; prefix: string }) {
  const set = <K extends keyof AssignmentForm>(k: K, v: AssignmentForm[K]) => onChange({ ...value, [k]: v });
  const L = ({ t, children }: { t: string; children: React.ReactNode }) => <label className="block text-xs text-muted-foreground space-y-1"><span>{t}</span>{children}</label>;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <L t="Client *"><input data-testid={`${prefix}-client`} className={cls} value={value.clientName} onChange={(e) => set("clientName", e.target.value)} /></L>
      <L t="Role title *"><input data-testid={`${prefix}-role`} className={cls} value={value.roleTitle} onChange={(e) => set("roleTitle", e.target.value)} /></L>
      <L t="Location"><input data-testid={`${prefix}-location`} className={cls} value={value.location} onChange={(e) => set("location", e.target.value)} /></L>
      <L t="Status (you confirm this)">
        <select data-testid={`${prefix}-status`} className={cls} value={value.status} onChange={(e) => set("status", e.target.value as EmployeeStatus)}>
          {EMPLOYEE_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
      </L>
      <L t="Start date (blank = not recorded)"><input type="date" data-testid={`${prefix}-start`} className={cls} value={value.startDate} onChange={(e) => set("startDate", e.target.value)} /></L>
      <L t="End date (blank = not recorded)"><input type="date" data-testid={`${prefix}-end`} className={cls} value={value.endDate} onChange={(e) => set("endDate", e.target.value)} /></L>
      <div className="sm:col-span-2"><L t="Notes"><textarea data-testid={`${prefix}-notes`} rows={3} className={cls} value={value.notes} onChange={(e) => set("notes", e.target.value)} /></L></div>
    </div>
  );
}
