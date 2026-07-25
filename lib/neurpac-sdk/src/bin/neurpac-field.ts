#!/usr/bin/env node
/**
 * nucleus-field — CLI entry point for the Guardian Posse Nucleus Codec field server
 *
 * Configuration via environment variables:
 *   NEURPAC_MODE           "encoder" | "decoder" (default: encoder)
 *   NEURPAC_NODE_ID        unique node identifier
 *   NEURPAC_NODE_LABEL     human-readable label
 *   NUCLEUS_API_URL        API server base URL for registration + heartbeats
 *   PORT                   HTTP port for this field server (encoder: 7340, decoder: 7341)
 *   NEURPAC_SESSION_KEY_HEX  hex session key (generated randomly if omitted)
 *   DECODER_ENDPOINT_URL   encoder-only: URL where encoded payloads are forwarded
 *   NEURPAC_PLATFORM_TOKEN platform auth token for API server registration
 *   NUCLEUS_CODEBOOK_PATH  path to pre-built codebook JSON (from build-codebook.sh)
 *   NUCLEUS_HEARTBEAT_INTERVAL_MS  heartbeat interval (default: 30000)
 */
import "dotenv/config";
import { readFileSync } from "node:fs";
import { createFieldServer } from "../server.js";
import type { CodebookEntry } from "../codec.js";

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

// ── Load pre-built GCQ codebook if available ──────────────────────────────────
let initialCodebook: CodebookEntry[] | undefined;
const codebookPath = process.env.NUCLEUS_CODEBOOK_PATH;
if (codebookPath) {
  try {
    const raw = JSON.parse(readFileSync(codebookPath, "utf8")) as {
      entries?: CodebookEntry[];
      codebookSize?: number;
    };
    if (Array.isArray(raw.entries) && raw.entries.length === 16) {
      initialCodebook = raw.entries;
      console.log(`[nucleus-field] Loaded pre-built codebook: ${raw.entries.length} entries from ${codebookPath}`);
    } else {
      console.warn(`[nucleus-field] Codebook at ${codebookPath} has unexpected shape — using default`);
    }
  } catch (err) {
    console.warn(`[nucleus-field] Could not load codebook from ${codebookPath}: ${err}`);
  }
}

const { app, client } = createFieldServer({
  mode,
  port,
  nodeId,
  nodeLabel,
  sessionKeyHex:      process.env.NEURPAC_SESSION_KEY_HEX || undefined,
  initialCodebook,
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
