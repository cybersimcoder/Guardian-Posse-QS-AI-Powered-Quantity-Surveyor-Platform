/* global lsoaAgent */

const $ = (id) => document.getElementById(id);
const rawError = (error) => String((error && error.message) || "").replace(/^Error invoking remote method '[^']*': (?:Error: )?/, "");
const cleanError = (error) => {
  const text = rawError(error);
  if (/fetch failed|ECONNREFUSED|Failed to fetch|NetworkError/i.test(text)) return "Jacob could not reach that service. Check that it is running on this computer, then try again.";
  if (/decrypting the ciphertext|safeStorage/i.test(text)) return "Jacob could not unlock its saved secure key on this account. Nothing was sent. Reconnect the service, or ask your administrator to reinstall Jacob for this account.";
  return text;
};
const escapeHtml = (value) => String(value)
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;")
  .replaceAll("'", "&#039;");

let busy = false;
let modelSelectionBusy = false;
let modelCandidates = [];
let refreshSequence = 0;

function showCandidate() {
  const candidate = modelCandidates.find(item => item.name === $("local-model-picker").value);
  $("local-model-candidate").textContent = candidate ? `Candidate model SHA-256: ${candidate.digest}` : "";
  $("local-model-approve").disabled = !candidate || modelSelectionBusy || typeof lsoaAgent.selectLocalModel !== "function";
  return candidate;
}

function renderLocalModels(config, ollama) {
  const picker = $("local-model-picker");
  const previous = picker.value;
  modelCandidates = Array.isArray(ollama.candidates) ? ollama.candidates : [];
  picker.replaceChildren(new Option(config.approvedModel ? "Signed approval controls model selection" : "Choose an installed local model", ""),
    ...modelCandidates.map(item => new Option(item.name, item.name)));
  if (modelCandidates.some(item => item.name === previous)) picker.value = previous;
  picker.disabled = !modelCandidates.length || modelSelectionBusy;
  showCandidate();
}

$("local-model-picker").addEventListener("change", showCandidate);
$("local-model-approve").addEventListener("click", async () => {
  const candidate = showCandidate();
  if (!candidate || modelSelectionBusy) return;
  modelSelectionBusy = true;
  $("local-model-picker").disabled = true;
  showCandidate();
  const message = $("local-model-message");
  message.textContent = "Waiting for native approval…";
  try {
    const receipt = await lsoaAgent.selectLocalModel(candidate.name, candidate.digest);
    message.textContent = `Selection recorded · action ${receipt.actionId}. Verify its receipt in the Local Machine Governor.`;
  } catch (error) {
    message.textContent = cleanError(error) || "No model selection was confirmed. Review the governor ledger.";
  } finally {
    modelSelectionBusy = false;
    await Promise.all([refresh(), refreshGovernance()]);
  }
});

function setDot(id, online) {
  const element = $(id);
  element.classList.remove("online", "offline");
  element.classList.add(online ? "online" : "offline");
}

function addMessage(role, text, label = role === "user" ? "You" : "LSOA · local", sources = [], pack = null) {
  const conversation = $("conversation");
  const welcome = conversation.querySelector(".welcome");
  if (welcome) welcome.remove();
  const item = document.createElement("div");
  item.className = `message ${role}`;
  const sourceContext = sources.length
    ? `<div class="regulation-context"><strong>Local regulation context · pack ${escapeHtml(pack?.version || "—")}</strong>${sources.map((source) => `<div class="retrieved-source"><code>${escapeHtml(source.sourceId)}</code> · ${escapeHtml(source.citation)} — ${escapeHtml(source.sourceTitle)}${source.sourceUrl ? ` · <span title="${escapeHtml(source.sourceUrl)}">reference URL</span>` : ""}<br><span>${escapeHtml(source.contentExcerpt)}</span></div>`).join("")}</div>`
    : "";
  item.innerHTML = `<div class="message-label">${escapeHtml(label)}</div><div>${escapeHtml(text)}</div>${sourceContext}`;
  conversation.appendChild(item);
  conversation.scrollTop = conversation.scrollHeight;
  return item;
}

function setLoading(loading) {
  busy = loading;
  $("send-btn").disabled = loading;
  $("send-btn").innerHTML = loading ? "Working…" : "Send <span>↗</span>";
}

function renderEvidence(records) {
  const list = $("evidence-list");
  if (!records.length) {
    list.innerHTML = '<div class="empty-evidence">No local interactions yet. Your first chat response will create receipt #1.</div>';
    return;
  }
  list.innerHTML = records.slice().reverse().map((record) => {
    const relay = record.relayStatus;
    const summary = relay === "delivered" ? "Hub acknowledged receipt metadata"
      : relay === "queued" ? "Waiting for Hub acknowledgement"
        : relay === "not-queued" ? "Not queued for Hub delivery" : "Hub acknowledgement not recorded in this receipt format";
    return `
    <div class="evidence-row">
      <span class="evidence-seq">Chat receipt #${escapeHtml(record.seq)} · Saved on this device</span>
      <span class="evidence-meta">${summary}. This does not verify the answer.</span>
      <span class="evidence-instruction" title="${escapeHtml(record.instruction)}">${escapeHtml(record.instruction)}</span>
      <details class="evidence-meta"><summary>Technical details</summary>
        <span title="${escapeHtml((record.retrievedSources || []).map((source) => `${source.sourceId}: ${source.citation}`).join("\n"))}">Reference pack: ${escapeHtml(record.regulationPackVersion || "legacy")} · ${escapeHtml((record.retrievedSources || []).length)} source${(record.retrievedSources || []).length === 1 ? "" : "s"} · Chain hash: ${escapeHtml(record.chainHash.slice(0, 12))}…</span>
      </details>
    </div>
  `;
  }).join("");
}

let overwatchCatalog = null;
let manualOverwatchSnapshot = null;
let manualOverwatchSnapshotAtMs = null;
let manualOverwatchExpiryTimer = null;
let overwatchRequestGeneration = 0;
let peerCatalogRequestGeneration = 0;
let overwatchWatchStatus = null;
let hubOptedIn = false;
let hubConfigSignature = null;
let hubHealthGeneration = 0;
let hubHealthTimer;
let hubHealthBusy = false;
let watchTransitionPending = false;
const OVERWATCH_DISPLAY_STALE_AFTER_MS = 65_000;

function invalidateManualOverwatchSnapshot() {
  overwatchRequestGeneration += 1;
  if (manualOverwatchExpiryTimer !== null) clearTimeout(manualOverwatchExpiryTimer);
  manualOverwatchExpiryTimer = null;
  manualOverwatchSnapshot = null;
  manualOverwatchSnapshotAtMs = null;
  $("overwatch-scan").disabled = Boolean(overwatchWatchStatus?.enabled || watchTransitionPending);
  if (!overwatchWatchStatus?.enabled) renderOverwatchObservations([]);
  return overwatchRequestGeneration;
}

function scheduleManualOverwatchExpiry(snapshot, requestGeneration) {
  if (manualOverwatchExpiryTimer !== null) clearTimeout(manualOverwatchExpiryTimer);
  const remaining = Math.max(
    0,
    OVERWATCH_DISPLAY_STALE_AFTER_MS - (Date.now() - manualOverwatchSnapshotAtMs),
  );
  manualOverwatchExpiryTimer = setTimeout(() => {
    if (requestGeneration !== overwatchRequestGeneration || manualOverwatchSnapshot !== snapshot) return;
    if (Date.now() - manualOverwatchSnapshotAtMs < OVERWATCH_DISPLAY_STALE_AFTER_MS) {
      scheduleManualOverwatchExpiry(snapshot, requestGeneration);
      return;
    }
    invalidateManualOverwatchSnapshot();
    $("overwatch-message").textContent = "Manual host observations expired after 65 seconds. Run a fresh local observation before relying on them.";
    $("overwatch-message").className = "form-message";
  }, remaining);
}

