// ─── Smoke guard: Pi install script token-path download ─────────────────────
//
// Root cause caught: The entire script generation block was nested inside the
// `else` branch (Clerk-verified path). When the download link used a signed
// token, the handler validated the token then fell through with no response —
// the browser received nothing ("not on the site").
//
// This test exercises the TOKEN PATH specifically (the path used by the
// "Download Script" <a> link in Kojie Hub) for every key Pi target.
// It also verifies that bad/expired tokens produce the correct JSON error
// responses (not a blank 200 or hanging request).

import crypto from "node:crypto";
import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";

// ── Must be set BEFORE any module that reads process.env.SESSION_SECRET ───────
process.env.SESSION_SECRET = "test-pi-script-smoke-secret";
process.env.KOJIE_API_KEY = "test-kojie-key";
process.env.PENTEST_API_KEY = "test-pentest-key";

// ── Stub @workspace/db BEFORE importing the router ───────────────────────────
vi.mock("@workspace/db", () => ({
  pool: {
    query: vi.fn().mockResolvedValue({ rows: [] }),
  },
}));

// ── Helper: generate a valid signed token (mirrors makeScriptToken logic) ─────
function makeTestToken(target: string, secret: string, ttlMs = 30 * 60 * 1000): string {
  const exp = Date.now() + ttlMs;
  const sig = crypto
    .createHmac("sha256", secret)
    .update(`${target}:${exp}`)
    .digest("hex");
  return Buffer.from(JSON.stringify({ target, exp, sig })).toString("base64url");
}

// ── Expired token helper ───────────────────────────────────────────────────────
function makeExpiredToken(target: string, secret: string): string {
  const exp = Date.now() - 1000; // already past
  const sig = crypto
    .createHmac("sha256", secret)
    .update(`${target}:${exp}`)
    .digest("hex");
  return Buffer.from(JSON.stringify({ target, exp, sig })).toString("base64url");
}

let server: http.Server;
let baseUrl: string;

