/**
 * Nucleus Codec Proxy Routes (S-04)
 *
 * GP-#1135 (NFSC — Nucleus Field Server Control)
 * GP-#1137 (NECB — Nucleus Embedded Codec Bridge)
 *
 * Single governed API path for all verticals to reach the Nucleus Codec field
 * servers. When external VPS nodes are unavailable and an admin has activated
 * embedded mode (POST /nucleus/field-server/start), encode/decode operations
 * run in-process via embeddedCodec.ts with full CRTA receipt continuity.
 *
 * Routes:
 *   POST /nucleus/encode  — forward to Encoder (or embedded fallback)
 *   POST /nucleus/decode  — forward to Decoder (or embedded fallback)
 *   GET  /nucleus/status  — aggregate health: external + embedded state
 *
 * Compliance: AC.2.006 (least-privilege path), SC-8 (transmission confidentiality)
 */
import { Router, type Request, type Response } from "express";
import * as crypto from "node:crypto";
import { embeddedCodec, nc2Encode, nc2Decode, nc2DecodeStrict } from "../lib/embeddedCodec.js";
import { encodeFull, decodeFull, type CodebookEntry } from "@guardian-posse/nucleus-sdk";
import { optionalAuth, requireAuth, requireSuperAdmin, requirePlatformSuperAdmin } from "../middleware/security.js";
import { requireCodebookStatusAccess, requireNucleusCodecAccess, isNativeGovernanceReadHost } from "../middleware/offlineNucleusAuth.js";
import { pcm4CodebookRegistry } from "../services/pcm4CodebookRegistry.js";
import { pcm4CodebookAcceptanceRegistry } from "../services/pcm4CodebookAcceptance.js";
import { isNativeNucleusDestination } from "../lib/nativeNucleusDestination.js";
import failureReportsRouter from "./nucleus-failure-reports.js";
import { reportNucleusFailure } from "../services/nucleusFailureReports.js";
import { observeBandwidth, readBandwidth } from "../services/nucleusBandwidthMeasurements.js";
import { catalogRuntimeReadiness } from "../services/catalogRuntimeReadiness.js";
import { GetCatalogRuntimeReadinessResponse } from "@workspace/api-zod";

// ── Module-level Nucleus Full codec cache ─────────────────────────────────────
// Built once per process; shared across all encode/decode calls in embedded mode.
// createSession() with no key uses deterministic initial centroids (codec.ts L63).
let _codebook: CodebookEntry[] | null = null;
let _codebookDigest: string | null = null;
let _cachedLut: Uint8Array | null = null;

async function getCodebook(): Promise<{
  entries: CodebookEntry[];
  artifactDigest: string;
  state: "active_evaluation" | "production";
  } | null> {
  const active = await pcm4CodebookRegistry.activeEntries();
  if (!active) return null;
  if (!_codebook || _codebookDigest !== active.artifactDigest) {
    _codebook = active.entries;
    _codebookDigest = active.artifactDigest;
    _cachedLut = null;
  }
  return { entries: _codebook, artifactDigest: _codebookDigest, state: active.state };
}

const router = Router();
router.use(failureReportsRouter);

const ENCODER_URL       = (process.env.NUCLEUS_ENCODER_URL ?? "http://localhost:7340").replace(/\/$/, "");
const DECODER_URL       = (process.env.NUCLEUS_DECODER_URL ?? "http://localhost:7341").replace(/\/$/, "");
const PROXY_TIMEOUT_MS  = 10_000;
const HEALTH_TIMEOUT_MS = 3_000;

router.get("/nucleus/bandwidth-measurement", requireNucleusCodecAccess, (req, res) => {
  res.setHeader("Cache-Control", "private, no-store");
  const snapshot = readBandwidth(req);
  if (!snapshot) { res.status(401).json({ error: "owner_session_required" }); return; }
  res.json(snapshot);
});

// ── Helpers ────────────────────────────────────────────────────────────────────

async function proxyPost(
  url: string,
  body: unknown,
): Promise<{ status: number; data: unknown }> {
  try {
    const res = await fetch(url, {
      method:  "POST",
      redirect: "error",
      headers: {
        "Content-Type": "application/json",
        ...(process.env.NUCLEUS_FIELD_API_TOKEN ? { Authorization: `Bearer ${process.env.NUCLEUS_FIELD_API_TOKEN}` } : {}),
      },
      body:    JSON.stringify(body),
       signal:  AbortSignal.timeout(
         (body as { verifyRoundtrip?: unknown })?.verifyRoundtrip === true ? 60_000 : PROXY_TIMEOUT_MS),
    });
    const data: unknown = await res.json().catch(() => ({ error: "non-JSON response" }));
    return { status: res.status, data };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { status: 503, data: { ok: false, error: `Field server unreachable: ${msg}` } };
  }
}

