// Synthetic proxy fixture only. Never reads real tokens, cookies or accounts.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import vm from "node:vm";
import test from "node:test";

const { source, origin } = JSON.parse(execFileSync("python3", ["-c", `
import importlib.util,json
spec=importlib.util.spec_from_file_location("gateway","scripts/cloud/cloudshell-gateway-template.py")
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
print(json.dumps({"source":m.BROWSER_TRANSPORT.replace("__GP_APPROVED_BROWSER_ORIGIN__",m.APPROVED_BROWSER_ORIGIN),"origin":m.APPROVED_BROWSER_ORIGIN}))
`], { encoding: "utf8" }));
const header = "X-GP-Application-Authorization";

function fixture(originOverride = origin) {
  const requests = [];
  const window = { fetch: async (input, init) => {
    const req = new Request(input, init);
    requests.push(req);
    // Model a preview proxy which consumes Authorization for its own identity.
    return new Response("", { status: req.headers.has("Authorization") ? 302 : 200 });
  } };
  vm.runInNewContext(source, {
    location: { origin: originOverride }, window, Request, Headers, URL, Promise, TypeError,
  });
  return { requests, fetch: window.fetch };
}

test("application bearer avoids the modeled proxy conflict without losing API authority", async () => {
  const f = fixture();
  const response = await f.fetch(origin + "/api/platform/me", {
    headers: { Authorization: "Bearer synthetic-token" },
    credentials: "omit", redirect: "error",
  });
  assert.equal(response.status, 200);
  const [req] = f.requests;
  assert.equal(req.headers.has("Authorization"), false);
  assert.equal(req.headers.get(header), "Bearer synthetic-token");
  assert.equal(req.credentials, "same-origin");
  assert.equal(req.redirect, "error");
  assert.equal(new URL(req.url).search, "");
});

test("login body, bearer POST body and API prefix are preserved", async () => {
  const f = fixture();
  for (const path of ["/api/platform/login", "/api-server/api/projects"]) {
    const authenticated = path.includes("projects");
    await f.fetch(origin + path, {
      method: "POST", body: '{"synthetic":true}',
      headers: { "Content-Type": "application/json",
        ...(authenticated ? { Authorization: "Bearer synthetic-token" } : {}) },
    });
    const req = f.requests.at(-1);
    assert.equal(req.method, "POST");
    assert.equal(await req.text(), '{"synthetic":true}');
    assert.equal(req.headers.has(header), authenticated);
  }
});

test("external requests, non-API requests and unapproved preview origins are not rewritten", async () => {
  const f = fixture();
  for (const url of ["https://other.example/api/platform/me", origin + "/assets/test.js",
                    origin + "/api-server/api-not-a-route"]) {
    await f.fetch(url, { headers: { Authorization: "Bearer synthetic-token" } });
    assert.equal(f.requests.at(-1).headers.has(header), false);
    assert.equal(f.requests.at(-1).headers.has("Authorization"), true);
  }
  const other = fixture("https://other.cloudshell.dev");
  await other.fetch(origin + "/api/platform/me", {
    headers: { Authorization: "Bearer synthetic-token" },
  });
  assert.equal(other.requests[0].headers.has(header), false);
});

test("ambiguous headers fail before any network request", async () => {
  const f = fixture();
  await assert.rejects(f.fetch(origin + "/api/platform/me", {
    headers: { Authorization: "Bearer synthetic-token", [header]: "Bearer another-token" },
  }), /Ambiguous/);
  await assert.rejects(f.fetch(origin + "/api/platform/me", {
    headers: { Authorization: "Basic invalid" },
  }), /Unsupported/);
  assert.equal(f.requests.length, 0);
});
