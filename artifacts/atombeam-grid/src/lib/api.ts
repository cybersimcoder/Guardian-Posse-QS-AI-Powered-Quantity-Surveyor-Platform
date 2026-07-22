// API base resolution mirrors the sibling artifacts: in production the
// api-server router answers under /api/; in development the workspace proxy
// forwards /api-server/api/ to the backend artifact.
export const API_BASE = import.meta.env.PROD
  ? "/api/"
  : import.meta.env.BASE_URL.replace("/guardianposse-grid/", "/api-server/api/");