async function fieldHealth(url: string): Promise<{ up: boolean; data: Record<string, unknown> }> {
  try {
    const res  = await fetch(`${url}/health`, { signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS) });
    const data = await res.json() as Record<string, unknown>;
    return { up: res.ok, data };
  } catch {
    return { up: false, data: {} };
  }
}

async function fieldStatus(url: string): Promise<Record<string, unknown>> {
  try {
    const res = await fetch(`${url}/status`, {
      signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS), redirect: "error",
      headers: process.env.NUCLEUS_FIELD_API_TOKEN
        ? { Authorization: `Bearer ${process.env.NUCLEUS_FIELD_API_TOKEN}` } : {},
    });
    if (!res.ok) return {};
    return await res.json() as Record<string, unknown>;
  } catch {
    return {};
  }
}

// ── POST /nucleus/encode ───────────────────────────────────────────────────────

router.post("/nucleus/encode",
  requireNucleusCodecAccess,
  reportNucleusFailure,
  (req, res, next) => {
    if (req.body?.source !== "native-host-telemetry") { next(); return; }
    if (!isNativeGovernanceReadHost(process.platform, process.arch, req.socket.remoteAddress, req.ip)) {
      res.status(409).json({ ok: false, error: "native_mac_loopback_required" }); return;
    }
    requirePlatformSuperAdmin(req, res, next);
  },
  (req, res, next) => {
    if (req.body?.source === "native-host-telemetry" &&
        (req.body.verifyRoundtrip !== true || Object.hasOwn(req.body, "data"))) {
      res.status(400).json({ ok: false, error: "native_capture_requires_server_input_and_roundtrip" });
      return;
    }
    if (req.body?.source === "native-host-telemetry" &&
        (!isNativeNucleusDestination(ENCODER_URL) || !isNativeNucleusDestination(DECODER_URL))) {
      res.status(409).json({ ok: false, error: "native_loopback_field_services_required" });
      return;
    }
    next();
  },
  async (req: Request, res: Response) => {
  const reqId = crypto.randomBytes(4).toString("hex");
  const body  = req.body as unknown;

  if (!body || typeof body !== "object" ||
      (!("data" in (body as object)) && req.body?.source !== "native-host-telemetry")) {
    res.status(400).json({ ok: false, error: 'Request body must include a "data" field' });
    return;
  }

  // Embedded mode: five-phase Nucleus full pipeline (GP-#1137 NECB)
  // Phases 1–5: LZ pre-scan → entropy gate → GCQ LUT + Huffman
  if (embeddedCodec.active && embeddedCodec.encoderUp) {
    if (req.body?.source === "native-host-telemetry" || req.body?.verifyRoundtrip === true) {
      res.status(409).json({ ok: false, error: "native_field_roundtrip_requires_field_services" }); return;
    }
    const codebook = await getCodebook();
    if (!codebook) {
      res.status(409).json({
        ok: false,
        error: "codebook_activation_required",
        message: "PCM4 Codebook evaluation requires a signed, approved, active Codebook. The production lossless NC2 profile remains separate.",
      });
      return;
    }
    const raw = (body as { data: string }).data;
    const str = typeof raw === "string" ? raw : JSON.stringify(raw);
    const buf = Buffer.from(str, "utf8");

    const result = encodeFull(codebook.entries, buf, { lutCache: _cachedLut ?? undefined });
    _cachedLut = result.lut;   // reuse across calls — skips the 5 ms LUT rebuild

    // Advance the embedded codec block counter (GCQ blocks only; LZ/raw excluded)
    embeddedCodec.blocksEncoded += result.stats.gcqBytes >> 1;

    res.json({
      ok:            true,
      compressed:    Buffer.from(result.packed).toString("base64"),
      originalBytes: result.originalBytes,
      packedBytes:   result.packedBytes,
      ratio:         result.compressionRatio,
      compressionFactor: result.originalBytes / Math.max(result.packedBytes, 1),
      savingsPercent: Math.max(0, (1 - result.packedBytes / Math.max(result.originalBytes, 1)) * 100),
      mode:          "nucleus-full",
      streamFormat:  result.streamFormat,
      profile:       codebook.state === "production"
        ? "nucleus-codebook-production"
        : "nucleus-codebook-evaluation",
      codebookArtifactDigest: codebook.artifactDigest,
      productionCertified: codebook.state === "production",
      blockId:       crypto.randomBytes(8).toString("hex"),
      receiptId:     crypto.randomBytes(8).toString("hex"),
      seq:           embeddedCodec.blocksEncoded,
      stats:         result.stats,
    });
    return;
  }

  // External VPS proxy
  const observationStart = performance.now();
  const { status, data } = await proxyPost(`${ENCODER_URL}/encode`, body);
  observeBandwidth(req, status === 200 ? data : null, performance.now() - observationStart);
  if (status !== 200) {
    console.warn(`[nucleus-proxy] encode reqId=${reqId} → encoder returned ${status}`);
  }
  res.status(status).json(data);
});

