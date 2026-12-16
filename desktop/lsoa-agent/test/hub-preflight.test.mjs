import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { runHubPreflight } from "../dist/hub-preflight.js";

const canonicalCatalogue = JSON.parse(
  fs.readFileSync(
    path.resolve(import.meta.dirname, "../../../config/gpjacob-release-catalogue.json"),
    "utf8",
  ),
);

function jsonResponse(status, body) {
  return { response: { ok: status >= 200 && status < 300, status }, data: body };
}

test("rejects missing or invalid remote HTTP Hub URLs before making network calls", async () => {
  let called = false;
  const req = async () => { called = true; return jsonResponse(200, {}); };

  await assert.rejects(
    () => runHubPreflight({
      hubUrl: "",
      currentVersion: "0.1.0",
      platform: "darwin",
      arch: "arm64",
      localModelOk: true,
      localModelSummary: "Ollama local ready",
    }, req),
    /Enter the Hub API URL/,
  );

  await assert.rejects(
    () => runHubPreflight({
      hubUrl: "http://guardianposse.ai/api",
      currentVersion: "0.1.0",
      platform: "darwin",
      arch: "arm64",
      localModelOk: true,
      localModelSummary: "Ollama local ready",
    }, req),
    /remote Hub requires HTTPS/,
  );

  assert.equal(called, false);
});

test("reports VPN reachability and candidate release guidance cleanly against canonical catalogue", async () => {
  const urls = [];
  const req = async (url) => {
    urls.push(url);
    if (url.endsWith("/healthz")) return jsonResponse(200, { ok: true });
    return jsonResponse(200, canonicalCatalogue);
  };

  const report = await runHubPreflight({
    hubUrl: "https://guardianposse.ai/api",
    currentVersion: "0.1.0",
    platform: "darwin",
    arch: "arm64",
    localModelOk: true,
    localModelSummary: "Ollama local ready (llama3.2)",
    now: () => "2026-12-07T15:00:00.000Z",
  }, req);

  assert.deepEqual(urls, [
    "https://guardianposse.ai/api/healthz",
    "https://guardianposse.ai/api/kojie/release-catalogue",
  ]);
  assert.equal(report.updateStatus, "candidate_guidance");
  assert.equal(report.publisherVerified, false);
  assert.equal(report.catalogueReleaseId, canonicalCatalogue.releaseId);
  assert.equal(report.checks.every((c) => c.status === "pass"), true);
  assert.match(report.sanitizedSummaryText, /GPJacob Desktop — Sanitized VPN & Hub Preflight Report/);
  assert.match(report.sanitizedSummaryText, /No update was downloaded or executed/);
  assert.doesNotMatch(report.sanitizedSummaryText, /Bearer|Authorization|token=/i);
});

test("flags published signed updates without auto-downloading and handles unreachable VPN cleanly", async () => {
  const published = await runHubPreflight({
    hubUrl: "https://guardianposse.ai/api",
    currentVersion: "0.1.0",
    platform: "win32",
    arch: "x64",
    localModelOk: false,
    localModelSummary: "Ollama is not reachable on this machine.",
  }, async (url) => {
    if (url.endsWith("/healthz")) return jsonResponse(200, { ok: true });
    return jsonResponse(200, {
      schema: "gp.gpjacob.release-catalogue.v1",
      product: "GPJacob",
      releaseId: "jacob-suite-1.2.0",
      roles: {
        "jacob-desktop": {
          platforms: [
            {
              id: "windows",
              os: "win32",
              label: "Windows",
              version: "1.2.0",
              downloadUrl: "https://guardianposse.ai/downloads/jacob-1.2.0.exe",
              publisherVerification: { verified: true },
            },
          ],
        },
      },
    });
  });

  assert.equal(published.updateStatus, "update_available");
  assert.equal(published.publisherVerified, true);
  assert.equal(published.checks.find((c) => c.id === "local-runtime")?.status, "warn");
  assert.equal(published.checks.find((c) => c.id === "release-catalogue")?.status, "warn");

  const offline = await runHubPreflight({
    hubUrl: "https://guardianposse.ai/api",
    currentVersion: "0.1.0",
    platform: "darwin",
    arch: "arm64",
    localModelOk: true,
    localModelSummary: "Ollama local ready",
  }, async () => {
    throw new Error("ENOTFOUND guardianposse.ai");
  });

  assert.equal(offline.updateStatus, "unavailable");
  assert.equal(offline.checks.find((c) => c.id === "hub-health")?.status, "fail");
  assert.match(offline.checks.find((c) => c.id === "hub-health")?.guidance ?? "", /VPN/);
  assert.equal(offline.checks.find((c) => c.id === "release-catalogue")?.status, "warn");
});

test("flags unrecognized catalogue schema or wrapped payloads explicitly", async () => {
  const unexpected = await runHubPreflight({
    hubUrl: "https://guardianposse.ai/api",
    currentVersion: "0.1.0",
    platform: "darwin",
    arch: "arm64",
    localModelOk: true,
    localModelSummary: "Ollama local ready",
  }, async (url) => {
    if (url.endsWith("/healthz")) return jsonResponse(200, { ok: true });
    return jsonResponse(200, { catalogue: canonicalCatalogue });
  });

  assert.equal(unexpected.updateStatus, "unavailable");
  const check = unexpected.checks.find((c) => c.id === "release-catalogue");
  assert.equal(check?.status, "warn");
  assert.match(check?.summary ?? "", /Unrecognized release catalogue payload/);
});
