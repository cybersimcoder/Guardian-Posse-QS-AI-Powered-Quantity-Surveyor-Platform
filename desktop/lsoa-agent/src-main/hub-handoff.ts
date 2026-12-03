import { normalizeHubApiUrl } from "./hub-connection";

/** Address-only handoff. It never accepts a credential, approval or command. */
export function parseHubHandoff(value: unknown): string {
  if (typeof value !== "string" || value.length > 2048) throw new Error("Invalid Hub handoff.");
  const url = new URL(value);
  if (url.protocol !== "jacob-agent:" || url.hostname !== "connect-hub"
    || url.port || url.username || url.password || url.hash
    || (url.pathname !== "" && url.pathname !== "/")
    || [...url.searchParams.keys()].some(key => key !== "hub")
    || url.searchParams.getAll("hub").length !== 1) {
    throw new Error("Invalid Hub handoff.");
  }
  const hub = normalizeHubApiUrl(url.searchParams.get("hub") ?? "");
  if (!hub) throw new Error("A Hub API address is required.");
  return hub;
}

/** Transient, last-request inbox; never written to configuration or evidence. */
export class HubSetupInbox {
  private pending: string | null = null;
  accept(value: unknown): boolean {
    try { this.pending = parseHubHandoff(value); return true; }
    catch { return false; }
  }
  take(): string | null {
    const value = this.pending;
    this.pending = null;
    return value;
  }
}
