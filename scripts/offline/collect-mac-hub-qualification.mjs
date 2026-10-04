import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { collectBaseline } from "./verify-mac-hub-baseline.mjs";
import { collectSecurity } from "./collect-mac-hub-security.mjs";

const fullCommit = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i;
function loopback(value) {
  const url = new URL(value);
  if (url.protocol !== "http:" || url.username || url.password ||
    !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) ||
    url.search || url.hash) throw new Error("Only credential-free loopback HTTP URLs are allowed.");
  return url;
}

// Bounded through response-body consumption, not just receipt of headers.
async function localJson(url, init, send) {
  const controller = new AbortController();
  let timer;
  const work = (async () => {
    const response = await send(url, { ...init, redirect: "error", signal: controller.signal });
    if (!response.headers.get("content-type")?.toLowerCase().startsWith("application/json")) throw new Error();
    const reader = response.body?.getReader();
    if (!reader) throw new Error();
    const chunks = [];
    let size = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 131072) throw new Error();
        chunks.push(Buffer.from(value));
      }
      return { status: response.status, body: JSON.parse(Buffer.concat(chunks).toString("utf8")) };
    } finally { void reader.cancel().catch(() => {}); }
  })();
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => { controller.abort(); reject(new Error("Local probe timed out.")); }, 15000);
  });
  try { return await Promise.race([work, deadline]); }
  finally { clearTimeout(timer); controller.abort(); }
}

