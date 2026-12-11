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
 *   NUCLEUS_ED25519_PRIVATE_KEY_FILE owner-only PEM file (production required)
 *   NUCLEUS_CREDENTIAL_STATE_FILE owner-only durable sequence-state JSON
 *   NUCLEUS_MIN_HEARTBEAT_SEQUENCE / NUCLEUS_MIN_RECEIPT_SEQUENCE rollback floors
 *   NUCLEUS_ED25519_PRIVATE_KEY legacy/development-only inline PEM; rejected in production
 *   NUCLEUS_TELEMETRY_MIRROR_CONFIG optional private metadata file; Mac Keychain only
 *
 * Run `nucleus-field init-credential` to generate a private key, state file,
 * and public-only enrollment request. Optional file paths are supplied through
 * the variables above plus NUCLEUS_ENROLLMENT_REQUEST_FILE.
 * `init-telemetry-mirror` prepares a separate encrypted journal using the
 * existing signing identity. It performs no network access or service activation.
 */
import { existsSync, readFileSync } from "node:fs";
import { createHash, createPrivateKey, createPublicKey, randomBytes } from "node:crypto";
import { resolve } from "node:path";
import { ApplicationLifecycle, exposeApplicationShutdown } from "../applicationLifecycle.js";
import { createFieldServer } from "../server.js";
import { loadPathCConfig } from "../pathCRuntime.js";
import {
  type CodebookTrainingProvenance,
  verifyCodebookArtifactV2,
} from "../codebookBuilder.js";
import {
  assertOwnerOnlyFile,
  createCredentialMaterial,
  createFileSequenceStateStore,
  writeInitialCredentialFiles,
  writeOwnerOnlyAtomic,
} from "../credentials.js";
import { createPrivateKeyStorage, type PrivateKeyStorageKind } from "../privateKeyStorage.js";
import { FileOfflineEventQueueStore } from "../offlineEventQueue.js";
import { openTelemetryMirror, prepareTelemetryMirror } from "../telemetryMirrorFiles.js";

const credentialStorage = (): PrivateKeyStorageKind => {
  const value = process.env.NUCLEUS_CREDENTIAL_BACKEND?.trim() || "auto";
  if (!["auto", "keychain", "dpapi", "secret-service", "tpm2", "file"].includes(value)) {
    throw new Error("NUCLEUS_CREDENTIAL_BACKEND must be auto, keychain, dpapi, secret-service, tpm2, or file");
  }
  return value as PrivateKeyStorageKind;
};

const loadQueueKey = (path: string): Buffer => {
  assertOwnerOnlyFile(path);
  const text = readFileSync(path, "utf8").trim();
  const key = /^[0-9a-f]{64}$/i.test(text) ? Buffer.from(text, "hex") : Buffer.from(text, "base64");
  if (key.length !== 32) throw new Error("NUCLEUS_OFFLINE_QUEUE_KEY_FILE must contain exactly 32 bytes as hex or base64");
  return key;
};

if (existsSync(".env")) {
  const processWithEnvLoader = process as NodeJS.Process & {
    loadEnvFile?: (path?: string) => void;
  };
  processWithEnvLoader.loadEnvFile?.(".env");
}

