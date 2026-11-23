// Start-a-project deep link.
// Sign-in (safePostAuthPath) only preserves the pathname of `next`, so the
// query flag alone would be dropped across Clerk sign-in. We also record a
// short-lived, same-origin sessionStorage intent that the dashboard consumes
// exactly once. It only opens the existing create dialog; it creates nothing.

export const START_PROJECT_PARAM = "start";
export const START_PROJECT_VALUE = "project";
export const START_PROJECT_HREF = `/dashboard?${START_PROJECT_PARAM}=${START_PROJECT_VALUE}`;
const KEY = "gp:start-project-intent";
const MAX_AGE_MS = 30 * 60 * 1000;

export function rememberStartProjectIntent(): void {
  try {
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    /* storage unavailable: the query flag still works when already signed in */
  }
}

/** Capture on the destination origin before authentication can drop the query. */
export function captureIncomingProjectIntent(pathname: string, search: string): void {
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  if (pathname === `${base}/dashboard` &&
      new URLSearchParams(search).get(START_PROJECT_PARAM) === START_PROJECT_VALUE) {
    rememberStartProjectIntent();
  }
}

/** Returns true once if the user asked to start a project, then clears the intent. */
export function consumeStartProjectIntent(search: string = typeof window !== "undefined" ? window.location.search : ""): boolean {
  let fromQuery = false;
  try {
    fromQuery = new URLSearchParams(search).get(START_PROJECT_PARAM) === START_PROJECT_VALUE;
  } catch {
    fromQuery = false;
  }
  let fromStorage = false;
  try {
    const raw = sessionStorage.getItem(KEY);
    if (raw) {
      const at = Number(raw);
      const age = Date.now() - at;
      fromStorage = Number.isFinite(at) && age >= 0 && age < MAX_AGE_MS;
      sessionStorage.removeItem(KEY);
    }
  } catch {
    fromStorage = false;
  }
  return fromQuery || fromStorage;
}
