import { describe, expect, it, vi } from "vitest";
import { nativeBridgeResults } from "./native-bridge-results.js";

function database(active: boolean, ids: number[]) {
  const query = vi.fn(async (sql: string) => {
    if (sql.startsWith("SELECT role")) return { rows: active ? [{ role: "viewer" }] : [] };
    if (sql.startsWith("SELECT id")) return { rows: ids.map(id => ({ id })) };
    return { rows: [] };
  });
  const release = vi.fn();
  return { db: { connect: async () => ({ query, release }) }, query, release };
}
describe("current local native result ownership", () => {
  it("uses only current DB-owned local project IDs, not a client/email/Clerk join", async () => {
    const f = database(true, [2, 7]);
    const read = vi.fn(() => ({ status: "unconfigured" }));
    await nativeBridgeResults(f.db, "verified-local-owner", read);
    expect(read).toHaveBeenCalledWith("verified-local-owner", [2, 7]);
    expect(f.query.mock.calls.find(([sql]) => sql.startsWith("SELECT id"))?.[0]).toContain("owner_user_id=$1");
    expect(f.query).toHaveBeenCalledWith("COMMIT");
    expect(f.release).toHaveBeenCalledOnce();
  });
  it("revoked local account never reads native files", async () => {
    const f = database(false, [2]);
    const read = vi.fn();
    await expect(nativeBridgeResults(f.db, "revoked", read)).rejects.toMatchObject({ code: "local_session_inactive" });
    expect(read).not.toHaveBeenCalled();
    expect(f.query).toHaveBeenCalledWith("ROLLBACK");
  });
  it("reader failures roll back rather than pretending the source is empty", async () => {
    const f = database(true, [2]);
    await expect(nativeBridgeResults(f.db, "owner", () => { throw Error("registry"); })).rejects.toThrow("registry");
    expect(f.query).toHaveBeenCalledWith("ROLLBACK");
    expect(f.query).not.toHaveBeenCalledWith("COMMIT");
  });
});
