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
