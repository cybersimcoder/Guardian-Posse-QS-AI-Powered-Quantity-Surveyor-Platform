/**
 * Explicit browser-acceptance capability, not a global authentication policy.
 * No database, provider, service, or network imports. Composition owns readers.
 */
import jwt from "jsonwebtoken";
import { randomBytes } from "node:crypto";
import type { Request, RequestHandler, Response } from "express";
import { z } from "zod";

export const rejectionCodes = [
  "request_invalid", "client_authority_forbidden", "local_session_unusable",
  "local_account_not_authorized", "request_origin_forbidden", "route_unavailable",
  "resource_unavailable", "approval_not_usable", "admission_not_usable",
  "evidence_not_verifiable", "request_too_large", "local_authority_unavailable",
  "governance_store_unavailable", "evidence_publication_unconfirmed", "internal_boundary_failure",
] as const;
export type RejectionCode = typeof rejectionCodes[number];
export const rejectionStatus: Record<RejectionCode, number> = {
  request_invalid: 400, client_authority_forbidden: 400, local_session_unusable: 401,
  local_account_not_authorized: 403, request_origin_forbidden: 403, route_unavailable: 404,
  resource_unavailable: 404, approval_not_usable: 409, admission_not_usable: 409,
  evidence_not_verifiable: 409, request_too_large: 413, local_authority_unavailable: 503,
  governance_store_unavailable: 503, evidence_publication_unconfirmed: 503, internal_boundary_failure: 500,
};
export const publicRejection = z.object({
  schema: z.literal("gp.pcm.local-account-rejection.v1"),
  error: z.object({ code: z.enum(rejectionCodes), requestId: z.string().regex(/^rq_[a-f0-9]{32}$/) }).strict(),
}).strict();
const requests = new WeakMap<object, string>();
export function rejectLocal(req: Request, res: Response, code: RejectionCode) {
  principals.delete(req);
  delete (req as any).verifiedEmail; delete (req as any).verifiedIsAdmin;
  let requestId = requests.get(req);
  if (!requestId) { requestId = `rq_${randomBytes(16).toString("hex")}`; requests.set(req, requestId); }
  res.setHeader("Cache-Control", "no-store");
  if (rejectionStatus[code] === 401) res.setHeader("WWW-Authenticate", "Bearer");
  return res.status(rejectionStatus[code]).json({ schema: "gp.pcm.local-account-rejection.v1", error: { code, requestId } });
}
export class LocalAuthorityUnavailable extends Error {
  constructor() { super("local_authority_unavailable"); }
}
export class LocalApprovalDenied extends Error {
  constructor() { super("approval_not_usable"); }
}
export class GovernanceStoreUnavailable extends Error {
  constructor() { super("governance_store_unavailable"); }
}
export type Account = { id: string; email: string; name: string; role: string; active: boolean };
export type AccountReader = (id: string) => Promise<Account | null>;
export type LocalPrincipal = {
  schema: "gp.pcm.local-account-authority.v1";
  scope: "sandbox-pcm-host-review"; id: string; email: string; name: string;
  role: "admin" | "superAdmin"; issuedAt: number; expiresAt: number; checkedAt: number;
};
const principals = new WeakMap<object, LocalPrincipal>();
export const localPrincipal = (req: object) => principals.get(req);
const claims = z.object({
  sub: z.string().uuid(), email: z.string().email().max(160), name: z.string().min(1).max(200),
  role: z.string().min(1).max(40), source: z.literal("platform"),
  iat: z.number().int().nonnegative(), exp: z.number().int().positive(),
}).strict();
export async function readAccount(reader: AccountReader, id: string) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([reader(id), new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => reject(new LocalAuthorityUnavailable()), 3000);
    })]);
  } catch { throw new LocalAuthorityUnavailable(); }
  finally { if (timer) clearTimeout(timer); }
}
export function createLocalAccountAuthority(secret: string, reader: AccountReader,
  now: () => number = () => Math.floor(Date.now() / 1000)): RequestHandler {
  if (secret.length < 32) throw Error("explicit_local_session_key_required");
  return async (req, res, next) => {
    principals.delete(req);
    delete (req as any).verifiedEmail; delete (req as any).verifiedIsAdmin;
    let session: z.infer<typeof claims>;
    try {
      const header = req.headers.authorization;
      if (typeof header !== "string" || !/^Bearer [^\s]+$/.test(header)) throw Error();
      const time = now();
      session = claims.parse(jwt.verify(header.slice(7), secret, { algorithms: ["HS256"], clockTimestamp: time }));
      if (session.iat > time || session.exp <= time || session.exp <= session.iat ||
          session.exp - session.iat > 604800) throw Error();
    } catch { rejectLocal(req, res, "local_session_unusable"); return; }
    let account: Account | null;
    try { account = await readAccount(reader, session.sub); }
    catch { rejectLocal(req, res, "local_authority_unavailable"); return; }
    if (!account || account.id !== session.sub || account.active !== true || account.email !== session.email ||
        account.name !== session.name || account.role !== session.role) {
      rejectLocal(req, res, "local_session_unusable"); return;
    }
    if (account.role !== "admin" && account.role !== "superAdmin") {
      rejectLocal(req, res, "local_account_not_authorized"); return;
    }
    principals.set(req, Object.freeze({
      schema: "gp.pcm.local-account-authority.v1", scope: "sandbox-pcm-host-review",
      id: account.id, email: account.email, name: account.name, role: account.role,
      issuedAt: session.iat, expiresAt: session.exp, checkedAt: now(),
    }));
    (req as any).verifiedEmail = account.email;
    (req as any).verifiedIsAdmin = true;
    next();
  };
}

export const authorityStamp = z.object({
  schema: z.literal("gp.pcm.local-approval-stamp.v1"),
  scope: z.literal("sandbox-pcm-host-review"),
  approverId: z.string().uuid(), approverEmail: z.string().email().max(160),
  approverName: z.string().min(1).max(200), approverRole: z.enum(["admin", "superAdmin"]),
  jobId: z.string().uuid(), jobDigest: z.string().regex(/^[a-f0-9]{64}$/),
  reference: z.string().min(1).max(200),
  policyVersion: z.literal("gp.pcm.host-roundtrip.policy.v1"),
}).strict();
export type AuthorityStamp = z.infer<typeof authorityStamp>;
export function stampApproval(req: object, jobId: string, jobDigest: string, reference: string) {
  const actor = principals.get(req);
  if (!actor) throw Error("local_principal_required");
  return authorityStamp.parse({
    schema: "gp.pcm.local-approval-stamp.v1", scope: actor.scope,
    approverId: actor.id, approverEmail: actor.email, approverName: actor.name, approverRole: actor.role,
    jobId, jobDigest, reference, policyVersion: "gp.pcm.host-roundtrip.policy.v1",
  });
}
export async function currentApprover(reader: AccountReader, stamp: AuthorityStamp) {
  const account = await readAccount(reader, stamp.approverId);
  return !!account && account.id === stamp.approverId && account.active === true &&
    account.email === stamp.approverEmail && account.name === stamp.approverName &&
    account.role === stamp.approverRole && ["admin", "superAdmin"].includes(account.role);
}
