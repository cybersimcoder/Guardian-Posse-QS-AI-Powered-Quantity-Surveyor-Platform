"use strict";
// A bounded loopback GET observation. Does not capture or encode host telemetry.
async function collect({ host = { platform: process.platform, arch: process.arch,
  node: Number(process.versions.node.split(".")[0]), uid: process.getuid?.() }, fetchImpl = fetch,
  inspectFrontend = false } = {}) {
  if (host.platform !== "darwin" || host.arch !== "arm64" || host.node < 22 || !Number.isInteger(host.uid) || host.uid <= 0)
    throw Object.assign(Error("NATIVE_MAC_NODE22_USER_REQUIRED"), { code: "NATIVE_MAC_NODE22_USER_REQUIRED" });
  const routes = [
    ["HUB_8080", "http://127.0.0.1:8080/api/nucleus/status"],
    ["HUB_18080", "http://127.0.0.1:18080/api/nucleus/status"],
    ["ENCODER_7340", "http://127.0.0.1:7340/health"],
    ["DECODER_7341", "http://127.0.0.1:7341/health"],
  ], observations = [];
  for (const [id, url] of routes) {
    let response, reader;
    try {
      response = await fetchImpl(url, { method: "GET", redirect: "error", credentials: "omit",
        headers: { Accept: "application/json" }, signal: AbortSignal.timeout(5000) });
      if (response.status !== 200 || response.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
        await response.body?.cancel();
        observations.push({ id, httpStatus: response.status, observation: "NOT_JSON_SUCCESS",
          mode: null, encoderUp: null, decoderUp: null }); continue;
      }
      reader = response.body.getReader(); const chunks = []; let count = 0;
      for (;;) {
        const part = await reader.read(); if (part.done) break;
        count += part.value.byteLength; if (count > 16384) throw Error("RESPONSE_LIMIT");
        chunks.push(Buffer.from(part.value));
      }
      const data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      if (!data || typeof data !== "object" || Array.isArray(data)) throw Error("INVALID_RESPONSE");
      const boolean = v => typeof v === "boolean" ? v : null;
      observations.push({ id, httpStatus: 200, observation: "JSON_STATUS_OBSERVED",
        mode: ["embedded", "external", "encoder", "decoder", "nc2"].includes(data.mode) ? data.mode : null,
        encoderUp: boolean(data.encoder?.up), decoderUp: boolean(data.decoder?.up) });
    } catch {
      observations.push({ id, httpStatus: response?.status ?? null, observation: "UNREACHABLE_OR_UNSUPPORTED",
        mode: null, encoderUp: null, decoderUp: null });
    } finally {
      if (reader) { await reader.cancel().catch(() => {}); reader.releaseLock(); }
    }
  }
  const frontendSessionContract = inspectFrontend
    ? await inspectLocalFrontend(fetchImpl) : { status: "NOT_REQUESTED" };
  return { schema: "gp.mac-nucleus.runtime-observation.v1", frontendSessionContract,
    status: observations.some(o => o.observation === "JSON_STATUS_OBSERVED")
      ? "RUNTIME_ROUTES_OBSERVED_NOT_FLOW_PROOF" : "NO_CODEC_ROUTE_OBSERVED",
    observations, candidateRuntimeBinding: "NOT_VERIFIED", hostTelemetryCaptured: false,
    liveFlowWitness: "NOT_PERFORMED", pcmGovernanceAcceptance: "NOT_VERIFIED",
    localFilesWritten: false, subprocessesStarted: false, servicesRestarted: false,
    databaseAccess: "NOT_REQUESTED", keysAccessed: false, mirroringEnabled: false,
    signing: "NOT_VERIFIED", productionReady: false };
}
async function inspectLocalFrontend(send) {
  const modules = [
    ["provider", "http://127.0.0.1:5173/src/lib/authContext.tsx"],
    ["capture", "http://127.0.0.1:5173/src/components/NucleusCodecPanel.tsx"],
  ];
  const observed = {};
  for (const [id, url] of modules) {
    let reader, response;
    try {
      response = await send(url, { method: "GET", redirect: "error", credentials: "omit",
        headers: { Accept: "application/javascript, text/javascript" }, signal: AbortSignal.timeout(5000) });
      if (response.status !== 200 || !/^(application|text)\/javascript\b/i.test(response.headers.get("content-type") ?? "")) {
        const type = (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
        await response.body?.cancel();
        observed[id] = { status: "SOURCE_UNAVAILABLE", httpStatus: response.status,
          responseType: ["text/html", "application/json", "text/javascript", "application/javascript"].includes(type) ? type : "OTHER_OR_MISSING",
          reason: response.status === 200 ? "NOT_JAVASCRIPT" : "HTTP_NOT_OK" };
        continue;
      }
      reader = response.body.getReader();
      const chunks = []; let size = 0;
      for (;;) {
        const part = await reader.read(); if (part.done) break;
        size += part.value.byteLength; if (size > 524288) throw Error("SOURCE_LIMIT");
        chunks.push(Buffer.from(part.value));
      }
      const source = Buffer.concat(chunks).toString("utf8");
      observed[id] = { status: "PUBLIC_MODULE_OBSERVED",
        sourceSha256: require("node:crypto").createHash("sha256").update(source).digest("hex"),
        declaresLocalSource: /["']?authSource["']?\s*:\s*["']platform["']/.test(source),
        usesVerifiedLocalHook: source.includes("useLocalHubSession"),
        hasStrictSourceGuard: /auth\.authSource\s*!==\s*["']platform["']/.test(source),
        hasCompatibilityGuard: source.includes("hasNucleusLocalSession") };
    } catch (error) {
      observed[id] = { status: "SOURCE_UNAVAILABLE", httpStatus: response?.status ?? null,
        reason: error?.message === "SOURCE_LIMIT" ? "SOURCE_LIMIT" :
          response ? "SOURCE_READ_FAILED" : "REQUEST_FAILED" };
    }
    finally { if (reader) { await reader.cancel().catch(() => {}); reader.releaseLock(); } }
  }
  const mismatch = observed.provider?.status === "PUBLIC_MODULE_OBSERVED" &&
    observed.capture?.status === "PUBLIC_MODULE_OBSERVED" &&
    observed.provider.usesVerifiedLocalHook && !observed.provider.declaresLocalSource &&
    observed.capture.hasStrictSourceGuard;
  return { status: mismatch ? "LEGACY_PROVIDER_MARKER_MISMATCH_OBSERVED" : "REVIEW_SOURCE_MARKERS",
    modules: observed, sessionAuthorityVerified: false,
    meaning: "Public source fingerprints only; not proof of browser-loaded code, token validity or installed release acceptance" };
}
module.exports = { collect };
