/* global jacobFindings */
const jacobElement = id => document.getElementById(id);
let shownInventory;
let shownNetwork;
let connectionEpoch = 0;
let statusBusy = false;
const renderNetwork = () => {
  const p = shownNetwork, view = jacobElement("jacob-network-report");
  view.hidden = !p;
  if (!p) { view.textContent = ""; jacobElement("jacob-network-evidence").textContent = ""; return; }
  const s = p.summary, stale = Date.now() >= Date.parse(p.expiresAt);
  jacobElement("jacob-network-state").textContent = stale ? "Expired · historical only; approve a newly captured record on the Hub." : "Received · local status last confirmed; source unsigned";
  view.textContent = [
    "Jacob advisory explanation (deterministic, not an independent network verification)",
    `Approved source: ${s.source} · Hub: ${s.hubId}`, `Workspace: ${p.workspaceScope}`,
    `Device scope: ${s.deviceScope}`, `Observed: ${s.observedAt} · Expires: ${p.expiresAt}`,
    `Freshness: ${stale ? "STALE — historical only" : "within two-minute observation window"}`,
    `Verification: ${s.verification} · exact operator-approved handoff digest checked`,
    "", "Recorded facts from the retained Hub observation:",
    `Default route: ${s.findings.defaultRoute} · Interface: ${s.findings.defaultInterface ?? "unknown"}`,
    `Wired interfaces observed: ${s.findings.wiredInterfacesObserved ?? "unknown"}`,
    "", "Evidence gaps:", ...s.gaps,
    "", `Original record: ${s.recordId} · Source digest: ${s.sourceDigest}`,
    "Inspect original host evidence on the local Hub under Network → Nucleus → View evidence.",
    "Jacob explains received metadata only. Jacob did not collect packets, prevent attacks, or receive permission to change devices.",
  ].join("\n");
  jacobElement("jacob-network-evidence").textContent = JSON.stringify(p, null, 2);
};
const clearNetwork = message => {
  shownNetwork = undefined; renderNetwork();
  jacobElement("jacob-network-state").textContent = message;
};
const disconnectJacob = async () => {
  connectionEpoch++;
  shownInventory = undefined; renderInventory();
  clearNetwork("Disconnected · local consent withdrawn; fresh recipient approval required.");
  jacobElement("jacob-key").textContent = "";
  jacobElement("jacob-result").textContent = "";
  jacobElement("jacob-approved").checked = false;
  jacobElement("jacob-handoff").value = "";
  try { await jacobFindings.disconnect(); }
  catch (error) { jacobElement("jacob-network-state").textContent = `Disconnect unconfirmed: ${error.message}`; }
};
const refreshNetwork = async () => {
  if (!shownNetwork || statusBusy) return;
  if (Date.now() >= Date.parse(shownNetwork.expiresAt)) { renderNetwork(); return; }
  const epoch = connectionEpoch;
  statusBusy = true;
  try {
    const result = await jacobFindings.networkStatus();
    if (epoch !== connectionEpoch) return;
    if (result.status !== "connected") clearNetwork(`${result.status} · fresh handoff required.`);
    else { shownNetwork = result.payload; renderNetwork(); }
  } catch (error) {
    if (epoch === connectionEpoch) clearNetwork(`Disconnected or unverified: ${error.message}. No current report; approve a new handoff.`);
  } finally { statusBusy = false; }
};
setInterval(() => { if (shownNetwork) renderNetwork(); }, 1000);
setInterval(refreshNetwork, 5000);
jacobElement("jacob-network-refresh").addEventListener("click", refreshNetwork);
jacobElement("jacob-disconnect").addEventListener("click", disconnectJacob);
for (const id of ["jacob-api", "jacob-network-scope", "jacob-network-mode"]) {
  jacobElement(id).addEventListener("input", () => {
    if (shownNetwork || shownInventory || jacobElement("jacob-receive").disabled) void disconnectJacob();
    else {
      jacobElement("jacob-approved").checked = false;
      clearNetwork("Scope or connection edited · approve the exact new handoff before receiving.");
    }
  });
}
const renderInventory = () => {
  const view = jacobElement("jacob-inventory");
  view.hidden = !shownInventory;
  if (!shownInventory) { view.textContent = ""; return; }
  const { inventory, workspaceScope } = shownInventory;
  const lines = [
    "Passive Pi inventory · advisory only",
    `Source: ${inventory.source} · Hub: ${inventory.hubId}`,
    `Workspace: ${workspaceScope} · Captured: ${inventory.capturedAt}`,
    "Physical hardware not witnessed. This does not establish LAN adjacency, location, or command authority.",
  ];
  for (const { label, nodeId, identity, observation } of inventory.observations) {
    lines.push("", `${label} (${nodeId})`);
    lines.push(identity === "verified-enrolled" ? "Identity: verified enrolled key at capture" :
      identity === "enrolled-no-verified-receipt" ? "Identity: enrolled, no verified receipt" : "Identity: not verified");
    if (!observation) { lines.push("No attributable observation in this snapshot."); continue; }
    lines.push(`Observation: ${Date.now() < Date.parse(observation.freshUntil) ? "fresh" : "stale · historical only"}`,
      `Issued: ${observation.issuedAt} · Received: ${observation.receivedAt} · Verified: ${observation.verifiedAt}`,
      `Fresh until: ${observation.freshUntil} · Enrolled key: ${observation.keyId}`,
      `Receipt: ${observation.receiptHash}`);
  }
  view.textContent = lines.join("\n");
};
const refreshInventory = () => { if (shownInventory) renderInventory(); };
setInterval(refreshInventory, 1000);
jacobElement("jacob-identity").addEventListener("click", async () => {
  try {
    const identity = await jacobFindings.identity();
    jacobElement("jacob-key").textContent = `${identity.publicKey}\nFingerprint: ${identity.fingerprint}\n${identity.scope}\nCopy only the BEGIN PUBLIC KEY through END PUBLIC KEY lines into the bridge.`;
  }
  catch (error) { jacobElement("jacob-key").textContent = error.message; }
});
jacobElement("jacob-receive").addEventListener("click", async () => {
  const button = jacobElement("jacob-receive");
  const epoch = ++connectionEpoch;
  button.disabled = true;
  shownInventory = undefined;
  renderInventory();
  clearNetwork("Receiving · no current verified network report.");
  try {
    const result = await jacobFindings.receive({ api: jacobElement("jacob-api").value, handoffId: jacobElement("jacob-handoff").value.trim(), approved: jacobElement("jacob-approved").checked,
      ...(jacobElement("jacob-network-mode").checked ? { networkScope: jacobElement("jacob-network-scope").value.trim() } : {}) });
    if (epoch !== connectionEpoch) return;
    if (result.network) {
      shownNetwork = result.network; renderNetwork();
      jacobElement("jacob-result").textContent = "Approved network summary received and acknowledged. No hardware acceptance claimed.";
      jacobElement("jacob-handoff").value = "";
    } else if (result.inventory) {
      shownInventory = result;
      renderInventory();
      jacobElement("jacob-handoff").value = "";
      jacobElement("jacob-result").textContent = "Approved Pi inventory received and acknowledged to the Hub.";
    } else {
      jacobElement("jacob-result").textContent = JSON.stringify(result, null, 2);
    }
  } catch (error) { if (epoch === connectionEpoch) { clearNetwork(`Missing or unverified network report: ${error.message}`);
    jacobElement("jacob-result").textContent = `Acknowledgement unconfirmed: ${error.message}. Inspect the Hub's retained handoff record before retrying; a lost reply does not prove acknowledgement failed.`; } }
  finally { button.disabled = false; jacobElement("jacob-approved").checked = false; }
});