// ── POST /nucleus/decode ───────────────────────────────────────────────────────

router.post("/nucleus/decode", requireNucleusCodecAccess, reportNucleusFailure, async (req: Request, res: Response) => {
  const reqId = crypto.randomBytes(4).toString("hex");
  const body  = req.body as unknown;

  if (!body || typeof body !== "object") {
    res.status(400).json({ ok: false, error: "Request body must be a JSON object" });
    return;
  }

  // compress-transfer always produces NC2. Its explicit decode counterpart
  // must not depend on service activation or forward NC2 bytes to the separate
  // GCQ field-server contract. Validate before minting the legacy codec receipt.
  const transfer = body as { mode?: unknown; compressed?: unknown };
  if (transfer.mode === "nc2") {
    if (typeof transfer.compressed !== "string" || !transfer.compressed) {
      res.status(400).json({ ok: false, error: '"compressed" field required' });
      return;
    }
    try {
      nc2DecodeStrict(transfer.compressed, { maxOutputBytes: 10 * 1024 * 1024 });
      res.json(nc2Decode(transfer.compressed));
    } catch {
      res.status(400).json({ ok: false, error: "invalid_or_oversized_nc2_payload" });
    }
    return;
  }

  // Embedded mode: dispatch on mode field for backward compatibility
  if (embeddedCodec.active && embeddedCodec.decoderUp) {
    const { compressed, mode, codebookArtifactDigest } = body as {
      compressed?: string;
      mode?: string;
      codebookArtifactDigest?: string;
    };
    if (!compressed) {
      res.status(400).json({ ok: false, error: '"compressed" field required' });
      return;
    }

    if (mode === "nucleus-full") {
      const codebook = await getCodebook();
      if (!codebook || codebookArtifactDigest !== codebook.artifactDigest) {
        res.status(409).json({
          ok: false,
          error: "codebook_identity_mismatch",
          activeCodebookArtifactDigest: codebook?.artifactDigest ?? null,
        });
        return;
      }
      // Five-phase decode: reads originalBytes header, dispatches GCQ/LZ/RAW tokens
      const encoded = new Uint8Array(Buffer.from(compressed, "base64"));
      const decoded = decodeFull(codebook.entries, encoded);
      res.json({
        ok: true,
        data: decoded.toString("utf8"),
        mode: "nucleus-full",
        streamFormat: "nucleus-full-lossless-v2",
        profile: codebook.state === "production"
          ? "nucleus-codebook-production"
          : "nucleus-codebook-evaluation",
        codebookArtifactDigest: codebook.artifactDigest,
        productionCertified: codebook.state === "production",
      });
      return;
    }

    // Legacy nc2 path (payloads encoded before the Phase 1–5 upgrade)
    const result = nc2Decode(compressed);
    res.json(result);
    return;
  }

  // External VPS proxy
  const { status, data } = await proxyPost(`${DECODER_URL}/decode`, body);
  if (status !== 200) {
    console.warn(`[nucleus-proxy] decode reqId=${reqId} → decoder returned ${status}`);
  }
  res.status(status).json(data);
});

// ── GET /nucleus/status ────────────────────────────────────────────────────────

