// Synthetic build tree for checksum/routing tests, never customer release output.
import fs from "node:fs";
import path from "node:path";
import { beginFrontendBuild, finishFrontendBuild } from "../../lib/pi-web-build-provenance.mjs";
export function makeFrontendTree(root) {
  const write = (name, content) => {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    fs.writeFileSync(path.join(root, name), content);
  };
  for (const file of [
    "artifacts/guardian-qs/src/app.ts", "artifacts/guardian-qs/scripts/build.mjs",
    "artifacts/guardian-qs/index.html", "artifacts/guardian-qs/package.json",
    "artifacts/guardian-qs/vite.config.ts", "artifacts/guardian-qs/tsconfig.json",
    "artifacts/guardian-qs/brown-federal-demo/index.html",
    "artifacts/guardian-qs/brown-federal-workspace/index.html",
    "artifacts/kojie-tools/src/app.ts", "artifacts/kojie-tools/public/logo.svg",
    "artifacts/kojie-tools/package.json", "artifacts/kojie-tools/tsconfig.json",
    "lib/synthetic.txt", "package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml",
    "tsconfig.base.json", "scripts/lib/pi-web-build-provenance.mjs", "scripts/lib/file-digest.mjs",
    "scripts/jacob/catalogue.mjs",
  ]) write(file, "synthetic input\n");
  const qs = path.join(root, "artifacts/guardian-qs");
  fs.mkdirSync(path.join(qs, "public"), { recursive: true });
  fs.symlinkSync("../../kojie-tools/public", path.join(qs, "public/kojie-tools"));
  const build = beginFrontendBuild(root, "guardian-qs", "/");
  const output = "artifacts/guardian-qs/dist/public/";
  write(output + "index.html", "<html>synthetic static build fixture</html>");
  write(output + "assets/app.js", "console.log('synthetic fixture');");
  write(output + "brown-federal-demo/index.html", "<html>synthetic demo</html>");
  write(output + "brown-federal-workspace/index.html", "<html>synthetic workspace</html>");
  write(output + "owner-access-build.json", JSON.stringify({
    schema: "gp.owner-access.frontend-build.v1", nodeEnv: "production",
    flags: { authMode: "local", localOperatorAccess: "disabled" },
  }));
  finishFrontendBuild(root, build);
  return qs;
}
