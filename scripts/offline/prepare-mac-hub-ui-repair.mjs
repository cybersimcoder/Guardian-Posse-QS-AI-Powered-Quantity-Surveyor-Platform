#!/usr/bin/env node
/** Produce an exact-baseline, frontend-only repair; never run it on a host here. */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export const BASE = "66c163fe0898bf34fc20f5e7a13d394c2d1ff248";
const front = "artifacts/guardian-qs/src/";
const hash = b => crypto.createHash("sha256").update(b).digest("hex");
const blob = p => execFileSync("git", ["show", `${BASE}:${p}`], {
  maxBuffer: 8 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"],
});
function once(text, anchor, replacement) {
  if (text.split(anchor).length !== 2) throw Error("Ambiguous native integration anchor");
  return text.replace(anchor, replacement);
}
export function repairApp(text) {
  text = once(text, 'import { AuthProvider } from "@/lib/authContext";',
    'import { AuthProvider } from "@/lib/authContext";\nimport { hubAuth } from "@/lib/hub-auth-mode";\nimport HubGovernanceCompatibility from "@/pages/HubGovernanceCompatibility";\nimport LocalHubAccess from "@/pages/LocalHubAccess";');
  text = once(text, "const isOfflineMode = !clerkPubKey;", "const isOfflineMode = hubAuth.local;");
  const anchor = '            <Route path="/hub-provision-panel" component={HubProvisionPanel} />';
  return once(text, anchor, anchor +
    '\n            <Route path="/hub-governance" component={HubGovernanceCompatibility} />' +
    '\n            <Route path="/local-account" component={LocalHubAccess} />');
}
export function repairNav(text) {
  text = once(text, 'import { isAdminEmail } from "@workspace/admin-emails";',
    'import { canSeeCommandMenu, verifiedLocalNavigationRole } from "@/lib/command-menu-access";\nimport { hubAuth } from "@/lib/hub-auth-mode";');
  text = once(text, "  const { userEmail, signOut, openBillingPortal, isSignedIn } = useAuth();",
    "  const auth = useAuth();\n  const { userEmail, signOut, openBillingPortal, isSignedIn } = auth;");
  text = once(text, '  const isAdmin = isAdminEmail(userEmail ?? "");',
    "  const isAdmin = canSeeCommandMenu(auth, hubAuth.local);\n  const localRole = verifiedLocalNavigationRole(auth);");
  if (!text.includes('path: "/hub-governance"')) {
    const items = '      label: "Command",\n      items: [';
    text = once(text, items, items + '\n        { name: "Hub Governance", path: "/hub-governance", icon: FileText },');
  }
  const anchor = "        {/* Subtle PCM background */}";
  return once(text, anchor, `{hubAuth.local && <Link href="/local-account" className="relative z-10 border-b border-cyan-500/20 px-4 py-1 text-xs text-slate-300" data-testid="native-local-account">
          {!auth.isLoaded ? "Checking local account" : localRole ? \`Local account: \${localRole}\` : "Local account required — sign in"}
        </Link>}
${anchor}`);
}
export function repairDashboard(text) {
  text = once(text, 'import { isAdminEmail } from "@workspace/admin-emails";',
    'import { canSeeCommandMenu } from "@/lib/command-menu-access";');
  text = once(text, "  const { userEmail } = useAuth();",
    '  const auth = useAuth();\n  const { userEmail } = auth;\n  const canAdminister = canSeeCommandMenu(auth, auth.authSource === "platform");');
  return once(text, '{isAdminEmail(userEmail ?? "") && (', "{canAdminister && (");
}
export function repairSidebar(text) {
  text = once(text, 'import { isAdminEmail } from "@workspace/admin-emails";',
    'import { canSeeCommandMenu } from "@/lib/command-menu-access";');
  text = once(text, "  const { userEmail, signOut, openBillingPortal } = useAuth();",
    "  const auth = useAuth();\n  const { userEmail, signOut, openBillingPortal } = auth;");
  return once(text, "  const isAdminUser = isAdminEmail(userEmail);",
    '  const isAdminUser = canSeeCommandMenu(auth, auth.authSource === "platform");');
}
export function prepare(source = process.cwd()) {
  const replacements = new Map([
    [front + "App.tsx", Buffer.from(repairApp(blob(front + "App.tsx").toString()))],
    [front + "components/layout/GlobalNav.tsx", Buffer.from(repairNav(blob(front + "components/layout/GlobalNav.tsx").toString()))],
    [front + "pages/dashboard.tsx", Buffer.from(repairDashboard(blob(front + "pages/dashboard.tsx").toString()))],
    [front + "components/layout/Sidebar.tsx", Buffer.from(repairSidebar(blob(front + "components/layout/Sidebar.tsx").toString()))],
  ]);
  const selected = [
    "lib/authContext.tsx", "lib/api.ts", "lib/hub-auth-mode.ts", "lib/hubToken.ts",
    "lib/localHubSession.ts", "lib/command-menu-access.ts",
    "pages/LocalHubAccess.tsx", "components/LocalHubAccountPanel.tsx",
    "pages/HubGovernanceCompatibility.tsx", "components/MacHubEvidencePanel.tsx",
    "lib/mac-hub-evidence.ts", "lib/hub-operator-read.ts",
  ];
  for (const p of selected) {
    let bytes = fs.readFileSync(path.join(source, front + p));
    // This is a Mac-only overlay, not a change to the shared hosted policy.
    if (p === "lib/hub-auth-mode.ts") bytes = Buffer.from(once(bytes.toString(),
      "resolveHubAuth(import.meta.env.VITE_GP_AUTH_MODE, import.meta.env.VITE_CLERK_PUBLISHABLE_KEY)",
      'resolveHubAuth("local", import.meta.env.VITE_CLERK_PUBLISHABLE_KEY)'));
    replacements.set(front + p, bytes);
  }
  // The account panel imports shared recovery code. Carry its complete runtime
  // closure instead of producing an overlay with missing named exports.
  const shared = "lib/api-client-react/src/";
  let index = blob(shared + "index.ts").toString();
  for (const module of ["local-operator", "local-operator-gate", "local-account-recovery"]) {
    if (!index.includes(`export * from "./${module}"`)) index += `\nexport * from "./${module}";\n`;
    replacements.set(shared + module + ".ts", fs.readFileSync(path.join(source, shared + module + ".ts")));
  }
  replacements.set(shared + "index.ts", Buffer.from(index));
  const files = [...replacements].map(([file, bytes]) => {
    let before = null;
    try { before = hash(blob(file)); } catch { /* New path, checked on target. */ }
    return { file, before, after: hash(bytes), content: bytes.toString("base64") };
  });
  return {
    schema: "gp.mac-hub.frontend-compatibility-repair.v1", base: BASE, files,
    preserved: [
      { file: "artifacts/api-server/src/app.ts", sha256: "cb744cafeb1feb522545ef87b12e66e8db14c3696f77d12f64d4d63f6f5a9f65" },
      { file: "scripts/offline/start.sh", sha256: "5ec9cd0c0d43b4bd18c725c3ff6e41860f44cd2421abb91ed42c59436d30019b" },
      { file: "artifacts/guardian-qs/vite.config.ts", sha256: "c64a61b2848e1a87e818683015ffc754f41e22436ef6ca2b689b273f8aa753fb" },
      { file: "artifacts/guardian-qs/package.json", sha256: "27aee80e25e39be29ad1df02a0595216eefad672b06636a38683b9f2b06c9b5e" },
    ],
    scope: "frontend-only-source-and-browser-assets",
    backendUpdate: false, databaseOperations: false, serviceRestart: false,
    signature: "NOT_PROVIDED", nativeAcceptance: "NOT_VERIFIED", productionReady: false,
  };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  process.stdout.write(JSON.stringify(prepare(), null, 2));
