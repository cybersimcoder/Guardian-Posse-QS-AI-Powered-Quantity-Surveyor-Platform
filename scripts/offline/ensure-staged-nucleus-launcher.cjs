"use strict";
// Build-time packaging only: never runs the CLI or replaces an occupied path.
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const sha = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const quote = value => "'" + value.replace(/'/g, "'\\''") + "'";
function ensureStagedNucleusLauncher(source, expectedCliHash) {
  if (!path.isAbsolute(source) || /[\x00-\x1f\x7f]/.test(source + process.execPath) ||
      !/^[a-f0-9]{64}$/.test(expectedCliHash || "") ||
      path.basename(source) !== "source" ||
      !path.basename(path.dirname(source)).startsWith("GuardianPosseHub-isolated-build."))
    throw Error("STOP: launcher creation requires an isolated build and exact CLI hash");
  function directory(p) {
    const s = fs.lstatSync(p);
    if (!s.isDirectory() || s.isSymbolicLink() || (s.mode & 0o022) ||
        (process.getuid && s.uid !== process.getuid()) || fs.realpathSync(p) !== p)
      throw Error("STOP: unsafe staged launcher directory");
  }
  const stage = path.dirname(source);
  directory(stage);
  if (fs.statSync(stage).mode & 0o077) throw Error("STOP: build stage must remain private");
  directory(source);
  function location(relative) {
    const parts = relative.split("/");
    for (let i = 1; i < parts.length; i++) directory(path.join(source, ...parts.slice(0, i)));
    return path.join(source, relative);
  }
  function read(relative) {
    const p = location(relative), s = fs.lstatSync(p);
    if (!s.isFile() || s.isSymbolicLink() || s.size > 8 * 1024 * 1024 ||
        (process.getuid && s.uid !== process.getuid()))
      throw Error("STOP: unsafe staged launcher input");
    return fs.readFileSync(p);
  }
  const target = "lib/nucleus-sdk/dist/bin/nucleus-field.js";
  const launcher = "artifacts/api-server/node_modules/.bin/nucleus-field";
  const cli = read(target), manifest = read("lib/nucleus-sdk/package.json");
  const sdk = JSON.parse(manifest);
  if (!cli.length || sha(cli) !== expectedCliHash || sdk.name !== "@guardian-posse/nucleus-sdk" ||
      sdk.bin?.["nucleus-field"] !== "dist/bin/nucleus-field.js")
    throw Error("STOP: compiled CLI or SDK declaration differs");
  const output = location(launcher);
  const script = "#!/bin/sh\nexec " + quote(process.execPath) + " " +
    quote(path.join(source, target)) + ' "$@"\n';
  let created = false;
  try {
    const s = fs.lstatSync(output);
    if (!s.isFile() || s.isSymbolicLink() || (s.mode & 0o777) !== 0o700 ||
        read(launcher).toString("utf8") !== script)
      throw Error("STOP: staged launcher path is occupied by an unverified launcher");
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
    const fd = fs.openSync(output, "wx", 0o700);
    try { fs.writeFileSync(fd, script); fs.fchmodSync(fd, 0o700); fs.fsyncSync(fd); }
    finally { fs.closeSync(fd); }
    created = true;
  }
  if (read(launcher).toString("utf8") !== script || (fs.statSync(output).mode & 0o777) !== 0o700 ||
      sha(read(target)) !== expectedCliHash || !read("lib/nucleus-sdk/package.json").equals(manifest))
    throw Error("STOP: staged launcher verification failed; preserve the stage");
  return { status: created ? "STAGED_LAUNCHER_CREATED_NOT_EXECUTED" : "STAGED_LAUNCHER_VERIFIED_NOT_EXECUTED",
    path: launcher, launcherSha256: sha(Buffer.from(script)), compiledCliSha256: expectedCliHash,
    filesCreated: created ? 1 : 0, cliExecution: "NOT_RUN", productionReady: false };
}
module.exports = { ensureStagedNucleusLauncher };
