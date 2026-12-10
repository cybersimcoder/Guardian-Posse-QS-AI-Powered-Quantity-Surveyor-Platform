/**
 * Volatile projection of the existing Hub health pipeline, not a collector.
 * Restart clears it. Never retain service details, host inventory or contents.
 */
type Snapshot = { hubId: string; checkedAt: string; status: "observed" | "failed" | "unknown" };
export function createHubObservationStore() {
  let latest: Snapshot | null = null;
  return {
    record(hubId: string, status: "ok" | "error" | "degraded", checkedAt: string) {
      latest = { hubId, checkedAt, status: status === "ok" ? "observed" : status === "error" ? "failed" : "unknown" };
    },
    read(hubId: string, now: number) {
      const age = latest ? now - Date.parse(latest.checkedAt) : NaN;
      if (!latest || latest.hubId !== hubId || !Number.isFinite(age) || age < 0 || age >= 60_000) return null;
      return {
        checkedAt: latest.checkedAt, status: latest.status,
        signals: {
          dns: "not-checked" as const, connection: "not-checked" as const, tls: "not-checked" as const,
          health: latest.status === "observed" ? "passed" as const : latest.status === "failed" ? "failed" as const : "unknown" as const,
        },
      };
    },
  };
}
export const hubObservationStore = createHubObservationStore();