function storeManualOverwatchSnapshot(snapshot, requestGeneration) {
  if (requestGeneration !== overwatchRequestGeneration) return false;
  const now = Date.now();
  const observedAt = Date.parse(snapshot?.observedAt);
  const timestamp = Number.isFinite(observedAt) && observedAt <= now ? observedAt : now;
  if (now - timestamp >= OVERWATCH_DISPLAY_STALE_AFTER_MS) return false;
  manualOverwatchSnapshot = snapshot;
  manualOverwatchSnapshotAtMs = timestamp;
  scheduleManualOverwatchExpiry(snapshot, requestGeneration);
  return true;
}

function manualOverwatchSnapshotIsFresh() {
  if (!manualOverwatchSnapshot || manualOverwatchSnapshotAtMs === null) return false;
  if (Date.now() - manualOverwatchSnapshotAtMs >= OVERWATCH_DISPLAY_STALE_AFTER_MS) {
    invalidateManualOverwatchSnapshot();
    return false;
  }
  return true;
}

let spiderClawGeneration = 0;
let spiderClawTimer;
let spiderClawBusy = false;

function invalidateHubBoundOverwatchState(reason = "Hub settings changed; prior peer parity was invalidated.") {
  invalidateManualOverwatchSnapshot();
  peerCatalogRequestGeneration += 1;
  $("overwatch-peer-result").textContent = reason;
  hubHealthGeneration += 1;
  clearTimeout(hubHealthTimer);
  $("overwatch-hub-health-result").textContent = "No current Hub health check. Check the saved Hub to get a new result.";
  spiderClawGeneration += 1;
  clearTimeout(spiderClawTimer);
  $("spiderclaw-latest-result").textContent = "No current SpiderClaw observation. Read the saved Hub’s feed again.";
}

async function showLatestSpiderClawObservation() {
  if (!hubOptedIn || spiderClawBusy) return;
  const generation = ++spiderClawGeneration;
  clearTimeout(spiderClawTimer);
  spiderClawBusy = true;
  const button = $("spiderclaw-latest");
  const output = $("spiderclaw-latest-result");
  button.disabled = true;
  output.textContent = "Waiting for approval to read SpiderClaw’s latest observation…";
  try {
    const result = await lsoaAgent.readSpiderClawObservation();
    if (generation !== spiderClawGeneration) return;
    if (result.kind !== "observation") {
      output.textContent = ({
        "not-configured": "SpiderClaw is not connected yet. Select Connect SpiderClaw above. No key is needed.",
        "access-denied": "The local Hub did not accept this connection. Select Disconnect, then Connect SpiderClaw again.",
        "no-recent-check": "SpiderClaw has no recent Hub check. Ask its operator to run the approved check.",
      })[result.kind] || "SpiderClaw’s observation feed could not be verified. Check the local Hub service.";
      return;
    }
    const remaining = 60_000 - (Date.now() - Date.parse(result.checkedAt));
    const expired = () => { output.textContent = "This SpiderClaw result is stale. Read the feed again before relying on it."; };
    if (!(remaining > 0)) { expired(); return; }
    const headline = {
      observed: "SpiderClaw confirmed the expected Hub response.",
      failed: "The Hub check failed.", blocked: "SpiderClaw could not start the check.",
      unknown: "SpiderClaw could not verify Hub health.",
    }[result.status];
    const words = { passed: "passed", failed: "failed", unknown: "inconclusive", "not-checked": "not checked", "not-applicable": "not applicable" };
    output.textContent = `${headline} DNS: ${words[result.signals.dns]} · Connection: ${words[result.signals.connection]} · TLS: ${words[result.signals.tls]} · Health response: ${words[result.signals.health]}. Checked ${new Date(result.checkedAt).toLocaleTimeString()}. This is an observation, not a signed receipt.`;
    spiderClawTimer = setTimeout(expired, remaining);
  } catch {
    if (generation === spiderClawGeneration) output.textContent = "No SpiderClaw result was confirmed. No check was started by Jacob.";
  } finally {
    spiderClawBusy = false;
    button.disabled = !hubOptedIn;
  }
}

async function checkHubHealth() {
  if (!hubOptedIn || hubHealthBusy) return;
  hubHealthBusy = true;
  const generation = ++hubHealthGeneration;
  clearTimeout(hubHealthTimer);
  const button = $("overwatch-hub-health");
  const output = $("overwatch-hub-health-result");
  button.disabled = true;
  output.textContent = "Checking the saved Hub…";
  try {
    const result = await lsoaAgent.checkConfiguredHub();
    if (generation !== hubHealthGeneration) return;
    const stages = { dns: "DNS", connection: "Connection", tls: "TLS", health: "Health response" };
    const states = { passed: "passed", failed: "failed", unknown: "inconclusive", "not-applicable": "not applicable", "not-checked": "not checked" };
    const headline = result.status === "observed" ? "The configured Hub answered its health check."
      : result.status === "blocked" ? "No valid Hub API address is configured. Review Hub settings."
        : "Hub health wasn’t verified.";
    const explanation = result.reason === "timeout" ? " The check timed out."
      : result.reason === "unexpected-response" ? " The endpoint didn’t return the expected health response."
        : result.reason === "response-too-large" ? " The health response exceeded the size limit." : "";
    const next = result.status === "observed" || result.status === "blocked" ? ""
      : result.signals.dns === "failed" || result.signals.dns === "unknown" ? " Check the saved hostname and DNS."
        : result.signals.connection !== "passed" ? " Check the saved address and whether the Hub is running."
          : result.signals.tls === "failed" || result.signals.tls === "unknown" ? " Check the Hub certificate and this device’s clock."
            : " Check the Hub API health route before restarting anything.";
    const detail = Object.entries(stages).map(([key, label]) => `${label}: ${states[result.signals[key]] || "not checked"}`).join(" · ");
    const time = new Date(result.checkedAt).toLocaleTimeString();
    output.textContent = `${headline}${explanation}${next} ${detail}. Checked at ${time}. No settings changed. This is an observation, not a signed receipt.`;
    hubHealthTimer = setTimeout(() => {
      if (generation === hubHealthGeneration) output.textContent = `Last checked at ${time}. That result is stale; check again before relying on it.`;
    }, 60_000);
  } catch {
    if (generation === hubHealthGeneration) output.textContent = "Hub health wasn’t verified. Review Hub settings and try again. No settings changed.";
  } finally {
    hubHealthBusy = false;
    button.disabled = !hubOptedIn;
  }
}

function applyHubConfig(config) {
  const signature = JSON.stringify([
    config.hubEnabled === true,
    typeof config.hubUrl === "string" ? config.hubUrl : "",
  ]);
  if (hubConfigSignature !== null && hubConfigSignature !== signature) {
    invalidateHubBoundOverwatchState();
  }
  hubConfigSignature = signature;
}

function observationDetails(observation) {
  if (observation.skillId === "host.processes") {
    const processes = observation.processes || [];
    return `${processes.length} bounded process record${processes.length === 1 ? "" : "s"} retained in this renderer view${processes.length ? ` · ${processes.slice(0, 5).map((item) => `${item.command} (PID ${item.pid})`).join(", ")}` : ""}`;
  }
  if (observation.skillId === "host.listeners") {
    const listeners = observation.listeners || [];
    return `${listeners.length} TCP listener${listeners.length === 1 ? "" : "s"} observed${listeners.length ? ` · ${listeners.slice(0, 8).map((item) => `${item.host}:${item.port} (${item.process || "process unknown"})`).join(", ")}` : ""}`;
  }
  const components = observation.components || {};
  return ["firewall", "diskEncryption"].map((id) => {
    const component = components[id];
    return `${id}: ${component ? `${component.value} (${component.status})` : "unknown"}`;
  }).join(" · ");
}

