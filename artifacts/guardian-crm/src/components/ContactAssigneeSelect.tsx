import { useListCrmContactAssignees, getListCrmContactAssigneesQueryKey } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";

export default function ContactAssigneeSelect({ id, value, onChange, disabled = false }: {
  id: string; value: string; onChange: (value: string) => void; disabled?: boolean;
}) {
  const { data: admins, isLoading, isError, refetch } = useListCrmContactAssignees({
    query: { queryKey: getListCrmContactAssigneesQueryKey(), staleTime: 60000 },
  });
  return <div className="space-y-1">
    <label htmlFor={id} className="text-sm">Assigned to</label>
    <select id={id} value={value} onChange={event => onChange(event.target.value)}
      disabled={disabled || isLoading || isError}
      className="w-full border border-border bg-background px-3 py-2 text-sm">
      <option value="">Unassigned</option>
      {value && !admins?.includes(value) && <option value={value}>{value} (saved assignment)</option>}
      {admins?.map(admin => <option key={admin} value={admin}>{admin}</option>)}
    </select>
    {isLoading && <p className="text-xs text-muted-foreground">Loading admins…</p>}
    {isError && <p role="alert" className="text-xs text-red-400">
      Unable to load admins. The saved assignment is unchanged.{" "}
      <Button type="button" variant="outline" size="sm" onClick={() => void refetch()}>Retry admin list</Button>
    </p>}
  </div>;
}
