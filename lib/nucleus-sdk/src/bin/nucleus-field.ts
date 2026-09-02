#!/usr/bin/env node
/**
 * nucleus-field — CLI entry point for the Guardian Posse Nucleus Codec field server
 *
 * Configuration via environment variables:
 *   NUCLEUS_MODE           "encoder" | "decoder" (default: encoder)
 *   NUCLEUS_NODE_ID        unique node identifier
 *   NUCLEUS_NODE_LABEL     human-readable label
 *   NUCLEUS_API_URL        API server base URL for registration + heartbeats
 *   PORT                   HTTP port for this field server (encoder: 7340, decoder: 7341)
 *   NUCLEUS_SESSION_KEY_HEX  hex session key (generated randomly if omitted)
 *   DECODER_ENDPOINT_URL   encoder-only: URL where encoded payloads are forwarded
 *   NUCLEUS_PLATFORM_TOKEN platform auth token for API server registration
 *   NUCLEUS_CODEBOOK_PATH  path to pre-built codebook JSON (from build-codebook.sh)
 *   NUCLEUS_HEARTBEAT_INTERVAL_MS  heartbeat interval (default: 30000)
 */
import { existsSync, readFileSync } from "node:fs";
import { createFieldServer } from "../server.js";
import {
  type CodebookTrainingProvenance,
  verifyCodebookArtifactV2,
} from "../codebookBuilder.js";

if (existsSync(".env")) {
  const processWithEnvLoader = process as NodeJS.Process & {
    loadEnvFile?: (path?: string) => void;
  };
  processWithEnvLoader.loadEnvFile?.(".env");
}

const mode = (process.env.NUCLEUS_MODE ?? "encoder") as "encoder" | "decoder";
const port = parseInt(process.env.PORT ?? "7340", 10);
const bindHost = process.env.NUCLEUS_BIND_HOST?.trim() || "127.0.0.1";
const apiToken = process.env.NUCLEUS_FIELD_API_TOKEN?.trim() || undefined;
const approvedCodebookArtifactDigest = process.env.NUCLEUS_CODEBOOK_APPROVED_DIGEST?.trim();

if (!["encoder", "decoder"].includes(mode)) {
  console.error(`[nucleus-field] NUCLEUS_MODE must be "encoder" or "decoder", got: ${mode}`);
  process.exit(1);
}
if (!["127.0.0.1", "::1", "localhost"].includes(bindHost) && (!apiToken || apiToken.length < 32)) {
  console.error("[nucleus-field] Non-loopback binding requires NUCLEUS_FIELD_API_TOKEN with at least 32 characters");
  process.exit(1);
}

const nodeId    = process.env.NUCLEUS_NODE_ID    ?? `${mode}-node-${process.pid}`;
const nodeLabel = process.env.NUCLEUS_NODE_LABEL ?? (mode === "encoder" ? "OtCOMPLY Encoder" : "GP Decoder");
const nucleusApiUrl = process.env.NUCLEUS_API_URL ?? "";

if (!nucleusApiUrl) {
  console.warn("[nucleus-field] NUCLEUS_API_URL not set — heartbeats will be skipped");
}

// ── Load pre-built GCQ codebook if available ──────────────────────────────────
let initialCodebook: import("../codec.js").CodebookEntry[] | undefined;
let codebookMetadata: CodebookTrainingProvenance & {
  artifactDigest: string;
} | undefined;
const codebookPath = process.env.NUCLEUS_CODEBOOK_PATH;
if (codebookPath) {
  try {
    if (!approvedCodebookArtifactDigest) {
      throw new Error("NUCLEUS_CODEBOOK_APPROVED_DIGEST is required for a configured codebook");
    }
    const verified = verifyCodebookArtifactV2(
      JSON.parse(readFileSync(codebookPath, "utf8")),
      approvedCodebookArtifactDigest,
    );
    initialCodebook = verified.entries;
    codebookMetadata = {
      artifactDigest: verified.artifactDigest,
      ...verified.provenance,
    };
    console.log(`[nucleus-field] Loaded provenance-bound codebook: ${verified.entries.length} entries · ${verified.artifactDigest.slice(0, 16)}…`);
  } catch (err) {
    console.error(`[nucleus-field] Refusing configured codebook ${codebookPath}: ${err}`);
    process.exit(1);
  }
}

const { app, client } = createFieldServer({
  mode,
  port,
  nodeId,
  nodeLabel,
  sessionKeyHex:      process.env.NUCLEUS_SESSION_KEY_HEX || undefined,
  initialCodebook,
  codebookMetadata,
  approvedCodebookArtifactDigest,
  apiToken,
  decoderEndpointUrl: process.env.DECODER_ENDPOINT_URL    || undefined,
  nucleus: {
    nucleusApiUrl,
    nodeId,
    nodeLabel,
    mode,
    platformToken:       process.env.NUCLEUS_PLATFORM_TOKEN || undefined,
    heartbeatIntervalMs: parseInt(process.env.NUCLEUS_HEARTBEAT_INTERVAL_MS ?? "30000", 10),
  },
});

app.listen(port, bindHost, () => {
  console.log(`[nucleus-field] ${nodeLabel} (${mode}) listening on ${bindHost}:${port}`);
  console.log(`[nucleus-field] node-id=${nodeId}`);
  console.log(`[nucleus-field] nucleus=${nucleusApiUrl || "(none)"}`);
  if (mode === "encoder" && process.env.DECODER_ENDPOINT_URL) {
    console.log(`[nucleus-field] decoder-forward=${process.env.DECODER_ENDPOINT_URL}`);
  }
  if (nucleusApiUrl) client.start();
});

process.on("SIGTERM", () => { client.stop(); process.exit(0); });
process.on("SIGINT",  () => { client.stop(); process.exit(0); });