function renderOverwatchCatalog(catalog, platform) {
  overwatchCatalog = catalog;
  const list = $("overwatch-catalog");
  const skills = Array.isArray(catalog?.skills) ? catalog.skills : [];
  if (!skills.length) {
    list.innerHTML = '<div class="empty-evidence">The shared catalog has no validated skill entries.</div>';
    return;
  }
  list.innerHTML = skills.map((skill) => {
    const runnable = skill.category === "host"
      && skill.access === "read_only"
      && skill.executionStatus === "available"
      && Array.isArray(skill.platforms)
      && skill.platforms.includes(platform)
      && ["host.processes", "host.listeners", "host.security-posture"].includes(skill.id);
    return `<div class="overwatch-row">
      <strong>${escapeHtml(skill.id)} · ${escapeHtml(skill.access)}</strong>
      <span>${escapeHtml(skill.description)}</span>
      <span class="observation-status">${escapeHtml(skill.executionStatus)}${runnable ? " · fixed read-only observation" : skill.access === "execution" ? " · no executor available" : " · unavailable on this platform"}</span>
      ${runnable ? `<button type="button" class="text-button" data-overwatch-skill="${escapeHtml(skill.id)}">Run this observation</button>` : ""}
    </div>`;
  }).join("");
  list.querySelectorAll("[data-overwatch-skill]").forEach((button) => {
    button.addEventListener("click", () => void runOverwatchSkill(button.dataset.overwatchSkill));
  });
}

function renderOverwatchObservations(observations) {
  const list = $("overwatch-observations");
  if (!observations?.length) {
    list.innerHTML = '<div class="empty-evidence">No current host observations. Failed or stale checks do not imply health or safety.</div>';
    return;
  }
  list.innerHTML = observations.map((observation) => `
    <div class="overwatch-row">
      <strong>${escapeHtml(observation.skillId)}</strong>
      <span class="observation-status">${escapeHtml(observation.status)}${observation.platform ? ` · ${escapeHtml(observation.platform)}` : ""}</span>
      <span>${escapeHtml(observationDetails(observation))}</span>
      ${observation.reason ? `<p>${escapeHtml(observation.reason)}</p>` : ""}
    </div>
  `).join("");
}

function renderOverwatchSnapshot(snapshot) {
  if (!snapshot) return;
  renderOverwatchObservations(snapshot.observations);
  const readiness = snapshot.readiness;
  const dimensions = readiness?.dimensions || {};
  const readinessRows = Object.entries(dimensions)
    .map(([name, result]) => `${name}: ${result.status || "unknown"}`);
  $("overwatch-readiness").textContent = `${readiness?.status || "NOT_READY"} · ${readinessRows.join(" · ") || "Identity, authority, fresh C2 evidence, and containment are not established."} · containment unsupported; no security verdict`;
  const conflicts = snapshot.listenerConflicts;
  $("overwatch-listener-comparison").textContent = conflicts
    ? `Listener comparison ${conflicts.status} · ${conflicts.conflicts.length} result(s) against 0 explicitly configured LSOA endpoints · host safety ${conflicts.hostSafety}.`
    : "No listener comparison available.";
}

function renderOverwatchWatch(status) {
  if (overwatchWatchStatus && overwatchWatchStatus.enabled !== status.enabled) {
    invalidateManualOverwatchSnapshot();
  }
  overwatchWatchStatus = status;
  $("overwatch-state").textContent = status.enabled
    ? `${status.stale ? "Stale / unavailable" : status.status} · watch on`
    : "Monitor off";
  $("overwatch-watch-enable").disabled = Boolean(status.enabled);
  $("overwatch-watch-disable").disabled = !status.enabled;
  $("overwatch-scan").disabled = Boolean(status.enabled || watchTransitionPending);
  $("overwatch-watch-detail").textContent = status.enabled
    ? `${status.status}${status.stale ? " · stale; latest sample unavailable" : ""} · baseline ${status.baselineEstablished ? "established" : "not established"} · last sample ${status.lastRunAt ? new Date(status.lastRunAt).toLocaleTimeString() : "not yet"}. ${status.reason || "No security conclusion is inferred."}`
    : status.reason || "No passive samples are running.";
  const changes = $("overwatch-changes");
  changes.innerHTML = status.changes?.length
    ? status.changes.map((change) => `<div class="overwatch-row"><strong>${escapeHtml(change.type)}</strong><span>${escapeHtml(change.summary)}</span></div>`).join("")
    : `<div class="empty-evidence">${status.enabled
      ? (status.baselineEstablished ? "No process/listener differences reported for this sample." : "First sample is baseline only; no change is classified.")
      : "First sample, when enabled, is baseline only."}</div>`;
  if (status.enabled) {
    renderOverwatchObservations(status.observations || []);
  } else if (!status.enabled && !manualOverwatchSnapshot) {
    renderOverwatchObservations([]);
  }
}

async function refreshOverwatch(platform) {
  try {
    const [catalog, watchStatus] = await Promise.all([
      lsoaAgent.getOverwatchCatalog(),
      lsoaAgent.getOverwatchWatchStatus(),
    ]);
    renderOverwatchCatalog(catalog, platform);
    renderOverwatchWatch(watchStatus);
    if (!watchStatus.enabled && manualOverwatchSnapshotIsFresh()) {
      renderOverwatchSnapshot(manualOverwatchSnapshot);
    }
  } catch (error) {
    $("overwatch-message").textContent = cleanError(error) || "Local Overwatch catalog/status is unavailable.";
    $("overwatch-message").className = "form-message error";
    if (!overwatchCatalog) $("overwatch-catalog").innerHTML = '<div class="empty-evidence">Local shared catalog unavailable.</div>';
  }
}

async function scanOverwatch() {
  if (overwatchWatchStatus?.enabled || watchTransitionPending) {
    $("overwatch-message").textContent = "Disable the passive watch before starting a separate manual scan.";
    $("overwatch-message").className = "form-message";
    return;
  }
  const requestGeneration = invalidateManualOverwatchSnapshot();
  const startedAt = Date.now();
  const message = $("overwatch-message");
  message.textContent = "Running fixed, bounded local read-only observations…";
  message.className = "form-message";
  $("overwatch-scan").disabled = true;
  try {
    const snapshot = await lsoaAgent.scanOverwatch();
    if (requestGeneration !== overwatchRequestGeneration) return;
    if (Date.now() - startedAt >= OVERWATCH_DISPLAY_STALE_AFTER_MS) {
      message.textContent = "The local scan response arrived after its 65-second freshness window and was discarded.";
      message.className = "form-message";
      return;
    }
    if (!storeManualOverwatchSnapshot(snapshot, requestGeneration)) {
      message.textContent = "The local scan response is stale and was discarded.";
      message.className = "form-message";
      return;
    }
    renderOverwatchSnapshot(manualOverwatchSnapshot);
    message.textContent = "Local observations completed or reported unavailable. Results are not receipts or a security verdict.";
  } catch (error) {
    if (requestGeneration === overwatchRequestGeneration) {
      message.textContent = cleanError(error) || "Local observation scan failed.";
      message.className = "form-message error";
    }
  } finally {
    if (requestGeneration === overwatchRequestGeneration) $("overwatch-scan").disabled = false;
  }
}

