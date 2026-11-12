const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

/** Installer-only private configuration. Never rotate an existing chain key,
 * reuse SESSION_SECRET, print key bytes, or run against the cloud workspace. */
function provisionChainKey(filename, external = process.env) {
  const file = path.resolve(filename);
  const lock = `${file}.nucleus-key.lock`;
  let lockFd;
  let temporary;
  try {
    const directory = fs.statSync(path.dirname(file));
    if (directory.uid !== process.getuid() || (directory.mode & 0o022)) throw new Error("PRIVATE_CONFIG_DIRECTORY_REQUIRED");
    lockFd = fs.openSync(lock, "wx", 0o600);
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1 ||
        stat.uid !== process.getuid() || (stat.mode & 0o077)) throw new Error("PRIVATE_CONFIG_REQUIRED");
    const original = fs.readFileSync(file, "utf8");
    const value = name => {
      const entries = [...original.matchAll(new RegExp(`^(?:export )?${name}=(.*)$`, "gm"))];
      if (entries.length > 1) throw new Error("AMBIGUOUS_KEY_CONFIGURATION");
      return (entries[0]?.[1] ?? "").trim().replace(/^(['"])(.*)\1$/, "$2");
    };
    const dedicated = value("NUCLEUS_FIELD_CHAIN_KEY");
    const fallback = value("PLATFORM_ENCRYPTION_KEY");
    const existing = dedicated || fallback;
    if (existing) {
      if (!dedicated && /^(?:export )?NUCLEUS_FIELD_CHAIN_KEY=/m.test(original)) {
        throw new Error("EMPTY_DEDICATED_KEY_SHADOWS_FALLBACK");
      }
      if (existing.includes("$") || existing.includes("`")) throw new Error("LITERAL_KEY_CONFIGURATION_REQUIRED");
      const session = value("SESSION_SECRET") || external.SESSION_SECRET;
      if (existing === session) throw new Error("SESSION_KEY_REUSE_REFUSED");
      const processKey = external.NUCLEUS_FIELD_CHAIN_KEY || external.PLATFORM_ENCRYPTION_KEY;
      if (processKey && processKey !== existing) throw new Error("PROCESS_KEY_MISMATCH");
      // Preserve the existing dedicated key or historical platform-key fallback.
      return { status: "PRESERVED", changed: false };
    }
    if (external.NUCLEUS_FIELD_CHAIN_KEY || external.PLATFORM_ENCRYPTION_KEY) {
      throw new Error("PERSIST_EXISTING_PROCESS_KEY_BEFORE_INSTALL");
    }
    const line = `NUCLEUS_FIELD_CHAIN_KEY=${crypto.randomBytes(32).toString("hex")}`;
    const updated = /^(?:export )?NUCLEUS_FIELD_CHAIN_KEY=.*$/m.test(original)
      ? original.replace(/^(?:export )?NUCLEUS_FIELD_CHAIN_KEY=.*$/m, line)
      : `${original}${original.endsWith("\n") ? "" : "\n"}${line}\n`;
    temporary = `${file}.nucleus-key-${crypto.randomUUID()}.tmp`;
    fs.writeFileSync(temporary, updated, { flag: "wx", mode: 0o600, flush: true });
    const current = fs.lstatSync(file);
    if (current.ino !== stat.ino || current.dev !== stat.dev ||
        fs.readFileSync(file, "utf8") !== original) throw new Error("CONFIG_CHANGED");
    fs.renameSync(temporary, file);
    temporary = undefined;
    return { status: "CREATED", changed: true };
  } finally {
    if (temporary) fs.unlinkSync(temporary);
    if (lockFd !== undefined) { fs.closeSync(lockFd); fs.unlinkSync(lock); }
  }
}

module.exports = { provisionChainKey };
if (require.main === module) {
  try {
    if (process.argv.length !== 3) throw new Error("EXPECTED_PRIVATE_ENV_FILE");
    console.log(`Nucleus Hub chain configuration: ${provisionChainKey(process.argv[2]).status}`);
  } catch {
    console.error("Nucleus Hub chain configuration could not be safely provisioned; preserve existing keys and review private configuration.");
    process.exitCode = 1;
  }
}
