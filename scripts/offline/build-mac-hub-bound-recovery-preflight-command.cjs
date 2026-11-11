"use strict";
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const shared = require("./mac-same-cluster-account-discovery-readonly.cjs");
const names = ["mac-api-account-custody-readonly.cjs", "mac-same-cluster-account-discovery-readonly.cjs",
  "mac-hub-local-db-preflight.cjs", "mac-hub-recovery-preflight.cjs",
  "mac-hub-recovery-catalog.cjs", "mac-hub-routine-review-metadata.cjs",
  "mac-hub-bound-recovery-preflight.cjs"];
function build(approvalBinding, { mode = "preflight" } = {}) {
  const approval = shared.validateApprovalBinding(approvalBinding);
  if (!["preflight", "catalog"].includes(mode)) throw Error("UNSUPPORTED_BOUND_RECOVERY_MODE");
  const sources = Object.fromEntries(names.map(name => [name,
    fs.readFileSync(path.join(__dirname, name), "utf8")]));
  const labels = mode === "catalog"
    ? require("./build-mac-hub-routine-references.cjs").buildReferences().map(r => r.label) : [];
  sources["build-mac-hub-routine-references.cjs"] =
    `module.exports = { buildReferences: () => ${JSON.stringify(labels.map(label => ({ label })))} };`;
  const script = `// Suppress standalone legacy entry points before loading any bundled module.
process.argv = [process.argv[0], "gp-bound-recovery-preflight"];
const sources = ${JSON.stringify(sources)};
const modules = Object.create(null);
function load(name) {
  if (Object.hasOwn(modules, name)) return modules[name].exports;
  if (!Object.hasOwn(sources, name)) throw Error("UNBUNDLED_LOCAL_MODULE");
  const m = { exports: {} };
  modules[name] = m;
  new Function("require", "module", "exports", sources[name])(
    dependency => dependency.startsWith("./") ? load(dependency.slice(2)) : require(dependency),
    m, m.exports);
  return m.exports;
}
const observer = load("mac-hub-bound-recovery-preflight.cjs");
observer.collect(${JSON.stringify({ approvalBinding: approval,
  ...(mode === "catalog" ? { mode, referenceLabels: labels } : {}) })})
  .then(v => console.log(JSON.stringify(v)))
  .catch(e => { console.log(JSON.stringify(observer.failure(e))); process.exitCode = 1; });
`;
  const marker = mode === "catalog" ? "GP_BOUND_RESTORE_CATALOG_READONLY" : "GP_BOUND_RECOVERY_PREFLIGHT_READONLY";
  const command = `/usr/bin/env -i HOME="$HOME" PATH="/opt/homebrew/opt/postgresql@16/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin" /opt/homebrew/opt/node@22/bin/node --input-type=commonjs <<'${marker}'\n${script}${marker}\n`;
  return { script, command, sha256: crypto.createHash("sha256").update(command).digest("hex") };
}
module.exports = { build };
