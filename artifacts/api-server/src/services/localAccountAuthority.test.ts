/** Isolated synthetic fixtures. No database, listener, codec or provider execution. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import jwt from "jsonwebtoken";
import { randomBytes } from "node:crypto";
import http from "node:http";
import net from "node:net";
import child from "node:child_process";
import {
  createLocalAccountAuthority, localPrincipal, stampApproval,
  type Account, publicRejection,
} from "./localAccountAuthority.js";
import { createLocalApprovalReaders, createLocalApprovalContext } from "./localApprovalReaders.js";
import { localRequestGate, parseStrictJson } from "./localAcceptanceRequest.js";
import { hash } from "./pcmRoundTripContract.js";
const T = 2000000000;
const key = randomBytes(32).toString("hex");
const A: Account = { id: "00000000-0000-4000-8000-000000000001",
  email: "a@example.invalid", name: "Fixture A", role: "admin", active: true };
function token(changes = {}, options: jwt.SignOptions = {}) {
  return jwt.sign({ sub: A.id, email: A.email, name: A.name, role: A.role,
    source: "platform", iat: T - 60, exp: T + 3540, ...changes }, key, options);
}
function response() {
  let body: any, status = 200;
  const headers: Record<string, string> = {};
  const res: any = { setHeader: (k: string, v: string) => { headers[k] = v; },
    status: (s: number) => { status = s; return res; },
    json: (b: unknown) => { body = b; return res; } };
  return { res, headers, get body() { return body; }, get status() { return status; } };
}
async function authenticate(encoded = token(), row: Account | null = A) {
  const reader = vi.fn(async () => row);
  const auth = createLocalAccountAuthority(key, reader, () => T);
  const req: any = { headers: encoded ? { authorization: `Bearer ${encoded}` } : {},
    verifiedEmail: "forged@example.invalid", verifiedIsAdmin: true };
  const r = response(), next = vi.fn();
  await auth(req, r.res, next);
  return { ...r, req, reader, next, auth, response: r };
}
beforeEach(() => {
  const deny = () => { throw Error("FORBIDDEN_IO"); };
  vi.spyOn(http.Server.prototype, "listen").mockImplementation(deny);
  vi.spyOn(net.Socket.prototype, "connect").mockImplementation(deny);
  vi.spyOn(globalThis, "fetch").mockImplementation(deny);
  for (const name of ["spawn", "spawnSync", "exec", "execSync", "execFile", "execFileSync", "fork"] as const)
    vi.spyOn(child, name).mockImplementation(deny);
});
afterEach(() => {
  expect(http.Server.prototype.listen).not.toHaveBeenCalled();
  expect(net.Socket.prototype.connect).not.toHaveBeenCalled();
  expect(globalThis.fetch).not.toHaveBeenCalled();
  for (const name of ["spawn", "spawnSync", "exec", "execSync", "execFile", "execFileSync", "fork"] as const)
    expect(child[name]).not.toHaveBeenCalled();
  vi.restoreAllMocks(); vi.useRealTimers();
});
describe("local account authority fixtures", () => {
  it.each(["admin", "superAdmin"])("LAC-09 authenticates current %s only within scope", async role => {
    const f = await authenticate(token({ role }), { ...A, role });
    expect(f.next).toHaveBeenCalledOnce();
    expect(f.reader).toHaveBeenCalledExactlyOnceWith(A.id);
    expect(localPrincipal(f.req)).toMatchObject({ id: A.id, role, scope: "sandbox-pcm-host-review" });
    expect(f.req.verifiedEmail).toBe(A.email);
  });
  it.each([
    ["missing", ""], ["malformed", "not-a-jwt"],
    ["unsigned", token({}, { algorithm: "none" })],
    ["wrong algorithm", token({}, { algorithm: "HS384" })],
    ["expired", token({ exp: T })], ["future iat", token({ iat: T + 1 })],
    ["fractional iat", token({ iat: T - 0.5 })],
    ["overlong", token({ iat: T - 604799, exp: T + 2 })],
    ["wrong source", token({ source: "clerk" })],
    ["device", token({ device: true })], ["mixed", token({ isAdmin: true })],
    ["extra issuer", token({ iss: "fixture" })], ["extra audience", token({ aud: "fixture" })],
    ["bad uuid", token({ sub: "not-uuid" })], ["action", token({ purpose: "admin_action_otp" })],
    ["bad signature", jwt.sign({ ...A }, randomBytes(32).toString("hex"))],
  ])("LAC-05/06/07 denies %s before account lookup", async (_name, encoded) => {
    const f = await authenticate(encoded);
    expect(f.response.status).toBe(401); expect(f.reader).not.toHaveBeenCalled();
    expect(f.next).not.toHaveBeenCalled(); expect(localPrincipal(f.req)).toBeUndefined();
    expect(f.req.verifiedIsAdmin).toBeUndefined();
    expect(publicRejection.safeParse(f.response.body).success).toBe(true);
    expect(f.headers["WWW-Authenticate"]).toBe("Bearer");
  });
  it.each([null, { ...A, active: false }, { ...A, email: "changed@example.invalid" },
    { ...A, name: "Changed" }, { ...A, role: "viewer" }])("LAC-11/12 rejects missing/inactive/stale rows %#", async row => {
    const f = await authenticate(token(), row);
    expect(f.response.status).toBe(401); expect(f.next).not.toHaveBeenCalled();
    expect(f.reader).toHaveBeenCalledExactlyOnceWith(A.id);
  });
  it.each(["viewer", "operator", "unsupported"])("LAC-10/12 denies matching active %s", async role => {
    const f = await authenticate(token({ role }), { ...A, role });
    expect(f.response.status).toBe(403); expect(f.next).not.toHaveBeenCalled();
  });
  it("LAC-13 refreshes account on each request and clears prior authority", async () => {
    const reader = vi.fn().mockResolvedValueOnce(A).mockResolvedValueOnce({ ...A, active: false });
    const auth = createLocalAccountAuthority(key, reader, () => T);
    const req: any = { headers: { authorization: `Bearer ${token()}` } };
    const r = response(), next = vi.fn();
    await auth(req, r.res, next); await auth(req, r.res, next);
    expect(reader).toHaveBeenCalledTimes(2); expect(next).toHaveBeenCalledOnce();
    expect(r.status).toBe(401); expect(localPrincipal(req)).toBeUndefined();
  });
  it.each(["throw", "timeout"])("LAC-14 fails closed on reader %s", async mode => {
    vi.useFakeTimers();
    const reader = vi.fn(() => mode === "throw" ? Promise.reject(Error("fixture"))
      : new Promise<null>(() => {}));
    const req: any = { headers: { authorization: `Bearer ${token()}` } }, r = response(), next = vi.fn();
    const pending = createLocalAccountAuthority(key, reader, () => T)(req, r.res, next);
    await vi.advanceTimersByTimeAsync(3001); await pending;
    expect(r.status).toBe(503); expect(next).not.toHaveBeenCalled();
    expect(r.body.error.code).toBe("local_authority_unavailable");
  });
  it("LAC-15/17 rejects client-owned authority after authenticating the true caller", async () => {
    for (const body of ['{"actionId":"fixture","approverId":"forged"}', '{"actionId":"fixture","role":"superAdmin"}']) {
      const f = await authenticate();
      Object.assign(f.req, { method: "POST", originalUrl: "/api/governance-actions/approve", body });
      const next = vi.fn(); localRequestGate(f.req, f.response.res, next);
      expect(f.response.status).toBe(400); expect(next).not.toHaveBeenCalled();
      expect(f.response.body.error.code).toBe("client_authority_forbidden");
      expect(localPrincipal(f.req)).toBeUndefined();
    }
  });
  it("accepts only exact body fields, without coercion", async () => {
    for (const body of ['{"actionId":1}', '{"actionId":"x","extra":true}', '[]', '{}']) {
      const f = await authenticate();
      Object.assign(f.req, { method: "POST", originalUrl: "/api/governance-actions/approve", body });
      const next = vi.fn(); localRequestGate(f.req, f.response.res, next);
      expect(f.response.status).toBe(400); expect(next).not.toHaveBeenCalled();
    }
  });
  it("LAC-17/18/20/21/23 separates historical binding from current approver authority", async () => {
    const f = await authenticate(), id = "00000000-0000-4000-8000-000000000010";
    const stamp = stampApproval(f.req, id, hash("J1"), "approval:J1");
    const approval = { reference: stamp.reference, approver: A.email, jobDigest: stamp.jobDigest,
      decidedAt: T * 1000, expiresAt: T * 1000 + 60000 };
    let account: Account | null = A;
    const accounts = vi.fn(async () => account), resolve = vi.fn(async () => ({ approval, stamp }));
    const readers = createLocalApprovalReaders(resolve, accounts);
    expect(await readers.live(id, stamp.reference, stamp.jobDigest)).toMatchObject({ localAuthority: stamp });
    account = { ...A, active: false };
    expect(await readers.live(id, stamp.reference, stamp.jobDigest)).toBeNull();
    accounts.mockClear();
    expect(await readers.historical(id, stamp.reference, stamp.jobDigest)).toMatchObject({ localAuthority: stamp });
    expect(accounts).not.toHaveBeenCalled();
    account = { ...A, id: "00000000-0000-4000-8000-000000000007" };
    expect(await readers.live(id, stamp.reference, stamp.jobDigest)).toBeNull();
    expect(await readers.historical(id, stamp.reference, hash("J2"))).toBeNull();
    resolve.mockResolvedValueOnce({ approval, stamp: undefined as any });
    expect(await readers.live(id, stamp.reference, stamp.jobDigest)).toBeNull();
  });
  it("LAC-17 exact-job stamping rejects substituted pending bindings", async () => {
    const f = await authenticate(), id = "00000000-0000-4000-8000-000000000010";
    const snapshot: any = { job: { id, operation: "nucleus.nc2.host-roundtrip",
      target: "sandbox-in-process-nc2" }, digest: hash("J1"), state: "REQUESTED", localIntegrity: true };
    const pending: any = { envelope: { actionId: id, actionType: snapshot.job.operation,
      target: snapshot.job.target, payloadHashes: { pcmJob: snapshot.digest },
      context: { localRequester: { schema: "gp.pcm.local-requester.v1", accountId: A.id } } } };
    const context = createLocalApprovalContext(() => snapshot);
    expect(await context(f.req, pending, "approval:J1")).toMatchObject({
      localApprovalAuthority: { approverId: A.id, jobDigest: snapshot.digest },
    });
    pending.envelope.payloadHashes.pcmJob = hash("J2");
    await expect(context(f.req, pending, "approval:J1")).rejects.toThrow("approval_not_usable");
  });
  it("canonical dependency failure is unavailable, not an invalid approval verdict", async () => {
    const accounts = vi.fn(async () => A);
    const readers = createLocalApprovalReaders(async () => { throw Error("unavailable"); }, accounts);
    await expect(readers.live(A.id, "reference", hash("J1"))).rejects.toThrow("governance_store_unavailable");
    expect(accounts).not.toHaveBeenCalled();
  });
});
describe("duplicate-aware JSON fixtures", () => {
  it.each([
    '{"schema":1,"schema":1}', '{"error":{"code":"a","code":"b"}}',
    '{"effects":{"accountReads":0,"accountReads":1}}',
    '{"requestId":1,"request\\u0049d":2}', '{"a":1,}', '{}{}', '{"a":NaN}',
    '{"a":Infinity}', '{/* comment */}', '{"a":01}',
  ])("SC-J rejects invalid or duplicate JSON %#", raw => {
    expect(() => parseStrictJson(raw)).toThrow();
  });
  it("SC-J accepts nested distinct scopes and escaped strings, refuses explicit bounds", () => {
    expect(parseStrictJson('{"a":{"requestId":1},"b":{"requestId":2},"s":"a\\\\b\\"c"}'))
      .toMatchObject({ a: { requestId: 1 }, b: { requestId: 2 } });
    expect(() => parseStrictJson('{"a":1}', 6)).toThrow("request_too_large");
    expect(() => parseStrictJson('{"a":{"b":1}}', 100, 1)).toThrow();
  });
  it("SC-J pins actual default byte and nesting boundaries", () => {
    const exact = JSON.stringify({ a: "x".repeat(16376) });
    expect(Buffer.byteLength(exact)).toBe(16384);
    expect(() => parseStrictJson(exact)).not.toThrow();
    expect(() => parseStrictJson(JSON.stringify({ a: "x".repeat(16377) }))).toThrow("request_too_large");
    expect(() => parseStrictJson("[".repeat(24) + "0" + "]".repeat(24))).not.toThrow();
    expect(() => parseStrictJson("[".repeat(25) + "0" + "]".repeat(25))).toThrow();
  });
});
