"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createRequire } = require("node:module");
const { patchSources, installedSettings } = require("../../artifacts/atombeam-grid/public/field-toolkit/grid-local-auth-repair.cjs");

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
    paths: [path.resolve("artifacts/atombeam-grid")],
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
