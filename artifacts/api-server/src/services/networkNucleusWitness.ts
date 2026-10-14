import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { constants } from "node:fs";
import { open } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { nc2DecodeStrict } from "../lib/embeddedCodec.js";

type Host = { platform: string; arch: string; node: number; uid: number | undefined };
type Options = { hubUrl: string; confirmReadOnly: boolean; host?: Host; fetchImpl?: typeof fetch;
  readArtifact?: (owner: string, id: string) => Promise<Buffer> };
const sha256 = (value: string | Buffer) => createHash("sha256").update(value).digest("hex");
// JSON-only canonicalization; checked against the retained service contract.
function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  return `{${Object.keys(value as Record<string, unknown>).sort().map(key =>
    `${JSON.stringify(key)}:${canonical((value as Record<string, unknown>)[key])}`).join(",")}}`;
}
function requireCheck(condition: unknown, code: string): asserts condition {
  if (!condition) throw new Error(code);
}

async function readLocalArtifact(owner: string, id: string) {
  const file = join(homedir(), ".guardian-posse", "network-nucleus", sha256(owner), `${id}.nc2.enc`);
  const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const stat = await handle.stat();
    requireCheck(stat.isFile() && stat.size <= 196608 && (stat.mode & 0o077) === 0,
      "UNSAFE_LOCAL_ARTIFACT");
    return await handle.readFile();
  } finally { await handle.close(); }
}

/**
 * An explicit local Mac capture, not an installer, scanner, key rotator or cloud
 * relay. Token and observation bytes stay in memory; output is hash-only.
 */
