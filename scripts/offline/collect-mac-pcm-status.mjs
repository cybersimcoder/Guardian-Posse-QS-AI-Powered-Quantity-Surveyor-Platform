import path from "node:path";
import { fileURLToPath } from "node:url";

const TARGETS = [
  ["hub", "http://127.0.0.1:18080/api/hub/health"],
  ["spiderClaw", "http://127.0.0.1:18080/api/spiderclaw/health"],
  ["spiderClawJournal", "http://127.0.0.1:18080/api/spiderclaw/governance/journal/verify"],
  ["pcmCodebooks", "http://127.0.0.1:18080/api/nucleus/codebooks/status"],
  ["macEvidence", "http://127.0.0.1:18080/api/platform/hub-evidence"],
  ["encoder", "http://127.0.0.1:7340/health"],
  ["decoder", "http://127.0.0.1:7341/health"],
];
const STATES = new Set(["ok", "error", "unconfigured", "not_observed", "available", "unavailable",
  "candidate", "approved_evaluation", "active_evaluation", "production", "retired", "revoked",
  "not_configured", "encoder", "decoder", "darwin", "linux", "arm64", "x64"]);
const enumValue = value => STATES.has(value) ? value : null;
const boolean = value => typeof value === "boolean" ? value : null;
const integer = value => Number.isSafeInteger(value) && value >= 0 ? value : null;
const hash = value => typeof value === "string" && /^[a-f0-9]{64}$/i.test(value) ? value : null;

/** Fixed diagnostic labels only. Never return response messages, paths or keys. */
export function classifyServerError(body) {
  const text = [body?.error, body?.message].filter(value => typeof value === "string")
    .join(" ").slice(0, 4096);
  // Literal errors emitted by @clerk/backend. They have neither a "Clerk:"
  // prefix nor the contiguous "Missing secretKey" wording.
  if (/^Missing Clerk Secret Key(?: or API Key)?\./.test(text))
    return "CLERK_SECRET_KEY_CONFIGURATION_FAILURE";
  const clerk = /@clerk\/|clerkMiddleware|Clerk:/i.test(text);
  const missingPublic = /missing\s+publishable\s*key|requires\s+(?:a\s+)?publishable\s*key|publishable\s*key.{0,64}(?:missing|required|not found)/i.test(text);
  const missingSecret = /missing\s+secret\s*key|secret\s*key.{0,64}(?:missing|required|not found)/i.test(text);
  if (clerk && missingPublic) return "CLERK_PUBLIC_KEY_CONFIGURATION_FAILURE";
  if (clerk && missingSecret) return "CLERK_SECRET_KEY_CONFIGURATION_FAILURE";
  if (missingPublic) return "PUBLIC_KEY_CONFIGURATION_FAILURE_PROVIDER_UNCONFIRMED";
  if (clerk && /getAuth/i.test(text) && /without|not initialized|not run/i.test(text))
    return "CLERK_REQUEST_MIDDLEWARE_FAILURE";
  if (body?.code === "42P01" || /relation "[^"\r\n]{1,160}" does not exist/i.test(text))
    return "DATABASE_RELATION_MISSING";
  if (body?.code === "42703" || /column "[^"\r\n]{1,160}" does not exist/i.test(text))
    return "DATABASE_COLUMN_MISSING";
  if (body?.code === "ENOENT" || /\bENOENT\b/.test(text)) return "LOCAL_FILE_MISSING";
  if (["EACCES", "EPERM"].includes(body?.code) || /\b(?:EACCES|EPERM)\b/.test(text))
    return "LOCAL_PERMISSION_FAILURE";
  return "UNCLASSIFIED_SERVER_ERROR";
}

export function summarize(body) {
  return {
    ok: boolean(body?.ok), status: enumValue(body?.status), mode: enumValue(body?.mode),
    reportedPlatform: enumValue(body?.runtime?.platform), reportedArch: enumValue(body?.runtime?.arch),
    journalValid: boolean(body?.valid), genesisExists: boolean(body?.genesis_exists),
    codebookMode: enumValue(body?.readiness?.codebookMode),
    signerTrustConfigured: boolean(body?.trust?.trustedPublicKeyConfigured),
    signerFingerprint: hash(body?.trust?.trustedSignerFingerprint),
    activeArtifactDigest: hash(body?.activeCodebook?.artifactDigest),
    activeArtifactState: enumValue(body?.activeCodebook?.state),
    candidateCount: Array.isArray(body?.codebooks) ? body.codebooks.length : null,
    codebooks: Array.isArray(body?.codebooks) ? body.codebooks.slice(0, 100).map(record => ({
      digest: hash(record?.artifactDigest), state: enumValue(record?.state),
    })) : null,
    codebookListTruncated: Array.isArray(body?.codebooks) && body.codebooks.length > 100,
    nucleusEvidenceState: enumValue(body?.nucleus?.state),
    nucleusRecordedNodes: integer(body?.nucleus?.totalNodes),
    spiderClawAuditSource: enumValue(body?.inference?.state),
    services: body?.services && typeof body.services === "object"
      ? Object.fromEntries(["postgres", "nucleus_encoder", "nucleus_decoder", "spiderclaw", "pcm"]
        .map(name => [name, enumValue(body.services[name]?.status)])) : null,
  };
}

export async function collect(fetchImpl = fetch) {
  const results = await Promise.all(TARGETS.map(async ([name, url]) => {
    const result = { name };
    try {
      const response = await fetchImpl(url, {
        method: "GET", redirect: "error", signal: AbortSignal.timeout(8000),
        headers: { Accept: "application/json" },
      });
      result.httpStatus = response.status;
      if (![200, 409, 500].includes(response.status)) {
        result.result = [401, 403].includes(response.status) ? "AUTH_REQUIRED" : "UNAVAILABLE_OR_UNSUPPORTED";
        await response.body?.cancel().catch(() => {});
        return result;
      }
      if (response.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json")
        throw Error("not-json");
      const reader = response.body.getReader();
      const chunks = []; let size = 0;
      try {
        for (;;) {
          const part = await reader.read();
          if (part.done) break;
          size += part.value.byteLength;
          if (size > 65536) throw Error("response-limit");
          chunks.push(Buffer.from(part.value));
        }
      } finally {
        await reader.cancel().catch(() => {}); reader.releaseLock();
      }
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      if (response.status === 500) {
        result.result = "SERVER_ERROR";
        result.failureClass = classifyServerError(body);
      } else {
        result.result = "SANITIZED_STATUS_ONLY";
        result.observation = summarize(body);
      }
    } catch {
      result.result = "UNAVAILABLE_OR_INVALID_RESPONSE";
    }
    return result;
  }));
  return { capturedAt: new Date().toISOString(), scope: "Mac-local read-only status",
    readiness: "NOT_CONFIRMED",
    limits: "No enforcement, training, native RTOS, signed-receipt acceptance, or network savings proven.",
    results };
}

if (process.argv[1] === "-" ||
    (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))) {
  if (process.platform !== "darwin" || process.arch !== "arm64" || process.getuid?.() === 0) {
    console.log(JSON.stringify({ result: "STOP", reason: "Run on the ARM64 Mac as its normal user, not sudo." }));
    process.exitCode = 2;
  } else console.log(JSON.stringify(await collect(), null, 2));
}
