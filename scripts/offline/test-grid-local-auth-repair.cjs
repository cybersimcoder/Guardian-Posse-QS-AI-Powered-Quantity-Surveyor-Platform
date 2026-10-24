"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createRequire } = require("node:module");
const { patchSources, installedSettings, localAccountSettings, verifyLocalApi } = require("../../artifacts/guardianposse-grid/public/field-toolkit/grid-local-auth-repair.cjs");

test("bounded legacy source repair separates Clerk hooks and preserves local access checks", () => {
  const header = `export function Header() {
  const { isSignedIn } = useUser();
  const { openSignIn, openSignUp } = useClerk();
  function handleProofsClick(e: React.MouseEvent<HTMLAnchorElement>) {
    if (!isSignedIn) { e.preventDefault(); openSignIn(); }
  }
  return <nav onClick={openSignIn}>Existing navigation</nav>;
}`;
  const app = `import { API_BASE, LOCAL_HUB_MODE } from "@/lib/api";
const configuredClerkPubKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined;
function AppWithClerk() {
  if (!clerkPubKey) return <AppInner />;
  return <ClerkProvider><LocalHubAuthGate /></ClerkProvider>;
}`;
  const result = patchSources(header, app);
  assert.match(result.header, /function ClerkHeader/);
  assert.match(result.header, /!isSignedIn && !localIdentity/);
  assert.match(result.header, /Existing navigation/);
  assert.match(result.app, /LOCAL_HUB_MODE \|\| import.meta.env.VITE_GP_AUTH_MODE === "local"/);
  assert.match(result.app, /<LocalHubAuthGate \/>/);
  const viteRequire = createRequire(require.resolve("vite", {
    paths: [path.resolve("artifacts/guardianposse-grid")],
  }));
  const esbuild = viteRequire("esbuild");
  for (const text of Object.values(result)) esbuild.transformSync(text, { loader: "tsx" });
  assert.throws(() => patchSources(header.replace("handleProofsClick", "different"), app), /Unrecognized/);
  assert.throws(() => patchSources(result.header, result.app), /Unexpected Header API import/);
});

test("recovers only unique existing settings; missing or conflicting ports never use defaults", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "grid-repair-check-"));
  try {
    fs.mkdirSync(path.join(root, "assets"));
    const asset = path.join(root, "assets/index.js");
    fs.writeFileSync(asset, 'const env={VITE_LOCAL_HUB_API_PORT:"18080",VITE_GP_AUTH_MODE:"local",VITE_GP_LOCAL_OPERATOR_ACCESS:"loopback"};');
    assert.deepEqual(installedSettings(root), { apiPort: "18080", operator: "loopback" });
    fs.appendFileSync(asset, 'const conflicting={VITE_LOCAL_HUB_API_PORT:"8080"};');
    assert.throws(() => installedSettings(root), /cannot be established uniquely/);
    fs.writeFileSync(asset, "const noConfiguration = true;");
    assert.throws(() => installedSettings(root), /cannot be established uniquely/);
  } finally { fs.rmSync(root, { recursive: true }); }
});

test("explicit local-account mode selects no machine-operator authority and rejects malformed inputs", () => {
  assert.deepEqual(localAccountSettings(["--local-account", "--api-port=18080"]),
    { apiPort: "18080", operator: "disabled" });
  assert.equal(localAccountSettings([]), null);
  for (const args of [
    ["--local-account", "--api-port=65536"], ["--local-account", "--api-port=http://example.test"],
    ["--local-account", "--api-port=18080", "--operator=loopback"],
  ]) assert.throws(() => localAccountSettings(args), /Expected/);
});

test("the live preflight is one read-only loopback request and requires the actual account-status contract", async () => {
  const calls = [];
  const fetcher = async (...args) => {
    calls.push(args);
    return Response.json({ setupComplete: false });
  };
  assert.deepEqual(await verifyLocalApi("18080", fetcher), { setupComplete: false });
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], "http://127.0.0.1:18080/api/platform/setup-status");
  assert.equal(calls[0][1].method, "GET");
  assert.equal(calls[0][1].redirect, "error");
  assert.equal(calls[0][1].headers, undefined);
  await assert.rejects(verifyLocalApi("18080", async () => Response.json({ ok: true })), /setup contract/);
  await assert.rejects(verifyLocalApi("18080", async () => new Response("<html>Sign in</html>")), /return JSON/);
  await assert.rejects(verifyLocalApi("18080", async () => Response.json({}, { status: 500 })), /return JSON/);
  await assert.rejects(verifyLocalApi("18080", async () => Response.json({ data: "x".repeat(70000) })), /response size/);
});