async function runOverwatchSkill(skillId) {
  if (overwatchWatchStatus?.enabled || watchTransitionPending) {
    $("overwatch-message").textContent = "Disable the passive watch before starting a separate manual observation.";
    $("overwatch-message").className = "form-message";
    return;
  }
  const requestGeneration = invalidateManualOverwatchSnapshot();
  const startedAt = Date.now();
  const message = $("overwatch-message");
  message.textContent = `Running fixed read-only skill ${skillId}…`;
  message.className = "form-message";
  try {
    const observation = await lsoaAgent.runOverwatchSkill(skillId);
    if (requestGeneration !== overwatchRequestGeneration) return;
    if (Date.now() - startedAt >= OVERWATCH_DISPLAY_STALE_AFTER_MS) {
      message.textContent = "The local observation arrived after its 65-second freshness window and was discarded.";
      message.className = "form-message";
      return;
    }
    if (!storeManualOverwatchSnapshot({ observations: [observation] }, requestGeneration)) {
      message.textContent = "The local observation is stale and was discarded.";
      message.className = "form-message";
      return;
    }
    renderOverwatchObservations(manualOverwatchSnapshot.observations);
    message.textContent = `Observed ${observation.skillId}: ${observation.status}. This result is not a signed receipt.`;
  } catch (error) {
    if (requestGeneration === overwatchRequestGeneration) {
      message.textContent = cleanError(error) || "The read-only observation could not be completed.";
      message.className = "form-message error";
    }
  }
}

async function setOverwatchWatch(enabled) {
  watchTransitionPending = true;
  invalidateManualOverwatchSnapshot();
  try {
    const status = await lsoaAgent.setOverwatchWatch(enabled);
    renderOverwatchWatch(status);
    $("overwatch-message").textContent = enabled
      ? "Local 30-second read-only watch enabled by explicit request. First sample is baseline only."
      : "Local watch disabled; its baseline and observations were cleared.";
    $("overwatch-message").className = "form-message";
  } catch (error) {
    $("overwatch-message").textContent = cleanError(error) || "Could not change the local watch setting.";
    $("overwatch-message").className = "form-message error";
  } finally {
    watchTransitionPending = false;
    $("overwatch-scan").disabled = Boolean(overwatchWatchStatus?.enabled);
  }
}

async function refreshOverwatchPeerCatalog() {
  const button = $("overwatch-peer-refresh");
  const resultElement = $("overwatch-peer-result");
  const requestGeneration = ++peerCatalogRequestGeneration;
  const requestHubSignature = hubConfigSignature;
  button.disabled = true;
  resultElement.textContent = "Explicitly requesting the configured Hub catalog…";
  try {
    const result = await lsoaAgent.refreshOverwatchPeerCatalog();
    if (requestGeneration !== peerCatalogRequestGeneration || requestHubSignature !== hubConfigSignature) return;
    resultElement.textContent = `SHA-256 catalog parity ${result.parity ? "matches" : "differs"} · local ${result.localHash} · peer ${result.peerHash} · ${new Date(result.fetchedAt).toLocaleString()}. ${result.note}`;
  } catch (error) {
    if (requestGeneration === peerCatalogRequestGeneration && requestHubSignature === hubConfigSignature) {
      resultElement.textContent = cleanError(error) || "Peer catalog refresh failed. No remote result is treated as trusted.";
    }
  } finally {
    if (requestGeneration === peerCatalogRequestGeneration) button.disabled = !hubOptedIn;
  }
}

async function refresh() {
  const sequence = ++refreshSequence;
  try {
    const [config, status, records, info] = await Promise.all([
      lsoaAgent.getConfig(),
      lsoaAgent.getStatus(),
      lsoaAgent.getEvidence(),
      lsoaAgent.getAppInfo(),
    ]);
    if (sequence !== refreshSequence) return;
    $("app-version").textContent = info.version;
    const modelName = config.modelDisplayName || config.model;
    $("config-model").textContent = modelName;
    $("config-model-tag").textContent = status.ollama.model || config.model;
    const fingerprint = status.ollama.modelFingerprintSentence;
    $("config-model-fingerprint").textContent = fingerprint || "No exact model fingerprint was reported.";
    $("config-model-digest").textContent = fingerprint ? status.ollama.modelDigest : "Unavailable";
    $("config-model-expected").textContent = status.ollama.expectedDigest || "No approved fingerprint";
    $("config-ollama").textContent = config.ollamaBaseUrl;
    $("config-path").textContent = config.configPath;
    $("config-session").textContent = config.sessionIdHint;
    $("config-regulations").textContent = `${config.regulationPackVersion} · ${config.regulationPackHash.slice(0, 12)}…`;
    $("model-chip").textContent = config.approvedModel ? `${modelName} · approval configured` : modelName;
    if (document.activeElement !== $("hub-url")) $("hub-url").value = config.hubUrl || "";
    applyHubConfig(config);
    hubOptedIn = config.hubEnabled === true;
    $("overwatch-peer-refresh").disabled = !hubOptedIn;
    $("overwatch-hub-health").disabled = !hubOptedIn || hubHealthBusy;
    $("spiderclaw-latest").disabled = !hubOptedIn || spiderClawBusy || typeof lsoaAgent.readSpiderClawObservation !== "function";
    if (!hubOptedIn) $("spiderclaw-latest-result").textContent = "Connect a same-device Guardian Hub to read its SpiderClaw feed.";
    if (!hubOptedIn) $("overwatch-hub-health-result").textContent = "To run a check, connect your Hub in the settings below.";

    setDot("ollama-dot", status.ollama.reachable && status.ollama.modelAvailable);
    const modelStates = { "runtime-unavailable": "Ollama unavailable", "missing-model": "Model missing",
      "identity-mismatch": "Model identity mismatch", "identity-unverified": "Model identity unverified",
      "selection-required": "Model selection required" };
    $("ollama-status").textContent = status.ollama.modelAvailable
      ? `${modelName} · manifest verified`
      : (modelStates[status.ollama.state] || "Local model unavailable");
    $("ollama-detail").textContent = status.ollama.reachable
      ? (status.ollama.error || `${status.ollama.models.length} local model${status.ollama.models.length === 1 ? "" : "s"} detected · ${status.ollama.endpoint}`)
      : (status.ollama.error || "Start Ollama, then refresh.");
    const setupBtn = $("local-model-setup");
    if (setupBtn) setupBtn.hidden = Boolean(status.ollama.reachable && Array.isArray(status.ollama.models) && status.ollama.models.length > 0);
    renderLocalModels(config, status.ollama);

    setDot("hub-dot", status.hubConnected);
    $("hub-status").textContent = status.hubConnected ? "Hub session reachable" : "Local-only";
    $("hub-detail").textContent = status.hubConnected
      ? `Last confirmed ${new Date(status.hubLastConfirmedAt).toLocaleTimeString()} · ${status.hubUrl} · device identity not attested`
      : (status.hubLastError || (config.hubEnabled ? "Hub unavailable; will retry." : "Connection is optional and user initiated."));

    $("evidence-status").textContent = `${status.evidenceCount} receipt${status.evidenceCount === 1 ? "" : "s"}`;
    updateResealKeyButton(status.hubConnected ? "" : (status.hubLastError || ""));
    $("evidence-detail").textContent = status.receiptRecovery?.status === "needs-review"
      ? status.receiptRecovery.detail
      : status.evidenceValid
        ? (status.receiptRecovery?.detail || "Local chain verifies cleanly.")
        : "Chain needs review.";
    renderEvidence(records);
    await refreshOverwatch(info.platform);
  } catch (error) {
    if (sequence !== refreshSequence) return;
    setDot("ollama-dot", false);
    renderLocalModels({}, {});
    $("config-model-fingerprint").textContent = "Unavailable";
    $("config-model-digest").textContent = "Unavailable";
    $("config-model-expected").textContent = "Unavailable";
    $("ollama-status").textContent = "Status unavailable";
    $("ollama-detail").textContent = cleanError(error) || "Could not read local status.";
  }
}

async function send(event) {
  event.preventDefault();
  if (busy) return;
  const input = $("instruction");
  const instruction = input.value.trim();
  if (!instruction) return;
  addMessage("user", instruction);
  input.value = "";
  setLoading(true);
  try {
    const result = await lsoaAgent.chat(instruction);
    const model = result.modelScope?.model;
    addMessage("agent", result.response, model ? `Jacob · advisory · ${model.name} · Model SHA-256 ${model.digest}` : "Jacob · local advisory response", result.retrievedSources, result.regulationPack);
    $("composer-note").textContent = result.relayStatus === "delivered"
      ? "Local receipt recorded · Hub acknowledged receipt metadata"
      : result.relayStatus === "queued"
        ? "Local receipt recorded · Hub relay queued"
        : "Local receipt recorded · relay not queued";
    await refresh();
  } catch (error) {
    addMessage("error", cleanError(error) || "The local agent could not complete that request.", "LSOA · action blocked");
    void refresh();
  } finally {
    setLoading(false);
    input.focus();
  }
}

