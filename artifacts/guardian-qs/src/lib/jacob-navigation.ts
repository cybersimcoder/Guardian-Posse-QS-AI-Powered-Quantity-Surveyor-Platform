/**
 * Preserve navigation context only. Jacob revalidates the project against its
 * authorized list before fetching project details or enabling actions.
 */
export function jacobReturnPath(location: string, search = ""): string {
  const pathProject = location.match(/^\/projects\/(\d+)(?:\/|$)/)?.[1];
  const raw = pathProject ?? (location === "/connection-fabric" ? new URLSearchParams(search).get("project") : null);
  if (!raw || !/^\d+$/.test(raw)) return "/jacob";
  const id = Number(raw);
  return Number.isSafeInteger(id) && id > 0 ? `/jacob?project=${id}` : "/jacob";
}
