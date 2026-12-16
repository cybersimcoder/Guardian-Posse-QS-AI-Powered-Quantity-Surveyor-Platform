/* Read-only presentation of the existing native journal. No provider calls. */
(() => {
  const byId = id => document.getElementById(id);
  const dialog = byId("latest-logs-dialog");
  const opener = byId("latest-logs-open");
  const refresh = byId("latest-logs-refresh");
  const verify = byId("latest-logs-verify");
  const list = byId("latest-logs-list");
  const status = byId("latest-logs-status");
  const verification = byId("latest-logs-verification");
  const filter = byId("latest-logs-filter");
  const labels = {
    "local.chat": "Local AI answer",
    "spreadsheet.question": "AI question about an approved spreadsheet",
    "host.processes": "Read-only process check",
    "host.listeners": "Read-only network listener check",
    "host.security-posture": "Read-only security posture check",
    "model.select-local": "Local model selection",
    "model.training": "Model-training operation",
    "training.select": "Training input selection",
    "spreadsheet.load": "Spreadsheet source loading",
    "spreadsheet.watch": "Spreadsheet watch settings",
    "spreadsheet.observe": "Read-only spreadsheet observation",
    "recruiting.read": "Approved recruiting source read",
    "recruiting.execute": "Approved recruiting operation",
    "nucleus.stage": "Nucleus input staging",
    "nucleus.execute": "Approved Nucleus operation",
    "agent.configuration": "Desktop settings change",
    "agent.connection": "Hub connection operation",
    "agent.enrollment": "Agent enrollment operation",
    "evidence.export": "Local evidence export",
    "navigation.open": "Workspace navigation",
    "receipt.relay": "Governance receipt relay operation",
    "agent.heartbeat": "Desktop heartbeat operation",
    "connector.configure": "Connector settings change",
    "connector.zapier.send": "Approved connector send operation",
    "connector.mcp.discover": "Connector capability discovery",
    "connector.mcp.read": "Approved connector read",
    "governance.control": "Governance settings",
  };
  const phases = {
    admitted: ["Accepted", "The desktop admitted this request. This entry alone does not confirm completion; look for a later outcome."],
    completed: ["Completed", "The desktop recorded a completed operation. Review its result before relying on it."],
    failed: ["Failed", "The desktop recorded a failed operation. Do not assume that no partial effects occurred."],
    interrupted: ["Interrupted", "The operation was interrupted. Its effects may be incomplete; do not assume they were undone."],
    denied: ["Denied", "The request was denied. This entry does not show completed execution."],
    control: ["Settings recorded", "The desktop recorded a governance control change. This does not undo earlier effects."],
  };
  const isInference = event => ["local.chat", "spreadsheet.question"].includes(event.skillId);
  const native = name => typeof window.lsoaAgent?.[name] === "function"
    ? window.lsoaAgent[name].bind(window.lsoaAgent) : null;
  const safeHash = value => typeof value === "string" && /^[a-f0-9]{64}$/i.test(value) ? value : "Not available";
  const eventTime = event => {
    const value = event.timestamp;
    return typeof value === "string" &&
      /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(value) &&
      Number.isFinite(Date.parse(value)) ? Date.parse(value) : null;
  };
  const element = (tag, text) => {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  };
  let records = null;
  let loadedAt = "";
  let generation = 0;

  function row(event) {
    const article = document.createElement("article");
    article.className = "latest-log";
    const [phase, explanation] = Object.hasOwn(phases, event.phase) ? phases[event.phase] : [
      "Outcome unknown", "This record has no recognized outcome. No successful execution is assumed.",
    ];
    if (Object.hasOwn(phases, event.phase)) article.dataset.phase = event.phase;
    article.append(element("h3", `${Object.hasOwn(labels, event.skillId) ? labels[event.skillId] : "Unrecognized governed action"} — ${phase}`));
    let summary = explanation;
    if (event.skillId === "governance.control" && event.phase === "control") {
      if (event.meta?.control === "paused" && typeof event.meta.value === "boolean") {
        summary = event.meta.value
          ? "Governance was paused. New governed requests are blocked; earlier effects are not undone."
          : "Governance was resumed. Future requests still need their normal authorization.";
      } else if (event.meta?.control === "skill" && typeof event.meta.enabled === "boolean") {
        summary = `A skill was ${event.meta.enabled ? "enabled" : "revoked"}. Existing authorization requirements still apply.`;
      } else if (event.meta?.control === "stop") {
        summary = "A stop was requested. This is not confirmation that an operation stopped or its effects were undone.";
      }
    }
    if (event.skillId === "model.training" && event.phase === "completed") {
      summary += " This entry alone does not establish candidate quality, activation or installed-Mac qualification.";
    }
    article.append(element("p", summary));
    const time = element("time", eventTime(event) === null
      ? "Event time unavailable or missing a timezone."
      : `Event time: ${new Date(eventTime(event)).toLocaleString(undefined, { timeZoneName: "short" })}`);
    if (eventTime(event) !== null) time.dateTime = event.timestamp;
    article.append(time);
    const details = document.createElement("details");
    details.append(element("summary", "Receipt reference"));
    const reference = typeof event.actionId === "string" && /^[a-f0-9-]{36}$/i.test(event.actionId)
      ? event.actionId : "Not available";
    for (const text of [
      `Source: this desktop’s local governance journal`,
      `Record number: ${Number.isSafeInteger(event.seq) && event.seq > 0 ? event.seq : "Not available"}`,
      `Action reference: ${reference}`,
      `Original event time: ${eventTime(event) === null ? "Not available with a timezone" : event.timestamp}`,
      `Input fingerprint: ${safeHash(event.inputHash)}`,
      `Result fingerprint: ${safeHash(event.resultHash)}`,
      `Journal chain fingerprint: ${safeHash(event.chainHash)}`,
    ]) details.append(element("p", text));
    article.append(details);
    return article;
  }

  function render() {
    if (records === null) return;
    const visible = records.filter(event => filter.value === "inference" ? isInference(event)
      : filter.value === "actions" ? !isInference(event) : true);
    list.replaceChildren(...visible.map(row));
    if (!visible.length) {
      list.append(element("p", records.length
        ? "No matching records in this recent window. Older matching activity may exist."
        : "No local governance records were returned. This does not prove that no AI activity occurred elsewhere."));
    }
    status.textContent = `${visible.length} of ${records.length} recent records shown. Loaded at ${loadedAt}. Refresh to check for newer records.`;
  }

  async function load() {
    const request = ++generation;
    records = null;
    list.replaceChildren();
    refresh.disabled = true;
    verify.disabled = true;
    status.textContent = "Reading recent local governance records…";
    verification.textContent = "No separate ledger check requested for this view. Local checks are not external signatures.";
    try {
      const read = native("getSkillGovernance");
      if (!read) throw new Error("Unavailable");
      const state = await read();
      if (request !== generation || !dialog.open) return;
      if (!Array.isArray(state?.events) || state.events.some(event => !event || typeof event !== "object" || Array.isArray(event))) {
        throw new Error("Invalid journal response");
      }
      records = state.events.slice(-100).sort((a, b) => {
        const first = eventTime(a), second = eventTime(b);
        return first === null ? (second === null ? 0 : 1) : second === null ? -1 : second - first;
      });
      loadedAt = new Date().toLocaleString(undefined, { timeZoneName: "short" });
      render();
      verify.disabled = !native("verifySkillLedger");
      if (verify.disabled) verification.textContent = "A separate ledger check is unavailable in this build. No verification pass is assumed.";
    } catch {
      if (request !== generation || !dialog.open) return;
      status.textContent = "Local governance records could not be read or validated. This is unavailable history, not an empty or clean history. Try Refresh logs.";
      verification.textContent = "No verification pass is assumed. Review the local journal before relying on it.";
    } finally {
      if (request === generation) refresh.disabled = false;
    }
  }

  opener.addEventListener("click", () => {
    if (!dialog.open) dialog.showModal();
    void load();
  });
  byId("latest-logs-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    generation++;
    records = null;
    list.replaceChildren();
    opener.focus();
  });
  refresh.addEventListener("click", () => void load());
  filter.addEventListener("change", render);
  verify.addEventListener("click", async () => {
    const check = native("verifySkillLedger");
    if (!check || records === null) return;
    const request = generation;
    verify.disabled = true;
    verification.textContent = "Checking the native keyed local journal…";
    try {
      const result = await check();
      if (request !== generation || !dialog.open) return;
      if (typeof result?.valid !== "boolean" || !Number.isSafeInteger(result.eventCount) || result.eventCount < 0) {
        throw new Error("Invalid verification response");
      }
      verification.textContent = `Local ledger check ${result.valid ? "PASSED" : "FAILED"} at ${new Date().toLocaleString(undefined, { timeZoneName: "short" })} for ${result.eventCount} events. This checks the native keyed journal, not an external signature, cloud receipt, model quality or compliance. Records were loaded separately; refresh clears this result.`;
    } catch {
      if (request === generation && dialog.open) verification.textContent = "The local ledger check could not be completed. No verification pass is assumed.";
    } finally {
      if (request === generation) verify.disabled = false;
    }
  });
})();
