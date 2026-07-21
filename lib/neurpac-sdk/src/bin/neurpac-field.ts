#!/usr/bin/env node
/**
 * neurpac-field — CLI entry point for the NeurPac field server
 *
 * Configuration via environment variables (see .env.example):
 *   NEURPAC_MODE, NEURPAC_NODE_ID, NEURPAC_NODE_LABEL,
 *   NUCLEUS_API_URL, PORT, NEURPAC_SESSION_KEY_HEX,
 *   DECODER_ENDPOINT_URL, NEURPAC_PLATFORM_TOKEN
 */
import "dotenv/config";
import { createFieldServer } from "../server.js";

const mode = (process.env.NEURPAC_MODE ?? "encoder") as "encoder" | "decoder";
const port = parseInt(process.env.PORT ?? "7340", 10);

if (!["encoder", "decoder"].includes(mode)) {
  console.error(`[neurpac-field] NEURPAC_MODE must be "encoder" or "decoder", got: ${mode}`);
  process.exit(1);
}

const nodeId    = process.env.NEURPAC_NODE_ID    ?? `${mode}-node-${process.pid}`;
const nodeLabel = process.env.NEURPAC_NODE_LABEL ?? (mode === "encoder" ? "OtCOMPLY Encoder" : "GP Decoder");
const nucleusApiUrl = process.env.NUCLEUS_API_URL ?? "";

if (!nucleusApiUrl) {
  console.warn("[neurpac-field] NUCLEUS_API_URL not set — heartbeats will be skipped");
}

const { app, client } = createFieldServer({
  mode,
  port,
  nodeId,
  nodeLabel,
  sessionKeyHex:      process.env.NEURPAC_SESSION_KEY_HEX || undefined,
  decoderEndpointUrl: process.env.DECODER_ENDPOINT_URL    || undefined,
  nucleus: {
    nucleusApiUrl,
    nodeId,
    nodeLabel,
    mode,
    platformToken:       process.env.NEURPAC_PLATFORM_TOKEN || undefined,
    heartbeatIntervalMs: parseInt(process.env.NUCLEUS_HEARTBEAT_INTERVAL_MS ?? "30000", 10),
  },
});

app.listen(port, "0.0.0.0", () => {
  console.log(`[neurpac-field] ${nodeLabel} (${mode}) listening on 0.0.0.0:${port}`);
  console.log(`[neurpac-field] node-id=${nodeId}`);
  console.log(`[neurpac-field] nucleus=${nucleusApiUrl || "(none)"}`);
  if (mode === "encoder" && process.env.DECODER_ENDPOINT_URL) {
    console.log(`[neurpac-field] decoder-forward=${process.env.DECODER_ENDPOINT_URL}`);
  }
  if (nucleusApiUrl) client.start();
});

process.on("SIGTERM", () => { client.stop(); process.exit(0); });
process.on("SIGINT",  () => { client.stop(); process.exit(0); });
