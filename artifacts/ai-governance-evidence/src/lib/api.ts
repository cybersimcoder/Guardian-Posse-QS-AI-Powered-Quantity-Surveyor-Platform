/**
 * API base URL helper for the AI Governance Evidence artifact.
 *
 * The API Server artifact has previewPath = "/api" (artifact.toml).
 *
 * In production / Replit path-based routing:
 *   BASE_URL = "/ai-governance-evidence/"
 *   → replace with "" → calls go to /api/...
 *
 * In dev (Vite proxy forwards /api/* to :8080):
 *   BASE_URL = "/ai-governance-evidence/"
 *   → same result: "" — calls go to /api/* and the Replit proxy / Vite proxy handles them
 */
export function getApiBase(): string {
  return (import.meta.env.BASE_URL?.replace(/\/$/, '') ?? '').replace(
    '/ai-governance-evidence',
    '',
  );
}

export function getStoredToken(): string | null {
  try { return localStorage.getItem('gp_token'); } catch { return null; }
}

export function apiHeaders(extra?: Record<string, string>): Record<string, string> {
  const base: Record<string, string> = { 'Content-Type': 'application/json' };
  const token = getStoredToken();
  if (token) base['Authorization'] = `Bearer ${token}`;
  return { ...base, ...(extra ?? {}) };
}
