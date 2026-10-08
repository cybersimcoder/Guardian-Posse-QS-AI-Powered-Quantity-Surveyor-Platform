import type { Request } from "express";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { randomUUID } from "node:crypto";

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export function localOperatorRuntimeEnabled(
  env: NodeJS.ProcessEnv = process.env, platform: string = os.platform(), arch: string = os.arch(),
): boolean {
  return env.GP_AUTH_MODE === "local" && env.GP_LOCAL_OPERATOR_ACCESS === "loopback" &&
    platform === "darwin" && arch === "arm64" &&
    !env.REPL_ID && !env.REPLIT_DEV_DOMAIN && !env.REPLIT_DEPLOYMENT;
}
const loopback = (value: string | undefined) =>
  value === "127.0.0.1" || value === "::1" || value === "::ffff:127.0.0.1";

/** Do not infer localhost authority from proxy headers or a DNS name. */
export function isLocalOperatorRequest(req: Request, bootstrap = false): boolean {
  if (!loopback(req.socket.remoteAddress) || !loopback(req.ip) ||
    ["forwarded", "x-forwarded-for", "x-forwarded-host", "x-forwarded-proto", "x-real-ip"]
      .some(key => req.headers[key] !== undefined)) return false;
  try {
    const host = new URL(`http://${req.headers.host}`);
    if (!["localhost", "127.0.0.1", "[::1]"].includes(host.hostname) ||
      host.username || host.password || host.pathname !== "/") return false;
    const origin = req.headers.origin;
    if (bootstrap && (typeof origin !== "string" || req.headers["x-gp-local-operator"] !== "1")) return false;
    if (origin !== undefined) {
      if (typeof origin !== "string") return false;
      const url = new URL(origin);
      if (!["http:", "https:"].includes(url.protocol) ||
        !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
        url.username || url.password || url.pathname !== "/" || url.search || url.hash) return false;
    }
    // A cross-site browser request can never bootstrap/consume this authority.
    if (req.headers["sec-fetch-site"] === "cross-site") return false;
    return true;
  } catch { return false; }
}

export function localOperatorUser(id: string) {
  if (!uuid.test(id)) throw new Error("Invalid installation operator identity.");
  return { id, email: `hub-device-${id}@local.invalid`, name: "Hub computer operator",
    role: "operator", identityKind: "installation-local-operator" } as const;
}

/** Non-human installation identity; never look up, adopt or overwrite an account. */
export async function loadLocalOperatorIdentity() {
  const directory = process.env.GP_LOCAL_OPERATOR_STATE_DIR || path.join(os.homedir(), ".guardian-posse", "hub-operator");
  await fs.mkdir(directory, { recursive: true, mode: 0o700 });
  if ((await fs.lstat(directory)).isSymbolicLink()) throw new Error("Operator state must not be a symlink.");
  await fs.chmod(directory, 0o700);
  const file = path.join(directory, "identity.json");
  try {
    await fs.writeFile(file, JSON.stringify({ schema: 1, id: randomUUID() }) + "\n", { mode: 0o600, flag: "wx" });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
  }
  const info = await fs.lstat(file);
  if (!info.isFile() || info.isSymbolicLink() || info.size > 1024 || (info.mode & 0o077) !== 0)
    throw new Error("Operator identity state is not private/regular; preserve and repair it before retrying.");
  const value = JSON.parse(await fs.readFile(file, "utf8"));
  if (value.schema !== 1 || Object.keys(value).some(key => !["schema", "id"].includes(key)))
    throw new Error("Operator identity state is invalid.");
  return localOperatorUser(value.id);
}

export function validLocalOperatorClaims(p: Record<string, unknown>): boolean {
  if (!localOperatorRuntimeEnabled() || p.source !== "platform" || p.localOperator !== true ||
    typeof p.sub !== "string" || !uuid.test(p.sub)) return false;
  const expected = localOperatorUser(p.sub);
  return p.email === expected.email && p.name === expected.name && p.role === "operator" &&
    p.isAdmin === false && p.identityKind === expected.identityKind && p.scope === "hub-computer-only" &&
    p.purpose === undefined && p.action === undefined;
}