if (process.argv[2] === "init-credential") {
  const initMode = (process.env.NUCLEUS_MODE ?? "encoder") as "encoder" | "decoder";
  if (!["encoder", "decoder"].includes(initMode)) throw new Error("NUCLEUS_MODE must be encoder or decoder");
  const nodeId = process.env.NUCLEUS_NODE_ID ?? `${initMode}-node`;
  const statePath = resolve(process.env.NUCLEUS_CREDENTIAL_STATE_FILE ?? "nucleus-credential-state.json");
  const enrollmentPath = resolve(process.env.NUCLEUS_ENROLLMENT_REQUEST_FILE ?? "nucleus-enrollment-request.json");
  const keyBlobPath = resolve(process.env.NUCLEUS_ED25519_PRIVATE_KEY_FILE ?? "nucleus-ed25519-private.pem");
  const queueKeyPath = resolve(process.env.NUCLEUS_OFFLINE_QUEUE_KEY_FILE ?? "nucleus-offline-queue.key");
  if (existsSync(queueKeyPath)) throw new Error("Refusing to overwrite an existing offline queue key");
  const material = createCredentialMaterial();
  const storage = createPrivateKeyStorage({
    credentialId: material.credentialId,
    storage: credentialStorage(),
    fallbackPath: keyBlobPath,
    allowFileFallback: process.env.NUCLEUS_ALLOW_FILE_KEY_FALLBACK === "true",
  });
  storage.save(material.privateKeyPem);
  try {
    // Do not write an enrollment request for an identity that cannot be read
    // back from native storage (or whose recovered key is not the generated key).
    const recoveredPublic = createPublicKey(createPrivateKey(storage.load()))
      .export({ type: "spki", format: "der" });
    if (createHash("sha256").update(recoveredPublic).digest("hex") !== material.fingerprint) {
      throw new Error("Native credential readback did not match the generated public key");
    }
    writeInitialCredentialFiles({ nodeId, nodeLabel: process.env.NUCLEUS_NODE_LABEL ?? nodeId, mode: initMode, statePath, enrollmentPath }, material);
    writeOwnerOnlyAtomic(queueKeyPath, `${randomBytes(32).toString("hex")}\n`);
  } catch (error) {
    storage.remove();
    throw error;
  }
  console.log(`enrollment JSON: ${enrollmentPath}`);
  console.log(`credential ID: ${material.credentialId}`);
  console.log(`public-key fingerprint: ${material.fingerprint}`);
  console.log(`private-key backend: ${storage.kind}`);
  process.exit(0);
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
const credentialId = process.env.NUCLEUS_CREDENTIAL_ID ?? "";
const privateKeyPath = process.env.NUCLEUS_ED25519_PRIVATE_KEY_FILE?.trim();
const statePath = process.env.NUCLEUS_CREDENTIAL_STATE_FILE?.trim();
const queuePath = process.env.NUCLEUS_OFFLINE_QUEUE_FILE?.trim();
const queueKeyPath = process.env.NUCLEUS_OFFLINE_QUEUE_KEY_FILE?.trim();
const inlinePrivateKey = process.env.NUCLEUS_ED25519_PRIVATE_KEY;
let privateKey = "";
let resolvedCredentialBackend: string | undefined;
let initialHeartbeatSequence: number | undefined;
let initialReceiptSequence: number | undefined;
let sequenceStateStore: ReturnType<typeof createFileSequenceStateStore> | undefined;
if (privateKeyPath) {
  if (!statePath) throw new Error("NUCLEUS_CREDENTIAL_STATE_FILE is required with NUCLEUS_ED25519_PRIVATE_KEY_FILE");
  if (!credentialId) throw new Error("NUCLEUS_CREDENTIAL_ID is required with a credential key file");
  const storage = createPrivateKeyStorage({
    credentialId,
    storage: credentialStorage(),
    fallbackPath: resolve(privateKeyPath),
    allowFileFallback: process.env.NUCLEUS_ALLOW_FILE_KEY_FALLBACK === "true",
  });
  privateKey = storage.load();
  resolvedCredentialBackend = storage.kind;
  const minimum = (name: string): number | undefined => {
    const value = process.env[name];
    if (value === undefined || value === "") return undefined;
    const number = Number(value);
    if (!Number.isSafeInteger(number) || number < 0) throw new Error(`${name} must be a non-negative safe integer`);
    return number;
  };
  sequenceStateStore = createFileSequenceStateStore(statePath, { nodeId, credentialId }, {
    heartbeatSequence: minimum("NUCLEUS_MIN_HEARTBEAT_SEQUENCE"),
    receiptSequence: minimum("NUCLEUS_MIN_RECEIPT_SEQUENCE"),
  });
  initialHeartbeatSequence = sequenceStateStore.initialState.heartbeatSequence;
  initialReceiptSequence = sequenceStateStore.initialState.receiptSequence;
} else if (inlinePrivateKey) {
  if (process.env.NODE_ENV === "production" && process.env.NUCLEUS_ALLOW_LEGACY_INLINE_KEY !== "true") {
    throw new Error("NUCLEUS_ED25519_PRIVATE_KEY is forbidden in production; use NUCLEUS_ED25519_PRIVATE_KEY_FILE (or explicitly set NUCLEUS_ALLOW_LEGACY_INLINE_KEY=true only for migration)");
  }
  console.warn("[nucleus-field] using legacy inline private key; use init-credential and NUCLEUS_ED25519_PRIVATE_KEY_FILE");
  privateKey = inlinePrivateKey;
} else if (nucleusApiUrl) {
  throw new Error("Nucleus delivery requires configured native credential storage and NUCLEUS_CREDENTIAL_STATE_FILE");
}

if (nucleusApiUrl && (!queuePath || !queueKeyPath)) {
  throw new Error("Nucleus delivery requires NUCLEUS_OFFLINE_QUEUE_FILE and NUCLEUS_OFFLINE_QUEUE_KEY_FILE");
}

if (!nucleusApiUrl) {
  console.warn("[nucleus-field] NUCLEUS_API_URL not set — heartbeats will be skipped");
}

// Explicit opt-in only. The file contains receiver/identity metadata, not tokens or PEM.
const mirrorFile = process.env.NUCLEUS_TELEMETRY_MIRROR_CONFIG?.trim();
if (mirrorFile && (!nucleusApiUrl || !privateKeyPath || !sequenceStateStore || !queuePath || !queueKeyPath ||
    process.platform !== "darwin" || resolvedCredentialBackend !== "keychain"))
  throw Error("Mac dual delivery requires the existing loopback primary, Keychain identity and durable primary queue/state");
if (mirrorFile) {
  const primary = new URL(nucleusApiUrl);
  if (!["http:", "https:"].includes(primary.protocol) || !["127.0.0.1", "localhost", "[::1]"].includes(primary.hostname) ||
      primary.username || primary.password || primary.search || primary.hash)
    throw Error("Mac dual delivery must preserve a loopback primary");
}
if (process.argv[2] === "init-telemetry-mirror") {
  if (!mirrorFile) throw Error("NUCLEUS_TELEMETRY_MIRROR_CONFIG is required");
  await prepareTelemetryMirror(resolve(mirrorFile), { nodeId, credentialId, privateKey });
  console.log(JSON.stringify({ status: "STAGED_NOT_READY", signingIdentity: "existing-preserved",
    receiverEnrollment: "NOT_VERIFIED", networkAccess: "NOT_RUN", serviceActivation: "NOT_RUN" }));
  process.exit(0);
}
const isPathCArgs = process.argv.length === 4 && process.argv[2] === "--path-c-config";
if (process.argv.length > 2 && !isPathCArgs) throw Error("Unknown nucleus-field operation");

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

const heartbeatInterval = Number(process.env.NUCLEUS_HEARTBEAT_INTERVAL_MS ?? "30000");
if (mirrorFile && (!Number.isSafeInteger(heartbeatInterval) || heartbeatInterval < 5000 || heartbeatInterval > 60000))
  throw Error("Dual delivery heartbeat interval must be between 5000 and 60000 ms");
const primaryQueue = queuePath && queueKeyPath ? {
  key: loadQueueKey(queueKeyPath),
  keyVersion: process.env.NUCLEUS_OFFLINE_QUEUE_KEY_VERSION?.trim() || "v1",
  store: new FileOfflineEventQueueStore(resolve(queuePath)),
  maxEvents: Number(process.env.NUCLEUS_OFFLINE_QUEUE_MAX_EVENTS ?? "1000"),
} : undefined;
const mirrorHandle = mirrorFile
  ? await openTelemetryMirror(resolve(mirrorFile), { nodeId, credentialId, privateKey })
  : undefined;
// Public trust/policy file only. Existing native credential storage remains authoritative.
const pathCIndex = process.argv.indexOf("--path-c-config");
if (pathCIndex >= 0 && (!process.argv[pathCIndex+1] || process.argv[pathCIndex+1].startsWith("--") ||
    process.argv.lastIndexOf("--path-c-config") !== pathCIndex)) throw Error("PATH_C_CONFIG_ARGUMENT");
const pathCFile = pathCIndex >= 0 ? resolve(process.argv[pathCIndex+1]) : undefined;
const setup = () => createFieldServer({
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
  pathC:pathCFile ? () => loadPathCConfig(pathCFile) : undefined,
  nucleus: {
    nucleusApiUrl,
    nodeId,
    nodeLabel,
    mode,
    privateKey,
    credentialId,
    heartbeatIntervalMs: heartbeatInterval,
    initialHeartbeatSequence,
    initialReceiptSequence,
    sequenceStateStore,
    telemetryMirror: mirrorHandle?.config,
    onDeliveryError: () => console.error("[nucleus-field] telemetry delivery degraded; inspect private local status"),
    offlineEventQueue: primaryQueue,
  },
});
let field: ReturnType<typeof createFieldServer>;
try { field = setup(); } catch (error) { mirrorHandle?.release(); throw error; }
const { app, client } = field;

const lifecycle = new ApplicationLifecycle();
exposeApplicationShutdown(lifecycle);
lifecycle.quiesce(() => client.stop());
const listener = app.listen(port, bindHost, () => {
  console.log(`[nucleus-field] ${nodeLabel} (${mode}) listening on ${bindHost}:${port}`);
  console.log(`[nucleus-field] node-id=${nodeId}`);
  console.log(`[nucleus-field] nucleus=${nucleusApiUrl || "(none)"}`);
  if (mode === "encoder" && process.env.DECODER_ENDPOINT_URL) {
    console.log(`[nucleus-field] decoder-forward=${process.env.DECODER_ENDPOINT_URL}`);
  }
  if (nucleusApiUrl && !lifecycle.draining) client.start();
}).on("error", () => {
  console.error("[nucleus-field] listener failed; existing service was not replaced");
  void shutdown(1);
});

// HTTP completion includes receipt delivery and decoder forwarding. Do not
// close the client/mirror or release its lock before those requests finish.
lifecycle.drain(() => new Promise<void>((resolve, reject) => {
  listener.close(error => error && (!("code" in error) || error.code !== "ERR_SERVER_NOT_RUNNING") ? reject(error) : resolve());
  listener.closeIdleConnections();
}));
lifecycle.finalize(async () => { await client.close(); mirrorHandle?.release(); });
async function shutdown(exitCode = 0) {
  try { await lifecycle.shutdown(); process.exitCode = exitCode; }
  catch {
    console.error("[nucleus-field] shutdown incomplete; mirror lock retained for operator review");
    process.exitCode = 1;
  }
}
process.on("SIGTERM", () => { void shutdown(); });
process.on("SIGINT", () => { void shutdown(); });
