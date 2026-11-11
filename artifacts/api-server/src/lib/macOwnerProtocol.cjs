// Shared by the native launcher and API. Never stores a private key.
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const crypto = require("node:crypto");
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
function origin(value) {
  const u = new URL(value);
  if (!["http:", "https:"].includes(u.protocol) ||
      !["127.0.0.1", "localhost", "[::1]"].includes(u.hostname) ||
      u.username || u.password || u.pathname !== "/" || u.search || u.hash)
    throw Error("An exact loopback origin is required.");
  return u.origin;
}
function keyId(publicKey) {
  const key = crypto.createPublicKey(publicKey);
  if (key.asymmetricKeyType !== "ed25519") throw Error("Owner key must be Ed25519.");
  return crypto.createHash("sha256").update(key.export({ type: "spki", format: "der" })).digest("hex");
}
function validatePin(p, uid = process.getuid?.()) {
  if (!p || p.schema !== 1 || !UUID.test(p.installationId) || !UUID.test(p.ownerUserId) ||
      p.ownerUid !== uid || uid === undefined || uid === 0 ||
      typeof p.publicKey !== "string" || keyId(p.publicKey) !== p.keyId ||
      !Array.isArray(p.allowedOrigins) || !p.allowedOrigins.length || p.allowedOrigins.length > 40 ||
      p.allowedOrigins.some(v => typeof v !== "string" || origin(v) !== v) ||
      Object.keys(p).some(k => !["schema", "installationId", "ownerUserId", "ownerUid", "publicKey", "keyId", "allowedOrigins"].includes(k)))
    throw Error("Invalid or differently owned native owner pin.");
  return p;
}
function stateDirectory() {
  return path.join(os.homedir(), ".guardian-posse", "hub-owner");
}
function readPin(directory = stateDirectory()) {
  const uid = process.getuid?.();
  const d = fs.lstatSync(directory);
  if (!d.isDirectory() || d.isSymbolicLink() || d.uid !== uid || (d.mode & 0o077))
    throw Error("Owner directory must be private and owned by the signed-in Mac user.");
  const file = path.join(directory, "owner-pin.json");
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  try {
    const s = fs.fstatSync(fd);
    if (!s.isFile() || s.uid !== uid || (s.mode & 0o077) || s.size > 8192)
      throw Error("Owner pin must be private, regular and correctly owned.");
    return validatePin(JSON.parse(fs.readFileSync(fd, "utf8")), uid);
  } finally { fs.closeSync(fd); }
}
function message(c) {
  return Buffer.from(JSON.stringify([
    "gp.mac-owner.challenge.v1", c.installationId, c.keyId,
    c.id, c.nonce, c.targetOrigin, c.expiresAt,
  ]), "utf8");
}
module.exports = { origin, keyId, validatePin, stateDirectory, readPin, message };
