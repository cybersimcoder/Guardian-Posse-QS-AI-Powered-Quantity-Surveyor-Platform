// Reconciled PR 154 dashboard: packaged bridge only, explicit read, expiring display.
(() => {
  const get = id => document.getElementById(id);
  const button = get("read-latest"), state = get("observation-state"), detail = get("observation-detail");
  const signals = ["dns", "connection", "tls", "health"];
  const labels = { passed: "Passed", failed: "Failed", unknown: "Inconclusive", "not-checked": "Not checked", "not-applicable": "Not applicable" };
  const headlines = { observed: "Expected Hub response confirmed", failed: "Hub check failed", blocked: "Hub check could not start", unknown: "Hub health is inconclusive" };
  const unavailable = {
    "not-configured": ["Feed not connected", "In Jacob's main window, select Connect SpiderClaw for the same-device Hub, or Approve remote reader for an explicitly enabled HTTPS VPN Hub. No manual key copy is needed. Pairing grants only observation reads, not node, relay or command authority. This read changes no settings or services."],
    "access-denied": ["Read access denied", "Ask the operator to check the selected Hub's reader configuration."],
    "no-recent-check": ["No recent check", "Run the existing full Hub health check through the approved local workflow, then read again within 60 seconds. Reading here does not run probes."],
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
    show("Not connected", "Open this dashboard from the installed Jacob app to read its paired Hub feed.");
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
        show(...(unavailable[result?.kind] ?? ["Feed unavailable", "The selected Hub feed is unavailable or incompatible. No observation was confirmed."]));
        return;
      }
      const time = Date.parse(result.checkedAt), remaining = 60_000 - (Date.now() - time);
      if (!Number.isFinite(time) || remaining <= 0 || time > Date.now() + 5000) { stale(); return; }
      const source = result.sourceScope === "approved-remote-hub-only"
        ? `approved remote Hub ${result.hubId} at ${result.api}`
        : "local SpiderClaw Hub check";
      show(headlines[result.status] ?? "Hub health is inconclusive", `Checked ${new Date(time).toLocaleString()}. Source: ${source}. Service-probe feeds do not test DNS, HTTP connection or TLS. This is not a signed receipt or a compliance determination.`, result.signals);
      expiry = setTimeout(stale, remaining);
    } catch {
      show("No result confirmed", "The read was denied or could not finish. This window did not run a check.");
    } finally {
      button.disabled = false;
    }
  });
  window.addEventListener("pagehide", () => clearTimeout(expiry));
})();