router.get("/nucleus/status", optionalAuth, async (req: Request, res: Response) => {
  const authenticated = typeof (req as Request & { verifiedEmail?: string }).verifiedEmail === "string";
  // When embedded mode is active, report its state directly without
  // attempting to reach the (offline) external VPS nodes.
  if (embeddedCodec.active) {
    // Public health policy: expose availability and protocol mode only. Node
    // identifiers, URLs, counters, chain depth, and PCM4 registry metadata
    // are operational/governance data and must not be publicly enumerable.
    res.json({
      ok:      true,
      encoder: {
        ...(authenticated ? {
          url: ENCODER_URL,
          nodeId: embeddedCodec.nodeId,
          blocksEncoded: embeddedCodec.blocksEncoded,
          seq: embeddedCodec.blocksEncoded,
        } : {}),
        up:            embeddedCodec.encoderUp,
        mode:          "embedded",
      },
      decoder: {
        ...(authenticated ? { url: DECODER_URL, nodeId: embeddedCodec.nodeId } : {}),
        up:     embeddedCodec.decoderUp,
        mode:   "embedded",
      },
      ...(authenticated ? { chainDepth: embeddedCodec.chainDepth, pcm4: await pcm4CodebookRegistry.status() } : {}),
      ts:         new Date().toISOString(),
      mode:       "embedded",
    });
    return;
  }

  // External VPS health checks
  const [encHealth, decHealth, encStatus, decStatus] = await Promise.all([
    fieldHealth(ENCODER_URL),
    fieldHealth(DECODER_URL),
    authenticated ? fieldStatus(ENCODER_URL) : Promise.resolve({} as Record<string, unknown>),
    authenticated ? fieldStatus(DECODER_URL) : Promise.resolve({} as Record<string, unknown>),
  ]);

  res.json({
    ok:      encHealth.up && decHealth.up,
    encoder: {
      ...(authenticated ? {
        url: ENCODER_URL,
        nodeId: encHealth.data.nodeId,
        telemetryMirror: encStatus.telemetryMirror ?? null,
        ...(encStatus.blocksEncoded !== undefined
          ? { blocksEncoded: encStatus.blocksEncoded, seq: encStatus.seq }
          : {}),
      } : {}),
      up:     encHealth.up,
      mode:   encHealth.data.mode ?? "encoder",
    },
    decoder: {
      ...(authenticated ? { url: DECODER_URL, nodeId: decHealth.data.nodeId, telemetryMirror: decStatus.telemetryMirror ?? null } : {}),
      up:     decHealth.up,
      mode:   decHealth.data.mode ?? "decoder",
    },
    ts:         new Date().toISOString(),
    mode:       "external",
    ...(authenticated ? { chainDepth: -1, pcm4: await pcm4CodebookRegistry.status() } : {}),
  });
});

// Codebook status includes governance state and signer fingerprints; it is an
// operator-only endpoint rather than a public health probe.
router.get("/nucleus/catalog-readiness", requireCodebookStatusAccess, async (req: Request, res: Response) => {
  res.setHeader("Cache-Control", "private, no-store");
  const identity = req as Request & { verifiedEmail?: string; platformEmail?: string; platformUserId?: string };
  const source = identity.platformUserId ? "platform" : "clerk";
  const email = (source === "platform" ? identity.platformEmail : identity.verifiedEmail)?.trim().toLowerCase();
  if (!email) { res.status(401).json({ error: "verified_owner_required" }); return; }
  res.json(GetCatalogRuntimeReadinessResponse.parse(await catalogRuntimeReadiness(email, source, identity.platformUserId)));
});

router.get("/nucleus/codebooks/status", requireCodebookStatusAccess, async (_req: Request, res: Response) => {
  try {
    res.json({
       ...await pcm4CodebookRegistry.status(),
       acceptance: await pcm4CodebookAcceptanceRegistry.status(),
    });
  } catch (error) {
    res.status(503).json({
      error: "pcm4_codebook_registry_unavailable",
      message: error instanceof Error ? error.message : String(error),
    });
  }
});

