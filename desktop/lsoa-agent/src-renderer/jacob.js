/* global jacobFindings */
const jacobElement = id => document.getElementById(id);
let shownInventory;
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
  button.disabled = true;
  shownInventory = undefined;
  renderInventory();
  try {
    const result = await jacobFindings.receive({ api: jacobElement("jacob-api").value, handoffId: jacobElement("jacob-handoff").value.trim(), approved: jacobElement("jacob-approved").checked });
    if (result.inventory) {
      shownInventory = result;
      renderInventory();
      jacobElement("jacob-handoff").value = "";
      jacobElement("jacob-result").textContent = "Approved Pi inventory received and acknowledged to the Hub.";
    } else {
      jacobElement("jacob-result").textContent = JSON.stringify(result, null, 2);
    }
  } catch (error) { jacobElement("jacob-result").textContent = `Acknowledgement unconfirmed: ${error.message}. Inspect the Hub's retained handoff record before retrying; a lost reply does not prove acknowledgement failed.`; }
  finally { button.disabled = false; jacobElement("jacob-approved").checked = false; }
});
