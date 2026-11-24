/**
 * Nucleus Field Server — Express HTTP API
 *
 * Encoder mode  (NUCLEUS_MODE=encoder)
 *   POST /encode        — encode data, return compressed payload + CRTA receipt
 *   GET  /session       — current session stats
 *
 * Decoder mode  (NUCLEUS_MODE=decoder)
 *   POST /decode        — decode + verify CRTA chain, return data + verify receipt
 *   GET  /session       — current session stats
 *
 * Both modes:
 *   GET  /health        — liveness probe
 *   GET  /status        — full node status (mode, stats, last heartbeat)
 *   POST /session/reset — start a new codec session
 */
import express, { type Application, type Request, type Response } from "express";
import { timingSafeEqual, randomUUID } from "node:crypto";
import { createSession, encodeBuffer, decodePayload, type EncodedPayload, type CodebookEntry } from "./codec.js";
import { codebookArtifactDigest, type CodebookTrainingProvenance } from "./codebookBuilder.js";
import { NucleusClient, type NucleusClientConfig } from "./nucleusClient.js";
import { captureNativeHostTelemetry, verifyCodecRoundtrip } from "./roundtripEvidence.js";
import { mountPathC, type PathCConfig } from "./pathCRuntime.js";
import { mountCodebookPath } from "./codebookPathRuntime.js";

export interface FieldServerConfig {
  mode:                 "encoder" | "decoder";
  port:                 number;
  nodeId:               string;
  nodeLabel:            string;
  sessionKeyHex?:       string;
  initialCodebook?:     CodebookEntry[];  // pre-built GCQ codebook (from build-codebook.sh)
  codebookMetadata?: CodebookTrainingProvenance & {
    artifactDigest: string;
  };
  approvedCodebookArtifactDigest?: string;
  apiToken?:             string;
  nucleus:              NucleusClientConfig;
  decoderEndpointUrl?:  string;  // encoder pushes payloads here after encoding
  pathC?: () => PathCConfig; // Explicit opt-in; reload bounded authority for every operation.
}

