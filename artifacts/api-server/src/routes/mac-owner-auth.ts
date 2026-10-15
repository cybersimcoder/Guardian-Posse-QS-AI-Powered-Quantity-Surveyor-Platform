import { Router, type Request } from "express";
import { randomBytes, randomUUID, verify } from "node:crypto";
import { db, platformUsersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { macOwnerProtocol } from "../lib/macOwnerAccess.js";
import { isLocalOperatorRequest, localOperatorRuntimeEnabled } from "../lib/localOperatorAccess.js";
import { generateMacOwnerToken, verifyPlatformToken } from "../middleware/security.js";

type Owner = { id: string; email: string; name: string; role: string; active: boolean };
type Challenge = { id: string; nonce: string; installationId: string; keyId: string; targetOrigin: string; expiresAt: number };
type Grant = { ownerId: string; installationId: string; keyId: string; targetOrigin: string; expiresAt: number };
type Dependencies = {
  enabled: () => boolean; pin: () => any; now: () => number;
  owner: (id: string) => Promise<Owner | undefined>;
  issue: (owner: Owner, pin: any) => string;
  verifySession?: typeof verifyPlatformToken;
};
const defaults: Dependencies = {
  enabled: localOperatorRuntimeEnabled, pin: () => macOwnerProtocol.readPin(), now: Date.now,
  owner: async id => (await db.select().from(platformUsersTable).where(eq(platformUsersTable.id, id)))[0],
  issue: generateMacOwnerToken,
};

/** Per-process single-use challenges: restart discards grants, never restores them. */
export function createMacOwnerRouter(deps: Dependencies = defaults) {
  const router = Router();
  const challenges = new Map<string, Challenge>();
  const grants = new Map<string, Grant>();
  const prune = () => {
    for (const [id, c] of challenges) if (c.expiresAt <= deps.now()) challenges.delete(id);
    for (const [id, g] of grants) if (g.expiresAt <= deps.now()) grants.delete(id);
  };
  const owner = async (id: string) => {
    const u = await deps.owner(id);
    if (!u?.active || u.id !== id || !["admin", "superAdmin"].includes(u.role)) throw Error("Owner account unavailable or no longer an administrator.");
    return u;
  };
  const pin = (req: Request) => {
    if (!deps.enabled() || !isLocalOperatorRequest(req)) throw Error("Native Mac owner unlock requires direct loopback.");
    return deps.pin();
  };
  const target = (value: unknown, p: any) => {
    if (typeof value !== "string") throw Error("A target origin is required.");
    const origin = macOwnerProtocol.origin(value);
    if (!p.allowedOrigins.includes(origin)) throw Error("Target application origin is not enrolled.");
    return origin;
  };
  const grant = (u: Owner, p: any, origin: string) => {
    prune();
    if (grants.size >= 128) throw Error("Owner handoff capacity reached.");
    const code = randomBytes(32).toString("base64url");
    grants.set(code, { ownerId: u.id, installationId: p.installationId,
      keyId: p.keyId, targetOrigin: origin, expiresAt: deps.now() + 60_000 });
    return { code, expiresIn: 60 };
  };
  router.use("/platform/mac-owner", (_req, res, next) => { res.setHeader("Cache-Control", "no-store"); next(); });
  router.post("/platform/mac-owner/challenge", async (req, res) => {
    try {
      const p = pin(req);
      const origin = target(req.body?.targetOrigin, p);
      await owner(p.ownerUserId);
      prune();
      if (challenges.size >= 128) throw Error("Owner challenge capacity reached.");
      const c = { id: randomUUID(), nonce: randomBytes(32).toString("base64url"),
        installationId: p.installationId, keyId: p.keyId, targetOrigin: origin, expiresAt: deps.now() + 30_000 };
      challenges.set(c.id, c);
      res.json({ challenge: c });
    } catch { res.status(403).json({ error: "mac_owner_unavailable", message: "Use the enrolled Mac owner's native launcher; existing accounts are unchanged." }); }
  });
  router.post("/platform/mac-owner/prove", async (req, res) => {
    try {
      const p = pin(req);
      const c = challenges.get(req.body?.id);
      if (!c) throw Error("Unknown challenge.");
      // Consume BEFORE signature checks or async work. Parallel/replayed requests fail.
      challenges.delete(c.id);
      if (c.expiresAt <= deps.now() || c.installationId !== p.installationId || c.keyId !== p.keyId ||
          typeof req.body?.signature !== "string" || !/^[A-Za-z0-9_-]{86}$/.test(req.body.signature) ||
          !verify(null, macOwnerProtocol.message(c), p.publicKey, Buffer.from(req.body.signature, "base64url")))
        throw Error("Invalid owner proof.");
      const u = await owner(p.ownerUserId);
      res.json(grant(u, p, c.targetOrigin));
    } catch { res.status(403).json({ error: "mac_owner_proof_refused" }); }
  });
  router.post("/platform/mac-owner/claim", async (req, res) => {
    try {
      const p = pin(req);
      if (req.headers["x-gp-local-operator"] !== "1" || typeof req.headers.origin !== "string")
        throw Error("Browser claim requires explicit local origin.");
      const g = grants.get(req.body?.code);
      if (!g) throw Error("Unknown handoff.");
      // Consume before awaiting account lookup or issuing an authenticated session.
      grants.delete(req.body.code);
      if (g.expiresAt <= deps.now() || g.installationId !== p.installationId ||
          g.keyId !== p.keyId || g.ownerId !== p.ownerUserId ||
          macOwnerProtocol.origin(req.headers.origin) !== g.targetOrigin)
        throw Error("Handoff origin or owner changed.");
      const u = await owner(g.ownerId);
      res.json({ token: deps.issue(u, p), user: { id: u.id, email: u.email, name: u.name,
        role: u.role, identityKind: "authenticated-local-owner" } });
    } catch { res.status(403).json({ error: "mac_owner_handoff_refused", message: "Reopen this application with the enrolled native owner launcher." }); }
  });
  router.post("/platform/mac-owner/transfer", async (req, res) => {
    try {
      const p = pin(req);
      const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
      const session = token ? (deps.verifySession || verifyPlatformToken)(token) : null;
      if (!session || !session.macOwner || session.userId !== p.ownerUserId) throw Error("Owner session required.");
      const u = await owner(p.ownerUserId);
      if (u.role !== session.role || u.email !== session.email || u.name !== session.name) throw Error("Owner account changed.");
      res.json(grant(u, p, target(req.body?.targetOrigin, p)));
    } catch { res.status(403).json({ error: "mac_owner_transfer_refused" }); }
  });
  router.post("/platform/mac-owner/renew", async (req, res) => {
    try {
      const p = pin(req);
      const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
      const session = token ? (deps.verifySession || verifyPlatformToken)(token) : null;
      if (!session?.macOwner || session.userId !== p.ownerUserId) throw Error("Owner session required.");
      const u = await owner(p.ownerUserId);
      if (u.role !== session.role || u.email !== session.email || u.name !== session.name) throw Error("Owner account changed.");
      res.json({ token: deps.issue(u, p) });
    } catch { res.status(403).json({ error: "mac_owner_renew_refused" }); }
  });
  return router;
}
