(() => {
  const api = window.lsoaAgent;
  const $ = id => document.getElementById(id);
  if (!api?.getPiRoster) {
    $("pis-count").textContent = "Unavailable in this build";
    $("pis-fleet-summary").textContent = "This desktop build has no fleet reader. Update the desktop app; no devices are simulated.";
    $("pis-refresh").disabled = true; $("pis-add").disabled = true;
    window.refreshPis = async () => {};
    return;
  }
  let setupCode = null, expiresAt = 0, expiryTimer, busy = false, rosterSequence = 0, readingRoster = false;
  const where = result => result.local ? "your Hub on this computer" : `the selected Hub (${result.host || "address unavailable"})`;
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
    $("pis-fleet-list").replaceChildren();
    $("pis-signin").hidden = result.kind !== "sign-in-needed";
    if (result.kind !== "ok") {
      $("pis-count").textContent = "Not available";
      $("pis-count").className = "chip amber";
      $("pis-note").textContent = problem(result);
      $("pis-fleet-summary").textContent = "Signed fleet unavailable. No current heartbeat status is assumed.";
      $("pis-checked").textContent = "Fleet check unsuccessful; previous live statuses have been cleared.";
      clearCode();
      return;
    }
    const fleet = result.fleet;
    if (fleet?.kind === "ok" && Array.isArray(fleet.nodes)) {
      const counts = { reporting: 0, stale: 0, waiting: 0, revoked: 0, unknown: 0 };
      const statusLabels = { reporting: "Fresh signed report", stale: "Stale signed report",
        waiting: "Enrolled · waiting", revoked: "Key revoked", unknown: "Evidence incomplete" };
      for (const node of fleet.nodes) {
        const state = Object.hasOwn(counts, node.status) ? node.status : "unknown";
        counts[state]++;
        const row = document.createElement("article"); row.className = "pis-fleet-card";
        const heading = document.createElement("strong"); heading.textContent = `${node.nodeId} · ${statusLabels[state]}`;
        row.append(heading);
        const line = text => { const p = document.createElement("p"); p.textContent = text; row.append(p); };
        line(`Role: ${node.role} · Source: ${where(result)}`);
        line(node.lastIssuedAt ? `Heartbeat issued: ${new Date(node.lastIssuedAt).toLocaleString()}` : "No heartbeat issue time available.");
        line(node.lastReceivedAt ? `Received by Hub: ${new Date(node.lastReceivedAt).toLocaleString()}` : "No receipt arrival time available.");
        line(`Health at this receipt (not a current measurement): ${Object.entries(node.health || {}).map(([name, value]) => {
          const units = { cpuTempC: "CPU temperature (°C)", temperatureC: "Temperature (°C)",
            memoryPercent: "Memory (%)", diskPercent: "Disk (%)", uptime: "Reported uptime (source units)" };
          return `${units[name] || name}: ${value}`;
        }).join(" · ") || "not reported"}`);
        const evidence = document.createElement("details"), summary = document.createElement("summary");
        summary.textContent = "Heartbeat evidence"; evidence.append(summary);
        for (const text of [`Public key reference: ${node.keyId || "not available"}`,
          `Receipt sequence: ${node.epochSeq ?? "not available"}`, `Receipt hash: ${node.receiptHash || "not available"}`,
          `Hub verification time: ${node.lastVerifiedAt || "not available"}`]) {
          const p = document.createElement("p"); p.textContent = text; evidence.append(p);
        }
        row.append(evidence); $("pis-fleet-list").append(row);
      }
      $("pis-fleet-summary").textContent = `${fleet.nodes.length} signed enrollment records · ${counts.reporting} fresh · ${counts.stale} stale · ${counts.waiting} waiting · ${counts.revoked} revoked · ${counts.unknown} incomplete. Freshness window: ${fleet.freshnessSeconds} seconds.`;
      if (!fleet.nodes.length) $("pis-fleet-summary").textContent += " No signed enrollments returned in this account’s selected Hub scope.";
    } else {
      $("pis-fleet-summary").textContent = fleet?.kind === "sign-in-needed"
        ? "Signed fleet needs an authorized account session. Presence below does not replace signed evidence."
        : "Signed fleet unavailable on this Hub or desktop version. Presence below is not signed identity.";
      if (fleet?.kind === "sign-in-needed") $("pis-signin").hidden = false;
    }
    $("pis-checked").textContent = result.checkedAt ? `Last checked: ${new Date(result.checkedAt).toLocaleString()}. Checks every five seconds while this tab is open.` : "Snapshot received; source check time unavailable.";
    const reporting = result.pis.filter(pi => pi.status === "reporting").length;
    $("pis-count").textContent = result.presenceKind && result.presenceKind !== "ok" ? "Presence unavailable"
      : result.pis.length ? `${reporting} of ${result.pis.length} reporting` : "None yet";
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
    if (!result.pis.length) {
      const empty = document.createElement("p"); empty.textContent = result.presenceKind && result.presenceKind !== "ok"
        ? "The presence feed is unavailable. Signed evidence above is a separate source."
        : "No presence records returned from this Hub for this account."; list.append(empty);
    }
    $("pis-note").textContent = `Reports are read from ${where(result)}. Presence is not proof of signed identity or command authority.`;
  }
  window.refreshPis = async function refreshPis() {
    if (readingRoster) return;
    readingRoster = true; $("pis-refresh").disabled = true;
    const sequence = ++rosterSequence;
    let result;
    try { result = await api.getPiRoster(); } catch { result = { kind: "unavailable" }; }
    if (sequence === rosterSequence) {
      if (!result || typeof result !== "object" || result.kind === "ok" && !Array.isArray(result.pis)) result = { kind: "unavailable" };
      renderRoster(result);
      readingRoster = false; $("pis-refresh").disabled = false;
    }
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
    clearCode(); ++rosterSequence; readingRoster = false;
    renderRoster({ kind: "sign-in-needed" });
    try { await api.signOutPis(); await window.refreshPis(); }
    catch { error("Jacob could not clear the Hub sign-in session."); }
  });
  $("pis-add").addEventListener("click", () => {
    $("pis-wizard").hidden = false; $("pis-wizard-heading").focus();
    $("pis-wizard").scrollIntoView({ block: "start" });
  });
  $("pis-get-code").addEventListener("click", () => void getCode());
  $("pis-copy-code").addEventListener("click", () => void copyCode());
  $("pis-refresh").addEventListener("click", () => void window.refreshPis());
})();
