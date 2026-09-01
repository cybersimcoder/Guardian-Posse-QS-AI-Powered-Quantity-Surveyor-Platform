// ── Smoke guard: /api/ssc routes ─────────────────────────────────────────────
//
// Routes:
//   POST /ssc/bundle-access-request   — public → 400 (missing fields)
//   GET  /ssc/bundle-access-check     — requireAuth → 401
//   GET  /ssc/bundle-access-requests  — requireAuth + requireAdmin → 401
//   POST /ssc/generate-bundle         — requireAuth → 401
//   POST /ssc/export-evidence-pack    — requireAuth → 401
//   POST /ssc/verify-update           — requireAuth → 401

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import sscRouter from "./ssc.js";
import { generateToken } from "../middleware/security.js";

let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json());
  app.use("/", sscRouter);
  const s = http.createServer(app);
  s.listen(0, "127.0.0.1", () => {
    server = s;
    baseUrl = `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
    resolve();
  });
  s.on("error", reject);
});

afterAll(async () => {
  await serverReady.catch(() => {});
  await new Promise<void>((resolve, reject) =>
    server?.close(e => (e ? reject(e) : resolve())),
  );
});

async function get(path: string): Promise<{ status: number }> {
  await serverReady;
  return { status: (await fetch(`${baseUrl}${path}`)).status };
}
async function post(path: string, body: object = {}): Promise<{ status: number }> {
  await serverReady;
  return {
    status: (await fetch(`${baseUrl}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })).status,
  };
}

async function postAsAdmin(path: string, body: object): Promise<Response> {
  await serverReady;
  return fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${generateToken("ssc-route-test@example.com", true)}`,
    },
    body: JSON.stringify(body),
  });
}

const validComposerInput = {
  profileId: "nuclear",
  organization: "Route Test Energy",
  domain: "route-test.example",
  computeTier: true,
};

describe("SSC routes — auth and validation gates", () => {
  it("POST /ssc/bundle-access-request with empty body → 400 (validation)", async () => {
    const status = (await post("/ssc/bundle-access-request", {})).status;
    expect(status).toBe(400);
  });

  it("GET /ssc/bundle-access-check → 401 without auth", async () => {
    expect((await get("/ssc/bundle-access-check")).status).toBe(401);
  });

  it("GET /ssc/bundle-access-requests → 401 without auth", async () => {
    expect((await get("/ssc/bundle-access-requests")).status).toBe(401);
  });

  it.each([
    "/ssc/generate-bundle",
    "/ssc/export-evidence-pack",
    "/ssc/verify-update",
  ])("POST %s → 401 without auth", async path => {
    expect((await post(path)).status).toBe(401);
  });

  it("generates a downloadable manifest archive for an approved admin", async () => {
    const response = await postAsAdmin("/ssc/generate-bundle", validComposerInput);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/gzip");
    expect(response.headers.get("content-disposition")).toContain("air-gap-manifest.tar.gz");
    expect(response.headers.get("x-ssc-manifest-hash")).toMatch(/^[a-f0-9]{64}$/);
    expect((await response.arrayBuffer()).byteLength).toBeGreaterThan(500);
  });

  it("exports a review-required evidence package", async () => {
    const response = await postAsAdmin("/ssc/export-evidence-pack", validComposerInput);
    expect(response.status).toBe(200);
    const body = await response.json() as {
      documentControl: { manifestHash: string };
      attestation: { status: string; autoPromotionToMet: boolean };
    };
    expect(body.documentControl.manifestHash).toMatch(/^[a-f0-9]{64}$/);
    expect(body.attestation).toMatchObject({
      status: "review-required",
      autoPromotionToMet: false,
    });
  });

  it("verifies the generated manifest and rejects a mismatched hash", async () => {
    const generated = await postAsAdmin("/ssc/generate-bundle", validComposerInput);
    const manifestHash = generated.headers.get("x-ssc-manifest-hash");
    expect(manifestHash).toMatch(/^[a-f0-9]{64}$/);

    const verified = await postAsAdmin("/ssc/verify-update", {
      ...validComposerInput,
      manifestHash,
    });
    expect(verified.status).toBe(200);
    expect(await verified.json()).toMatchObject({
      ok: true,
      verified: true,
      receipt: { code: "VSFUL-CR", scope: "manifest-integrity-and-configuration-match" },
    });

    const mismatch = await postAsAdmin("/ssc/verify-update", {
      ...validComposerInput,
      manifestHash: "0".repeat(64),
    });
    expect(mismatch.status).toBe(409);
    expect(await mismatch.json()).toMatchObject({ ok: false, verified: false });
  });
});
