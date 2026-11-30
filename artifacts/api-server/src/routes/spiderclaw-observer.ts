import { Router } from "express";
import { directLoopback, localObservationHost } from "./spiderclaw-hub-observation.js";
import { pairObserver, unpairObserver } from "../services/spiderclawObserverPairing.js";

export const OBSERVER_PAIR_PATH = "/api/spiderclaw/overwatch/observer/pair";
// First local caller wins, as in canonical PR 155. Pair before running
// untrusted local programs. This grants only the existing read-only feed.
export function createSpiderClawObserverRouter(
  nativeHost = localObservationHost,
  hubIdentity = () => process.env.GP_LOCAL_HUB_ID ?? "",
  managedReader = () => Boolean(process.env.SPIDERCLAW_OBSERVATION_READ_TOKEN),
) {
  const router = Router({ strict: true, caseSensitive: true });
  router.all(OBSERVER_PAIR_PATH, async (req, res): Promise<void> => {
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    if (!["POST", "DELETE"].includes(req.method)) {
      res.setHeader("Allow", "POST, DELETE"); res.status(405).end(); return;
    }
    const hubId = hubIdentity();
    if (!nativeHost() || !/^[A-Za-z0-9._:-]{2,128}$/.test(hubId)) {
      res.status(503).json({ error: "observer_pairing_not_configured" }); return;
    }
    if (!directLoopback(req) || req.get("X-SpiderClaw-Pairing") !== "jacob") {
      res.status(403).json({ error: "desktop_app_pairing_required" }); return;
    }
    if (req.url.includes("?") || req.headers["transfer-encoding"] ||
        (req.headers["content-length"] !== undefined && req.headers["content-length"] !== "0")) {
      res.status(400).json({ error: "pairing_does_not_accept_parameters" }); return;
    }
    try {
      if (req.method === "DELETE") {
        const token = req.get("Authorization")?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1];
        if (!(await unpairObserver(hubId, token))) { res.status(401).json({ error: "observation_reader_required" }); return; }
        res.status(204).end(); return;
      }
      if (managedReader()) {
        res.status(409).json({ error: "observer_managed_configuration_present" }); return;
      }
      const result = await pairObserver(hubId);
      if (result.kind === "already-paired") { res.status(409).json({ error: "observer_already_paired" }); return; }
      if (result.kind !== "paired") { res.status(503).json({ error: "observer_pairing_not_configured" }); return; }
      res.status(201).json({ credential: result.credential, credentialType: result.credentialType, expiresAt: result.expiresAt });
    } catch { res.status(503).json({ error: "observer_pairing_unavailable" }); }
  });
  return router;
}
export default createSpiderClawObserverRouter();
