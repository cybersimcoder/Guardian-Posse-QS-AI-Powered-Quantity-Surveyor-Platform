/* global lsoaAgent */
globalThis.hubPreflight = (() => {
  const hubInput = document.getElementById("hub-url");
  const runButton = document.getElementById("hub-preflight-run");
  const copyButton = document.getElementById("hub-preflight-copy");
  const statusEl = document.getElementById("hub-preflight-status");
  const listEl = document.getElementById("hub-preflight-results");
  if (!hubInput || !runButton || !copyButton || !statusEl || !listEl) {
    return { applyConfig() {} };
  }

  let running = false;
  let lastReportText = "";
  let savedHubUrl = "";

  const effectiveUrl = () => (hubInput.value.trim() || savedHubUrl).trim();
  const updateButtons = () => {
    runButton.disabled = running || !effectiveUrl();
    copyButton.disabled = running || !lastReportText;
  };

  const renderChecks = (checks) => {
    listEl.textContent = "";
    for (const check of checks || []) {
      const item = document.createElement("li");
      item.className = `preflight-item preflight-${check.status || "warn"}`;
      const badge = document.createElement("strong");
      badge.textContent = `[${String(check.status || "warn").toUpperCase()}] ${check.label || check.id}: `;
      item.appendChild(badge);
      item.appendChild(document.createTextNode(check.summary || ""));
      if (check.guidance) {
        const next = document.createElement("div");
        next.className = "privacy-note";
        next.textContent = `Next step: ${check.guidance}`;
        item.appendChild(next);
      }
      listEl.appendChild(item);
    }
  };

  hubInput.addEventListener("input", updateButtons);

  runButton.addEventListener("click", async () => {
    const target = effectiveUrl();
    if (running || !target) return;
    running = true;
    updateButtons();
    statusEl.className = "form-message";
    statusEl.textContent = "Checking Hub reachability over VPN and release status…";
    try {
      const report = await lsoaAgent.runHubPreflight(target);
      lastReportText = report.sanitizedSummaryText || "";
      renderChecks(report.checks);
      const hasFail = (report.checks || []).some((c) => c.status === "fail");
      statusEl.className = hasFail ? "form-message error" : "form-message";
      statusEl.textContent = hasFail
        ? "Preflight found a connection issue. Copy the sanitized report to troubleshoot."
        : `Preflight complete (${report.updateStatus}). No update was downloaded or executed.`;
    } catch (error) {
      lastReportText = "";
      listEl.textContent = "";
      statusEl.className = "form-message error";
      statusEl.textContent = error.message || "Could not run VPN / Hub preflight.";
    } finally {
      running = false;
      updateButtons();
    }
  });

  copyButton.addEventListener("click", async () => {
    if (!lastReportText) return;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(lastReportText);
        statusEl.className = "form-message";
        statusEl.textContent = "Copied sanitized diagnostic report to clipboard (no secrets or project data).";
      } else {
        statusEl.className = "form-message error";
        statusEl.textContent = "Clipboard is unavailable in this environment.";
      }
    } catch {
      statusEl.className = "form-message error";
      statusEl.textContent = "Could not copy diagnostic report to clipboard.";
    }
  });

  updateButtons();
  return {
    applyConfig(config) {
      savedHubUrl = (config && config.hubUrl) || "";
      updateButtons();
    },
  };
})();