export async function witnessNetworkNucleus(options: Options) {
  const host = options.host ?? { platform: process.platform, arch: process.arch,
    node: Number(process.versions.node.split(".")[0]), uid: process.getuid?.() };
  requireCheck(host.platform === "darwin" && host.arch === "arm64" && host.node >= 22 &&
    Number.isInteger(host.uid) && Number(host.uid) > 0, "NATIVE_MAC_NODE22_USER_REQUIRED");
  requireCheck(options.confirmReadOnly === true, "EXPLICIT_READ_ONLY_CONFIRMATION_REQUIRED");
  const base = new URL(options.hubUrl);
  requireCheck(base.protocol === "http:" && base.hostname === "127.0.0.1" &&
    !base.username && !base.password && base.pathname === "/" && !base.search && !base.hash,
  "EXPLICIT_IPV4_LOOPBACK_ORIGIN_REQUIRED");
  const fetchImpl = options.fetchImpl ?? fetch;
  const bytes = async (path: string, token?: string, body?: unknown, contentType = "application/json") => {
    const response = await fetchImpl(new URL(`/api${path}`, base), {
      method: body === undefined ? "GET" : "POST", credentials: "omit", redirect: "error",
      signal: AbortSignal.timeout(75000),
      headers: { Accept: contentType, Origin: base.origin,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (response.status !== 200 || response.headers.get("content-type")?.split(";")[0].trim() !== contentType) {
      await response.body?.cancel();
      throw new Error("NATIVE_API_RESPONSE_REQUIRED");
    }
    const reader = response.body?.getReader();
    requireCheck(reader, "NATIVE_API_RESPONSE_REQUIRED");
    try {
      let length = 0;
      const chunks: Buffer[] = [];
      for (;;) {
        const part = await reader.read();
        if (part.done) break;
        length += part.value.byteLength;
        requireCheck(length <= 196608, "RESPONSE_LIMIT");
        chunks.push(Buffer.from(part.value));
      }
      return Buffer.concat(chunks);
    } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
  };
  const json = async (path: string, token?: string, body?: unknown) =>
    JSON.parse((await bytes(path, token, body)).toString("utf8"));
  const session = await json("/platform/local-operator", undefined, {});
  requireCheck(typeof session.token === "string" && session.token.length > 0 &&
    session.loginFree === true && session.scope === "hub-computer-only", "LOCAL_OPERATOR_SESSION_REQUIRED");
  const me = await json("/platform/me", session.token);
  requireCheck(me.scope === "hub-computer-only" && me.loginFree === true &&
    typeof me.user?.id === "string" && me.user.active === true &&
    me.user.id === session.user?.id, "LOCAL_OPERATOR_READBACK_REQUIRED");
  const before = await json("/platform/network-nucleus", session.token);
  requireCheck(before.available === true && Array.isArray(before.records), "OBSERVATION_PATH_UNAVAILABLE");
  const startedAt = Date.now();
  const record = await json("/platform/network-nucleus", session.token, { confirmReadOnly: true });
  requireCheck(/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(record.id) &&
    record.source === "mac-hub-operations-observation" && record.codecProfile === "API-host NC2-LZ77 v2" &&
    record.exactBytesVerified === true && record.sourceSignature === "NOT_PROVIDED" &&
    record.pcmAcceptance === "NOT_ESTABLISHED", "UNSUPPORTED_CAPTURE_RECORD");
  const after = await json("/platform/network-nucleus", session.token);
  requireCheck(Array.isArray(after.records) && after.records.some((item: unknown) =>
    canonical(item) === canonical(record)), "RETAINED_HISTORY_READBACK_REQUIRED");
  const restored = await json(`/platform/network-nucleus/${record.id}`, session.token);
  requireCheck(canonical(restored.record) === canonical(record), "RETAINED_RECORD_CHANGED");
  const payload = await bytes(`/platform/network-nucleus/${record.id}/payload`, session.token,
    undefined, "application/octet-stream");
  requireCheck(payload.length === record.codecBytes && sha256(payload) === record.compressedSha256,
    "PAYLOAD_HASH_OR_SIZE_MISMATCH");
  const decoded = nc2DecodeStrict(payload.toString("base64"), { maxOutputBytes: 65536 });
  requireCheck(decoded.outputBytes === record.inputBytes && sha256(decoded.data) === record.inputSha256 &&
    decoded.data === canonical(restored.report), "INDEPENDENT_RESTORATION_FAILED");
  const artifact = await (options.readArtifact ?? readLocalArtifact)(`platform:${me.user.id}`, record.id);
  requireCheck(artifact.subarray(0, 4).toString() === "GPN1" &&
    artifact.length === record.retainedBytes && sha256(artifact) === record.artifactSha256,
  "LOCAL_ARTIFACT_HASH_OR_SIZE_MISMATCH");
  requireCheck(record.retainedBytes === record.codecBytes + 32 &&
    record.savedBytes === record.inputBytes - record.codecBytes &&
    Number.isFinite(record.savingsPercent) &&
    Math.abs(record.savingsPercent - (1 - record.codecBytes / record.inputBytes) * 100) < 1e-9,
  "COMPRESSION_METRICS_MISMATCH");
  const report = restored.report;
  const observedAt = Date.parse(report.capturedAt);
  requireCheck(report.schema === "gp.hub-pi1.operations-observation.v1" &&
    report.role === "hub" && report.status === "OBSERVATION_ONLY" &&
    report.capturedAt === record.observedAt && Number.isFinite(observedAt) &&
    observedAt >= startedAt - 5000 && observedAt <= Date.now() + 5000,
  "FRESH_NATIVE_OBSERVATION_REQUIRED");
  requireCheck(!before.records.some((item: { id?: string }) => item?.id === record.id),
    "FRESH_CAPTURE_ID_REQUIRED");
  return {
    schema: "gp.mac-network-nucleus.witness.v1",
    status: options.host || options.fetchImpl || options.readArtifact ? "SYNTHETIC_OBSERVATION_PATH_CHECK" : "LOCAL_MAC_OBSERVATION_PATH_CHECKED",
    witnessedAt: new Date().toISOString(), recordId: record.id,
    ownerScopeSha256: sha256(`platform:${me.user.id}`),
    inputBytes: record.inputBytes, codecBytes: record.codecBytes, retainedBytes: record.retainedBytes,
    inputSha256: record.inputSha256, compressedSha256: record.compressedSha256,
    artifactSha256: record.artifactSha256, savedBytes: record.savedBytes, savingsPercent: record.savingsPercent,
    independentPayloadRestoration: true, retainedOwnerHistoryReadback: true,
    localEncryptedArtifactHashReadback: true,
    networkObservation: report.network?.observation === "OBSERVED" ? "OBSERVED" : "UNKNOWN",
    sourceSignature: "NOT_PROVIDED", pcmAcceptance: "NOT_ESTABLISHED", productionReady: false,
    limits: "API-host observation payload only. Not native field-service acceptance, LAN bandwidth savings, signed hardware identity or PCM approval.",
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const urlIndex = args.indexOf("--hub-url");
  const valid = args.length === 3 && urlIndex >= 0 && args.includes("--confirm-read-only") &&
    typeof args[urlIndex + 1] === "string" && !args[urlIndex + 1].startsWith("--");
  const run = async () => {
    if (!valid) throw new Error("ARGUMENTS_REQUIRED");
    return witnessNetworkNucleus({ hubUrl: args[urlIndex + 1], confirmReadOnly: true });
  };
  void run().then(result => console.log(JSON.stringify(result, null, 2))).catch(error => {
    // No response body, token, host report, IP inventory or private key output.
    const code = /^[A-Z0-9_]+$/.test(error?.message ?? "") ? error.message : "WITNESS_FAILED";
    console.log(JSON.stringify({ schema: "gp.mac-network-nucleus.witness.v1", status: "NOT_WITNESSED", error: code, productionReady: false }));
    process.exitCode = 1;
  });
}