router.post("/nucleus/codebooks/:digest/acceptance-runs", requireAuth, requireSuperAdmin, async (req: Request, res: Response) => {
  try {
    const actor = (req as Request & { verifiedEmail?: string }).verifiedEmail ?? "";
    const digest = Array.isArray(req.params.digest) ? req.params.digest[0] : req.params.digest;
    const workloadId = typeof req.body?.workloadId === "string" ? req.body.workloadId : "";
    const cases = Array.isArray(req.body?.cases) ? req.body.cases.map((candidate: unknown) => {
      const value = candidate as { caseId?: unknown; data?: unknown; encoding?: unknown };
      if (typeof value.caseId !== "string" || typeof value.data !== "string") {
        throw new Error("Each workload case requires caseId and data strings");
      }
      if (value.encoding !== undefined && value.encoding !== "utf8" && value.encoding !== "base64") {
        throw new Error("Workload case encoding must be utf8 or base64");
      }
      return {
        caseId: value.caseId,
        bytes: Buffer.from(value.data, value.encoding === "base64" ? "base64" : "utf8"),
      };
    }) : [];
    const record = await pcm4CodebookAcceptanceRegistry.run({
      artifactDigest: digest ?? "",
      workloadId,
      cases,
      actor,
    });
    res.status(201).json({ ok: true, record });
  } catch (error) {
    res.status(400).json({ ok: false, error: error instanceof Error ? error.message : String(error) });
  }
});

router.post("/nucleus/codebooks/acceptance-runs/:acceptanceDigest/attest", requireAuth, requireSuperAdmin, async (req: Request, res: Response) => {
  try {
    const actor = (req as Request & { verifiedEmail?: string }).verifiedEmail ?? "";
    const digest = Array.isArray(req.params.acceptanceDigest)
      ? req.params.acceptanceDigest[0]
      : req.params.acceptanceDigest;
    const signature = typeof req.body?.signature === "string" ? req.body.signature : "";
    const record = await pcm4CodebookAcceptanceRegistry.attest(digest ?? "", signature, actor);
    res.json({ ok: true, record });
  } catch (error) {
    res.status(400).json({ ok: false, error: error instanceof Error ? error.message : String(error) });
  }
});

router.get("/nucleus/codebooks/acceptance-runs/:acceptanceDigest/export", requireAuth, requireSuperAdmin, async (req: Request, res: Response) => {
  try {
    const digest = Array.isArray(req.params.acceptanceDigest)
      ? req.params.acceptanceDigest[0]
      : req.params.acceptanceDigest;
    const record = await pcm4CodebookAcceptanceRegistry.exportRecord(digest ?? "");
    res.setHeader("Content-Disposition", `attachment; filename="pcm4-acceptance-${record.acceptanceDigest}.json"`);
    res.type("application/json").send(`${JSON.stringify(record, null, 2)}\n`);
  } catch (error) {
    res.status(404).json({ ok: false, error: error instanceof Error ? error.message : String(error) });
  }
});

router.post("/nucleus/codebooks/acceptance-runs/:acceptanceDigest/revoke", requireAuth, requireSuperAdmin, async (req: Request, res: Response) => {
  try {
    const actor = (req as Request & { verifiedEmail?: string }).verifiedEmail ?? "";
    const digest = Array.isArray(req.params.acceptanceDigest)
      ? req.params.acceptanceDigest[0]
      : req.params.acceptanceDigest;
    const reason = typeof req.body?.reason === "string" ? req.body.reason : "";
    const record = await pcm4CodebookAcceptanceRegistry.revoke(digest ?? "", actor, reason);
    res.json({ ok: true, record });
  } catch (error) {
    res.status(400).json({ ok: false, error: error instanceof Error ? error.message : String(error) });
  }
});

router.post("/nucleus/codebooks/:digest/promote", requireAuth, requireSuperAdmin, async (req: Request, res: Response) => {
  try {
    const actor = (req as Request & { verifiedEmail?: string }).verifiedEmail ?? "";
    const digest = Array.isArray(req.params.digest) ? req.params.digest[0] : req.params.digest;
    // The service revalidates acceptance and promotion under one shared DB lock.
    const record = await pcm4CodebookRegistry.promote(digest ?? "", actor);
    res.json({ ok: true, record: { ...record, artifact: undefined, signature: undefined } });
  } catch (error) {
    res.status(400).json({ ok: false, error: error instanceof Error ? error.message : String(error) });
  }
});

router.post("/nucleus/codebooks/candidates", requireAuth, requireSuperAdmin, async (req: Request, res: Response) => {
  try {
    const actor = (req as Request & { verifiedEmail?: string }).verifiedEmail ?? "";
    const body = req.body as { artifact?: unknown; signature?: unknown };
    if (!body.artifact || typeof body.signature !== "string") {
      res.status(400).json({ error: "artifact and detached Ed25519 signature are required" });
      return;
    }
    const record = await pcm4CodebookRegistry.registerCandidate({
      artifact: body.artifact,
      signature: body.signature,
      actor,
    });
    res.status(201).json({ ok: true, record: { ...record, artifact: undefined, signature: undefined } });
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : String(error) });
  }
});

