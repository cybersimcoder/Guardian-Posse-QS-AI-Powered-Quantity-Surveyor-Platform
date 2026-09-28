import { createHash } from "node:crypto";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import express from "express";

vi.mock("@clerk/express", () => ({ getAuth: vi.fn(() => ({ userId: null })) }));
vi.mock("../middleware/security.js", () => ({
  verifyPlatformToken: (token: string) => token === "authorized-platform-token"
    ? { userId: "fixture-user", email: "fixture@example.invalid", name: "Fixture", role: "admin" }
    : null,
  verifyToken: () => null,
}));

const { default: handoutRouter } = await import("./defense-case-handout.js");
const app = express();
app.use(handoutRouter);
let server: http.Server;
let baseUrl: string;

beforeAll(async () => {
  server = http.createServer(app);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => server?.close(error => error ? reject(error) : resolve()));
});

describe("authenticated Defense Case handout", () => {
  it("denies anonymous requests", async () => {
    const response = await fetch(`${baseUrl}/pi-fleet/defense-case/handout`);
    expect(response.status).toBe(401);
  });

  it("serves the exact attached PDF bytes only after authentication", async () => {
    const response = await fetch(`${baseUrl}/pi-fleet/defense-case/handout`, {
      headers: { Authorization: "Bearer authorized-platform-token" },
    });
    const bytes = Buffer.from(await response.arrayBuffer());
    expect(response.status).toBe(200);
    expect(createHash("sha256").update(bytes).digest("hex"))
      .toBe("e0224e23841b445ee35393850ce9d438b83c2b50940ed8e430269b274efca51b");
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("content-disposition")).toContain("inline;");
  });

  it("supports authenticated download disposition without accepting a caller path", async () => {
    const response = await fetch(`${baseUrl}/pi-fleet/defense-case/handout?download=1`, {
      headers: { Authorization: "Bearer authorized-platform-token" },
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("content-disposition")).toContain("attachment;");
    expect((await fetch(`${baseUrl}/pi-fleet/defense-case/handout/../../etc/passwd`)).status).toBe(404);
  });
});