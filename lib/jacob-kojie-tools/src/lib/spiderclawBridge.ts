/** API origin only; the backend owns /api, including on the native Hub. */
export function spiderclawBridgeUrl(base = "") {
  return `${base.replace(/\/$/, "")}/api/nucleus/c2/pentest`;
}

export function spiderclawConsoleUrl() {
  const port = import.meta.env.VITE_GP_GRID_PORT;
  const native = import.meta.env.VITE_GP_AUTH_MODE === "local" || !!import.meta.env.VITE_LOCAL_HUB_API_PORT;
  if (native && (!port || !/^\d{1,5}$/.test(port) || Number(port) > 65535 || Number(port) < 1)) return undefined;
  return `${native ? `http://${window.location.hostname}:${port}` : ""}/guardianposse-grid/spiderclaw#pentest-c2`;
}

export function bridgeReadError(status: number) {
  if (status === 401 || status === 403) return "Bridge authorization rejected. Use the existing commissioned pentest credential; a browser login does not grant assessment access.";
  if (status === 503) return "Bridge unavailable. Check the commissioned Hub's pentest configuration, handler registration and database. Do not re-enroll Pi 1.";
  return `Bridge read failed (HTTP ${status}). Retry or check the Hub service.`;
}
