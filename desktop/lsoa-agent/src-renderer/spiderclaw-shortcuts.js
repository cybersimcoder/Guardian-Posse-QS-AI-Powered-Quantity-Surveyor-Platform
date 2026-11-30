/* Both entry points share one native, read-only dashboard; no automatic reads. */
(() => {
  const buttons = document.querySelectorAll("[data-spiderclaw-open]");
  const status = document.getElementById("spiderclaw-open-status");
  const supported = typeof window.lsoaAgent?.openSpiderClawDashboard === "function";
  buttons.forEach(button => {
    button.hidden = !supported;
    button.disabled = !supported;
    button.addEventListener("click", async () => {
      if (!supported || button.disabled) return;
      status.textContent = "";
      buttons.forEach(other => { other.disabled = true; });
      try {
        await window.lsoaAgent.openSpiderClawDashboard();
      } catch {
        status.textContent = "Could not open the SpiderClaw dashboard. No observation was read.";
      } finally {
        buttons.forEach(other => { other.disabled = false; });
      }
    });
  });
})();
