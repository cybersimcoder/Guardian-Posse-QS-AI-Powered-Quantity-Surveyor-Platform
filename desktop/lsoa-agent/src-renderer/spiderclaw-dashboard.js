const button = document.getElementById("read-latest");
const state = document.getElementById("observation-state");
const detail = document.getElementById("observation-detail");
const preview = document.getElementById("preview-note");
const signals = ["dns", "connection", "tls", "health"];
const labels = { passed: "Passed", failed: "Failed", unknown: "Inconclusive", "not-checked": "Not checked", "not-applicable": "Not applicable" };
const headlines = { observed: "Expected Hub response confirmed", failed: "Hub check failed", blocked: "Hub check could not start", unknown: "Hub health is inconclusive" };
const unavailable = {
  "not-configured": ["Feed not configured", "SpiderClaw needs a read-only link to your local Hub. In Jacob, open Governance, turn on the local Hub, then add the Hub\u2019s read-only SpiderClaw key. Until then there is nothing to show here."],
  "access-denied": ["Read access denied", "Check the reader configuration on your local Hub."],
  "no-recent-check": ["No recent check", "Run the approved Hub check in SpiderClaw and read it again within 60 seconds."],
};
let expiry;
function show(title, description, values) {
  state.textContent = title;
  detail.textContent = description;
  for (const name of signals) document.getElementById(`signal-${name}`).textContent = values ? labels[values[name]] ?? "Inconclusive" : "—";
}
function stale() {
  show("Observation expired", "Read the latest check again before relying on these results.");
}
const bridge = window.spiderClawDashboard;
if (!bridge) {
  show("Not connected", "Open this dashboard from the installed Jacob app to read the same-device feed.");
} else {
  button.disabled = false;
  preview.hidden = bridge.simulated !== true;
  button.addEventListener("click", async () => {
    clearTimeout(expiry);
    button.disabled = true;
    show("Waiting for approval", "Reading does not run a network check.");
    try {
      const result = await bridge.readLatest();
      if (result.kind !== "observation") {
        show(...(unavailable[result.kind] ?? ["Feed unavailable", "The latest check could not be read from the local Hub."]));
        return;
      }
      const time = Date.parse(result.checkedAt);
      const remaining = 60_000 - (Date.now() - time);
      if (!(remaining > 0)) { stale(); return; }
      show(headlines[result.status] ?? "Hub health is inconclusive", `Checked ${new Date(time).toLocaleString()}. This is not a signed receipt.`, result.signals);
      expiry = setTimeout(stale, remaining);
    } catch {
      show("No result confirmed", "The read was denied or could not finish. This window did not run a check.");
    } finally {
      button.disabled = false;
    }
  });
}
