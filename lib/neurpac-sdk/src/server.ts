/**
 * Nucleus Field Server — Express HTTP API
 *
 * Encoder mode  (NEURPAC_MODE=encoder)
 *   POST /encode        — encode data, return compressed payload + CRTA receipt
 *   GET  /session       — current session stats
 *
 * Decoder mode  (NEURPAC_MODE=decoder)
 *   POST /decode        — decode + verify CRTA chain, return data + verify receipt
 *   GET  /session       — current session stats
 *
 * Both modes:
 *   GET  /health        — liveness probe
 *   GET  /status        — full node status (mode, stats, last heartbeat)
 *   POST /session/reset — start a new codec session
 */
import express, { type Application, type Request, type Response } from "express";
import { createSession, encodeBuffer, decodePayload, type EncodedPayload, type CodebookEntry } from "./codec.js";
import { NucleusClient, type NucleusClientConfig } from "./nucleusClient.js";

export interface FieldServerConfig {
  mode:                 "encoder" | "decoder";
  port:                 number;
  nodeId:               string;
  nodeLabel:            string;
  sessionKeyHex?:       string;
  initialCodebook?:     CodebookEntry[];  // pre-built GCQ codebook (from build-codebook.sh)
  nucleus:              NucleusClientConfig;
  decoderEndpointUrl?:  string;  // encoder pushes payloads here after encoding
}

export function createFieldServer(cfg: FieldServerConfig): { app: Application; client: NucleusClient } {
  const app    = express();
  const client = new NucleusClient(cfg.nucleus);
  let   session = createSession(cfg.sessionKeyHex, cfg.initialCodebook);

  app.use(express.json({ limit: "10mb" }));

  // ── Health ────────────────────────────────────────────────────────────────

  app.get("/health", (_req: Request, res: Response) => {
    res.json({ ok: true, mode: cfg.mode, nodeId: cfg.nodeId, ts: new Date().toISOString() });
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
    session = createSession(cfg.sessionKeyHex);
    res.json({ ok: true, sessionId: session.sessionId, message: "New codec session started" });
  });

  // ── Encoder ───────────────────────────────────────────────────────────────

  if (cfg.mode === "encoder") {
    app.post("/encode", async (req: Request, res: Response) => {
      const { data, encoding = "utf8", label } =
        req.body as { data?: string; encoding?: string; label?: string };

      if (!data) { res.status(400).json({ ok: false, error: "data field required" }); return; }

      let buf: Buffer;
      try {
        buf = encoding === "base64" ? Buffer.from(data, "base64") : Buffer.from(data, "utf8");
      } catch { res.status(400).json({ ok: false, error: "invalid encoding" }); return; }

      const result = encodeBuffer(session, buf);
      client.recordSession(result.blockCount, result.crtaChainHead);

      const payload: EncodedPayload = {
        sessionId:    result.sessionId,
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

      // Send receipt to Nucleus (no raw data)
      void client.sendReceipt({
        type:             "ENCODER-CRTA",
        sessionId:        result.sessionId,
        chainHead:        result.crtaChainHead,
        blockCount:       result.blockCount,
        originalBytes:    result.originalBytes,
        compressionRatio: result.compressionRatio,
      });

      // Optionally forward payload to decoder endpoint
      let decoderForwardStatus: string | null = null;
      if (cfg.decoderEndpointUrl) {
        try {
          const r = await fetch(cfg.decoderEndpointUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ payload, sessionKeyHex: session.sessionKeyHex }),
            signal: AbortSignal.timeout(30_000),
          });
          decoderForwardStatus = r.ok ? "forwarded" : `http_${r.status}`;
        } catch (e) {
          decoderForwardStatus = `error:${e instanceof Error ? e.message : "unknown"}`;
        }
      }

      res.json({
        ok:               true,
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
          nodeId:        cfg.nodeId,
          sessionId:     result.sessionId,
          chainHead:     result.crtaChainHead,
          blockCount:    result.blockCount,
          compressionRatio: result.compressionRatio,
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

      void client.sendReceipt({
        type:          "DECODER-VERIFY",
        sessionId:     payload.sessionId,
        chainHead:     result.chainHead,
        blockCount:    payload.blocks.length,
        originalBytes: payload.originalBytes,
        chainValid:    result.chainValid,
        failedBlocks:  result.failedBlocks,
      });

      res.json({
        ok:             true,
        sessionId:      payload.sessionId,
        decodedHex:     result.decodedHex,
        decodedBytes:   result.decodedBytes,
        chainValid:     result.chainValid,
        chainHead:      result.chainHead,
        verifiedBlocks: result.verifiedBlocks,
        failedBlocks:   result.failedBlocks,
        decodeMs:       result.decodeMs,
        receipt: {
          type:          "DECODER-VERIFY",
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