async function verify() {
  const message = $("verification-message");
  message.textContent = "Verifying local hash chain…";
  message.className = "verification-message";
  try {
    const result = await lsoaAgent.verifyEvidence();
    message.textContent = result.valid
      ? `Verified ${result.totalRecords} local receipt${result.totalRecords === 1 ? "" : "s"}; no broken links found.`
      : `${result.broken.length} broken link${result.broken.length === 1 ? "" : "s"} found. Review the local evidence file before relying on it.`;
    message.classList.add(result.valid ? "good" : "bad");
    await refresh();
  } catch (error) {
    message.textContent = cleanError(error) || "Verification failed.";
    message.classList.add("bad");
  }
}

async function exportEvidence() {
  try {
    const evidence = await lsoaAgent.exportEvidence();
    const blob = new Blob([JSON.stringify(evidence, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `lsoa-local-evidence-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  } catch (error) {
    $("verification-message").textContent = cleanError(error) || "Export failed.";
    $("verification-message").className = "verification-message bad";
  }
}

function isSealedKeyMismatch(text) {
  return /OS_SEALED_KEY_MISMATCH|safeStorage\.decryptString/i.test(String(text || ""));
}

function updateResealKeyButton(errorText) {
  const btn = $("hub-reseal-key");
  if (!btn) return;
  btn.hidden = !isSealedKeyMismatch(errorText);
}

async function resealKeychainKey() {
  const message = $("hub-message");
  message.textContent = "Awaiting confirmation to back up and re-seal Keychain key…";
  message.className = "form-message";
  try {
    const res = await lsoaAgent.resealSkillKey();
    updateResealKeyButton("");
    const backupNote = res?.backupName ? ` (old key backed up as ${res.backupName})` : "";
    message.textContent = `Keychain key re-sealed${backupNote}.`;
    message.className = "form-message success";
    if ($("hub-url").value.trim()) {
      await connectHub();
    } else {
      await refresh();
    }
  } catch (error) {
    message.textContent = cleanError(error) || "Keychain re-seal cancelled.";
    message.className = "form-message error";
  }
}

async function connectHub() {
  invalidateHubBoundOverwatchState("Hub settings are being updated; previous peer parity and manual observations were invalidated.");
  const message = $("hub-message");
  const url = $("hub-url").value.trim();
  message.textContent = "Registering this local session…";
  message.className = "form-message";
  try {
    await lsoaAgent.saveHubConfig({ hubUrl: url, enabled: true });
    const result = await lsoaAgent.connectHub();
    message.textContent = `Connected · session ${result.sessionIdHint}`;
    message.className = "form-message success";
    await refresh();
  } catch (error) {
    message.textContent = cleanError(error) || "Hub connection failed.";
    message.className = "form-message error";
  }
}

async function disconnectHub() {
  invalidateHubBoundOverwatchState("Guardian Hub disconnected; previous peer parity and manual observations were invalidated.");
  const message = $("hub-message");
  try {
    await lsoaAgent.disconnectHub();
    message.textContent = "Disconnected. New receipts remain local-only.";
    message.className = "form-message success";
    await refresh();
  } catch (error) {
    message.textContent = cleanError(error) || "Could not disconnect.";
    message.className = "form-message error";
  }
}

let trainingActionBusy = false;
async function refreshTraining() {
  try {
    const status = await lsoaAgent.getTrainingStatus();
    for (const kind of ["plan", "model", "corpus", "approval", "evaluation", "key"]) {
      $(`training-${kind}`).textContent = status.selected?.[kind] || "Not selected";
    }
    const plan = status.plan;
    $("training-plan-summary").textContent = plan
      ? `Plan ${plan.preparationId} · ${plan.disciplineId} · ${plan.modelId} (${plan.modelRef}) · offline LoRA`
      : "No plan selected. Draft Q&A data cannot be used as an approved corpus.";
    $("training-phase").textContent = ({
      idle: "Not started", ready: "Inputs selected", running: "Training on this Mac",
      completed: "Candidate trained", failed: "Job failed", cancelled: "Job stopped",
    })[status.phase] || status.phase;
    const metrics = status.progress?.iteration !== undefined
      ? ` · iteration ${status.progress.iteration}${status.progress.loss !== undefined ? ` · loss ${status.progress.loss}` : ""}`
      : status.progress?.loss !== undefined ? ` · loss ${status.progress.loss}` : "";
    $("training-message").textContent = `${status.message || ""}${metrics}`;
    $("training-message").className = `form-message ${status.phase === "failed" ? "error" : status.phase === "completed" ? "success" : ""}`;
    $("training-receipt").textContent = status.receiptPath
      ? `Candidate receipt saved locally: ${status.receiptPath}. Import it into the matching Hub preparation for independent verification.`
      : "";
    $("training-start").disabled = trainingActionBusy || status.phase === "running" || !plan
      || !["model", "corpus", "approval", "evaluation", "key"].every((kind) => status.selected?.[kind]);
    $("training-cancel").disabled = trainingActionBusy || status.phase !== "running";
    document.querySelectorAll("[data-training-select]").forEach((button) => {
      button.disabled = trainingActionBusy || status.phase === "running";
    });
  } catch (error) {
    $("training-message").textContent = cleanError(error) || "Could not read local training status.";
    $("training-message").className = "form-message error";
    $("training-start").disabled = true;
  }
}

async function trainingAction(action) {
  if (trainingActionBusy) return;
  trainingActionBusy = true;
  try {
    if (action === "start") {
      $("training-message").textContent = "Checking approved inputs before local training…";
      await lsoaAgent.startTraining();
    } else if (action === "cancel") {
      await lsoaAgent.cancelTraining();
    } else {
      await lsoaAgent.selectTrainingInput(action);
    }
  } catch (error) {
    $("training-message").textContent = cleanError(error) || "Training action was blocked.";
    $("training-message").className = "form-message error";
  } finally {
    trainingActionBusy = false;
    if (action !== "start") await refreshTraining();
    else setTimeout(() => void refreshTraining(), 500);
  }
}

$("chat-form").addEventListener("submit", send);
$("refresh-btn").addEventListener("click", refresh);
$("verify-btn").addEventListener("click", verify);
$("export-btn").addEventListener("click", exportEvidence);
$("hub-connect").addEventListener("click", connectHub);
$("hub-disconnect").addEventListener("click", disconnectHub);
$("hub-reseal-key")?.addEventListener("click", resealKeychainKey);
$("local-model-setup")?.addEventListener("click", async () => {
  const detail = $("ollama-detail");
  try {
    const res = await lsoaAgent.setupLocalDependencies();
    if (!detail) return;
    if (res?.launched) {
      detail.textContent = "Setup opened in Terminal. When it finishes pulling qwen2.5:7b, click Refresh.";
    } else if (res?.command) {
      detail.textContent = `Run in terminal: ${res.command}`;
    }
  } catch (error) {
    if (detail) detail.textContent = cleanError(error) || "Could not launch dependency setup.";
  }
});
$("overwatch-scan").addEventListener("click", scanOverwatch);
$("overwatch-watch-enable").addEventListener("click", () => void setOverwatchWatch(true));
$("overwatch-watch-disable").addEventListener("click", () => void setOverwatchWatch(false));
$("overwatch-peer-refresh").addEventListener("click", refreshOverwatchPeerCatalog);
$("overwatch-hub-health").addEventListener("click", checkHubHealth);
$("spiderclaw-latest").addEventListener("click", showLatestSpiderClawObservation);
const spiderClawOpenButtons = document.querySelectorAll("[data-spiderclaw-open]");
spiderClawOpenButtons.forEach((button) => {
  button.hidden = typeof lsoaAgent.openSpiderClawDashboard !== "function";
  button.addEventListener("click", async () => {
    const status = $("spiderclaw-open-status");
    status.textContent = "";
    spiderClawOpenButtons.forEach((other) => { other.disabled = true; });
    try {
      await lsoaAgent.openSpiderClawDashboard();
    } catch {
      status.textContent = "Could not open the SpiderClaw dashboard.";
    } finally {
      spiderClawOpenButtons.forEach((other) => { other.disabled = false; });
    }
  });
});
$("training-start").addEventListener("click", () => void trainingAction("start"));
$("training-cancel").addEventListener("click", () => void trainingAction("cancel"));
document.querySelectorAll("[data-training-select]").forEach((button) => {
  button.addEventListener("click", () => void trainingAction(button.dataset.trainingSelect));
});
document.querySelectorAll("[data-prompt]").forEach((button) => {
  button.addEventListener("click", () => {
    $("instruction").value = button.dataset.prompt;
    $("instruction").focus();
  });
});

refresh();
setInterval(() => { if (!busy) void refresh(); }, 30_000);
// ---- Native Nucleus ingress (local inside/outside handoff; separate from cloud relay) ----
const nucleusApi = (name) => (typeof lsoaAgent !== "undefined" && typeof lsoaAgent[name] === "function" ? lsoaAgent[name].bind(lsoaAgent) : null);
let nucleusStaged = null;
let nucleusBusy = false;
let nucleusExpiryTimer = null;

function nucleusSay(text, kind = "") {
  $("nucleus-message").textContent = text;
  $("nucleus-message").className = `form-message ${kind}`;
}

function nucleusExpired() {
  const deadline = nucleusDeadline();
  return !nucleusStaged || !Number.isFinite(deadline) || deadline <= Date.now();
}

function nucleusDeadline() {
  return typeof nucleusStaged?.expiresAt === "number"
    ? nucleusStaged.expiresAt : Date.parse(nucleusStaged?.expiresAt);
}

function renderNucleusStaged() {
  if (nucleusStaged && nucleusExpired()) {
    nucleusStaged = null;
    nucleusSay("Staged data expired and was discarded. Point it again to continue.");
  }
  $("nucleus-staged").textContent = nucleusStaged
    ? `Staged ${nucleusStaged.sourceKind} ${nucleusStaged.sourceId} · ${nucleusStaged.inputBytes} bytes · SHA-256 ${nucleusStaged.sourceHash} · expires ${new Date(nucleusStaged.expiresAt).toLocaleTimeString()}. Not sent.`
    : "Nothing staged.";
  $("nucleus-run").disabled = nucleusBusy || !nucleusStaged || !nucleusConnected;
  if (nucleusExpiryTimer !== null) clearTimeout(nucleusExpiryTimer);
  nucleusExpiryTimer = nucleusStaged
    ? setTimeout(renderNucleusStaged, Math.max(0, nucleusDeadline() - Date.now()) + 50)
    : null;
}

let nucleusConnected = false;
function renderNucleusStatus(status) {
  nucleusConnected = status.connected === true;
  nucleusStaged = status.staged || null;
  if (document.activeElement !== $("nucleus-hub-url")) $("nucleus-hub-url").value = status.config?.localHubUrl || "";
  if (document.activeElement !== $("nucleus-gui-url")) $("nucleus-gui-url").value = status.config?.guiUrl || "";
  $("nucleus-state").textContent = nucleusConnected ? "Local session registered · rechecked on dispatch" : "Not connected";
  const records = Array.isArray(status.journal?.records) ? status.journal.records : [];
  $("nucleus-journal-note").textContent = `${records.length} hash-only record${records.length === 1 ? "" : "s"} · local metadata linkage ${status.journal?.verified ? "verified" : "not verified"} · receiver accepted ${status.receiverAccepted === true ? "yes" : "no"} · production ready ${status.productionReady === true ? "yes" : "no"}`;
  $("nucleus-journal").innerHTML = records.length
    ? records.slice().reverse().map((record) => `<div class="overwatch-row"><strong>${escapeHtml(record.phase || record.type || "phase")}</strong><span>${escapeHtml(Object.entries(record).filter(([key]) => key !== "phase").map(([key, value]) => `${key}: ${typeof value === "object" ? JSON.stringify(value) : value}`).join(" · "))}</span></div>`).join("")
    : '<div class="empty-evidence">No ingress records.</div>';
  document.querySelectorAll("[data-nucleus-view]").forEach((button) => { button.disabled = !nucleusConnected; });
  $("nucleus-view-note").textContent = nucleusConnected ? "Opens fixed views from your connected local Hub in your browser." : "These open only after you connect a local Hub above. Until then they stay off.";
  renderNucleusStaged();
}

async function refreshNucleus() {
  const get = nucleusApi("getNucleusIngressStatus");
  if (!get) { $("nucleus-state").textContent = "Unavailable in this build"; return; }
  try { renderNucleusStatus(await get()); } catch (error) {
    nucleusConnected = false;
    nucleusStaged = null;
    $("nucleus-state").textContent = "Local ingress status unavailable";
    $("nucleus-journal-note").textContent = "Metadata linkage not verified. Do not rely on previous displayed status.";
    renderNucleusStaged();
    nucleusSay(cleanError(error) || "Local ingress status unavailable.", "error");
  }
}

async function nucleusCall(name, args, working, done) {
  const fn = nucleusApi(name);
  if (!fn) { nucleusSay("This action is not available in this build.", "error"); return null; }
  if (nucleusBusy) { nucleusSay("Another ingress action is in progress."); return null; }
  nucleusBusy = true; renderNucleusStaged();
  nucleusSay(working);
  try {
    const result = await fn(...args);
    if (done) nucleusSay(done, "success");
    return result ?? {};
  } catch (error) {
    nucleusSay(cleanError(error) || "Action failed.", "error");
    return null;
  } finally {
    nucleusBusy = false;
    await refreshNucleus();
  }
}

async function nucleusSave() {
  await nucleusCall("configureNucleusIngress", [{ localHubUrl: $("nucleus-hub-url").value.trim(), guiUrl: $("nucleus-gui-url").value.trim() }], "Validating loopback endpoints…", "Local endpoints saved. Cloud relay settings were not changed.");
}
async function nucleusConnect() {
  await nucleusCall("connectNucleusIngress", [], "Checking local Hub…", "Local Hub check completed.");
}
async function nucleusPointText() {
  const text = $("nucleus-text").value;
  if (!text.trim()) { nucleusSay("Enter text to stage first."); return; }
  const result = await nucleusCall("pointNucleusText", [text], "Staging text in private app memory…", "Text staged. Review bytes and hash, then approve to send.");
  if (result) $("nucleus-text").value = "";
}
async function nucleusPointFile() {
  const result = await nucleusCall("pointNucleusFile", [], "Waiting for file picker…");
  if (result && (result.cancelled || result.canceled)) nucleusSay("File selection cancelled. Nothing staged.");
  else if (result) nucleusSay("File staged. Contents are not shown here. Review bytes and hash, then approve to send.", "success");
}
async function nucleusRun() {
  if (nucleusExpired()) { renderNucleusStaged(); return; }
  const sourceId = nucleusStaged.sourceId;
  const fn = nucleusApi("runNucleusIngress");
  if (!fn || nucleusBusy) return;
  nucleusBusy = true; renderNucleusStaged();
  nucleusSay("Sent on your approval. Waiting for the local Hub to compress and the proof phases to finish…");
  try {
    await fn(sourceId);
    nucleusSay("Local Hub returned. Review the proof and PCM / VeriGate views; this is not receiver admission or production readiness.", "success");
  } catch (error) {
    nucleusSay(`${cleanError(error) || "Ingress failed."} If the request was dispatched, the outcome is unknown; check the journal and Hub before retrying.`, "error");
  } finally {
    nucleusBusy = false;
    await refreshNucleus();
  }
}

$("nucleus-save").addEventListener("click", () => void nucleusSave());
$("nucleus-connect").addEventListener("click", () => void nucleusConnect());
$("nucleus-point-text").addEventListener("click", () => void nucleusPointText());
$("nucleus-point-file").addEventListener("click", () => void nucleusPointFile());
$("nucleus-run").addEventListener("click", () => void nucleusRun());
document.querySelectorAll("[data-nucleus-view]").forEach((button) => {
  button.addEventListener("click", async () => {
    const open = nucleusApi("openNucleusView");
    if (!open) return;
    try { await open(button.dataset.nucleusView); } catch (error) { nucleusSay(cleanError(error) || "Could not open view.", "error"); }
  });
});
void refreshNucleus();
setInterval(() => { if (!nucleusBusy) void refreshNucleus(); }, 10_000);

// ---- Native skill governance (metadata only; native dialogs confirm consent/change actions) ----
let governanceState = null;
let governanceBusy = false;
const governanceSelected = new Set();
const governanceApi = (name) => (typeof lsoaAgent !== "undefined" && typeof lsoaAgent[name] === "function" ? lsoaAgent[name].bind(lsoaAgent) : null);

function governanceSay(text, kind = "") {
  $("governance-message").textContent = text;
  $("governance-message").className = `form-message ${kind}`;
}

function govRow(lines, buttons = []) {
  const row = document.createElement("div");
  row.className = "gov-row";
  lines.forEach((line, index) => {
    const item = document.createElement(index === 0 ? "strong" : "span");
    item.textContent = line;
    row.appendChild(item);
  });
  if (buttons.length) {
    const actions = document.createElement("div");
    actions.className = "gov-actions";
    buttons.forEach(({ label, onClick, disabled }) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "text-button";
      button.textContent = label;
      button.disabled = Boolean(disabled) || governanceBusy;
      button.addEventListener("click", onClick);
      actions.appendChild(button);
    });
    row.appendChild(actions);
  }
  return row;
}

function govEmpty(container, text) {
  container.replaceChildren();
  const empty = document.createElement("div");
  empty.className = "empty-evidence";
  empty.textContent = text;
  container.appendChild(empty);
}

function renderGovernance(state) {
  governanceState = state;
  const skills = Array.isArray(state.skills) ? state.skills : [];
  const active = Array.isArray(state.active) ? state.active : [];
  const events = Array.isArray(state.events) ? state.events : [];
  $("governance-state").textContent = state.paused ? "Paused" : `Running · ${active.length} active`;
  $("governance-pause").disabled = governanceBusy || state.paused === true;
  $("governance-resume").disabled = governanceBusy || state.paused !== true;
  $("governance-ledger-verify").disabled = governanceBusy;
  const caps = state.capabilities || {};
  $("governance-capabilities").textContent = `Training execution: ${caps.trainingExecution || "unknown"} · replay: ${caps.replay || "unknown"} · encrypted retention: ${caps.encryptedRetention || "unknown"}. Capabilities describe policy, not completed work.`;

  const skillList = $("governance-skills");
  if (!skills.length) govEmpty(skillList, "No skills reported by the native catalog.");
  else skillList.replaceChildren(...skills.map((skill) => govRow(
    [`${skill.id} · v${skill.version} · ${skill.enabled ? "enabled" : "revoked"}`,
      `risk ${skill.risk} · replay ${skill.replayMode} · hash ${skill.hash}`],
    [{ label: skill.enabled ? "Revoke skill" : "Enable skill", onClick: () => void governanceSetSkill(skill.id, !skill.enabled) }],
  )));

  const activeList = $("governance-active");
  if (!active.length) govEmpty(activeList, "None.");
  else activeList.replaceChildren(...active.map((item) => govRow([`${item.skillId}`, `action ${item.actionId}`])));

  const eventList = $("governance-events");
  const recent = events.slice(-30).reverse();
  if (!recent.length) govEmpty(eventList, "No governed activity.");
  else eventList.replaceChildren(...recent.map((event) => govRow(
    [`#${event.seq} · ${event.skillId} · ${event.phase}`,
      `action ${event.actionId} · input ${event.inputHash}${event.resultHash ? ` · result ${event.resultHash}` : ""} · ${event.retained && event.custodyAvailable !== false ? "encrypted input retained" : "no eligible retained input"} · ${event.timestamp} · chain ${String(event.chainHash || "").slice(0, 12)}`,
      ...(event.meta?.scope || event.meta?.modelScope ? [
        `Policy v${event.meta.policyVersion} · ${event.meta.actor} · ${(event.meta.scope ?? event.meta.modelScope).endpoint} · ${(event.meta.scope ?? event.meta.modelScope).model.name} · SHA-256 ${(event.meta.scope ?? event.meta.modelScope).model.digest}${event.meta.reason ? ` · ${event.meta.reason}` : ""}`,
      ] : [])],
    event.skillId === "model.select-local" && ["completed", "failed", "denied"].includes(event.phase) ? [
      { label: "Verify selection receipt", onClick: () => void governanceCall("verifyModelSelection", [event.actionId],
        "Verifying selection receipt…", (r) => `Verified ${r.event.phase} · ${r.event.chainHash}. Nothing was executed again.`) },
    ] : event.retained && event.custodyAvailable !== false ? [
      { label: "Verify replay", onClick: () => void governanceVerifyReplay(event.actionId) },
      ...(event.skillId === "local.chat" && event.phase === "completed"
        ? [{ label: "Repeat local prompt", onClick: () => void governanceRepeatChat(event.actionId) }] : []),
      { label: "Delete retained input", onClick: () => void governanceDeleteReplay(event.actionId) },
    ] : [],
  )));

  const eligible = events.filter((e) => e.skillId === "local.chat" && e.phase === "completed" && e.retained === true && e.custodyAvailable !== false);
  for (const id of Array.from(governanceSelected)) {
    if (!eligible.some((e) => e.actionId === id)) governanceSelected.delete(id);
  }
  const draftList = $("governance-draft-list");
  if (!eligible.length) govEmpty(draftList, "No retained completed local.chat records.");
  else draftList.replaceChildren(...eligible.slice().reverse().map((event) => {
    const label = document.createElement("label");
    label.className = "gov-check";
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = governanceSelected.has(event.actionId);
    box.disabled = governanceBusy;
    box.addEventListener("change", () => {
      if (box.checked) governanceSelected.add(event.actionId); else governanceSelected.delete(event.actionId);
      $("governance-export").disabled = governanceBusy || governanceSelected.size === 0;
    });
    const text = document.createElement("span");
    text.textContent = `#${event.seq} · action ${event.actionId} · input ${event.inputHash}`;
    label.append(box, text);
    return label;
  }));
  $("governance-export").disabled = governanceBusy || governanceSelected.size === 0;
}

