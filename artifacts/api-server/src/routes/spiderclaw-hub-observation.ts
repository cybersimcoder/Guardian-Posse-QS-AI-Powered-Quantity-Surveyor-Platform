import { timingSafeEqual } from "node:crypto";
import { Router, type Request } from "express";
import { hubObservationStore } from "../services/spiderclawHubObservation.js";
import { GetSpiderclawHubObservationResponse } from "@workspace/api-zod";
import { readPairedObserver, type PairedReaderResult } from "../services/spiderclawObserverPairing.js";

export const HUB_OBSERVATION_PATH = "/api/spiderclaw/overwatch/latest-hub-check";
const validId = (value: string | undefined): value is string => Boolean(value && /^[A-Za-z0-9._:-]{2,128}$/.test(value));
export function localObservationHost() {
  return process.platform === "darwin" && process.arch === "arm64" &&
    process.env.SPIDERCLAW_LOCAL_COMMANDS === "1";
}
export function directLoopback(req: Request) {
  return ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress ?? "") &&
    /^(127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/.test(req.headers.host ?? "") &&
    !Object.keys(req.headers).some(key => key === "forwarded" || key.startsWith("x-forwarded-")) &&
    !req.headers.origin && !req.headers.cookie;
}

/** Exact-path, independent reader authentication before browser auth decoration.
 * No node/relay/admin credential fallback and no write or collection route.
 */
export function createHubObservationRouter(
  store = hubObservationStore,
  nativeHost = localObservationHost,
  configuration = () => ({
    token: process.env.SPIDERCLAW_OBSERVATION_READ_TOKEN,
    expiresAt: process.env.SPIDERCLAW_OBSERVATION_READ_EXPIRES_AT,
    hubId: process.env.GP_LOCAL_HUB_ID,
    credentialHubId: process.env.SPIDERCLAW_OBSERVATION_HUB_ID,
    // Reject accidental reuse of configured transport authority; never fall
    // back to any of these credentials to authenticate a reader.
    transportCredentials: [
      process.env.SPIDERCLAW_NODE_CREDENTIAL, process.env.GP_RELAY_SECRET,
      process.env.GP_RELAY_READ_SIGNING_KEY, process.env.RELAY_OPERATOR_KEY,
      process.env.PI_ENROLLMENT_TOKEN, process.env.KOJIE_API_KEY,
    ],
  }),
  now = Date.now,
  pairedReader?: (hubId: string, token: string | undefined, time: number) => Promise<PairedReaderResult>,
) {
  const router = Router({ strict: true, caseSensitive: true });
  router.all(HUB_OBSERVATION_PATH, async (req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    if (req.method !== "GET") { res.setHeader("Allow", "GET"); res.status(405).json({ error: "read_only_feed" }); return; }
    const config = configuration();
    // Keyless pairing authenticates the SAME existing store and exact native
    // route. It does not add another collection path or bypass directLoopback.
    if (!config.token && pairedReader) {
      if (!nativeHost() || !validId(config.hubId)) {
        res.status(503).json({ error: "observation_feed_not_configured" }); return;
      }
      if (!directLoopback(req) || req.url.includes("?") || req.headers["transfer-encoding"] ||
          (req.headers["content-length"] !== undefined && req.headers["content-length"] !== "0")) {
        res.status(403).json({ error: "same_device_read_required" }); return;
      }
      const supplied = req.headers.authorization?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1];
      if (supplied && config.transportCredentials.some(value => value && value === supplied)) {
        res.status(401).json({ error: "observation_read_denied" }); return;
      }
      const allowed = await pairedReader(config.hubId, supplied, now());
      if (allowed !== "allowed") {
        res.status(allowed === "denied" ? 401 : 503).json({ error: "observation_read_denied" }); return;
      }
      res.json(GetSpiderclawHubObservationResponse.parse({
        source: "spiderclaw", signedReceipt: false,
        sourceDetail: "existing-local-hub-health-service-probes",
        deviceScope: "same-device-hub-only", maxAgeMs: 60000,
        observation: store.read(config.hubId, now()),
      }));
      return;
    }
    if (!nativeHost() || !validId(config.hubId) || !validId(config.credentialHubId) ||
        !/^[A-Za-z0-9_-]{43}$/.test(config.token ?? "") ||
        !Number.isFinite(Date.parse(config.expiresAt ?? "")) ||
        config.transportCredentials.some(value => value && value === config.token)) {
      res.status(503).json({ error: "observation_feed_not_configured" }); return;
    }
    // No caller-selected project, owner, device, source, URL or request body.
    if (!directLoopback(req) || req.url.includes("?") || req.headers["transfer-encoding"] ||
        (req.headers["content-length"] !== undefined && req.headers["content-length"] !== "0") ||
        config.hubId !== config.credentialHubId) {
      res.status(403).json({ error: "same_device_read_required" }); return;
    }
    const supplied = req.headers.authorization?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1];
    if (!supplied || !timingSafeEqual(Buffer.from(supplied), Buffer.from(config.token!)) ||
        Date.parse(config.expiresAt!) <= now()) {
      res.status(401).json({ error: "observation_read_denied" }); return;
    }
    res.json(GetSpiderclawHubObservationResponse.parse({
      source: "spiderclaw", signedReceipt: false,
      sourceDetail: "existing-local-hub-health-service-probes",
      deviceScope: "same-device-hub-only", maxAgeMs: 60000,
      observation: store.read(config.hubId, now()),
    }));
  });
  return router;
}
export default createHubObservationRouter(undefined, undefined, undefined, undefined, readPairedObserver);
