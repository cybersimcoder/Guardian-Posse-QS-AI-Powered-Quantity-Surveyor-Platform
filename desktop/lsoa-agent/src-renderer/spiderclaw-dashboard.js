// Reconciled PR 154 dashboard: packaged bridge only, explicit read, expiring display.
(() => {
  const get = id => document.getElementById(id);
  const button = get("read-latest"), state = get("observation-state"), detail = get("observation-detail");
  const signals = ["dns", "connection", "tls", "health"];
  const labels = { passed: "Passed", failed: "Failed", unknown: "Inconclusive", "not-checked": "Not checked", "not-applicable": "Not applicable" };
  const headlines = { observed: "Expected Hub response confirmed", failed: "Hub check failed", blocked: "Hub check could not start", unknown: "Hub health is inconclusive" };
  const unavailable = {
    "not-configured": ["Feed not configured", "A compatible same-device Hub and a dedicated reader credential are required. The operator must separately provision SPIDERCLAW_OBSERVATION_READ_TOKEN in the Hub and Jacob's local configuration with the same value. There is no in-app field; do not paste credentials into chat. This read changes no settings or services."],
    "access-denied": ["Read access denied", "Ask the operator to check the local reader configuration."],
    "no-recent-check": ["No recent check", "Run the approved Hub check in SpiderClaw and read it again within 60 seconds."],
  };
  let expiry;
  const show = (title, description, values) => {
    state.textContent = title;
    detail.textContent = description;
    for (const name of signals) get(`signal-${name}`).textContent = values ? labels[values[name]] ?? "Inconclusive" : "—";
  };
  const stale = () => show("Observation expired", "Read the latest check again before relying on these results.");
  const bridge = window.spiderClawDashboard;
  if (typeof bridge?.readLatest !== "function") {
    show("Not connected", "Open this dashboard from the installed Jacob app to read the same-device feed.");
    return;
  }
  button.disabled = false;
  button.addEventListener("click", async () => {
    clearTimeout(expiry);
    button.disabled = true;
    show("Waiting for approval", "Reading does not run a network check.");
    try {
      const result = await bridge.readLatest();
      if (result?.kind !== "observation") {
        show(...(unavailable[result?.kind] ?? ["Feed unavailable", "The local Hub feed is unavailable or incompatible. No observation was confirmed."]));
        return;
      }
      const time = Date.parse(result.checkedAt), remaining = 60_000 - (Date.now() - time);
      if (!Number.isFinite(time) || remaining <= 0 || time > Date.now() + 5000) { stale(); return; }
      show(headlines[result.status] ?? "Hub health is inconclusive", `Checked ${new Date(time).toLocaleString()}. This is not a signed receipt.`, result.signals);
      expiry = setTimeout(stale, remaining);
    } catch {
      show("No result confirmed", "The read was denied or could not finish. This window did not run a check.");
    } finally {
      button.disabled = false;
    }
  });
  window.addEventListener("pagehide", () => clearTimeout(expiry));
})();