async function refreshGovernance() {
  const get = governanceApi("getSkillGovernance");
  if (!get) {
    governanceState = null;
    $("governance-state").textContent = "Unavailable in this build";
    ["governance-pause", "governance-resume", "governance-ledger-verify", "governance-export"].forEach((id) => { $(id).disabled = true; });
    governanceSay("Skill governance API is not available. Nothing is simulated.", "error");
    return;
  }
  try { renderGovernance(await get()); } catch (error) {
    $("governance-state").textContent = "Status unavailable";
    governanceSay(cleanError(error) || "Skill governance status is unavailable.", "error");
  }
}

async function governanceCall(name, args, working, done) {
  const fn = governanceApi(name);
  if (!fn) { governanceSay("This action is not available in this build.", "error"); return null; }
  if (governanceBusy) { governanceSay("Another governance action is in progress."); return null; }
  governanceBusy = true;
  governanceSay(working);
  let result = null;
  try {
    result = await fn(...args);
    const text = typeof done === "function" ? done(result) : done;
    if (text) governanceSay(text, "success");
  } catch (error) {
    governanceSay(cleanError(error) || "Action blocked or cancelled.", "error");
    result = null;
  } finally {
    governanceBusy = false;
    await refreshGovernance();
  }
  return result;
}

const governancePause = (paused) => governanceCall("setGovernancePaused", [paused],
  "Waiting for native confirmation…", paused ? "Governance paused." : "Governance resumed.");
