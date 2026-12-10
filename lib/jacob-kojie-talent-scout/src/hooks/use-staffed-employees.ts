import { useQuery } from "@tanstack/react-query";
import { useSession } from "@/lib/auth";
import { currentEmployeeScope, employeeKeys, getEmployee, listEmployees } from "@/lib/staffedEmployeesApi";

/** Scope is recomputed every render so an owner/email change never reuses stale cache entries. */
export function useEmployeeScope() {
  useSession();
  return currentEmployeeScope();
}
export function useEmployees() {
  const scope = useEmployeeScope();
  const q = useQuery({
    queryKey: employeeKeys.list(scope), staleTime: 30_000, refetchOnWindowFocus: true, refetchOnMount: true, retry: false,
    queryFn: ({ signal }) => listEmployees(scope, signal),
  });
  return { scope, ...q };
}
export function useEmployeeDetail(id: number | null) {
  const scope = useEmployeeScope();
  const q = useQuery({
    queryKey: employeeKeys.detail(scope, id ?? 0), enabled: id !== null, staleTime: 30_000, refetchOnWindowFocus: true, retry: false,
    queryFn: ({ signal }) => getEmployee(scope, id as number, signal),
  });
  return { scope, ...q };
}
