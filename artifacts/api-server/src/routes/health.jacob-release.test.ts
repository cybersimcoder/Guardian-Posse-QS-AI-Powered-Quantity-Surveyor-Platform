import { afterAll, beforeAll, describe, expect, it } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";
import router from "./health";

let server: http.Server;
let base: string;
beforeAll(async () => {
  const app = express(); app.use("/api", router);
  server = http.createServer(app);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>(resolve => server.close(() => resolve())));
describe("Jacob public source release observation", () => {
  it("does not infer an installed desktop from API reachability", async () => {
    const response = await fetch(`${base}/api/jacob-release`);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const data = await response.json();
    expect(data).toMatchObject({ qualification: "candidate", compatibilityStatus: "unknown", entryPath: "/jacob" });
    expect(data.components.filter((row: {kind:string}) => row.kind === "web-assets")).toHaveLength(11);
    expect(data).not.toHaveProperty("userId");
  });
  it("keeps reported exact pairs candidate and unknown releases unknown", async () => {
    expect(await (await fetch(`${base}/api/jacob-release?desktopRelease=hub-shell-1.1.0`)).json())
      .toMatchObject({ compatibilityStatus: "candidate", qualification: "candidate" });
    expect(await (await fetch(`${base}/api/jacob-release?desktopRelease=hub-shell-1.0.0`)).json())
      .toMatchObject({ compatibilityStatus: "unknown" });
    expect(await (await fetch(`${base}/api/jacob-release?desktopRelease=other`)).json())
      .toMatchObject({ compatibilityStatus: "unknown" });
    expect((await fetch(`${base}/api/jacob-release?desktopRelease=${"x".repeat(101)}`)).status).toBe(400);
  });
});