const governanceSetSkill = (id, enabled) => governanceCall("setSkillEnabled", [id, enabled],
  "Waiting for native confirmation…", `${id} ${enabled ? "enabled" : "revoked"}.`);
const governanceRepeatChat = (id) => governanceCall("replaySkillChat", [id], "Requesting a newly authorized local inference…",
  (result) => {
    addMessage("assistant", result.response, "LSOA · repeated local prompt", result.retrievedSources, result.regulationPack);
    return "Recorded input repeated as a new governed action. Output may differ; no host or destructive action was repeated.";
  });
const governanceVerifyReplay = (id) => governanceCall("verifySkillReplay", [id],
  "Verifying stored evidence…", (r) => r.verified
    ? `Stored evidence verified (${r.mode}); input ${r.inputHash}${r.resultHash ? `, result ${r.resultHash}` : ""}. Effects were not repeated and output reproduction is not guaranteed.`
    : `Not verified: ${r.reason || "no reason reported"}.`);
const governanceDeleteReplay = (id) => governanceCall("deleteSkillReplay", [id],
  "Waiting for native confirmation…", "Retained input deletion requested; ledger metadata remains.");

$("governance-pause").addEventListener("click", () => void governancePause(true));
$("governance-resume").addEventListener("click", () => void governancePause(false));
$("governance-refresh").addEventListener("click", () => void refreshGovernance());
$("governance-ledger-verify").addEventListener("click", () => void governanceCall("verifySkillLedger", [],
  "Verifying skill ledger…", (r) => `Ledger ${r.valid ? "valid" : "INVALID"} · ${r.eventCount} event${r.eventCount === 1 ? "" : "s"} · ${r.pending.length} pending. Interrupted actions are not retried.`));
