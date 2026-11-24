import { PROJECT_NUCLEAR_TOOLS } from "./project-nuclear-tools";

/** Presentation scope only: never changes route ownership or authorization. */
export function isPcmNuclearRoute(path: string): boolean {
  const pathname = path.split(/[?#]/, 1)[0] ?? "";
  if (/^\/(?:calc|nuclear-project-tools)(?:\/|$)/.test(pathname)) return true;
  if (pathname === "/occupational-dose") return true;
  const projectSuffix = pathname.match(/^\/projects\/[^/]+(\/.*)$/)?.[1];
  return projectSuffix !== undefined && PROJECT_NUCLEAR_TOOLS.some(({ suffix }) =>
    projectSuffix === suffix || projectSuffix.startsWith(`${suffix}/`),
  );
}
