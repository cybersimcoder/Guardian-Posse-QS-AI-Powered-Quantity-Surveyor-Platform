/** Base URL for all ClaraNotes API calls. Uses Vite's BASE_URL prefix. */
export function getApiBase(): string {
  const base = import.meta.env.BASE_URL ?? "/claranotes/";
  // Remove trailing slash, then prepend to /api
  return `${base.replace(/\/$/, "")}/api`;
}
