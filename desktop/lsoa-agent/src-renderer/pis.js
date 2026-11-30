(() => {
  const api = window.lsoaAgent;
  if (!api?.getPiRoster) return;
  const $ = id => document.getElementById(id);
  let setupCode = null, expiresAt = 0, expiryTimer, busy = false, rosterSequence = 0;
  const where = result => result.local ? "your Hub on this computer" : `the cloud (${result.host})`;
  function problem(result) {
    if (result.kind === "hub-not-connected") return "Connect your Hub on the Dashboard first.";
    if (result.kind === "sign-in-needed") return `Sign in to ${where(result)} with the authorized Hub account.`;
    if (result.kind === "not-needed") return "This local Hub needs its separately authorized operator session. No cloud credentials were sent.";
    return `Jacob could not reach ${result.host ? where(result) : "your Hub"}. Check the service and try again.`;
  }
  function error(message, signIn = false) {
    $("pis-error").textContent = message || "";
    $("pis-error").hidden = !message;
    $("pis-signin-wizard").hidden = !message || !signIn;
  }
  function clearCode() {
    setupCode = null; expiresAt = 0; clearInterval(expiryTimer);
    $("pis-copy-code").disabled = true;
    $("pis-step-paste").hidden = true;
    $("pis-step-wait").hidden = true;
    $("pis-command").textContent = "";
  }
  function renderRoster(result) {
    const list = $("pis-list");
    list.replaceChildren();
    $("pis-signin").hidden = result.kind !== "sign-in-needed";
    if (result.kind !== "ok") {
      $("pis-count").textContent = "Not available";
      $("pis-count").className = "chip amber";
      $("pis-note").textContent = problem(result);
      clearCode();
      return;
    }
    const reporting = result.pis.filter(pi => pi.status === "reporting").length;
    $("pis-count").textContent = result.pis.length ? `${reporting} of ${result.pis.length} reporting` : "None yet";
    $("pis-count").className = "chip";
    for (const pi of result.pis) {
      const row = document.createElement("div");
      row.className = `pis-row pis-${pi.status}`;
      const dot = document.createElement("span");
      dot.className = "pis-dot"; dot.setAttribute("aria-hidden", "true");
      const text = document.createElement("div"); text.className = "pis-grow";
      const name = document.createElement("strong"); name.textContent = pi.label;
      const detail = document.createElement("small");
      detail.textContent = pi.lastSeenAt === null ? `${pi.nodeId} · waiting for its first report`
        : `${pi.nodeId} · last report ${new Date(pi.lastSeenAt).toLocaleString()}`;
      text.append(name, detail);
      const chip = document.createElement("span");
      chip.className = `chip ${pi.status === "reporting" ? "" : "amber"}`;
      chip.textContent = pi.status === "reporting" ? "Reporting" : pi.status === "waiting" ? "Waiting" : "Offline";
      row.append(dot, text, chip); list.append(row);
    }
    $("pis-note").textContent = `Reports are read from ${where(result)}. Presence is not proof of signed identity or command authority.`;
  }
  window.refreshPis = async function refreshPis() {
    const sequence = ++rosterSequence;
    let result;
    try { result = await api.getPiRoster(); } catch { result = { kind: "unavailable" }; }
    if (sequence === rosterSequence) renderRoster(result);
  };
  function tick() {
    const left = Math.floor((expiresAt - Date.now()) / 1000);
    if (left <= 0) {
      setupCode = null; clearInterval(expiryTimer);
      $("pis-expiry").textContent = "This code has expired. Get a new one.";
      $("pis-copy-code").disabled = true; $("pis-get-code").disabled = false;
      return;
    }
    $("pis-expiry").textContent = `Expires in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  }
  async function copyCode() {
    if (!setupCode || expiresAt <= Date.now()) { tick(); return; }
    try { await navigator.clipboard.writeText(setupCode); $("pis-copy-code").textContent = "Code copied"; }
    catch { error("Jacob could not copy the code. Try again."); }
  }
  async function getCode() {
    if (busy) return;
    busy = true; clearCode(); error(""); $("pis-get-code").disabled = true;
    try {
      const result = await api.createPiSetupCode();
      if (result.kind !== "ready") { error(problem(result), result.kind === "sign-in-needed"); return; }
      setupCode = result.code; expiresAt = result.expiresAt;
      $("pis-node-id").textContent = result.nodeId;
      // Keep the maintained agent's protected-stdin interface. Never embed
      // the secret in the command line, page text, logs or shell history.
      $("pis-command").textContent = 'read -rs -p "Setup code: " C; echo; printf %s "$C" | sudo /usr/local/sbin/pi-fleet-agent enroll --ticket-stdin; unset C';
      $("pis-step-paste").hidden = false; $("pis-step-wait").hidden = false;
      $("pis-copy-code").disabled = false; $("pis-copy-code").textContent = "Copy code";
      tick(); expiryTimer = setInterval(tick, 1000);
      await copyCode();
    } catch { error("Jacob could not create a setup code. Try again."); }
    finally { busy = false; $("pis-get-code").disabled = false; }
  }
  async function signIn() {
    clearCode();
    try {
      const result = await api.openPiSignIn();
      if (result.kind === "opened") $("pis-note").textContent = `Sign in to ${result.host} in the isolated window. The roster refreshes when this tab is open.`;
      else error(problem(result));
    } catch { error("Jacob could not open Hub sign-in."); }
  }
  $("pis-signin").addEventListener("click", () => void signIn());
  $("pis-signin-wizard").addEventListener("click", () => void signIn());
  $("pis-signout").addEventListener("click", async () => {
    clearCode(); ++rosterSequence;
    try { await api.signOutPis(); await window.refreshPis(); }
    catch { error("Jacob could not clear the Hub sign-in session."); }
  });
  $("pis-add").addEventListener("click", () => {
    $("pis-wizard").hidden = false; $("pis-wizard-heading").focus();
    $("pis-wizard").scrollIntoView({ block: "start" });
  });
  $("pis-get-code").addEventListener("click", () => void getCode());
  $("pis-copy-code").addEventListener("click", () => void copyCode());
})();
