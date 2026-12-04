import { createHash, randomBytes } from "node:crypto";
import * as fs from "node:fs/promises";
import { observerBoundToHub, observerBinding } from "./observer-binding";
import { normalizeHubApiUrl } from "./hub-connection";

const hash = (s: string) => createHash("sha256").update(s).digest("hex");
type Config = { hubEnabled: boolean; hubUrl: string; spiderClawObservationReadToken?: string; spiderClawObservationReadBinding?: string };
type Request = { requestId: string; hubId: string; api: string; oldHash: string; newHash: string };
type Journal = { request: Request; oldToken: string; newToken: string; phase: "pending" | "completed"; expiresAt?: string };
type Dependencies = {
  file: string;
  readConfig: () => Promise<Config>;
  commit: (expected: Config, token: string, binding: string) => Promise<void>;
  fetcher?: typeof fetch;
};

/** Per-OS-account journal. Retains the old credential as evidence, never emits it.
 * Client-generated replacement + durable pending journal makes issuance retryable.
 */
export function createObserverRecovery(deps: Dependencies) {
  let busy = false;
  async function exclusive<T>(fn: () => Promise<T>) {
    if (busy) throw Error("Recovery already running");
    busy = true;
    try { return await fn(); } finally { busy = false; }
  }
  async function load(): Promise<Journal | undefined> {
    try {
      const stat = await fs.lstat(deps.file);
      if (!stat.isFile() || (process.getuid && stat.uid !== process.getuid()) ||
          (process.platform !== "win32" && (stat.mode & 0o077))) throw Error("Private account journal required");
      const j = JSON.parse(await fs.readFile(deps.file, "utf8")) as Journal;
      if (!j.request || !/^[a-f0-9]{32}$/.test(j.request.requestId) ||
          !/^[A-Za-z0-9._:-]{2,128}$/.test(j.request.hubId) ||
          !/^[A-Za-z0-9_-]{43}$/.test(j.newToken) || !j.oldToken ||
          hash(j.oldToken) !== j.request.oldHash || hash(j.newToken) !== j.request.newHash ||
          !["pending", "completed"].includes(j.phase)) throw Error("Invalid retained journal");
      localApi(j.request.api);
      return j;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
      throw error;
    }
  }
  async function save(j: Journal) {
    const tmp = `${deps.file}.${randomBytes(8).toString("hex")}.tmp`;
    const fd = await fs.open(tmp, "wx", 0o600);
    try { await fd.writeFile(JSON.stringify(j)); await fd.sync(); } finally { await fd.close(); }
    await fs.rename(tmp, deps.file);
  }
  function localApi(api: string) {
    const u = new URL(api);
    if (u.protocol !== "http:" || !["127.0.0.1", "[::1]"].includes(u.hostname) ||
        u.pathname !== "/api" || u.username || u.password || u.search || u.hash ||
        normalizeHubApiUrl(api) !== api) throw Error("Exact original numeric-loopback Hub API required");
    return api;
  }
  function matches(c: Config, j: Journal) {
    return c.hubEnabled && normalizeHubApiUrl(c.hubUrl) === j.request.api &&
      (c.spiderClawObservationReadToken === j.oldToken ||
       (c.spiderClawObservationReadToken === j.newToken &&
        observerBoundToHub(c.hubUrl, j.newToken, c.spiderClawObservationReadBinding)));
  }
  function publicReview(j: Journal) {
    const encoded = Buffer.from(JSON.stringify(j.request)).toString("base64url");
    return { kind: "approval-required", request: j.request,
      command: `node artifacts/api-server/dist/approveObserverRecovery.mjs ${encoded}` };
  }
  return {
    prepare: (input: { api: string; hubId: string }) => exclusive(async () => {
      const api = localApi(input.api);
      if (!/^[A-Za-z0-9._:-]{2,128}$/.test(input.hubId)) throw Error("Original Hub ID required");
      const config = await deps.readConfig();
      const oldToken = config.spiderClawObservationReadToken;
      if (!config.hubEnabled || normalizeHubApiUrl(config.hubUrl) !== api || !oldToken) throw Error("Original Hub and retained reader required");
      // A pre-existing binding cannot be overridden by typing a new address.
      if (config.spiderClawObservationReadBinding &&
          !observerBoundToHub(api, oldToken, config.spiderClawObservationReadBinding)) throw Error("Not the original bound Hub");
      const retained = await load();
      if (retained?.phase === "pending") {
        if (!matches(config, retained) || retained.request.hubId !== input.hubId) throw Error("Retained recovery belongs to another reader or Hub");
        return publicReview(retained);
      }
      const newToken = randomBytes(32).toString("base64url");
      const j: Journal = { phase: "pending", oldToken, newToken,
        request: { requestId: randomBytes(16).toString("hex"), api, hubId: input.hubId, oldHash: hash(oldToken), newHash: hash(newToken) } };
      // Completed journals remain immutable evidence across successive renewals.
      if (retained) await fs.copyFile(deps.file, `${deps.file}.${retained.request.requestId}.retained`, 1);
      await save(j);
      return publicReview(j);
    }),
    status: async () => {
      const j = await load();
      if (!j) return { kind: "no-recovery" };
      if (!matches(await deps.readConfig(), j)) return { kind: "settings-changed" };
      return j.phase === "pending" ? publicReview(j) : {
        kind: Date.parse(j.expiresAt ?? "") > Date.now() ? "connected" : "renewal-required", expiresAt: j.expiresAt,
      };
    },
    finish: () => exclusive(async () => {
      const j = await load();
      if (!j) throw Error("Prepare recovery first");
      const before = await deps.readConfig();
      if (!matches(before, j)) throw Error("Settings changed; retained evidence preserved");
      const response = await (deps.fetcher ?? fetch)(`${j.request.api}/spiderclaw/overwatch/observer/pair/recover`, {
        method: "POST", redirect: "error", signal: AbortSignal.timeout(5000),
        headers: { "Content-Type": "application/json", "X-SpiderClaw-Pairing": "jacob" },
        body: JSON.stringify(j.request),
      });
      if (response.status !== 200) return { kind: "approval-required" };
      const body = await response.json() as { kind?: string; hubId?: string; expiresAt?: string; credentialType?: string };
      if (body.kind !== "recovered" || body.hubId !== j.request.hubId ||
          body.credentialType !== "observation-reader" || !body.expiresAt ||
          !Number.isFinite(Date.parse(body.expiresAt))) throw Error("Invalid recovery acknowledgement");
      // Commit must compare the exact old config and write key + binding together.
      await deps.commit(before, j.newToken, observerBinding(j.request.api, j.newToken));
      await save({ ...j, phase: "completed", expiresAt: body.expiresAt });
      return { kind: Date.parse(body.expiresAt) > Date.now() ? "connected" : "renewal-required", expiresAt: body.expiresAt };
    }),
  };
}
