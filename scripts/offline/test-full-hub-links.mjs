import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { checkFullHubLinks, hubApps } from "./check-full-hub-links.mjs";

function response(status, path) {
  return new Response("sensitive-fixture-body-must-not-be-retained", {
    status, headers: { "content-type": path.endsWith("healthz") ? "application/json" : "text/html" },
  });
}

test("covers the full native launcher catalogue without claiming acceptance", async () => {
  const startup = fs.readFileSync(new URL("./start.sh", import.meta.url), "utf8");
  for (const [id, port, path] of hubApps.slice(1)) assert.ok(startup.includes(`${id}:${port}:${path}`));
  const report = await checkFullHubLinks({ request: async url => response(200, url) });
  assert.equal(report.links.length, hubApps.length + 1);
  assert.equal(report.transportStatus, "PASS");
  assert.equal(report.installationStatus, "NOT_READY");
  assert.equal(report.workflowAcceptance, "NOT_VERIFIED");
  assert.equal(report.piAcceptance, "NOT_VERIFIED");
  assert.ok(!JSON.stringify(report).includes("sensitive-fixture"));
});
test("unified transport checks keep every module on the selected Jacob origin", async () => {
  const report=await checkFullHubLinks({guardianPort:55173,unified:true,request:async url=>response(200,url)});
  assert.ok(report.links.slice(1).every(link=>link.port===55173));
  assert.equal(report.links[1].path,"/jacob");
  assert.ok(report.links.some(link=>link.path==="/kojie-talent-scout/"));
});

test("native application listeners cannot silently move away from Apps link ports", () => {
  const startup = fs.readFileSync(new URL("./start.sh", import.meta.url), "utf8");
  assert.match(startup, /@workspace\/guardian-qs run serve --host 127\.0\.0\.1 --strictPort/);
  assert.match(startup, /"\$\{_pkg\}" run serve --host 127\.0\.0\.1 --strictPort/);
  assert.ok(!startup.includes("GlobalNav cross-app links will use cloud URLs"));
});

test("reports auth denials, redirects, wrong media and connection failures independently", async () => {
  const request = async url => {
    const p = Number(new URL(url).port);
    if (p === 5174) return response(401, url);
    if (p === 5176) return response(403, url);
    if (p === 5177) return response(302, url);
    if (p === 5178) throw Error("fixture sensitive diagnostic");
    if (p === 5179) return new Response("{}", { headers: { "content-type": "application/json" } });
    return response(200, url);
  };
  const report = await checkFullHubLinks({ request, unified: false });
  assert.equal(report.transportStatus, "FAIL");
  assert.equal(report.links.find(x => x.port === 5174).state, "AUTH_REQUIRED");
  assert.equal(report.links.find(x => x.port === 5176).state, "AUTH_REQUIRED");
  assert.equal(report.links.find(x => x.port === 5177).state, "REDIRECT_NOT_VERIFIED");
  assert.equal(report.links.find(x => x.port === 5178).state, "UNREACHABLE");
  assert.equal(report.links.find(x => x.port === 5179).state, "HTTP_FAILED");
  assert.ok(!JSON.stringify(report).includes("sensitive"));
});

test("accepts explicit local port configuration and never follows redirects or sends credentials", async () => {
  const seen = [];
  await checkFullHubLinks({ apiPort: 18080, guardianPort: 55173, request: async (url, options) => {
    seen.push(url);
    assert.equal(new URL(url).hostname, "127.0.0.1");
    assert.equal(options.method, "GET");
    assert.equal(options.redirect, "manual");
    assert.equal(options.headers.authorization, undefined);
    return response(200, url);
  } });
  assert.ok(seen.includes("http://127.0.0.1:18080/api/healthz"));
  assert.ok(seen.includes("http://127.0.0.1:55173/jacob"));
  for (const value of [0, 65536, "8080/path", "secret", undefined]) {
    if (value !== undefined) await assert.rejects(checkFullHubLinks({ apiPort: value }));
  }
});
