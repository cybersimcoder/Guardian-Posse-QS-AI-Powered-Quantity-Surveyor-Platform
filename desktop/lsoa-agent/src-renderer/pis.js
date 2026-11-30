(() => {
  const api = window.lsoaAgent;
  if (!api?.getPiRoster) return;
  const $ = id => document.getElementById(id);
  const ENROLL_LINE = 'read -rs -p "Setup code: " C; echo; printf %s "$C" | sudo /usr/local/sbin/pi-fleet-agent enroll --ticket-stdin; unset C';
  let setupCode = null;
  let expiresAt = 0;
  let expiryTimer;
  let busy = false;

  function ago(ms) {
    const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
    if (s < 10) return "just now";
    if (s < 90) return `${s} seconds ago`;
    const m = Math.round(s / 60);
    if (m < 90) return `${m} minutes ago`;
    return `${Math.round(m / 60)} hours ago`;
  }

  function where(result) {
    return result.local ? "your Hub on this computer" : `the cloud (${result.host})`;
  }

  function showError(message, signIn = false) {
    const el = $("pis-error");
    el.textContent = message || "";
    el.hidden = !message;
    $("pis-signin-wizard").hidden = !message || !signIn;
  }

  function problem(result) {
    if (result.kind === "hub-not-connected") return "Connect your Hub on the Dashboard first. Jacob needs it to see your Pis.";
    if (result.kind === "sign-in-needed") return `Sign in to ${where(result)} to see your Pis. Jacob can’t read them yet.`;
    return `Jacob couldn’t reach ${result.host ? where(result) : "your Hub"}. Check that it is running and try again.`;
  }

  function renderRoster(result) {
    const list = $("pis-list");
    list.replaceChildren();
    const note = $("pis-note");
    $("pis-signin").hidden = result.kind !== "sign-in-needed";
    if (result.kind !== "ok") {
      $("pis-count").textContent = "Not available";
      $("pis-count").className = "chip amber";
      note.textContent = problem(result);
      return;
    }
    const reporting = result.pis.filter(pi => pi.status === "reporting").length;
    $("pis-count").textContent = result.pis.length ? `${reporting} of ${result.pis.length} reporting` : "None yet";
    $("pis-count").className = "chip";
    for (const pi of result.pis) {
      const row = document.createElement("div");
      row.className = `pis-row pis-${pi.status}`;
      const dot = document.createElement("span");
      dot.className = "pis-dot";
      dot.setAttribute("aria-hidden", "true");
      const text = document.createElement("div");
      text.className = "pis-grow";
      const name = document.createElement("strong");
      name.textContent = pi.label;
      const detail = document.createElement("small");
      detail.textContent = pi.status === "waiting" ? `${pi.nodeId} · waiting for its first report`
        : `${pi.nodeId} · reported ${ago(pi.lastSeenAt)}`;
      text.append(name, detail);
      const chip = document.createElement("span");
      chip.className = `chip ${pi.status === "reporting" ? "" : "amber"}`;
      chip.textContent = pi.status === "reporting" ? "Reporting" : pi.status === "waiting" ? "Waiting" : "Offline";
      row.append(dot, text, chip);
      list.append(row);
    }
    note.textContent = result.pis.length
      ? `Pi reports are read from ${where(result)}.${result.local ? "" : " Cloud needed for Pi telemetry."}`
      : "No Pis are enrolled yet. Choose “Add a Pi” to connect your first one.";
  }

  window.refreshPis = async function refreshPis() {
    try { renderRoster(await api.getPiRoster()); }
    catch { renderRoster({ kind: "unavailable" }); }
  };

  function tick() {
    const left = Math.round((expiresAt - Date.now()) / 1000);
    if (left <= 0) {
      setupCode = null;
      clearInterval(expiryTimer);
      $("pis-expiry").textContent = "This code has expired. Get a new one.";
      $("pis-copy-code").disabled = true;
      $("pis-get-code").disabled = false;
      return;
    }
    const m = String(Math.floor(left / 60)), s = String(left % 60).padStart(2, "0");
    $("pis-expiry").textContent = `Expires in ${m}:${s}`;
  }

  async function copyCode() {
    if (!setupCode) return;
    try {
      await navigator.clipboard.writeText(setupCode);
      $("pis-copy-code").textContent = "Code copied";
    } catch {
      showError("Jacob couldn’t copy the code. Try again.");
    }
  }

  async function getCode() {
    if (busy) return;
    busy = true;
    showError("");
    $("pis-get-code").disabled = true;
    try {
      const result = await api.createPiSetupCode();
      if (result.kind !== "ready") {
        showError(problem(result), result.kind === "sign-in-needed");
        $("pis-get-code").disabled = false;
        return;
      }
      setupCode = result.code;
      expiresAt = result.expiresAt;
      $("pis-command").textContent = ENROLL_LINE;
      $("pis-step-paste").hidden = false;
      $("pis-step-wait").hidden = false;
      $("pis-copy-code").disabled = false;
      $("pis-copy-code").textContent = "Copy code";
      clearInterval(expiryTimer);
      tick();
      expiryTimer = setInterval(tick, 1000);
      await copyCode();
      void refreshPis();
    } catch {
      showError("Jacob couldn’t create a setup code. Try again in a moment.");
      $("pis-get-code").disabled = false;
    } finally {
      busy = false;
    }
  }

  async function signIn() {
    try {
      const result = await api.openPiSignIn();
      if (result.kind === "opened") {
        $("pis-note").textContent = `Sign in to ${result.host} in the window that just opened. Jacob updates here when you’re done.`;
      } else showError(problem(result));
    } catch {
      showError("Jacob couldn’t open the sign-in window. Try again.");
    }
  }
  $("pis-signin").addEventListener("click", () => void signIn());
  $("pis-signin-wizard").addEventListener("click", () => void signIn());

  $("pis-add").addEventListener("click", () => {
    $("pis-wizard").hidden = false;
    $("pis-wizard-heading").focus();
    $("pis-wizard").scrollIntoView({ block: "start" });
  });
  $("pis-get-code").addEventListener("click", () => void getCode());
  $("pis-copy-code").addEventListener("click", () => void copyCode());
})();