router.post("/nucleus/codebooks/:digest/approve", requireAuth, requireSuperAdmin, async (req: Request, res: Response) => {
  try {
    const actor = (req as Request & { verifiedEmail?: string }).verifiedEmail ?? "";
    const digest = Array.isArray(req.params.digest) ? req.params.digest[0] : req.params.digest;
    const record = await pcm4CodebookRegistry.approve(digest ?? "", actor);
    res.json({ ok: true, record: { ...record, artifact: undefined, signature: undefined } });
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : String(error) });
  }
});

router.post("/nucleus/codebooks/:digest/activate", requireAuth, requireSuperAdmin, async (req: Request, res: Response) => {
  try {
    const actor = (req as Request & { verifiedEmail?: string }).verifiedEmail ?? "";
    const digest = Array.isArray(req.params.digest) ? req.params.digest[0] : req.params.digest;
    const record = await pcm4CodebookRegistry.activate(digest ?? "", actor);
    res.json({ ok: true, record: { ...record, artifact: undefined, signature: undefined } });
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : String(error) });
  }
});

router.post("/nucleus/codebooks/:digest/revoke", requireAuth, requireSuperAdmin, async (req: Request, res: Response) => {
  try {
    const actor = (req as Request & { verifiedEmail?: string }).verifiedEmail ?? "";
    const reason = typeof req.body?.reason === "string" ? req.body.reason : "";
    const digest = Array.isArray(req.params.digest) ? req.params.digest[0] : req.params.digest;
    const record = await pcm4CodebookRegistry.revoke(digest ?? "", actor, reason);
    res.json({ ok: true, record: { ...record, artifact: undefined, signature: undefined } });
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : String(error) });
  }
});

// ── POST /nucleus/compress-transfer ───────────────────────────────────────────
// Compressed secure envelope: NC2-compress any payload then CRTA-seal it.
// Data size is reduced before sealing so the seal covers compact bytes.
// Any endpoint or Pi agent can use this to ship data efficiently and verify
// integrity without maintaining a full VPS codec node.
//
// Body:  { data: string | object, label?: string }
// Returns the compressed base64 blob + sizes + HMAC seal tag.
import * as crypto2 from "node:crypto";
router.post("/nucleus/compress-transfer", requireNucleusCodecAccess, reportNucleusFailure, async (req: Request, res: Response) => {
  try {
    const raw   = req.body as { data?: unknown; label?: string };
    const label = (typeof raw.label === "string" ? raw.label : "compress-transfer").slice(0, 128);
    if (!process.env.SESSION_SECRET) {
      res.status(503).json({ ok: false, error: "transfer_sealing_key_unavailable" });
      return;
    }

    if (raw.data === undefined || raw.data === null) {
      res.status(400).json({ ok: false, error: "data is required" });
      return;
    }

    const dataStr = typeof raw.data === "string"
      ? raw.data
      : JSON.stringify(raw.data);

    const originalBytes = Buffer.byteLength(dataStr, "utf8");

    // Always use the fast embedded codec — no external dep
    const encoded = nc2Encode(dataStr);
    const { compressed, compressedBytes, ratio, blockId, receiptId, seq } = encoded;

    // CRTA seal: HMAC over the compressed bytes + label + timestamp
    const sealedAt = new Date().toISOString();
    const sealKey  = `compress-xfer:${process.env.SESSION_SECRET}`;
    const sealTag  = crypto2
      .createHmac("sha256", sealKey)
      .update([compressed, label, sealedAt].join("|"))
      .digest("hex");

    res.json({
      ok: true,
      label,
      compressed,
      originalBytes,
      compressedBytes,
      ratio,
      sealTag,
      sealedAt,
      blockId,
      receiptId,
      seq,
      algorithm: "nc2-lz77-v2",
      mode: "nc2",
      originalSha256: crypto2.createHash("sha256").update(dataStr, "utf8").digest("hex"),
      compressedSha256: crypto2.createHash("sha256").update(Buffer.from(compressed, "base64")).digest("hex"),
      integrityScope: "transient-envelope-not-retained-verigate-acceptance",
      patent: "GP-#2359 FAM-SCS SCSX-CR",
    });
  } catch (err) {
    console.error("[nucleus/compress-transfer] error:", err);
    res.status(500).json({ ok: false, error: String(err) });
  }
});

export default router;