$("governance-export").addEventListener("click", async () => {
  const ids = Array.from(governanceSelected);
  if (!ids.length) return;
  const r = await governanceCall("exportSkillTrainingDraft", [ids], "Waiting for native consent…", null);
  if (r) {
    $("governance-draft-result").textContent = `Draft only, not trained: ${r.exampleCount} example${r.exampleCount === 1 ? "" : "s"} · SHA-256 ${r.corpusSha256} · ${r.fileName}. Not an approved corpus.`;
    governanceSay("Encrypted draft exported.", "success");
  }
});
void refreshGovernance();
setInterval(() => { if (!governanceBusy) void refreshGovernance(); }, 15_000);

// ---- Offline recruiting (explicit, operator-run; no automatic runs) ----
let recruitingTasks = [];
let recruitingSelected = null;
let recruitingBusy = false;
const recruitingApi = (name) => (typeof lsoaAgent !== "undefined" && typeof lsoaAgent[name] === "function" ? lsoaAgent[name].bind(lsoaAgent) : null);
function recruitingSay(text, kind = "") {
  $("recruiting-message").textContent = text;
  $("recruiting-message").className = `form-message ${kind}`;
}
function renderRecruiting() {
  const list = $("recruiting-list");
  if (!recruitingTasks.length) {
    list.innerHTML = '<div class="empty-evidence">No queued tasks.</div>';
  } else {
    list.innerHTML = recruitingTasks.map((task) => `<label class="recruit-row"><input type="radio" name="recruiting-task" value="${escapeHtml(task.id)}"${task.id === recruitingSelected ? " checked" : ""} /><span>${escapeHtml(task.label)} · ${escapeHtml(task.kind)} · ${escapeHtml(task.status)}</span></label>`).join("");
    list.querySelectorAll("input[name=recruiting-task]").forEach((radio) => {
      radio.addEventListener("change", () => { recruitingSelected = radio.value; renderRecruiting(); });
    });
  }
  $("recruiting-run").disabled = recruitingBusy || !recruitingSelected;
}
async function listRecruiting() {
  const call = recruitingApi("listRecruitingTasks");
  if (!call) { recruitingSay("Recruiting is not available in this build.", "error"); return; }
  recruitingSay("Reading queued tasks from the local CRM...");
  try {
    const tasks = await call($("recruiting-api").value.trim());
    recruitingTasks = tasks.filter((task) => task.status === "queued");
    if (!recruitingTasks.some((task) => task.id === recruitingSelected)) recruitingSelected = null;
    $("recruiting-state").textContent = `${recruitingTasks.length} queued`;
    recruitingSay(`${recruitingTasks.length} queued task${recruitingTasks.length === 1 ? "" : "s"}.`);
    renderRecruiting();
  } catch (error) {
    recruitingSay(cleanError(error) || "Could not list tasks.", "error");
  }
}
async function runRecruiting() {
  const call = recruitingApi("runRecruitingTask");
  if (!call || !recruitingSelected || recruitingBusy) return;
  recruitingBusy = true;
  renderRecruiting();
  recruitingSay("Running with the local model. Consent is handled by the app.");
  try {
    const task = await call($("recruiting-api").value.trim(), recruitingSelected);
    if (task.status === "failed") {
      recruitingSay(`Task failed: ${task.error || "unknown error"}`, "error");
      $("recruiting-result").textContent = "";
    } else {
      recruitingSay(`Task ${task.status}. Saved in the local CRM; review and approve it there.`, "success");
      $("recruiting-result").textContent = task.result ? JSON.stringify(task.result, null, 2) : "";
    }
    recruitingSelected = null;
  } catch (error) {
    recruitingSay(cleanError(error) || "Run failed.", "error");
  } finally {
    recruitingBusy = false;
    await listRecruiting();
  }
}
$("recruiting-refresh").addEventListener("click", () => void listRecruiting());
$("recruiting-run").addEventListener("click", () => void runRecruiting());

{
  const messages = {
    connected: ["SpiderClaw is connected. You can read its latest Hub check.", "success"],
    "already-paired": ["This Hub already has a SpiderClaw connection from another install. Ask the Hub operator to clear it, then connect again.", "error"],
    "hub-not-connected": ["Connect your Hub first, then connect SpiderClaw.", "error"],
    "hub-not-local": ["SpiderClaw connects only to a Hub on this computer.", "error"],
    "hub-not-ready": ["The Hub needs the SpiderClaw update before it can connect. Nothing was changed.", "error"],
    unavailable: ["Jacob could not connect SpiderClaw. Check that the Hub is running on this computer.", "error"],
    disconnected: ["SpiderClaw is disconnected on this computer.", "success"],
  };
  const say = (result) => {
    const [text, kind] = messages[result?.kind] || messages.unavailable;
    const out = $("spiderclaw-open-status");
    out.textContent = text;
    out.className = `form-message ${kind}`;
  };
  const wire = (id, method) => $(id).addEventListener("click", async () => {
    const api = lsoaAgent[method];
    if (typeof api !== "function") return say({ kind: "unavailable" });
    $("spiderclaw-connect").disabled = true; $("spiderclaw-disconnect").disabled = true;
    try { say(await api()); } catch (error) { $("spiderclaw-open-status").textContent = cleanError(error); }
    finally { $("spiderclaw-connect").disabled = false; $("spiderclaw-disconnect").disabled = false; }
  });
  wire("spiderclaw-connect", "pairSpiderClawReader");
  wire("spiderclaw-disconnect", "unpairSpiderClawReader");
}