export function createFieldServer(cfg: FieldServerConfig): { app: Application; client: NucleusClient } {
  if (Boolean(cfg.initialCodebook) !== Boolean(cfg.codebookMetadata)) {
    throw new Error("A field server codebook and its provenance metadata must be supplied together");
  }
  if (cfg.initialCodebook && cfg.codebookMetadata) {
    const { artifactDigest, ...provenance } = cfg.codebookMetadata;
    if (codebookArtifactDigest(cfg.initialCodebook, provenance) !== artifactDigest) {
      throw new Error("Field server codebook artifact digest does not match its entries and provenance");
    }
    if (
      !cfg.approvedCodebookArtifactDigest
      || cfg.approvedCodebookArtifactDigest.toLowerCase() !== artifactDigest.toLowerCase()
    ) {
      throw new Error("Field server codebook is not bound to the configured approved artifact digest");
    }
  } else if (cfg.approvedCodebookArtifactDigest) {
    throw new Error("An approved codebook artifact digest was configured without a codebook");
  }

  const app    = express();
  const client = new NucleusClient(cfg.nucleus);
  let   session = createSession(cfg.sessionKeyHex, cfg.initialCodebook);

  app.use("/path-c", express.json({ limit: "12mb" }));
  app.use(express.json({ limit: "10mb" }));

  // ── Health ────────────────────────────────────────────────────────────────

  app.get("/health", (_req: Request, res: Response) => {
    res.json({
      ok: true,
      mode: cfg.mode,
      nodeId: cfg.nodeId,
      codebookArtifactDigest: cfg.codebookMetadata?.artifactDigest ?? null,
      ts: new Date().toISOString(),
    });
  });

  app.use((req: Request, res: Response, next) => {
    if (!cfg.apiToken) {
      next();
      return;
    }
    const received = req.header("authorization") ?? "";
    const expected = `Bearer ${cfg.apiToken}`;
    const receivedBytes = Buffer.from(received);
    const expectedBytes = Buffer.from(expected);
    if (
      receivedBytes.length !== expectedBytes.length
      || !timingSafeEqual(receivedBytes, expectedBytes)
    ) {
      res.status(401).json({ ok: false, error: "field API authentication required" });
      return;
    }
    next();
  });

  if (cfg.pathC) mountPathC(app, {
    config:cfg.pathC,mode:cfg.mode,nodeId:cfg.nodeId,
    privateKey:cfg.nucleus.privateKey,apiToken:cfg.apiToken ?? "",
  });
  if (cfg.pathC) mountCodebookPath(app, {
    config: cfg.pathC, mode: cfg.mode, nodeId: cfg.nodeId,
    privateKey: cfg.nucleus.privateKey, apiToken: cfg.apiToken ?? "",
  });

  app.get("/status", (_req: Request, res: Response) => {
    res.json({
      ok: true, mode: cfg.mode, nodeId: cfg.nodeId, nodeLabel: cfg.nodeLabel,
      sessionId:     session.sessionId,
      blocksEncoded: session.blocks.length,
      seq:           session.seq,
      evoCount:      session.evoCount,
      prevTag:       session.prevTag,
      nucleusApiUrl: cfg.nucleus.nucleusApiUrl,
      telemetryMirror: client.mirrorStatus(),
      codebook: cfg.codebookMetadata ?? {
        artifactDigest: null,
        sourceDigest: null,
        mode: "default-uniform",
        sourceFileCount: 0,
        sourceBytes: 0,
        approvalId: null,
      },
      ts:            new Date().toISOString(),
    });
  });

  app.get("/session", (_req: Request, res: Response) => {
    res.json({
      sessionId:  session.sessionId,
      seq:        session.seq,
      prevTag:    session.prevTag,
      evoCount:   session.evoCount,
      blockCount: session.blocks.length,
    });
  });

  app.post("/session/reset", (_req: Request, res: Response) => {
    session = createSession(cfg.sessionKeyHex, cfg.initialCodebook);
    res.json({ ok: true, sessionId: session.sessionId, message: "New codec session started" });
  });

  // ── Encoder ───────────────────────────────────────────────────────────────

  if (cfg.mode === "encoder") {
    app.post("/encode", async (req: Request, res: Response) => {
      let { data, encoding = "utf8", label, source, verifyRoundtrip } =
        req.body as { data?: string; encoding?: string; label?: string; source?: string; verifyRoundtrip?: boolean };

      if (verifyRoundtrip === true && !cfg.decoderEndpointUrl) {
        res.status(409).json({ ok: false, error: "decoder_forwarding_not_configured" }); return;
      }
      if (source === "native-host-telemetry") {
        if (data !== undefined) {
          res.status(400).json({ ok: false, error: "live_source_rejects_supplied_data" }); return;
        }
        try { data = captureNativeHostTelemetry(); encoding = "utf8"; }
        catch { res.status(409).json({ ok: false, error: "native_arm64_mac_required" }); return; }
      } else if (source !== undefined && source !== "manual") {
        res.status(400).json({ ok: false, error: "unknown_source" }); return;
      }

      if (!data) { res.status(400).json({ ok: false, error: "data field required" }); return; }

      let buf: Buffer;
      try {
        buf = encoding === "base64" ? Buffer.from(data, "base64") : Buffer.from(data, "utf8");
      } catch { res.status(400).json({ ok: false, error: "invalid encoding" }); return; }

      // The decoder verifies complete genesis-bound payloads, not partial stream
      // continuations. Isolate each observation without resetting the operator's
      // existing manual session or the client's durable delivery counters.
      const encodeSession = verifyRoundtrip === true
        ? createSession(cfg.sessionKeyHex, cfg.initialCodebook) : session;
      const result = encodeBuffer(encodeSession, buf);
      client.recordSession(result.blockCount, result.crtaChainHead);

      const payload: EncodedPayload = {
        sessionId:    result.sessionId,
        codebookArtifactDigest: cfg.codebookMetadata?.artifactDigest ?? null,
        codewords:    result.codewords,
        blocks:       result.blocks.map(b => ({
          seq:      b.seq,
          prevTag:  b.prevTag,
          hexIn:    b.hexIn,
          codeword: b.codeword,
          crtaTag:  b.crtaTag,
        })),
        originalBytes: result.originalBytes,
      };

      // The caller must not be told a receipt was delivered when the Hub rejected it.
      const encoderSourceReceiptId = randomUUID();
      try {
        await client.sendReceipt({
          type:             "ENCODER-CRTA",
          sourceReceiptId:  encoderSourceReceiptId,
          sessionId:        result.sessionId,
          chainHead:        result.crtaChainHead,
          blockCount:       result.blockCount,
          originalBytes:    result.originalBytes,
          compressionRatio: result.compressionRatio,
          codebookArtifactDigest: cfg.codebookMetadata?.artifactDigest ?? null,
        });
      } catch (error) {
        return res.status(503).json({ ok: false, error: `Nucleus receipt delivery failed: ${error instanceof Error ? error.message : "unknown error"}` });
      }

      // Optionally forward payload to decoder endpoint
      let decoderForwardStatus: string | null = null;
      let roundtrip: ReturnType<typeof verifyCodecRoundtrip> | null = null;
      let decoderReceipt: Record<string, unknown> | null = null;
      let decoderMirror: unknown = null;
      if (cfg.decoderEndpointUrl) {
        try {
          const r = await fetch(cfg.decoderEndpointUrl, {
            method: "POST",
            redirect: "error",
            headers: {
              "Content-Type": "application/json",
              ...(cfg.apiToken ? { Authorization: `Bearer ${cfg.apiToken}` } : {}),
            },
            body: JSON.stringify({ payload, sessionKeyHex: encodeSession.sessionKeyHex }),
            signal: AbortSignal.timeout(30_000),
          });
          decoderForwardStatus = r.ok ? "forwarded" : `http_${r.status}`;
          if (verifyRoundtrip === true && r.ok) {
            const decoded = await r.json() as Record<string, unknown>;
            roundtrip = verifyCodecRoundtrip(buf, payload, decoded);
            decoderReceipt = decoded.receipt as Record<string, unknown> ?? null;
            decoderMirror = decoded.telemetryMirror ?? null;
          }
        } catch (e) {
          decoderForwardStatus = `error:${e instanceof Error ? e.message : "unknown"}`;
        }
      }

      res.json({
        ok:               verifyRoundtrip === true ? roundtrip?.verified === true : true,
        ...(verifyRoundtrip === true && !roundtrip?.verified
          ? { error: "decoder_roundtrip_not_verified" } : {}),
        source: source ?? "manual",
        roundtrip,
        roundtripSessionScope: verifyRoundtrip === true ? "independent-payload-genesis" : null,
        decoderReceipt,
        decoderMirror,
        telemetryMirror:  client.mirrorStatus(),
        sessionId:        result.sessionId,
        crtaChainHead:    result.crtaChainHead,
        blockCount:       result.blockCount,
        originalBytes:    result.originalBytes,
        compressedNibbles: result.compressedNibbles,
        compressionRatio: result.compressionRatio,
        encodeMs:         result.encodeMs,
        label:            label ?? null,
        payload,         // caller can forward this to the decoder side
        receipt: {
          type:          "ENCODER-CRTA",
          sourceReceiptId: encoderSourceReceiptId,
          nodeId:        cfg.nodeId,
          sessionId:     result.sessionId,
          chainHead:     result.crtaChainHead,
          blockCount:    result.blockCount,
          compressionRatio: result.compressionRatio,
          codebookArtifactDigest: cfg.codebookMetadata?.artifactDigest ?? null,
          ts:            new Date().toISOString(),
          message:       `Encoded ${result.originalBytes} bytes → ${result.blockCount} × 4-bit codewords · chain head bound`,
        },
        decoderForwardStatus,
      });
    });
  }

  // ── Decoder ───────────────────────────────────────────────────────────────

  if (cfg.mode === "decoder") {
    app.post("/decode", async (req: Request, res: Response) => {
      const { payload, sessionKeyHex } =
        req.body as { payload?: EncodedPayload; sessionKeyHex?: string };

      if (!payload || !sessionKeyHex) {
        res.status(400).json({ ok: false, error: "payload and sessionKeyHex required" }); return;
      }

      const result = decodePayload(sessionKeyHex, payload);

      const decoderSourceReceiptId = randomUUID();
      try {
        await client.sendReceipt({
          type:          "DECODER-VERIFY",
          sourceReceiptId: decoderSourceReceiptId,
          sessionId:     payload.sessionId,
          chainHead:     result.chainHead,
          blockCount:    payload.blocks.length,
          originalBytes: payload.originalBytes,
          chainValid:    result.chainValid,
          failedBlocks:  result.failedBlocks,
          codebookArtifactDigest: payload.codebookArtifactDigest ?? null,
        });
      } catch (error) {
        return res.status(503).json({ ok: false, error: `Nucleus receipt delivery failed: ${error instanceof Error ? error.message : "unknown error"}` });
      }

      res.json({
        ok:             true,
        sessionId:      payload.sessionId,
        telemetryMirror: client.mirrorStatus(),
        decodedHex:     result.decodedHex,
        decodedBytes:   result.decodedBytes,
        chainValid:     result.chainValid,
        chainHead:      result.chainHead,
        verifiedBlocks: result.verifiedBlocks,
        failedBlocks:   result.failedBlocks,
        decodeMs:       result.decodeMs,
        receipt: {
          type:          "DECODER-VERIFY",
          sourceReceiptId: decoderSourceReceiptId,
          nodeId:        cfg.nodeId,
          sessionId:     payload.sessionId,
          chainHead:     result.chainHead,
          chainValid:    result.chainValid,
          verifiedBlocks: result.verifiedBlocks,
          totalBlocks:   payload.blocks.length,
          ts:            new Date().toISOString(),
          message:       result.chainValid
            ? `CRTA chain verified — all ${result.verifiedBlocks} blocks intact`
            : `CRTA chain BROKEN — ${result.failedBlocks.length} block(s) failed at seq [${result.failedBlocks.join(",")}]`,
        },
      });
    });
  }

  return { app, client };
}
