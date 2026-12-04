import { Router, type Request } from "express";
import {
  CreateSpiderclawRemoteChallengeBody, RedeemSpiderclawRemoteChallengeBody,
  CreateSpiderclawRemoteChallengeResponse, RedeemSpiderclawRemoteChallengeResponse,
  GetSpiderclawRemoteObservationResponse,
} from "@workspace/api-zod";
import { getCloudSession } from "../lib/cloudSession.js";
import { verifyPlatformToken, verifyToken } from "../middleware/security.js";
import { localObservationHost } from "./spiderclaw-hub-observation.js";
import { hubObservationStore } from "../services/spiderclawHubObservation.js";
import {
  createRemoteObserverChallenge, redeemRemoteObserverChallenge,
  authorizeRemoteObserver, revokeRemoteObserverOwner, type RemoteObserverScope,
} from "../services/spiderclawRemoteObserver.js";

export const REMOTE_OBSERVER_PATH = "/api/spiderclaw/overwatch/remote-observer";

/** Installation opt-in, not a network-derived owner or an email ownership join. */
export function remoteObserverConfiguration(): RemoteObserverScope | null {
  const owner = process.env.SPIDERCLAW_REMOTE_OBSERVER_OWNER ?? "";
  const hubId = process.env.GP_LOCAL_HUB_ID ?? "";
  const api = process.env.SPIDERCLAW_REMOTE_OBSERVER_API ?? "";
  try {
    const url = new URL(api);
    if (!/^(clerk|platform):[A-Za-z0-9_-]{2,128}$/.test(owner) ||
        !/^[A-Za-z0-9._:-]{2,128}$/.test(hubId) || url.protocol !== "https:" ||
        url.pathname !== "/api" || url.search || url.hash || url.username || url.password ||
        api !== `${url.origin}/api`) return null;
    return { owner, hubId, api };
  } catch { return null; }
}

/** No raw email, caller-supplied subject, transport key, or local-operator fallback. */
export function remoteObserverOwner(req: Request): string | null {
  const bearer = req.get("Authorization")?.match(/^Bearer (\S+)$/)?.[1];
  const platform = bearer ? verifyPlatformToken(bearer) : null;
  if (platform?.localOperator || platform?.macOwner) return null;
  const exchanged = bearer ? verifyToken(bearer)?.verifiedClerkUserId : undefined;
  let clerk: string | null = null;
  try { clerk = getCloudSession(req).userId; } catch { /* no cloud decoration */ }
  const subjects = [platform ? `platform:${platform.userId}` : null,
    exchanged ? `clerk:${exchanged}` : null, clerk ? `clerk:${clerk}` : null].filter(Boolean);
  return subjects.length && subjects.every(value => value === subjects[0]) ? subjects[0]! : null;
}

/**
 * Never use Express's global trust-proxy setting as TLS evidence. An existing
 * same-host TLS gateway may be explicitly admitted by its installation owner;
 * its HTTP upstream must arrive on IP loopback, with exact single-value headers.
 * An arbitrary remote socket cannot assert this mode using forwarded headers.
 */
export function remoteObserverTls(req: Request) {
  if ((req.socket as { encrypted?: boolean }).encrypted) return true;
  if (process.env.SPIDERCLAW_REMOTE_OBSERVER_INGRESS !== "loopback-tls-proxy-v1" ||
      !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress ?? "") ||
      req.headers.forwarded || req.headers["x-forwarded-proto"] !== "https") return false;
  const forwardedHost = req.headers["x-forwarded-host"];
  return forwardedHost === undefined || forwardedHost === req.headers.host;
}

export function createRemoteObserverRouter(
  control: boolean,
  config = remoteObserverConfiguration,
  owner = remoteObserverOwner,
  tls = remoteObserverTls,
  nativeHost = localObservationHost,
  store = hubObservationStore,
) {
  const router = Router({ strict: true, caseSensitive: true });
  const paths = control ? ["challenge", "redeem", "owner-readers"] : ["reader"];
  for (const action of paths) router.all(`${REMOTE_OBSERVER_PATH}/${action}`, async (req, res): Promise<void> => {
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    const method = action === "reader" ? ["GET", "DELETE"] : action === "owner-readers" ? ["DELETE"] : ["POST"];
    if (!method.includes(req.method)) {
      res.setHeader("Allow", method.join(", ")); res.status(405).end(); return;
    }
    const scope = config();
    if (!nativeHost() || !scope) { res.status(503).json({ error: "remote_observer_not_enabled" }); return; }
    const origin = new URL(scope.api).origin;
    if (!tls(req) || req.headers.host !== new URL(origin).host || req.url.includes("?") ||
        (req.get("Origin") !== undefined && req.get("Origin") !== origin)) {
      res.status(403).json({ error: "remote_observer_destination_denied" }); return;
    }
    if (control) {
      if (req.get("Origin") !== origin || req.get("X-SpiderClaw-Pairing") !== "remote-reader-v1" ||
          owner(req) !== scope.owner) {
        res.status(403).json({ error: "authenticated_hub_owner_required" }); return;
      }
    } else if (req.headers.cookie || req.headers.origin || req.headers["transfer-encoding"] ||
        (req.headers["content-length"] !== undefined && req.headers["content-length"] !== "0")) {
      res.status(403).json({ error: "independent_remote_reader_required" }); return;
    }
    try {
      if (action === "challenge") {
        const parsed = CreateSpiderclawRemoteChallengeBody.safeParse(req.body);
        if (!parsed.success || Object.keys(req.body).some(k => !["proofSha256", "consent"].includes(k))) {
          res.status(400).json({ error: "invalid_remote_observer_intent" }); return;
        }
        const result = await createRemoteObserverChallenge(scope, parsed.data.proofSha256);
        res.status(201).json(CreateSpiderclawRemoteChallengeResponse.parse({
          ...result, expiresAt: new Date(result.expiresAt),
        })); return;
      }
      if (action === "redeem") {
        const parsed = RedeemSpiderclawRemoteChallengeBody.safeParse(req.body);
        if (!parsed.success || Object.keys(req.body).some(k => !["challenge", "proof"].includes(k))) {
          res.status(400).json({ error: "invalid_remote_observer_proof" }); return;
        }
        const result = await redeemRemoteObserverChallenge(scope, parsed.data.challenge, parsed.data.proof);
        if (!result) { res.status(403).json({ error: "remote_observer_challenge_denied" }); return; }
        res.status(201).json(RedeemSpiderclawRemoteChallengeResponse.parse({
          ...result, expiresAt: new Date(result.expiresAt),
        })); return;
      }
      if (action === "owner-readers") {
        if (req.headers["transfer-encoding"] || (req.headers["content-length"] && req.headers["content-length"] !== "0")) {
          res.status(400).end(); return;
        }
        await revokeRemoteObserverOwner(scope); res.status(204).end(); return;
      }
      const credential = req.get("Authorization")?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1];
      if (!credential || !await authorizeRemoteObserver(scope, credential, req.method === "DELETE")) {
        res.status(401).json({ error: "remote_observer_reader_denied" }); return;
      }
      if (req.method === "DELETE") { res.status(204).end(); return; }
      res.json(GetSpiderclawRemoteObservationResponse.parse({
        source: "spiderclaw", signedReceipt: false, deviceScope: "approved-remote-hub-only",
        api: scope.api, hubId: scope.hubId, maxAgeMs: 60000,
        observation: store.read(scope.hubId, Date.now()),
      }));
    } catch { res.status(503).json({ error: "remote_observer_unavailable" }); }
  });
  return router;
}
