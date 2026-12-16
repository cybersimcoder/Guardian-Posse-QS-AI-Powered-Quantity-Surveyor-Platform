// A frontend release must not inherit NODE_ENV=development from a parent service.
// Set this before loading Vite/config/plugins; this affects this build process only.
import path from "node:path";
import { fileURLToPath } from "node:url";
import fs from "node:fs/promises";
import { createHash } from "node:crypto";
import { beginFrontendBuild, finishFrontendBuild } from "../../../scripts/lib/pi-web-build-provenance.mjs";
import packaging from "../../../scripts/jacob/packaging-inputs.cjs";

process.env.NODE_ENV = "production";
process.env.VITE_JACOB_SINGLE_FRONTEND = "1";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const workspaceRoot = path.resolve(root, "../..");
const provenance = beginFrontendBuild(workspaceRoot, "guardian-qs", process.env.BASE_PATH ?? "/");
const { build } = await import("vite");
await build({ root, configFile: path.join(root, "vite.config.ts") });
const flags = {
  authMode: process.env.VITE_GP_AUTH_MODE || "clerk",
  localOperatorAccess: process.env.VITE_GP_LOCAL_OPERATOR_ACCESS || "disabled",
};
const inputs = ["scripts/build-production.mjs", "package.json", "vite.config.ts",
  "../../lib/api-client-react/src/local-operator.ts", "../../lib/api-client-react/src/local-operator-gate.ts"];
const source = await Promise.all(inputs.map(async file => ({
  path: file, sha256: createHash("sha256").update(await fs.readFile(path.resolve(root, file))).digest("hex"),
})));
await fs.writeFile(path.join(root, "dist/public/owner-access-build.json"), JSON.stringify({
  schema: "gp.owner-access.frontend-build.v1", nodeEnv: process.env.NODE_ENV, flags, source,
  profile: flags.authMode === "local" && flags.localOperatorAccess === "loopback" ? "native-loopback" : "hosted",
  nativeAcceptance: "NOT_VERIFIED", scope: "Build metadata only; not release signature or installation acceptance.",
}, null, 2) + "\n");
packaging.writeBuildRecord(workspaceRoot, provenance, flags);
finishFrontendBuild(workspaceRoot, provenance);
