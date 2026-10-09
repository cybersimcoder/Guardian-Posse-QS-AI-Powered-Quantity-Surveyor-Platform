"use strict";
// Native installer helper. Never outputs credentials or changes existing accounts.
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
function configure(file, environment = process.env) {
  const lock = file + ".auth-lock";
  fs.mkdirSync(lock, { mode: 0o700 }); // Concurrent provisioning must not rotate a just-created key.
  try { return configureLocked(file, environment); }
  finally { fs.rmdirSync(lock); }
}
function configureLocked(file, environment) {
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.isSymbolicLink() || !(stat.mode & 0o200))
    throw Error("Local authentication configuration requires an owner-writable regular file.");
  const original = fs.readFileSync(file, "utf8");
  let text = original;
  function rows(key) { return text.split(/\r?\n/).filter(line => new RegExp("^\\s*(?:export\\s+)?" + key + "\\s*=").test(line)); }
  for (const key of ["SESSION_SECRET", "GP_AUTH_MODE", "VITE_GP_AUTH_MODE"]) {
    if (rows(key).length > 1) throw Error("Duplicate authentication setting: " + key);
  }
  const storedRow = rows("SESSION_SECRET")[0];
  if (storedRow && !/^[ \t]*(?:export[ \t]+)?SESSION_SECRET=/.test(storedRow))
    throw Error("Existing session assignment is not shell-compatible; reconcile without rotating keys.");
  const raw = storedRow?.replace(/^[ \t]*(?:export[ \t]+)?SESSION_SECRET=/, "") ?? "";
  const literal = raw.match(/^(?:"([A-Za-z0-9_+=/.:@!-]*)"|'([A-Za-z0-9_+=/.:@!-]*)'|([A-Za-z0-9_+=/.:@!-]*))(?:\s+#.*)?\s*$/);
  if (!literal) throw Error("Existing session configuration is not a supported literal; reconcile it without rotating keys.");
  const nonempty = Boolean(literal[1] || literal[2] || literal[3]);
  if (!nonempty) {
    const inherited = environment.SESSION_SECRET;
    if (inherited && !/^[A-Za-z0-9_+=/.:@!-]{16,4096}$/.test(inherited))
      throw Error("Inherited session secret is not a supported literal; retain it securely and reconcile configuration.");
    const secret = inherited || crypto.randomBytes(32).toString("hex");
    text = rows("SESSION_SECRET").length
      ? text.replace(/^\s*(?:export\s+)?SESSION_SECRET\s*=.*$/m, "SESSION_SECRET=" + secret)
      : text.trimEnd() + "\nSESSION_SECRET=" + secret + "\n";
  }
  // Explicit native mode; do not delete/rotate any Clerk or existing session key.
  for (const key of ["GP_AUTH_MODE", "VITE_GP_AUTH_MODE"]) {
    text = rows(key).length
      ? text.replace(new RegExp("^\\s*(?:export\\s+)?" + key + "\\s*=.*$", "m"), key + "=local")
      : text.trimEnd() + "\n" + key + "=local\n";
  }
  if (fs.readFileSync(file, "utf8") !== original || fs.lstatSync(file).ino !== stat.ino)
    throw Error("Configuration changed during provisioning; no update was published.");
  if (text !== original) {
    const temp = path.join(path.dirname(file), "." + path.basename(file) + "." + crypto.randomUUID());
    try {
      fs.writeFileSync(temp, text, { flag: "wx", mode: 0o600 });
      fs.chownSync(temp, stat.uid, stat.gid);
      fs.renameSync(temp, file);
    } finally { if (fs.existsSync(temp)) fs.unlinkSync(temp); }
  }
  fs.chmodSync(file, 0o600);
  return { mode: "local", sessionSecret: nonempty ? "PRESERVED" : "PROVISIONED", accounts: "UNCHANGED" };
}
module.exports = { configure };
if (require.main === module) {
  try {
    if (process.argv.length !== 3) throw Error("Provide the exact local Hub configuration file.");
    console.log(JSON.stringify(configure(process.argv[2])));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}