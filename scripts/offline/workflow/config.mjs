import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

export const digest = value => crypto.createHash("sha256").update(typeof value === "string" ? value : JSON.stringify(value)).digest("hex");
export function contained(root, file) {
  const actual = fs.realpathSync(file), relative = path.relative(fs.realpathSync(root), actual);
  if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) throw Error("PATH_OUTSIDE_SELECTED_ROOT");
  return actual;
}
export function regular(file, limit = 262144) {
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size > limit) throw Error("UNSUPPORTED_FILE");
  return fs.readFileSync(file, "utf8");
}
export function settings(file) {
  if (!fs.existsSync(file)) return {};
  const values = {};
  const keys = ["PORT","NUCLEUS_ENCODER_PORT","NUCLEUS_DECODER_PORT","GUARDIAN_PORT","CORE_ONLY","GP_AUTH_MODE"];
  for (let line of regular(file).split(/\r?\n/)) {
    line = line.trim();
    if (!line || line.startsWith("#")) continue;
    line = line.replace(/^export\s+/,"");
    const key = keys.find(k => new RegExp(`^${k}(?:\\s|=|$)`).test(line));
    if (!key) {
      if (new RegExp(`(^|[^A-Za-z0-9_])(${keys.join("|")})([^A-Za-z0-9_]|$)`).test(line)) throw Error("NON_LITERAL_RESERVED_CONFIGURATION");
      continue;
    }
    if (!line.startsWith(`${key}=`) || Object.hasOwn(values, key)) throw Error("AMBIGUOUS_RUNTIME_CONFIGURATION");
    let value = line.slice(key.length + 1).replace(/\s+#.*$/, "").trim();
    if (/^(['"]).*\1$/.test(value)) value = value.slice(1,-1);
    if (key === "GP_AUTH_MODE") {
      if (!["local","cloud"].includes(value)) throw Error("UNSUPPORTED_IDENTITY_MODE");
    } else if (!/^\d{1,5}$/.test(value) || (key === "CORE_ONLY" ? !["0","1"].includes(value) : +value < 1 || +value > 65535)) {
      throw Error("NON_LITERAL_PORT_CONFIGURATION");
    }
    values[key] = value;
  }
  return values;
}
export function apiBase(value) {
  const url = new URL(value);
  if (url.protocol !== "http:" || !["127.0.0.1","localhost","[::1]"].includes(url.hostname) ||
      url.username || url.password || url.search || url.hash || !["","/","/api","/api/"].includes(url.pathname)) {
    throw Error("EXPLICIT_LOOPBACK_API_REQUIRED");
  }
  url.pathname = "/api";
  return url.toString().replace(/\/$/, "");
}
export function runtime(root, explicit) {
  root = fs.realpathSync(root);
  const config = settings(path.join(root, ".env.offline"));
  const api = explicit ? apiBase(explicit) : config.PORT ? `http://127.0.0.1:${config.PORT}/api` : null;
  if (api && config.PORT && Number(new URL(api).port || 80) !== Number(config.PORT)) throw Error("EXPLICIT_API_CONFLICTS_WITH_SAVED_PORT");
  return { root, config, api, existing: fs.existsSync(path.join(root, ".env.offline")),
    encoderPort: +(config.NUCLEUS_ENCODER_PORT || 7340), decoderPort: +(config.NUCLEUS_DECODER_PORT || 7341) };
}
export function sessionHeaders(file, uid = process.getuid?.()) {
  if (!file) return {};
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.uid !== uid || (stat.mode & 0o077) !== 0) throw Error("PRIVATE_OWNED_SESSION_FILE_REQUIRED");
  const token = regular(file, 16384).trim();
  if (!/^[A-Za-z0-9._~-]{16,16384}$/.test(token)) throw Error("INVALID_SESSION_FILE");
  return { Authorization: `Bearer ${token}` };
}
