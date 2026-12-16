(() => {
  const g = (id) => document.getElementById(id);
  const list = g("setup-steps");
  if (!list || !window.lsoaAgent) return;
  const mark = (step, done) => {
    const li = list.querySelector(`[data-step="${step}"]`);
    if (!li) return;
    li.classList.toggle("done", done);
    li.querySelector(".step-mark").textContent = done ? "\u2713" : li.querySelector(".step-mark").dataset.n;
  };
  list.querySelectorAll(".step-mark").forEach((m) => { m.dataset.n = m.textContent; });
  list.querySelectorAll("[data-focus]").forEach((b) => b.addEventListener("click", () => {
    const target = g(b.dataset.focus);
    if (!target) return;
    const details = target.closest("details");
    if (details) details.open = true;
    target.scrollIntoView({ behavior: "smooth", block: "center" });
    target.focus();
  }));
  let chatted = false;
  async function update() {
    try {
      const [status, sheet] = await Promise.all([lsoaAgent.getStatus(), lsoaAgent.getSpreadsheetStatus()]);
      chatted = chatted || (status.evidenceCount || 0) > 0;
      const done = {
        model: !!(status.ollama && status.ollama.modelAvailable),
        chat: chatted,
        sheet: !!(sheet && sheet.connected),
        hub: !!status.hubConnected,
      };
      Object.entries(done).forEach(([k, v]) => mark(k, v));
      const n = Object.values(done).filter(Boolean).length;
      g("setup-progress").textContent = n === 4 ? "All set \u2014 nice work" : `${n} of 4 done`;
    } catch { /* status is shown elsewhere */ }
  }
  update();
  setInterval(update, 5000);
})();
