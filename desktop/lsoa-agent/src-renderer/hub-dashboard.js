/* global lsoaAgent */
globalThis.hubDashboard = (() => {
  const input = document.getElementById("hub-dashboard-url");
  const button = document.getElementById("hub-dashboard-open");
  const message = document.getElementById("hub-dashboard-message");
  let edited = false;
  let opening = false;
  const updateButton = () => { button.disabled = opening || !input.value.trim(); };
  input.addEventListener("input", () => {
    edited = true;
    updateButton();
  });
  button.addEventListener("click", async () => {
    if (opening || !input.value.trim()) return;
    const requested = input.value;
    opening = true;
    updateButton();
    message.className = "form-message";
    message.textContent = "Saving the web address and opening the Hub dashboard…";
    try {
      const result = await lsoaAgent.openHubDashboard(requested);
      if (input.value === requested) {
        input.value = result.url;
        edited = false;
      }
      message.textContent = "Opened /lsoa-dashboard in your browser. Browser sign-in is separate; no Hub session connection or sync was started.";
    } catch (error) {
      message.className = "form-message error";
      message.textContent = error.message || "Could not open the Hub dashboard. Check the confirmed web address.";
    } finally {
      opening = false;
      updateButton();
    }
  });
  return {
    applyConfig(config) {
      if (!edited && !opening) input.value = config.hubDashboardUrl || "";
      updateButton();
    },
  };
})();
