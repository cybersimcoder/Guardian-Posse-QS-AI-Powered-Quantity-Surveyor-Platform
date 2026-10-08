import { describe, expect, it, vi, beforeEach } from "vitest";
import { createHash } from "node:crypto";
const store = vi.hoisted(() => ({ rows: new Map<string, { document: any; recorded_at: string }>(), fail: false }));
vi.mock("@workspace/db", () => ({ pool: { query: vi.fn(async (q: any) => {
  if (store.fail) throw new Error("fixture DB outage");
  if (q.text.includes("CREATE TABLE")) return { rows: [] };
  const [owner, id, json] = q.values;
  const key = `${owner}:${id}`;
  if (q.text.includes("INSERT")) {
    if (store.rows.has(key)) return { rows: [] };
    const row = { document: JSON.parse(json), recorded_at: "2026-10-07T12:00:00.000Z" };
    store.rows.set(key, row); return { rows: [row] };
  }
  if (q.text.includes("AND id=$2")) return { rows: store.rows.has(key) ? [store.rows.get(key)] : [] };
  return { rows: [...store.rows].filter(([k]) => k.startsWith(`${owner}:`)).map(([, row]) => row) };
}) } }));
import { failureObservation, makeFailureDocument, retainFailure, listFailures } from "./nucleusFailureReports";
const observation = {
  attemptId: "12345678-1234-4234-8234-123456789abc", source: "native-host-telemetry" as const,
  codec: "field" as const, operation: "encode" as const, stage: "api" as const,
  errorCode: "API_RESPONSE_FAILED" as const, httpStatus: 503, durationMs: 123,
  inputBytes: null, payloadBytes: null, inputSha256: null, payloadSha256: null,
};
beforeEach(() => { store.rows.clear(); store.fail = false; });
describe("Nucleus failure report custody", () => {
  it("keeps unavailable native metrics unmeasured and PCM unverified", () => {
    const doc = makeFailureDocument(observation, "API_OBSERVATION");
    expect(doc).toMatchObject({ effectiveInputBytesPerSecond: null, netPayloadSavingsPercent: null, pcmAcceptance: "UNVERIFIED" });
  });
  it("rejects raw content, credentials and client-supplied ownership", () => {
    for (const field of ["data", "token", "ownerKey", "pcmAcceptance"])
      expect(failureObservation.safeParse({ ...observation, [field]: "fixture-sensitive" }).success).toBe(false);
  });
  it("retains once per owner and attempt, rejects conflicting retries, and isolates owners", async () => {
    const doc = makeFailureDocument(observation, "API_OBSERVATION");
    await retainFailure("owner-a", doc);
    await retainFailure("owner-a", doc);
    expect(await listFailures("owner-a")).toHaveLength(1);
    expect(await listFailures("owner-b")).toHaveLength(0);
    await expect(retainFailure("owner-a", makeFailureDocument({ ...observation, httpStatus: 500 }, "API_OBSERVATION")))
      .rejects.toThrow("failure_report_conflict");
  });
  it("never labels a storage outage as retained", async () => {
    store.fail = true;
    await expect(retainFailure("owner-a", makeFailureDocument(observation, "API_OBSERVATION"))).rejects.toThrow();
  });
  it("uses a portable sorted-key checksum that survives JSONB reordering", () => {
    const doc = makeFailureDocument(observation, "API_OBSERVATION");
    const { checksumSha256, ...core } = doc;
    function sorted(value: any): string {
      return value !== null && typeof value === "object"
        ? `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${sorted(value[k])}`).join(",")}}` : JSON.stringify(value);
    }
    expect(createHash("sha256").update(sorted(core)).digest("hex")).toBe(checksumSha256);
  });
});
