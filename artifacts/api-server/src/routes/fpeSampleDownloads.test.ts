import express from "express";
import { createServer, type Server } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const storage = vi.hoisted(() => ({
  search: vi.fn(),
  bytes: Buffer.from("Owner-approved historical X-326 document"),
}));
vi.mock("../lib/objectStorage", () => ({
  ObjectStorageService: class { searchPublicObject = storage.search; },
}));
vi.mock("../data/fpeX326Downloads.json", async () => {
  const { createHash } = await import("node:crypto");
  return { default: [{
    id: "report", filename: "X326-report.html", contentType: "text/html",
    objectPath: "fpe-samples/x326/fixed/report.html", bytes: storage.bytes.length,
    sha256: createHash("sha256").update(storage.bytes).digest("hex"),
  }] };
});
import router from "./fpeSampleDownloads";

describe("published X-326 case downloads", () => {
  let server: Server;
  let base: string;
  beforeAll(async () => {
    const app = express();
    app.use("/api", router);
    server = createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Missing test listener");
    base = `http://127.0.0.1:${address.port}/api/fpe/samples/x326/downloads`;
  });
  afterAll(async () => { await new Promise<void>((resolve) => server.close(() => resolve())); });
  beforeEach(() => {
    storage.search.mockReset();
    storage.search.mockResolvedValue({ download: async () => [storage.bytes] });
  });
  it("serves an exact published attachment without login", async () => {
    const response = await fetch(`${base}/report`);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-disposition")).toContain('attachment; filename="X326-report.html"');
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await response.text()).toBe(storage.bytes.toString());
    expect(storage.search).toHaveBeenCalledWith("fpe-samples/x326/fixed/report.html");
  });
  it("does not expose arbitrary objects or the original backup", async () => {
    for (const id of ["original.bkcp", "normalized.json", "anything"]) {
      expect((await fetch(`${base}/${id}`)).status).toBe(404);
    }
    expect(storage.search).not.toHaveBeenCalled();
  });
  it("fails closed on altered retained bytes", async () => {
    storage.search.mockResolvedValue({ download: async () => [Buffer.from("altered")] });
    const response = await fetch(`${base}/report`);
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("altered");
  });
  it("fails explicitly when the object is absent", async () => {
    storage.search.mockResolvedValue(null);
    expect((await fetch(`${base}/report`)).status).toBe(503);
  });
  it("does not leak storage errors or internal paths", async () => {
    storage.search.mockRejectedValue(new Error("private-storage-path"));
    const response = await fetch(`${base}/report`);
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("private-storage-path");
  });
});
