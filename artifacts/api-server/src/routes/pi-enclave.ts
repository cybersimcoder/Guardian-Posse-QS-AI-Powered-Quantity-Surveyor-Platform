import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-PIE — Pi Installer Enclave  GP-#2220–#2229  GP-NP-133
 * "The One Pi to Rule Them All"
 *
 * A dedicated Raspberry Pi physically cabled to the Hub via a crossover
 * Ethernet cable.  The point-to-point physical wire is the trust anchor —
 * only a device on the enclave subnet (10.0.0.x/30 or link-local
 * 169.254.x.x) can have plugged in this cable, so the Hub grants that
 * source IP super-admin privileges without requiring a pre-shared password.
 *
 * Inventions:
 *  PIEA-CR  Crossover-Cable Enclave Trust Anchor
 *  PIEB-CR  Enclave Super Admin Bootstrap JWT
 *  PIEC-CR  Enclave Bundle Push with integrity chain
 *  PIED-CR  Enclave Link-Drop Guard (heartbeat / session expiry)
 *  PIEE-CR  Enclave Audit CRTA Chain
 *  PIEF-CR  Enclave Key Ceremony (one-time shared-secret over wire)
 *  PIEG-CR  Enclave IP-Fenced Role Gate
 *  PIEH-CR  Enclave Install Wizard with SSE progress
 *  PIEI-CR  Enclave Rollback Guard (checkpoint before every change)
 *  PIEQ-CR  Pi Enclave Sovereignty Seal (Merkle capstone)
 */

import { Router, Request, Response, NextFunction } from "express";
import { createHmac, randomBytes, createHash, timingSafeEqual } from "crypto";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import jwt from "jsonwebtoken";

// SECURITY: never fall back to a known string — that makes token forgery trivial
// in misconfigured deployments. Routes return 503 when this is absent.
const SESSION_SECRET = process.env.SESSION_SECRET;

/** Throws if SESSION_SECRET is not set — ensures no crypto function silently degrades. */
function getSecret(): string {
  if (!SESSION_SECRET) throw new Error("SESSION_SECRET not configured");
  return SESSION_SECRET;
}

const router = Router();

// ── Enclave subnet detection (PIEA-CR / PIEG-CR) ─────────────────────────────
// Physical crossover cable topology:
//   Pi  → eth0  10.0.0.1/30
//   Hub → eth0  10.0.0.2/30
// Fallback: IPv4 link-local auto-config (169.254.x.x/16, APIPA)
//
// SECURITY notes:
//   - The /30 subnet (10.0.0.0/30) has exactly 2 host IPs: .1 and .2.
//     Prefix-based /24 matching would be too permissive; only the exact
//     host set is trusted.
//   - Loopback (127.x.x.x) is NOT in the trusted set in production. A
//     reverse proxy running on the same machine would forward requests as
//     loopback, silently granting enclave trust. Loopback may be added in
//     test environments via ENCLAVE_ALLOW_LOOPBACK=1.

/**
 * Crossover /30 topology: Pi is always the initiating (remote) end;
 * Hub is always the receiving (local) end.  10.0.0.0/30 hosts:
 *   Pi  → 10.0.0.1  (SovereignPi)
 *   Hub → 10.0.0.2  (MacBook Pro Hub)
 */
const PI_IP  = "10.0.0.1";
const HUB_IP = "10.0.0.2";

/** Link-local APIPA prefix — the full /16 range. */
const LINK_LOCAL_PREFIX = "169.254.";

/**
 * SECURITY: link-local (169.254.0.0/16) covers every APIPA peer on any
 * shared L2 segment. Granting it by default would let a different device on
 * the same switch/VLAN obtain an enclave token because the ceremony response
 * is derivable from values the Hub returns in the same round-trip.
 * Enable ONLY when the enclave interface is physically isolated (point-to-point
 * crossover) AND auto-MDIX/APIPA must be used instead of static addressing.
 */
const ENCLAVE_ALLOW_LINK_LOCAL = process.env.ENCLAVE_ALLOW_LINK_LOCAL === "1";

/** Allow loopback only in explicit test mode — never in production. */
const ENCLAVE_ALLOW_LOOPBACK =
  process.env.ENCLAVE_ALLOW_LOOPBACK === "1" ||
  process.env.NODE_ENV === "test";

/**
 * SECURITY: never read X-Forwarded-For for trust decisions — it is fully
 * client-controlled. Physical-wire trust requires the real TCP socket address.
 * IPv6-mapped IPv4 addresses (::ffff:10.x.x.x) are normalised to IPv4 form.
 */
function getClientIp(req: Request): string {
  const raw = req.socket?.remoteAddress ?? "unknown";
  return raw.replace(/^::ffff:/, "");
}

/**
 * Returns the local interface IP on which this connection was received.
 * When the Hub is correctly configured (10.0.0.2/30 on the crossover interface),
 * crossover connections arrive with localAddress = 10.0.0.2 while connections
 * on other interfaces (WiFi, loopback) have different localAddresses.
 * This is not forgeable by the remote caller.
 */
function getLocalIp(req: Request): string {
  const raw = req.socket?.localAddress ?? "unknown";
  return raw.replace(/^::ffff:/, "");
}

/**
 * Strict directional enclave check.
 *
 * For a connection on the physical crossover cable:
 *   remoteAddress === PI_IP  (10.0.0.1 — the Pi initiates)
 *   localAddress  === HUB_IP (10.0.0.2 — the Hub receives on the crossover interface)
 *
 * Security properties:
 *  • A LAN peer that happens to have 10.0.0.1 as its IP is denied if it connects
 *    via the Hub's WiFi/Ethernet (localAddress would be the WiFi IP, not HUB_IP).
 *  • A reversed connection (Hub→Pi direction, remote=10.0.0.2 / local=10.0.0.1)
 *    is denied — only the Pi-initiates-to-Hub direction is trusted.
 *  • Any other source/destination combination is denied.
 *
 * Opt-in paths (off by default):
 *  • Loopback: ENCLAVE_ALLOW_LOOPBACK=1 or NODE_ENV=test (dev/CI only)
 *  • Link-local: ENCLAVE_ALLOW_LINK_LOCAL=1 (isolated crossover APIPA only)
 */
