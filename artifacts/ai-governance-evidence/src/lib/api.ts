/**
 * API base URL helper for the AI Governance Evidence artifact.
 *
 * In production (path-based routing):
 *   BASE_URL = "/ai-governance-evidence/"
 *   → replace with "/api-server" → "/api-server"
 *
 * In dev (Vite proxy forwards /api-server/api/* and /api/* to :8080):
 *   BASE_URL = "/"
 *   → returns "" — calls go to /api/* and the Vite proxy handles them
 */
export function getApiBase(): string {
  return (import.meta.env.BASE_URL?.replace(/\/$/, '') ?? '').replace(
    '/ai-governance-evidence',
    '/api-server',
  );
}