/** Equipment observations only. Never installs, restarts, reboots, scans or changes networking. */
export async function collectQualification({
  root, expectedCommit, receipt, phase = "online", githubCommit,
  healthUrl = "http://127.0.0.1:8080/api/hub/health",
  ollamaUrl = "http://127.0.0.1:11434", exerciseModel,
  platform = process.platform, arch = process.arch, now = Date.now(), clock = Date.now,
  baseline = collectBaseline, security = collectSecurity, send = fetch,
}) {
  if (!fullCommit.test(expectedCommit ?? "") || !receipt || !root ||
    !["online", "offline"].includes(phase) ||
    (githubCommit !== undefined && !fullCommit.test(githubCommit)) ||
    (exerciseModel !== undefined && (typeof exerciseModel !== "string" || !/^[A-Za-z0-9._/:+-]{1,160}$/.test(exerciseModel)))) {
    throw new Error("Approved full source pin, receipt, root and supported phase are required.");
  }
  const apiUrl = loopback(healthUrl);
  if (apiUrl.pathname !== "/api/hub/health") throw new Error("Only the fixed Hub health route is allowed.");
  const modelUrl = loopback(ollamaUrl);
  if (modelUrl.pathname !== "/") throw new Error("Ollama URL must be a loopback origin.");
  const observedBaseline = baseline({ root, expectedCommit, receipt, platform, arch, now });
  const pinned = observedBaseline.gates.some(g => g.name === "exactCleanSource" && g.status === "VERIFIED");
  const native = platform === "darwin" && arch === "arm64";
  const eligible = pinned && native;
  const nativeSecurity = eligible ? security({ now }) : null;
  const local = { status: "NOT_RUN", profile: "UNVERIFIED", services: "UNVERIFIED",
    intelligenceMode: "UNVERIFIED", freshness: "UNVERIFIED",
    scope: "loopback-api-observation-not-hardware-identity" };
  const inference = { status: "NOT_REQUESTED", responseSha256: null,
    scope: "fixed-synthetic-local-inference-not-model-integrity-or-training" };
  if (eligible) {
    try {
      const { status, body } = await localJson(apiUrl, { method: "GET" }, send);
      const age = clock() - Date.parse(body.timestamp);
      const fresh = Number.isFinite(age) && age >= -5000 && age <= 30000;
      local.freshness = fresh ? "OBSERVED" : "UNVERIFIED";
      const sameRuntime = status === 200 && ["ok", "degraded"].includes(body.status) &&
        fresh && body.runtime?.platform === "darwin" && body.runtime?.arch === "arm64" &&
        body.runtime?.scope === "api-host";
      local.status = sameRuntime && status === 200 ? "OBSERVED" : "UNVERIFIED";
      local.profile = sameRuntime && body.deployment?.profile === "all-in-one" &&
        body.deployment?.scope === "configuration-not-acceptance" && body.deployment?.piRequired === false
        ? "OBSERVED" : "UNVERIFIED";
      local.services = sameRuntime &&
        ["postgres", "ollama", "nucleus_encoder", "nucleus_decoder"].every(k => body.services?.[k]?.status === "ok")
        ? "REACHABLE" : "UNVERIFIED";
      local.intelligenceMode = sameRuntime &&
        body.deployment?.intelligenceMode === (phase === "offline" ? "offline" : "opportunistic")
        ? "CONFIGURATION_OBSERVED" : "UNVERIFIED";
    } catch { local.status = "UNVERIFIED"; }
    if (exerciseModel !== undefined && local.status === "OBSERVED" &&
      local.services === "REACHABLE" && local.profile === "OBSERVED" &&
      local.intelligenceMode === "CONFIGURATION_OBSERVED") {
      inference.status = "UNVERIFIED";
      try {
        const { status, body } = await localJson(new URL("/api/generate", modelUrl), {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ model: exerciseModel, stream: false,
            prompt: "Reply with exactly GP_LOCAL_INFERENCE_OK.",
            options: { num_predict: 24, num_ctx: 512, temperature: 0 } }),
        }, send);
        if (status === 200 && body.done === true && body.model === exerciseModel &&
          typeof body.response === "string" && body.response.trim() === "GP_LOCAL_INFERENCE_OK") {
          inference.status = "OBSERVED";
          inference.responseSha256 = createHash("sha256").update(body.response).digest("hex");
        }
      } catch { /* An unavailable or unexpected model stays explicitly unverified. */ }
    } else if (exerciseModel !== undefined) inference.status = "NOT_RUN";
  } else if (exerciseModel !== undefined) inference.status = "NOT_RUN";

  const report = {
    schema: "gp.mac-hub.equipment-qualification-observation.v1",
    capturedAt: new Date(now).toISOString(), phase,
    expectedSourceCommit: expectedCommit.toLowerCase(),
    baseline: observedBaseline, nativeSecurity, local, inference,
    sourceParity: {
      githubCommit: githubCommit?.toLowerCase() ?? null,
      githubEvidence: "operator-supplied-pin-not-live-verified-by-this-collector",
      comparison: !pinned || !githubCommit ? "UNVERIFIED" :
        expectedCommit.toLowerCase() === githubCommit.toLowerCase() ? "DECLARED_PINS_MATCH" : "DECLARED_PINS_DIFFER",
      publishedSourceParity: "UNVERIFIED",
    },
    unverified: [
      "independently anchored signed release and delivered-byte integrity",
      "owner-bound hardware identity and approved governance/action authority",
      "actual WAN disconnection and effective zero-egress enforcement",
      "restart, locked-FileVault reboot, power-loss and verified recovery",
      "Nucleus exact-byte restoration and measured delivered/wire-byte savings",
      "approved cybersecurity action with independently verified effect and terminal receipt",
      "GP receiver-bound acknowledgement and live V3 qualification",
      "published-source identity and reviewed GitHub reconciliation",
    ],
    status: "NOT_READY", productionReady: false, missionStartReady: false,
    authority: "OBSERVATION_ONLY", signature: "NOT_PROVIDED",
  };
  return report;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = {};
    for (let i = 2; i < process.argv.length; i += 2) {
      const k = process.argv[i], value = process.argv[i + 1];
      if (!["--root", "--expected-source-commit", "--receipt", "--phase", "--github-source-commit",
        "--health-url", "--ollama-url", "--exercise-local-model", "--output"].includes(k) ||
        !value || Object.hasOwn(args, k)) throw new Error();
      args[k] = value;
    }
    const report = await collectQualification({
      root: path.resolve(args["--root"] ?? path.join(path.dirname(fileURLToPath(import.meta.url)), "../..")),
      expectedCommit: args["--expected-source-commit"], receipt: args["--receipt"],
      phase: args["--phase"] ?? "online", githubCommit: args["--github-source-commit"],
      healthUrl: args["--health-url"], ollamaUrl: args["--ollama-url"],
      exerciseModel: args["--exercise-local-model"],
    });
    const text = `${JSON.stringify(report, null, 2)}\n`;
    if (args["--output"]) fs.writeFileSync(args["--output"], text, { flag: "wx", mode: 0o600 });
    process.stdout.write(text);
    process.exitCode = 20; // Observations never grant release or mission authority.
  } catch {
    console.error("Qualification collection failed. No installation, service, credential or network configuration was changed.");
    process.exitCode = 1;
  }
}