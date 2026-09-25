/* global lsoaAgent */

const $ = (id) => document.getElementById(id);
const escapeHtml = (value) => String(value)
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;")
  .replaceAll("'", "&#039;");

let busy = false;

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
  list.innerHTML = records.slice().reverse().map((record) => `
    <div class="evidence-row">
      <span class="evidence-seq">#${escapeHtml(record.seq)} · local proof · relay ${escapeHtml(record.relayStatus || (record.syncStatus === "synced" ? "delivered" : record.syncStatus === "sync-failed" ? "queued" : "not-queued"))}</span>
      <span class="evidence-instruction" title="${escapeHtml(record.instruction)}">${escapeHtml(record.instruction)}</span>
      <span class="evidence-meta" title="${escapeHtml((record.retrievedSources || []).map((source) => `${source.sourceId}: ${source.citation}`).join("\n"))}">${escapeHtml(record.regulationPackVersion || "legacy")} · ${escapeHtml((record.retrievedSources || []).length)} source${(record.retrievedSources || []).length === 1 ? "" : "s"} · ${escapeHtml(record.chainHash.slice(0, 12))}…</span>
    </div>
  `).join("");
}

async function refresh() {
  try {
    const [config, status, records, info] = await Promise.all([
      lsoaAgent.getConfig(),
      lsoaAgent.getStatus(),
      lsoaAgent.getEvidence(),
      lsoaAgent.getAppInfo(),
    ]);
    $("app-version").textContent = info.version;
    $("config-model").textContent = config.model;
    $("config-ollama").textContent = config.ollamaBaseUrl;
    $("config-path").textContent = config.configPath;
    $("config-session").textContent = config.sessionIdHint;
    $("config-regulations").textContent = `${config.regulationPackVersion} · ${config.regulationPackHash.slice(0, 12)}…`;
    $("model-chip").textContent = config.approvedModel ? `${config.model} · approved` : config.model;
    if (document.activeElement !== $("hub-url")) $("hub-url").value = config.hubUrl || "";

    setDot("ollama-dot", status.ollama.reachable && status.ollama.modelAvailable);
    $("ollama-status").textContent = status.ollama.reachable
      ? (status.ollama.modelAvailable
        ? `${config.model}${config.approvedModel ? " · approved" : ""} ready`
        : (config.approvedModel ? "Approved model blocked" : "Model not downloaded"))
      : "Ollama offline";
    $("ollama-detail").textContent = status.ollama.reachable
      ? (status.ollama.error || `${status.ollama.models.length} local model${status.ollama.models.length === 1 ? "" : "s"} detected · ${status.ollama.endpoint}`)
      : (status.ollama.error || "Start Ollama, then refresh.");

    setDot("hub-dot", status.hubConnected);
    $("hub-status").textContent = status.hubConnected ? "Hub session reachable" : "Local-only";
    $("hub-detail").textContent = status.hubConnected
      ? `Last confirmed ${new Date(status.hubLastConfirmedAt).toLocaleTimeString()} · ${status.hubUrl} · device identity not attested`
      : (status.hubLastError || (config.hubEnabled ? "Hub unavailable; will retry." : "Connection is optional and user initiated."));

    $("evidence-status").textContent = `${status.evidenceCount} receipt${status.evidenceCount === 1 ? "" : "s"}`;
    $("evidence-detail").textContent = status.evidenceValid ? "Local chain verifies cleanly." : "Chain needs review.";
    renderEvidence(records);
  } catch (error) {
    $("ollama-status").textContent = "Status unavailable";
    $("ollama-detail").textContent = error.message || "Could not read local status.";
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
    addMessage("agent", result.response, "LSOA · local grounded response", result.retrievedSources, result.regulationPack);
    $("composer-note").textContent = result.relayStatus === "delivered"
      ? "Local receipt recorded · Hub acknowledged receipt metadata"
      : result.relayStatus === "queued"
        ? "Local receipt recorded · Hub relay queued"
        : "Local receipt recorded · relay not queued";
    await refresh();
  } catch (error) {
    addMessage("error", error.message || "The local agent could not complete that request.", "LSOA · action blocked");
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
    message.textContent = error.message || "Verification failed.";
    message.classList.add("bad");
  }
}

async function exportEvidence() {
  try {
    const document = await lsoaAgent.exportEvidence();
    const blob = new Blob([JSON.stringify(document, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `lsoa-local-evidence-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  } catch (error) {
    $("verification-message").textContent = error.message || "Export failed.";
    $("verification-message").className = "verification-message bad";
  }
}

async function connectHub() {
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
    message.textContent = error.message || "Hub connection failed.";
    message.className = "form-message error";
  }
}

async function disconnectHub() {
  const message = $("hub-message");
  try {
    await lsoaAgent.disconnectHub();
    message.textContent = "Disconnected. New receipts remain local-only.";
    message.className = "form-message success";
    await refresh();
  } catch (error) {
    message.textContent = error.message || "Could not disconnect.";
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
    $("training-message").textContent = error.message || "Could not read local training status.";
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
    $("training-message").textContent = error.message || "Training action was blocked.";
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
setInterval(() => void refreshTraining(), 2_000);
void refreshTraining();