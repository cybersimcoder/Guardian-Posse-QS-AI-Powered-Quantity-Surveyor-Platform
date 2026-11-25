(() => {
  const api = window.lsoaAgent;
  if (!api?.getConnectors) return;
  const byId = id => document.getElementById(`connector-${id}`);
  let status;
  const busy = { zap: false, mcp: false };
  function render() {
    const zap = status?.zapier, mcp = status?.mcp;
    byId("zap-status").textContent = zap?.destination
      ? `Configured in this session: ${zap.destination}. No availability check performed.` : "Zapier disconnected.";
    byId("mcp-status").textContent = mcp?.endpoint
      ? `${mcp.state}: ${mcp.endpoint} · ${mcp.tool}` : "MCP disconnected.";
    byId("zap-send").disabled = busy.zap || !zap?.destination || !zap?.draftId || zap.consumed;
    byId("zap-dry").disabled = busy.zap;
    byId("mcp-discover").disabled = busy.mcp || !mcp?.endpoint;
    byId("mcp-read").disabled = busy.mcp || !mcp?.requestId || mcp.consumed;
    for (const key of ["zap", "mcp"]) byId(`${key}-config`).querySelector("button[type=submit]").disabled = busy[key];
  }
  async function refresh() { status = await api.getConnectors(); render(); }
  async function action(key, pending, handler, disconnect = false) {
    if (busy[key] && !disconnect) return;
    if (!disconnect) busy[key] = true;
    const panel = byId(`${key}-result`);
    panel.textContent = pending;
    render();
    try {
      const { receipt, status: _status, ...result } = await handler();
      panel.textContent = `${JSON.stringify(result, null, 2)}${receipt
        ? `\n\nLocal receipt: ${receipt.actionId}\nLedger record: ${receipt.chainHash}` : ""}`;
    } catch (error) {
      panel.textContent = `Not completed: ${error.message}`;
    } finally {
      if (!disconnect) busy[key] = false;
      try { await refresh(); } catch { panel.textContent += "\nCould not refresh connector status."; }
    }
  }
  byId("zap-config").addEventListener("submit", event => {
    event.preventDefault();
    const hook = byId("hook").value;
    byId("hook").value = "";
    void action("zap", "Review exact hook in the native approval dialog…", () => api.configureConnector("zapier", hook));
  });
  byId("zap-dry").onclick = () => action("zap", "Preparing test JSON locally…", () => api.dryRunZapier());
  byId("zap-send").onclick = () => action("zap", "Awaiting native approval. Sending only if approved…",
    () => api.sendTestZapier(status.zapier.draftId));
  byId("zap-disconnect").onclick = () => action("zap", "Confirm local disconnect…", () => api.disconnectConnector("zapier"), true);
  byId("mcp-config").addEventListener("submit", event => {
    event.preventDefault();
    const [url, tool, args] = ["url", "tool", "args"].map(field => byId(`mcp-${field}`).value);
    void action("mcp", "Awaiting native approval for local configuration…", () => api.configureConnector("mcp", url, tool, args));
  });
  byId("mcp-discover").onclick = () => action("mcp", "Awaiting native approval to list tools, not call one…", () => api.discoverMcp());
  byId("mcp-read").onclick = () => action("mcp", "Awaiting native approval for one exact tool read…",
    () => api.readMcp(status.mcp.requestId));
  byId("mcp-disconnect").onclick = () => action("mcp", "Confirm local disconnect…", () => api.disconnectConnector("mcp"), true);
  refresh().catch(() => { byId("zap-result").textContent = "Native connector status unavailable."; });
})();