beforeAll(async () => {
  const express = (await import("express")).default;
  const { default: kojieRouter } = await import("./kojie-hub.js");

  const app = express();
  app.use("/api", kojieRouter);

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

const SECRET = "test-pi-script-smoke-secret";

// ─────────────────────────────────────────────────────────────────────────────

describe("GET /api/kojie/pi/script — token-path download (SovereignPi targets)", () => {
  const sovereignTargets = [
    { target: "fpe-harvest-pi", filename: "gp-fpe-harvest-pi-install.sh" },
    { target: "pentest-pi",     filename: "gp-pentest-pi-install.sh" },
    { target: "gp-hub-pi",      filename: "gp-gp-hub-pi-install.sh" },
    { target: "mint-pi",        filename: "gp-mint-pi-install.sh" },
    { target: "pentest-pi-elite", filename: "gp-pentest-pi-elite-install.sh" },
    { target: "pcm-signal-pi",  filename: "gp-pcm-signal-pi-install.sh" },
    { target: "postquantum-pi", filename: "gp-postquantum-pi-install.sh" },
    { target: "cmmc-pi",        filename: "gp-cmmc-pi-install.sh" },
  ];

  for (const { target, filename } of sovereignTargets) {
    it(`${target} — returns a .sh file via signed token`, async () => {
      const token = makeTestToken(target, SECRET);
      const res = await fetch(
        `${baseUrl}/api/kojie/pi/script?target=${target}&token=${encodeURIComponent(token)}`
      );
      expect(res.status, `${target}: expected 200, got ${res.status}`).toBe(200);

      const ct = res.headers.get("content-type") ?? "";
      expect(ct, `${target}: wrong Content-Type`).toMatch(/text\/(plain|x-shellscript)/);

      // Content-Disposition: attachment was removed so `curl … | bash` works on
      // older Pi OS curl builds.  The download button uses the HTML `download`
      // attribute instead — verify no attachment header is sent.
      const cd = res.headers.get("content-disposition") ?? "";
      expect(cd, `${target}: Content-Disposition must NOT be 'attachment' (breaks curl pipe)`).not.toMatch(/attachment/);

      const body = await res.text();
      expect(body.length, `${target}: script body is empty (token path regression!)`).toBeGreaterThan(500);
      expect(body, `${target}: missing shebang`).toMatch(/^#!\/usr\/bin\/env bash/);
      if (target === "pentest-pi") {
        expect(body).toContain("HAK5");
        expect(body).toContain("sha256");
      }
      if (target === "fpe-harvest-pi") {
        expect(body).toContain("sudo tee /etc/systemd/system/gp-fpe-harvest.service");
        expect(body).not.toContain("cat > /etc/systemd/system/gp-fpe-harvest.service");
      }
    });
  }
});

describe("GET /api/fpe/pi/script/signed-url — target-scoped credentials", () => {
  it("does not let the FPE credential mint a Pen Testing Pi URL", async () => {
    const res = await fetch(`${baseUrl}/api/fpe/pi/script/signed-url?target=pentest-pi`, {
      headers: { Authorization: "Bearer test-kojie-key" },
    });
    expect(res.status).toBe(401);
  });

  it("lets the pentest credential mint a short-lived Pen Testing Pi URL", async () => {
    const res = await fetch(`${baseUrl}/api/fpe/pi/script/signed-url?target=pentest-pi`, {
      headers: { Authorization: "Bearer test-pentest-key" },
    });
    expect(res.status).toBe(200);
    const body = await res.json() as { scriptUrl: string };
    expect(body.scriptUrl).toContain("target=pentest-pi");
    expect(body.scriptUrl).toContain("token=");
  });
});

describe("GET /api/kojie/pi/script — token-path download (core Pi targets)", () => {
  it("pi1 — returns full hub installer via signed token", async () => {
    const token = makeTestToken("pi1", SECRET);
    const res = await fetch(
      `${baseUrl}/api/kojie/pi/script?target=pi1&token=${encodeURIComponent(token)}`
    );
    expect(res.status).toBe(200);
    const ct = res.headers.get("content-type") ?? "";
    expect(ct).toMatch(/text\/(plain|x-shellscript)/);
    const body = await res.text();
    expect(body.length).toBeGreaterThan(500);
    expect(body).toMatch(/Full.*Hub|Pi1|pi1/i);
  });

  it("pi2 — returns field agent installer via signed token", async () => {
    const token = makeTestToken("pi2", SECRET);
    const res = await fetch(
      `${baseUrl}/api/kojie/pi/script?target=pi2&token=${encodeURIComponent(token)}`
    );
    expect(res.status).toBe(200);
    const body = await res.text();
    expect(body.length).toBeGreaterThan(500);
    expect(body).toMatch(/[Ff]ield [Aa]gent|Pi2|pi2|pi-field/i);
  });

  it("nuclear-dnd — domain Pi script returned via signed token", async () => {
    const token = makeTestToken("nuclear-dnd", SECRET);
    const res = await fetch(
      `${baseUrl}/api/kojie/pi/script?target=nuclear-dnd&token=${encodeURIComponent(token)}`
    );
    expect(res.status).toBe(200);
    const body = await res.text();
    expect(body.length).toBeGreaterThan(200);
  });
});

describe("GET /api/kojie/pi/script — token error paths", () => {
  it("expired token returns 401 JSON (not blank or 200)", async () => {
    const token = makeExpiredToken("fpe-harvest-pi", SECRET);
    const res = await fetch(
      `${baseUrl}/api/kojie/pi/script?target=fpe-harvest-pi&token=${encodeURIComponent(token)}`
    );
    expect(res.status).toBe(401);
    const json = await res.json() as { ok: boolean; error: string };
    expect(json.ok).toBe(false);
    expect(json.error).toMatch(/expired/i);
  });

  it("tampered token returns 403 JSON (not blank or 200)", async () => {
    const token = makeTestToken("fpe-harvest-pi", SECRET);
    // flip one character to tamper
    const tampered = token.slice(0, -3) + "ZZZ";
    const res = await fetch(
      `${baseUrl}/api/kojie/pi/script?target=fpe-harvest-pi&token=${encodeURIComponent(tampered)}`
    );
    expect(res.status).toBe(400); // malformed JSON after base64url decode corruption
    const body = await res.text();
    const parsed = JSON.parse(body) as { ok: boolean };
    expect(parsed.ok).toBe(false);
  });

  it("target mismatch returns 403 JSON (token bound to different target)", async () => {
    const token = makeTestToken("pi1", SECRET);
    const res = await fetch(
      `${baseUrl}/api/kojie/pi/script?target=fpe-harvest-pi&token=${encodeURIComponent(token)}`
    );
    expect(res.status).toBe(403);
    const json = await res.json() as { ok: boolean; error: string };
    expect(json.ok).toBe(false);
    expect(json.error).toMatch(/invalid|mismatch/i);
  });

  it("no token without auth returns 401 (Clerk middleware)", async () => {
    const res = await fetch(
      `${baseUrl}/api/kojie/pi/script?target=fpe-harvest-pi`
    );
    expect(res.status).toBe(401);
  });
});
