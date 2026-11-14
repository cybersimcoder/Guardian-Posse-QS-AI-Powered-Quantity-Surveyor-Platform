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
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";

// ── Stub @workspace/db BEFORE importing the router ───────────────────────────
// The router calls ensureDb() at module-load time; we resolve it immediately.
vi.mock("@workspace/db", () => ({
  pool: {
    query: vi.fn().mockResolvedValue({ rows: [] }),
  },
}));

vi.mock("@clerk/express", () => ({
  getAuth: () => ({ userId: "user-installer-test" }),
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

  it("delivers a syntactically valid agent with a single-use ticket and no platform bootstrap key", async () => {
    const linuxResponse = await fetch(
      `${baseUrl}/api/kojie/desktop/script?platform=linux`
    );
    const linuxScript = await linuxResponse.text();
    const agentSource = linuxScript.match(/AGENT_EOF"\n([\s\S]+)\nAGENT_EOF/)?.[1];
    expect(agentSource).toContain("/api/desktop/agent/enroll");
    expect(agentSource).toContain("node-credential");
    expect(agentSource).toContain("lastChainSeq");
    expect(agentSource).toContain("prevCrtaHash");
    expect(agentSource).toContain("result.ok === true");
    expect(agentSource).toContain("MAX_DRAIN_BYTES");
    expect(agentSource).toContain("no automatic re-enrollment");
    expect(linuxScript).not.toContain("KOJIE_API_KEY");
    expect(linuxScript).toContain("DCSA_ENROLLMENT_TOKEN=");
    expect(linuxResponse.headers.get("cache-control")).toContain("no-store");

    const directory = mkdtempSync(path.join(tmpdir(), "desktop-agent-check-"));
    const agentPath = path.join(directory, "agent.js");
    try {
      writeFileSync(agentPath, agentSource ?? "");
      execFileSync(process.execPath, ["--check", agentPath], { stdio: "pipe" });
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }

    const macosResponse = await fetch(
      `${baseUrl}/api/kojie/desktop/script?platform=macos`
    );
    const macosScript = await macosResponse.text();
    expect(macosScript).not.toContain("KOJIE_API_KEY");

    const windowsResponse = await fetch(
      `${baseUrl}/api/kojie/desktop/script?platform=windows`
    );
    const windowsScript = await windowsResponse.text();
    expect(windowsScript).not.toContain("KOJIE_API_KEY");
    expect(windowsScript).not.toContain("$envBlock =");
  });
});