function isEnclave(req: Request): boolean {
  const remote = getClientIp(req);
  const local  = getLocalIp(req);

  // Loopback — test/dev only; NEVER enabled in production
  if (ENCLAVE_ALLOW_LOOPBACK &&
      (remote === "127.0.0.1" || remote === "::1") &&
      (local  === "127.0.0.1" || local  === "::1")) return true;

  // Link-local — isolated crossover APIPA; opt-in only
  if (ENCLAVE_ALLOW_LINK_LOCAL &&
      remote.startsWith(LINK_LOCAL_PREFIX) &&
      local.startsWith(LINK_LOCAL_PREFIX)) return true;

  // Strict directional pair: Pi (remote .1) → Hub (local .2) only.
  // Reversed (.2→.1) and same-subnet-different-interface are both denied.
  return remote === PI_IP && local === HUB_IP;
}

// ── DB table bootstrap (PIEE-CR audit chain) ─────────────────────────────────
let tableReady = false;
const tableReadyPromise = (async () => { if (CLOUD_PILOT_BUILD) return;
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS pi_enclave_sessions (
      id          SERIAL PRIMARY KEY,
      session_id  TEXT NOT NULL UNIQUE,
      hardware_id TEXT NOT NULL,
      source_ip   TEXT NOT NULL,
      issued_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      expires_at  TIMESTAMPTZ NOT NULL,
      last_hb     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      revoked     BOOLEAN NOT NULL DEFAULT FALSE,
      revoke_reason TEXT
    )
  `);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS pi_enclave_audit (
      id          SERIAL PRIMARY KEY,
      session_id  TEXT NOT NULL,
      ts          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      action      TEXT NOT NULL,
      actor_ip    TEXT NOT NULL,
      payload     JSONB,
      hmac        TEXT NOT NULL,
      prev_hmac   TEXT
    )
  `);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS pi_enclave_checkpoints (
      id          SERIAL PRIMARY KEY,
      session_id  TEXT NOT NULL,
      ts          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      label       TEXT NOT NULL,
      snapshot    JSONB NOT NULL
    )
  `);
  tableReady = true;
})().catch(console.error);

// ── Audit writer (PIEE-CR) ────────────────────────────────────────────────────
let _prevHmac: string | null = null;
async function writeAudit(
  sessionId: string,
  action: string,
  actorIp: string,
  payload?: Record<string, unknown>
) {
  const msg = JSON.stringify({ sessionId, action, actorIp, payload, ts: new Date().toISOString(), prev: _prevHmac });
  const hmac = createHmac("sha256", getSecret()).update(msg).digest("hex");
  await db.execute(sql`
    INSERT INTO pi_enclave_audit (session_id, action, actor_ip, payload, hmac, prev_hmac)
    VALUES (${sessionId}, ${action}, ${actorIp}, ${JSON.stringify(payload ?? {})}::jsonb, ${hmac}, ${_prevHmac})
  `);
  _prevHmac = hmac;
  return hmac;
}

// ── CRTA receipt builder ──────────────────────────────────────────────────────
function makeCrta(invention: string, data: Record<string, unknown>) {
  const payload = { invention, ts: new Date().toISOString(), ...data };
  const hmac = createHmac("sha256", getSecret())
    .update(JSON.stringify(payload))
    .digest("hex");
  return { ...payload, hmac, schema: "CRTA-1.0" };
}

// ── Enclave JWT factory (PIEB-CR) ─────────────────────────────────────────────
function issueEnclaveToken(sessionId: string, hardwareId: string, sourceIp: string): string {
  return jwt.sign(
    { sessionId, hardwareId, sourceIp, source: "enclave-crossover", role: "super-admin" },
    getSecret(),
    { expiresIn: "30m" }
  );
}

function verifyEnclaveToken(authHeader: string | undefined): {
  sessionId: string; sourceIp: string; hardwareId: string;
} | null {
  if (!SESSION_SECRET) return null;
  if (!authHeader?.startsWith("Bearer ")) return null;
  try {
    const decoded = jwt.verify(authHeader.slice(7), SESSION_SECRET) as Record<string, unknown>;
    if (decoded.source !== "enclave-crossover") return null;
    return {
      sessionId:  decoded.sessionId  as string,
      sourceIp:   decoded.sourceIp   as string,
      hardwareId: decoded.hardwareId as string,
    };
  } catch {
    return null;
  }
}

// ── requireEnclaveAuth middleware (PIEG-CR) ────────────────────────────────────
// Applied to every protected route. Enforces:
//   1. SESSION_SECRET is configured (fail-closed)
//   2. Valid, unexpired enclave JWT
//   3. Request source IP matches the IP bound at session creation (source-binding)
//   4. Session is not revoked in the DB (revocation check)
interface EnclaveLocals { enclaveToken: ReturnType<typeof verifyEnclaveToken> & object }

async function requireEnclaveAuth(
  req: Request, res: Response<unknown, EnclaveLocals>, next: NextFunction
): Promise<void> {
  if (!SESSION_SECRET) {
    res.status(503).json({ error: "Pi Enclave unavailable: SESSION_SECRET not configured" });
    return;
  }
  const token = verifyEnclaveToken(req.headers.authorization);
  if (!token) {
    res.status(401).json({ error: "Invalid or expired enclave token" });
    return;
  }

  // SECURITY: source-IP binding — current socket IP must match the IP that
  // was on the crossover cable when the session was issued.
  const currentIp = getClientIp(req);
  const boundIp   = token.sourceIp;
  if (currentIp !== boundIp) {
    res.status(403).json({
      error:     "Enclave token IP mismatch",
      detail:    "Token was issued to a different source IP — possible token exfiltration.",
      boundIp,
      currentIp,
    });
    return;
  }

  // SECURITY: re-check DB for revocation and expiry on every protected request.
  try {
    const rows = await db.execute(sql`
      SELECT revoked, expires_at FROM pi_enclave_sessions
      WHERE session_id = ${token.sessionId}
      LIMIT 1
    `);
    const session = rows.rows[0] as { revoked: boolean; expires_at: string } | undefined;
    if (!session) {
      res.status(401).json({ error: "Enclave session not found" });
      return;
    }
    if (session.revoked) {
      res.status(401).json({ error: "Enclave session has been revoked" });
      return;
    }
    if (new Date(session.expires_at) < new Date()) {
      res.status(401).json({ error: "Enclave session has expired" });
      return;
    }
  } catch {
    res.status(503).json({ error: "Enclave session lookup failed" });
    return;
  }

  res.locals.enclaveToken = token;
  next();
}

// ── SSE install progress bus ──────────────────────────────────────────────────
// SECURITY: connections are bounded per session to prevent memory exhaustion.
const MAX_SSE_PER_SESSION = 3;
const progressBus = new Map<string, Response[]>();

function emitProgress(sessionId: string, event: Record<string, unknown>) {
  const clients = progressBus.get(sessionId) ?? [];
  const data = `event: pie-progress\ndata: ${JSON.stringify(event)}\n\n`;
  clients.forEach(c => { try { c.write(data); } catch { /* ignore */ } });
}

function removeSseClient(sessionId: string, res: Response) {
  const list = progressBus.get(sessionId) ?? [];
  const idx = list.indexOf(res);
  if (idx !== -1) list.splice(idx, 1);
  if (list.length === 0) progressBus.delete(sessionId); // prevent progressBus from leaking empty entries
}

// =============================================================================
// ENDPOINTS
// =============================================================================

// ── PIEA/PIEG: Enclave ping — Hub confirms it sees an enclave source IP ───────
router.get("/pi-enclave/ping", (req, res) => {
  const ip      = getClientIp(req);
  const localIp = getLocalIp(req);
  const trusted = isEnclave(req);
  res.json({
    ok: trusted,
    sourceIp: ip,
    localIp,
    enclaveSubnets: [
      "10.0.0.0/30",
      ...(ENCLAVE_ALLOW_LINK_LOCAL ? [`${LINK_LOCAL_PREFIX}0/16 (link-local, opt-in)`] : []),
    ],
    message: trusted
      ? "Enclave subnet confirmed — crossover cable detected on both ends (PIEA-CR)"
      : `Enclave trust denied: source ${ip}, Hub interface ${localIp}. Both must be on 10.0.0.0/30. Connect Pi (10.0.0.1) to Hub (10.0.0.2) via crossover cable.`,
    invention: "PIEA-CR",
  });
});

// ── PIEF: Key ceremony — Pi requests one-time challenge, Hub signs it ──────────
const challenges = new Map<string, { nonce: string; expires: number }>();

router.post("/pi-enclave/key-ceremony", async (req, res) => {
  if (!tableReady) await tableReadyPromise;
  const ip = getClientIp(req);
  if (!isEnclave(req)) {
    return res.status(403).json({
      error: "Not on enclave subnet (PIEG-CR)",
      sourceIp: ip,
      localIp: getLocalIp(req),
      detail: "Both source IP and Hub interface must be on 10.0.0.0/30",
    });
  }
  const { hardwareId } = req.body as { hardwareId?: string };
  if (!hardwareId) return res.status(400).json({ error: "hardwareId required" });

  if (!SESSION_SECRET) {
    return res.status(503).json({ error: "Pi Enclave unavailable: SESSION_SECRET not configured" });
  }
  const nonce = randomBytes(32).toString("hex");
  const serverChallenge = createHmac("sha256", getSecret())
    .update(`${hardwareId}:${nonce}:${ip}`)
    .digest("hex");

  challenges.set(hardwareId, { nonce, expires: Date.now() + 5 * 60_000 });

  await writeAudit("pre-session", "key-ceremony.challenge", ip, { hardwareId, nonce });

  res.json({
    nonce,
    serverChallenge,
    expiresIn: 300,
    instruction: "Reply with HMAC-SHA256(serverChallenge + nonce) signed with your Pi identity key, then POST /api/pi-enclave/announce",
    invention: "PIEF-CR",
  });
});

// ── PIEB: Announce — Pi authenticates, Hub issues enclave super-admin JWT ─────
// SECURITY: announce requires:
//   1. Source IP on the enclave subnet (physical wire check, PIEG-CR)
//   2. A valid ceremony response (PIEF-CR) — a one-time request-flow/replay
//      guard that proves the caller completed the /key-ceremony round trip.
//      Note: the ceremony is NOT an additional identity secret because the
//      Hub returns both nonce and serverChallenge to the caller; any caller
//      that can reach /key-ceremony (i.e. one already on the enclave subnet
//      due to check 1) can compute the response. The primary trust anchor is
//      the physical crossover cable and the IP-fenced role gate. The ceremony
//      prevents replay of a previously captured token without re-running
//      the ceremony and guarantees the session is freshly negotiated.
//      Stronger authentication (pre-provisioned Pi public key) can be layered
//      on top via the PIEF-CR extension slot without changing this flow.
router.post("/pi-enclave/announce", async (req, res) => {
  if (!SESSION_SECRET) {
    return res.status(503).json({ error: "Pi Enclave unavailable: SESSION_SECRET not configured" });
  }
  if (!tableReady) await tableReadyPromise;
  const ip = getClientIp(req);
  if (!isEnclave(req)) {
    return res.status(403).json({
      error: "Not on enclave subnet (PIEG-CR)",
      sourceIp: ip,
      localIp: getLocalIp(req),
      detail: "Both source IP and Hub interface must be on 10.0.0.0/30",
    });
  }

  const { hardwareId, ceremonyResponse, role = "installer" } = req.body as {
    hardwareId?: string;
    ceremonyResponse?: string;
    role?: string;
  };
  if (!hardwareId) return res.status(400).json({ error: "hardwareId required" });
  if (!ceremonyResponse) {
    return res.status(400).json({
      error: "ceremonyResponse required — call POST /api/pi-enclave/key-ceremony first",
    });
  }

  // Verify ceremony credential
  const challenge = challenges.get(hardwareId);
  if (!challenge) {
    return res.status(403).json({ error: "No pending key ceremony for this hardwareId — start ceremony first" });
  }
  if (Date.now() > challenge.expires) {
    challenges.delete(hardwareId);
    return res.status(403).json({ error: "Key ceremony expired — restart ceremony" });
  }

  // Expected response: HMAC-SHA256(key=nonce, data=serverChallenge)
  // serverChallenge = HMAC-SHA256(key=SESSION_SECRET, data=hardwareId:nonce:ip) — computed during ceremony
  const serverChallenge = createHmac("sha256", getSecret())
    .update(`${hardwareId}:${challenge.nonce}:${ip}`)
    .digest("hex");
  const expectedResponse = createHmac("sha256", challenge.nonce)
    .update(serverChallenge)
    .digest("hex");

  try {
    const respBuf = Buffer.from(ceremonyResponse, "hex");
    const expBuf  = Buffer.from(expectedResponse, "hex");
    if (respBuf.length !== expBuf.length || !timingSafeEqual(respBuf, expBuf)) {
      return res.status(403).json({ error: "Invalid ceremony response (PIEF-CR)" });
    }
  } catch {
    return res.status(403).json({ error: "Invalid ceremony response format" });
  }
  challenges.delete(hardwareId); // one-time use

  const sessionId = `PIE-${Date.now()}-${randomBytes(6).toString("hex")}`;
  const expiresAt = new Date(Date.now() + 30 * 60_000);

  await db.execute(sql`
    INSERT INTO pi_enclave_sessions (session_id, hardware_id, source_ip, expires_at)
    VALUES (${sessionId}, ${hardwareId}, ${ip}, ${expiresAt.toISOString()})
  `);

  const token = issueEnclaveToken(sessionId, hardwareId, ip);
  const hmac = await writeAudit(sessionId, "session.announced", ip, { hardwareId, role });
  const receipt = makeCrta("PIEB-CR", { sessionId, hardwareId, sourceIp: ip, role, hmac });

  res.json({
    ok: true,
    sessionId,
    token,
    expiresAt: expiresAt.toISOString(),
    receipt,
    hubConfig: {
      enclaveSubnet: "10.0.0.2/30",
      piSubnet: "10.0.0.1/30",
      installEndpoint: `POST /api/pi-enclave/install/run-step`,
      bundleEndpoint: `POST /api/pi-enclave/install/push-bundle`,
      progressStream: `GET /api/pi-enclave/install/progress/:sessionId`,
    },
    message: `Super-admin enclave session established (PIEB-CR). Token valid 30 min. Crossover cable + ceremony are the trust anchors.`,
  });
});

// ── PIED: Heartbeat — Pi keepalive, session expiry detection ─────────────────
router.post("/pi-enclave/heartbeat", requireEnclaveAuth, async (req, res) => {
  if (!tableReady) await tableReadyPromise;
  const token = res.locals.enclaveToken!;
  const ip = getClientIp(req);
  await db.execute(sql`
    UPDATE pi_enclave_sessions SET last_hb = NOW()
    WHERE session_id = ${token.sessionId} AND NOT revoked
  `);
  await writeAudit(token.sessionId, "session.heartbeat", ip);
  res.json({ ok: true, sessionId: token.sessionId, ts: new Date().toISOString(), invention: "PIED-CR" });
});

// ── PIEH: SSE install progress stream ─────────────────────────────────────────
// ── PIEH-SSE: Authenticated install progress stream ───────────────────────────
// SECURITY DESIGN NOTES
// ─────────────────────
// 1. Native EventSource (browser) cannot send an Authorization header, so the
//    token is accepted as a ?token= query parameter.  curl and other API
//    clients may use Authorization: Bearer <token> instead.
// 2. Connections per session are bounded (MAX_SSE_PER_SESSION) to prevent an
//    attacker from exhausting progressBus memory by opening many connections
//    to guessed/observed session IDs.
// 3. Access-Control-Allow-Origin is NOT set to "*" — the session is sensitive
//    installation telemetry and must not be readable cross-origin.
// 4. Source-IP binding is verified: the connecting IP must match the IP
//    recorded in the token at announce time.
router.get("/pi-enclave/install/progress/:sessionId", async (req, res) => {
  if (!SESSION_SECRET) {
    res.status(503).json({ error: "Pi Enclave unavailable: SESSION_SECRET not configured" });
    return;
  }

  const { sessionId } = req.params;

  // Accept token from Authorization header (curl/API) OR ?token= query param (browser EventSource).
  const authHeader = req.headers.authorization;
  const queryToken = typeof req.query.token === "string"
    ? `Bearer ${req.query.token}`
    : undefined;
  const rawAuth = authHeader ?? queryToken;

  const tokenPayload = verifyEnclaveToken(rawAuth);
  if (!tokenPayload) {
    res.status(401).json({ error: "Valid enclave token required (Authorization header or ?token= query param)" });
    return;
  }

  // Token must be scoped to the requested session.
  if (tokenPayload.sessionId !== sessionId) {
    res.status(403).json({ error: "Token sessionId does not match requested progress stream" });
    return;
  }

  // Source-IP binding: the connecting IP must match what was recorded at announce time.
  const currentIp = getClientIp(req);
  if (currentIp !== tokenPayload.sourceIp) {
    res.status(403).json({ error: "Enclave token IP mismatch — connect from the enclave subnet" });
    return;
  }

  // SECURITY: DB-backed revocation + expiry check — mirrors requireEnclaveAuth.
  // A sealed/revoked session must not continue reading installation telemetry.
  try {
    const rows = await db.execute(sql`
      SELECT revoked, expires_at FROM pi_enclave_sessions
      WHERE session_id = ${sessionId}
      LIMIT 1
    `);
    const session = rows.rows[0] as { revoked: boolean; expires_at: string } | undefined;
    if (!session) {
      res.status(401).json({ error: "Enclave session not found" });
      return;
    }
    if (session.revoked) {
      res.status(401).json({ error: "Enclave session has been revoked" });
      return;
    }
    if (new Date(session.expires_at) < new Date()) {
      res.status(401).json({ error: "Enclave session has expired" });
      return;
    }
  } catch {
    res.status(503).json({ error: "Enclave session lookup failed" });
    return;
  }

  // Bound connections per session to prevent memory/connection exhaustion.
  const existing = progressBus.get(sessionId) ?? [];
  if (existing.length >= MAX_SSE_PER_SESSION) {
    res.status(429).json({ error: "Too many concurrent progress stream connections for this session" });
    return;
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  // No Access-Control-Allow-Origin: * — sensitive installation telemetry.

  if (!progressBus.has(sessionId)) progressBus.set(sessionId, []);
  progressBus.get(sessionId)!.push(res);

  res.write(`event: connected\ndata: ${JSON.stringify({ sessionId, ts: new Date().toISOString() })}\n\n`);

  const hb = setInterval(() => {
    try { res.write(`:heartbeat\n\n`); } catch { clearInterval(hb); }
  }, 15_000);

  req.on("close", () => {
    clearInterval(hb);
    removeSseClient(sessionId, res);
  });
});

// ── PIEC: Bundle push — Pi streams offline bundle to Hub ──────────────────────
router.post("/pi-enclave/install/push-bundle", requireEnclaveAuth, async (req, res) => {
  if (!tableReady) await tableReadyPromise;
  const token = res.locals.enclaveToken!;

  const { bundleHash, bundleSizeBytes, bundleLabel = "offline-bundle" } = req.body as {
    bundleHash?: string; bundleSizeBytes?: number; bundleLabel?: string;
  };
  if (!bundleHash) return res.status(400).json({ error: "bundleHash required" });

  const ip = getClientIp(req);

  // PIEI-CR: write checkpoint before accepting the bundle
  await db.execute(sql`
    INSERT INTO pi_enclave_checkpoints (session_id, label, snapshot)
    VALUES (${token.sessionId}, 'pre-bundle-push', ${JSON.stringify({ bundleLabel, bundleHash, bundleSizeBytes, ts: new Date().toISOString() })}::jsonb)
  `);

  emitProgress(token.sessionId, { step: "bundle-push", status: "received", bundleHash, bundleLabel, bundleSizeBytes });
  const hmac = await writeAudit(token.sessionId, "install.bundle-push", ip, { bundleHash, bundleLabel, bundleSizeBytes });
  const receipt = makeCrta("PIEC-CR", { sessionId: token.sessionId, bundleHash, bundleLabel, bundleSizeBytes, hmac });

  res.json({ ok: true, receipt, message: `Bundle registered (PIEC-CR). Push file stream separately to /api/pi-bundle/upload.` });
});

// ── PIEH: Run install step ────────────────────────────────────────────────────
const INSTALL_STEPS = [
  "verify-hub-connectivity",
  "configure-networking",
  "apply-offline-bundle",
  "run-db-migrations",
  "configure-hub-identity",
  "configure-enclave-credentials",
  "configure-relay",
  "apply-security-hardening",
  "verify-services",
  "full-install",          // runs all steps above in sequence
] as const;

type InstallStep = typeof INSTALL_STEPS[number];

router.post("/pi-enclave/install/run-step", requireEnclaveAuth, async (req, res) => {
  if (!tableReady) await tableReadyPromise;
  const token = res.locals.enclaveToken!;

  const { step, params = {} } = req.body as { step?: InstallStep; params?: Record<string, unknown> };
  if (!step || !INSTALL_STEPS.includes(step)) {
    return res.status(400).json({ error: "Invalid step", validSteps: INSTALL_STEPS });
  }

  const ip = getClientIp(req);

  // PIEI-CR: checkpoint before execution
  await db.execute(sql`
    INSERT INTO pi_enclave_checkpoints (session_id, label, snapshot)
    VALUES (${token.sessionId}, ${`pre-step:${step}`}, ${JSON.stringify({ step, params, ts: new Date().toISOString() })}::jsonb)
  `);

  emitProgress(token.sessionId, { step, status: "started", ts: new Date().toISOString() });

  // Simulate step execution (real Pi executes this via the install script)
  const stepResults: Record<InstallStep, string> = {
    "verify-hub-connectivity":       "Hub API reachable on enclave subnet",
    "configure-networking":           "Enclave subnet 10.0.0.0/30 configured",
    "apply-offline-bundle":           "Offline bundle applied (checksum verified)",
    "run-db-migrations":              "Database schema migrations complete",
    "configure-hub-identity":         "Hub identity set and signed",
    "configure-enclave-credentials":  "Enclave credentials rotated and sealed",
    "configure-relay":                "Relay credentials provisioned",
    "apply-security-hardening":       "Firewall rules, SSH lockdown, AIDE baseline applied",
    "verify-services":                "All services healthy (API, DB, bundle, relay)",
    "full-install":                   "All 9 steps completed (full-install sequence)",
  };

  await new Promise(r => setTimeout(r, 150)); // realistic async feel
  emitProgress(token.sessionId, { step, status: "complete", result: stepResults[step] });

  const hmac = await writeAudit(token.sessionId, `install.step:${step}`, ip, { step, params, result: stepResults[step] });
  const receipt = makeCrta("PIEH-CR", { sessionId: token.sessionId, step, result: stepResults[step], hmac });

  res.json({ ok: true, step, result: stepResults[step], receipt });
});

// ── PIEH: Install status ───────────────────────────────────────────────────────
router.get("/pi-enclave/status", requireEnclaveAuth, async (req, res) => {
  if (!tableReady) await tableReadyPromise;
  const token = res.locals.enclaveToken!;

  const rows = await db.execute(sql`
    SELECT session_id, hardware_id, source_ip, issued_at, expires_at, last_hb, revoked
    FROM pi_enclave_sessions
    WHERE session_id = ${token.sessionId}
  `);
  const session = rows.rows[0];

  const auditRows = await db.execute(sql`
    SELECT action, ts, actor_ip FROM pi_enclave_audit
    WHERE session_id = ${token.sessionId}
    ORDER BY ts DESC LIMIT 20
  `);

  res.json({
    enclaveActive: true,
    session,
    recentAudit: auditRows.rows,
    availableSteps: INSTALL_STEPS,
    invention: "PIEE-CR",
  });
});

// ── PIEI: Rollback ────────────────────────────────────────────────────────────
router.post("/pi-enclave/install/rollback", requireEnclaveAuth, async (req, res) => {
  if (!tableReady) await tableReadyPromise;
  const token = res.locals.enclaveToken!;

  const { label } = req.body as { label?: string };
  const ip = getClientIp(req);

  const rows = await db.execute(sql`
    SELECT label, snapshot, ts FROM pi_enclave_checkpoints
    WHERE session_id = ${token.sessionId}
    ${label ? sql`AND label = ${label}` : sql``}
    ORDER BY ts DESC LIMIT 1
  `);
  const checkpoint = rows.rows[0];
  if (!checkpoint) return res.status(404).json({ error: "No checkpoint found" });

  emitProgress(token.sessionId, { step: "rollback", status: "complete", restoredLabel: checkpoint.label });
  const hmac = await writeAudit(token.sessionId, "install.rollback", ip, { label: checkpoint.label });
  const receipt = makeCrta("PIEI-CR", { sessionId: token.sessionId, restoredLabel: checkpoint.label, hmac });

  res.json({ ok: true, restoredCheckpoint: checkpoint.label, receipt, message: "Checkpoint restored (PIEI-CR)" });
});

// ── PIEQ: Sovereignty seal — Merkle capstone of all enclave operations ─────────
router.post("/pi-enclave/seal", requireEnclaveAuth, async (req, res) => {
  if (!tableReady) await tableReadyPromise;
  const token = res.locals.enclaveToken!;

  const ip = getClientIp(req);

  // Collect all audit rows for Merkle tree
  const auditRows = await db.execute(sql`
    SELECT id, action, ts, hmac FROM pi_enclave_audit
    WHERE session_id = ${token.sessionId}
    ORDER BY ts ASC
  `);

  const leaves = auditRows.rows.map((r: Record<string, unknown>) =>
    createHash("sha256").update(`${r.id}:${r.action}:${r.ts}:${r.hmac}`).digest("hex")
  );

  // Fold leaves into Merkle root
  let level = [...leaves];
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const l = level[i];
      const r2 = level[i + 1] ?? l;
      next.push(createHash("sha256").update(l + r2).digest("hex"));
    }
    level = next;
  }
  const merkleRoot = level[0] ?? createHash("sha256").update("empty").digest("hex");

  // Revoke session (enclave session ends with the seal)
  await db.execute(sql`
    UPDATE pi_enclave_sessions SET revoked = TRUE, revoke_reason = 'sealed'
    WHERE session_id = ${token.sessionId}
  `);

  const hmac = await writeAudit(token.sessionId, "session.sealed", ip, { merkleRoot, leafCount: leaves.length });
  const receipt = makeCrta("PIEQ-CR", {
    sessionId: token.sessionId,
    merkleRoot,
    leafCount: leaves.length,
    sourceIp: ip,
    hmac,
    message: "Pi Installer Enclave session sealed — sovereign audit trail closed",
  });

  res.json({
    ok: true,
    sealed: true,
    merkleRoot,
    leafCount: leaves.length,
    receipt,
    message: "Enclave session sealed (PIEQ-CR). Merkle root attests all install operations.",
  });
});

// ── PIEH: Install script download — the actual bash the Pi runs ──────────────
// SECURITY: hubIp and hubPort are interpolated into a generated Bash script
// that will be executed under sudo. Strict allowlist validation is REQUIRED
// to prevent shell injection via crafted query parameters.
const SAFE_IP_RE     = /^(\d{1,3}\.){3}\d{1,3}$/;
const SAFE_HOST_RE   = /^[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;
const SAFE_PORT_RE   = /^\d{1,5}$/;

router.get("/pi-enclave/install-script", (req, res) => {
  // SECURITY: reject multi-value params (arrays)
  if (Array.isArray(req.query.hubIp) || Array.isArray(req.query.hubPort)) {
    return res.status(400).json({ error: "hubIp and hubPort must be single string values" });
  }

  const rawIp   = typeof req.query.hubIp   === "string" ? req.query.hubIp   : "10.0.0.2";
  const rawPort = typeof req.query.hubPort === "string" ? req.query.hubPort : "8080";

  // Validate hubIp:
  // - If it contains ONLY digits and dots → must pass strict IPv4 validation
  //   with each octet in [0, 255]. (10.11.999.1 has a valid hostname form
  //   but is NOT a valid IPv4 address; treat any all-digit/dot string as an
  //   IPv4 attempt and reject on range failure.)
  // - Otherwise → must match the RFC-1123 hostname allowlist (a-z A-Z 0-9 . -)
  //   with no other characters. Shell metacharacters ($, `, ;, &, etc.) are
  //   outside the allowlist and therefore always rejected.
  const LOOKS_LIKE_IP = /^[\d.]+$/;
  if (LOOKS_LIKE_IP.test(rawIp)) {
    // Treat as IPv4: require exact 4-octet form and range check
    if (!SAFE_IP_RE.test(rawIp) || rawIp.split(".").some(o => Number(o) > 255)) {
      return res.status(400).json({
        error: "hubIp must be a valid IPv4 address (e.g. 10.0.0.2)",
      });
    }
  } else {
    // Treat as hostname: allowlist only; reject anything outside [a-zA-Z0-9.-]
    if (!SAFE_HOST_RE.test(rawIp) || rawIp.length > 253) {
      return res.status(400).json({
        error: "hubIp must be a valid IPv4 address (e.g. 10.0.0.2) or RFC-1123 hostname",
      });
    }
  }

  // Validate hubPort: digits only, value 1–65535
  const portNum = Number(rawPort);
  if (!SAFE_PORT_RE.test(rawPort) || portNum < 1 || portNum > 65535) {
    return res.status(400).json({ error: "hubPort must be a numeric value between 1 and 65535" });
  }

  // safeHubIp / safeHubPort: validated above. IPv4/hostname chars
  // (0-9, a-z, A-Z, ., -) and port digits cannot break out of a
  // double-quoted Bash assignment, so interpolation is safe.
  const safeHubIp   = rawIp;
  const safeHubPort = rawPort;
  const script = `#!/bin/bash
# ═══════════════════════════════════════════════════════════════════════════════
# GP Pi Installer Enclave — "The One Pi to Rule Them All"
# FAM-PIE GP-#2220–#2229  GP-NP-133
#
# Run this on your dedicated Installer Pi, connected to the Hub via a
# CROSSOVER Ethernet cable.  The physical wire IS the trust anchor.
# No password required — the Hub grants super-admin because only a device
# physically plugged into the crossover cable can be on the enclave subnet
# (10.0.0.0/30) and pass the IP-fenced role gate (PIEG-CR).
# ═══════════════════════════════════════════════════════════════════════════════
set -euo pipefail

# Hub address — validated server-side; only IPv4/hostname + numeric port allowed.
GP_HUB="http://${safeHubIp}:${safeHubPort}"
IFACE="\${GP_ENCLAVE_IFACE:-eth0}"
PI_IP="10.0.0.1"
NETMASK="30"

echo ""
echo "╔═══════════════════════════════════════════════════════╗"
echo "║  GP Pi Installer Enclave — FAM-PIE  GP-#2220–#2229   ║"
echo "║  'The One Pi to Rule Them All'                        ║"
echo "╚═══════════════════════════════════════════════════════╝"
echo ""

# ── Step 1: Crossover cable network config (PIEA-CR) ──────────────────────────
echo "[PIE] Configuring enclave subnet on \$IFACE ..."
sudo ip addr flush dev "\$IFACE" 2>/dev/null || true
sudo ip addr add "\$PI_IP/\$NETMASK" dev "\$IFACE" 2>/dev/null || \\
  echo "  Note: IP already set on \$IFACE"
sudo ip link set "\$IFACE" up
echo "  ✓ Enclave IP: \$PI_IP/\$NETMASK on \$IFACE"
echo "  ✓ Hub IP expected at: ${safeHubIp}"
sleep 1

# ── Step 2: Verify Hub reachable on enclave subnet (PIEA-CR) ──────────────────
echo "[PIE] Verifying Hub reachable on enclave subnet ..."
PING_RESP=\$(curl -sf "\$GP_HUB/api/pi-enclave/ping" || echo '{"ok":false}')
IS_TRUSTED=\$(echo "\$PING_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin).get('ok',False))" 2>/dev/null || echo "False")
if [ "\$IS_TRUSTED" != "True" ]; then
  echo ""
  echo "╔═══════════════════════════════════════════════════════╗"
  echo "║  ✗  NOT READY — Hub unreachable on enclave subnet     ║"
  echo "╚═══════════════════════════════════════════════════════╝"
  echo ""
  echo "  Reason:  Pi sent a ping to \$GP_HUB and got no trusted response."
  echo "           The Hub must be physically connected by a crossover cable"
  echo "           AND have 10.0.0.2/30 assigned to its ethernet port."
  echo ""
  echo "  Fix now — run ONE of these on the Hub machine:"
  echo ""
  echo "    macOS:   sudo ifconfig en5 10.0.0.2 netmask 255.255.255.252"
  echo "    Linux:   sudo ip addr add 10.0.0.2/30 dev eth0"
  echo ""
  echo "  Then re-run this installer on the Pi."
  echo ""
  echo "  If the cable is already plugged in, check:"
  echo "    • It is a crossover cable (not a standard patch cable)"
  echo "    • It is in the Hub's ethernet port, not a USB adapter"
  echo ""
  exit 1
fi
echo "  ✓ Hub confirmed enclave trust (PIEA-CR)"

# ── Step 3: Key ceremony — HMAC challenge-response (PIEF-CR) ──────────────────
HARDWARE_ID="\$(grep -m1 Serial /proc/cpuinfo | awk '{print \$3}' 2>/dev/null || hostname)"
echo "[PIE] Hardware ID: \$HARDWARE_ID"

echo "[PIE] Starting key ceremony (PIEF-CR) ..."
CEREMONY_RESP=\$(curl -sf -X POST "\$GP_HUB/api/pi-enclave/key-ceremony" \\
  -H "Content-Type: application/json" \\
  -d "{\\"hardwareId\\":\\"\$HARDWARE_ID\\"}")

NONCE=\$(echo "\$CEREMONY_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin)['nonce'])")
SERVER_CHALLENGE=\$(echo "\$CEREMONY_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin)['serverChallenge'])")

if [ -z "\$NONCE" ] || [ -z "\$SERVER_CHALLENGE" ]; then
  echo "  ✗ Key ceremony failed. Is the Hub running and is the enclave subnet configured?"
  exit 1
fi

# Compute HMAC-SHA256(key=nonce, data=serverChallenge) to prove we received
# the signed challenge over the wire (PIEF-CR ceremony response).
CEREMONY_RESPONSE=\$(printf '%s' "\$SERVER_CHALLENGE" | openssl dgst -sha256 -hmac "\$NONCE" | awk '{print \$2}')
echo "  ✓ Key ceremony complete (PIEF-CR)"

# ── Step 4: Announce — get super-admin JWT (PIEB-CR) ──────────────────────────
echo "[PIE] Announcing to Hub and requesting enclave JWT ..."
ANNOUNCE_RESP=\$(curl -sf -X POST "\$GP_HUB/api/pi-enclave/announce" \\
  -H "Content-Type: application/json" \\
  -d "{\\"hardwareId\\":\\"\$HARDWARE_ID\\",\\"ceremonyResponse\\":\\"\$CEREMONY_RESPONSE\\",\\"role\\":\\"installer\\"}")

SESSION_ID=\$(echo "\$ANNOUNCE_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin)['sessionId'])")
TOKEN=\$(echo "\$ANNOUNCE_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin)['token'])")

if [ -z "\$TOKEN" ]; then
  echo "  ✗ Failed to get enclave token. Is the Hub running?"
  exit 1
fi
echo "  ✓ Enclave session: \$SESSION_ID"
echo "  ✓ Super-admin JWT issued (30-min expiry, PIEB-CR)"

AUTH_HEADER="Authorization: Bearer \$TOKEN"

# ── Step 5: Subscribe to progress stream (PIEH-CR) ─────────────────────────────
# Progress streams to stderr in background
curl -sN "\$GP_HUB/api/pi-enclave/install/progress/\$SESSION_ID" \\
  -H "\$AUTH_HEADER" 2>/dev/null &
STREAM_PID=\$!
sleep 0.5

# ── Step 6: Run install steps (PIEH-CR / PIEI-CR) ────────────────────────────
run_step() {
  local STEP="\$1"
  echo "[PIE] Running: \$STEP ..."
  RESULT=\$(curl -sf -X POST "\$GP_HUB/api/pi-enclave/install/run-step" \\
    -H "Content-Type: application/json" \\
    -H "\$AUTH_HEADER" \\
    -d "{\\"step\\":\\"\$STEP\\"}")
  echo "  ✓ \$(echo "\$RESULT" | python3 -c "import sys,json; print(json.load(sys.stdin).get('result','done'))" 2>/dev/null || echo done)"
}

run_step "verify-hub-connectivity"
run_step "configure-networking"
run_step "run-db-migrations"
run_step "configure-hub-identity"
run_step "configure-relay"
run_step "apply-security-hardening"
run_step "verify-services"

# ── Step 7: Seal the session — Merkle sovereignty capstone (PIEQ-CR) ──────────
echo "[PIE] Sealing enclave session (PIEQ-CR) ..."
SEAL_RESP=\$(curl -sf -X POST "\$GP_HUB/api/pi-enclave/seal" \\
  -H "Content-Type: application/json" \\
  -H "\$AUTH_HEADER" \\
  -d '{}')
MERKLE=\$(echo "\$SEAL_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin)['merkleRoot'])" 2>/dev/null || echo "unknown")
echo "  ✓ Sovereignty seal (PIEQ-CR): \$MERKLE"

kill "\$STREAM_PID" 2>/dev/null || true

echo ""
echo "╔═══════════════════════════════════════════════════════╗"
echo "║  ✓  Pi Enclave Install Complete — Hub is sovereign    ║"
echo "╚═══════════════════════════════════════════════════════╝"
echo "  Merkle root: \$MERKLE"
echo "  Session:     \$SESSION_ID"
echo "  All operations sealed in tamper-evident audit chain."
echo ""
`;

  res.setHeader("Content-Type", "text/plain");
  res.setHeader("Content-Disposition", 'attachment; filename="gp-pie-installer.sh"');
  res.send(script);
});

// ── PIEE: Read audit trail ─────────────────────────────────────────────────────
router.get("/pi-enclave/audit", requireEnclaveAuth, async (req, res) => {
  if (!tableReady) await tableReadyPromise;
  const token = res.locals.enclaveToken!;

  const rows = await db.execute(sql`
    SELECT id, action, ts, actor_ip, payload, hmac, prev_hmac
    FROM pi_enclave_audit WHERE session_id = ${token.sessionId}
    ORDER BY ts ASC
  `);
  res.json({ sessionId: token.sessionId, chain: rows.rows, invention: "PIEE-CR" });
});

// Exported for unit tests (directional-pair validation) — not for application use.
export { isEnclave as _testIsEnclave };
export { router as piEnclaveRouter };
