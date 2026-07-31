// ─── Smoke guard: desktop install script Content-Disposition filenames ─────────
//
// After renaming the Linux script from gp-desktop-linux-install.sh → install.sh
// (and keeping install-mac-hub.sh and install-windows.ps1 for the other
// platforms) there was no automated assertion that the Content-Disposition
// header actually delivers the correct filename to the browser.
//
// This test spins up a minimal Express app that mounts just the desktop-agent
// router (with the pool mocked so no DB is required) and fires three HEAD/GET
// requests — one per platform — asserting the header value exactly.

import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";

// ── Stub @workspace/db BEFORE importing the router ───────────────────────────
// The router calls ensureDb() at module-load time; we resolve it immediately.
vi.mock("@workspace/db", () => ({
  pool: {
    query: vi.fn().mockResolvedValue({ rows: [] }),
  },
}));

// ── Import the router AFTER the mock is registered ───────────────────────────
// Dynamic import avoids the static-hoisting race.
import("express").then(() => {}); // warm up; the real imports follow below.

let server: http.Server;
let baseUrl: string;

beforeAll(async () => {
  const express = (await import("express")).default;
  // The router module calls ensureDb() at the top level; the mock above makes
  // that a no-op.  We import the router here, after the vi.mock is in place.
  const { default: desktopRouter } = await import(
    "./desktop-agent.js"
  );

  const app = express();
  // The router is mounted at /api in production; mirror that here so the
  // path /api/kojie/desktop/script resolves correctly.
  app.use("/api", desktopRouter);

  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) =>
    server.close((err) => (err ? reject(err) : resolve()))
  );
});

// ─────────────────────────────────────────────────────────────────────────────

describe("GET /api/kojie/desktop/script — Content-Disposition filenames", () => {
  it('linux platform returns filename="install.sh"', async () => {
    const res = await fetch(
      `${baseUrl}/api/kojie/desktop/script?platform=linux`
    );
    expect(res.status).toBe(200);
    const cd = res.headers.get("content-disposition") ?? "";
    expect(cd).toBe('attachment; filename="install.sh"');
  });

  it('windows platform returns filename="install-windows.ps1"', async () => {
    const res = await fetch(
      `${baseUrl}/api/kojie/desktop/script?platform=windows`
    );
    expect(res.status).toBe(200);
    const cd = res.headers.get("content-disposition") ?? "";
    expect(cd).toBe('attachment; filename="install-windows.ps1"');
  });

  it('macos platform returns filename="install-mac-hub.sh"', async () => {
    const res = await fetch(
      `${baseUrl}/api/kojie/desktop/script?platform=macos`
    );
    expect(res.status).toBe(200);
    const cd = res.headers.get("content-disposition") ?? "";
    expect(cd).toBe('attachment; filename="install-mac-hub.sh"');
  });

  it("unknown platform returns 400", async () => {
    const res = await fetch(
      `${baseUrl}/api/kojie/desktop/script?platform=freebsd`
    );
    expect(res.status).toBe(400);
  });
});
