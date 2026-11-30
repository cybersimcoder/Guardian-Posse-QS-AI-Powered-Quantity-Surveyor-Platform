/* Spreadsheet Workspace: native bridge only; all file data rendered via textContent. */
(() => {
  const g = (id) => document.getElementById(id);
  const api = () => (typeof window !== "undefined" ? window.lsoaAgent : undefined);
  if (!g("sheet-select")) return;
  let gen = 0, busy = false, status = null, pollTimer = null;
  const say = (t, kind = "") => { g("sheet-message").textContent = t; g("sheet-message").className = `form-message ${kind}`; };
  const el = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; };
  const errText = (e) => String((e && e.message) || "Spreadsheet action failed.").replace(/^Error invoking remote method '[^']*': (?:Error: )?/, "");

  function renderPreview() {
    const wrap = g("sheet-preview-wrap");
    wrap.replaceChildren();
    const sheet = (status?.sheets || []).find((s) => s.name === g("sheet-sheet").value);
    if (!sheet) return;
    const table = el("table", undefined, "sheet-preview");
    table.appendChild(el("caption", `${sheet.name}: ${sheet.rowCount} rows, ${sheet.columnCount} columns. Showing ${sheet.preview.length} cells. Cached values only.`, "sr-only"));
    const head = table.createTHead().insertRow();
    head.appendChild(el("th", "Cell")).scope = "col";
    head.appendChild(el("th", "Value")).scope = "col";
    const body = table.createTBody();
    for (const c of sheet.preview) {
      const r = body.insertRow();
      r.appendChild(el("th", c.address)).scope = "row";
      r.appendChild(el("td", c.value));
    }
    if (!sheet.preview.length) body.insertRow().appendChild(el("td", "No preview cells."));
    wrap.appendChild(table);
    g("sheet-ready-note")?.remove();
  }

  function render(s) {
    status = s;
    const on = !!s?.connected;
    g("sheet-state").textContent = !on ? "No workbook" : s.stale ? "Stale snapshot" : s.watchEnabled ? "Loaded - watching" : "Loaded";
    g("sheet-clear").disabled = !on;
    g("sheet-watch").disabled = !on || busy;
    g("sheet-watch").textContent = s?.watchEnabled ? "Stop watching file" : "Start watching file";
    g("sheet-select").disabled = busy;
    g("sheet-stale").hidden = !(on && s.stale);
    g("sheet-work").hidden = !on;
    const meta = g("sheet-meta");
    meta.replaceChildren();
    meta.hidden = !on;
    if (on) {
      for (const [k, v] of [["File", s.fileName || "unknown"], ["Captured SHA-256", s.fileHash || "unavailable"], ["Loaded", s.loadedAt ? new Date(s.loadedAt).toLocaleString() : "unknown"], ["Watch", s.watchEnabled ? "On (file change detection only)" : "Off"]]) {
        const d = el("div"); d.append(el("dt", k), el("dd", v)); meta.appendChild(d);
      }
      const sel = g("sheet-sheet"), prev = sel.value;
      sel.replaceChildren(...s.sheets.map((sh) => { const o = el("option", sh.name); o.value = sh.name; return o; }));
      if (s.sheets.some((x) => x.name === prev)) sel.value = prev;
      renderPreview();
    } else g("sheet-answer").replaceChildren();
    if (s?.error) say(s.error, "error");
    const ch = g("sheet-changes");
    ch.replaceChildren();
    for (const c of s?.changes || []) {
      const row = el("div", undefined, "overwatch-row");
      row.append(el("strong", c.at), el("span", c.message));
      ch.appendChild(row);
    }
    syncOp();
    syncAsk();
  }

  function syncOp() {
    const needs = g("sheet-op").value !== "question";
    g("sheet-column").disabled = !needs;
    g("sheet-column").required = needs;
    g("sheet-question").required = !needs;
  }
  function syncAsk() { g("sheet-ask").disabled = busy || !status?.connected || !!status.stale; }

  function setBusy(b) { busy = b; g("sheet-select").disabled = b; syncAsk(); if (status) { g("sheet-clear").disabled = !status.connected; g("sheet-watch").disabled = b || !status.connected; } }

  async function run(label, fn, done) {
    const b = api();
    if (!b) { say("Native bridge unavailable.", "error"); return; }
    const my = ++gen;
    setBusy(true);
    say(label);
    try {
      const r = await fn(b);
      if (my !== gen) return;
      busy = false;
      done(r);
    } catch (e) {
      if (my === gen) say(errText(e), "error");
    } finally {
      if (my === gen) setBusy(false);
    }
  }

  const select = () => run("Waiting for file selection...", (b) => b.selectSpreadsheet(), (s) => { g("sheet-answer").replaceChildren(); render(s); if (!s.error) say(s.connected ? "Workbook snapshot captured." : "No file selected."); });
  const clear = () => run("Clearing workspace...", (b) => b.clearSpreadsheet(), (s) => { render(s); say("Workspace cleared from session memory."); });
  const watch = () => run("Updating watch...", (b) => b.setSpreadsheetWatch(!status?.watchEnabled), (s) => { render(s); say(s.watchEnabled ? "Watching the selected file for changes only." : "Watch stopped."); });

  async function ask(ev) {
    ev.preventDefault();
    if (busy || !status?.connected || status.stale) return;
    const req = { sheet: g("sheet-sheet").value, operation: g("sheet-op").value, question: g("sheet-question").value.trim() };
    const col = g("sheet-column").value.trim();
    if (req.operation !== "question") { if (!col) { say("Enter a column.", "error"); return; } req.column = col; }
    if (!req.question && req.operation === "question") { say("Enter a question.", "error"); return; }
    if (!req.question) req.question = `${req.operation} column ${req.column}`;
    const out = g("sheet-answer");
    out.classList.add("busy");
    await run("Asking local workbook...", (b) => b.askSpreadsheet(req), (r) => {
      out.replaceChildren();
      out.append(el("p", r.answer, "sheet-reply"));
      out.append(el("p", `Mode ${r.mode} | Coverage: ${r.coverage} | Captured SHA-256 ${r.fileHash}`, "overwatch-note"));
      if (r.needsReview) out.append(el("p", "Needs human review before reliance.", "sheet-review"));
      const list = el("ul");
      list.setAttribute("aria-label", "Source cells");
      for (const s of r.sources || []) list.appendChild(el("li", `${s.sheet}!${s.address}: ${s.value}`));
      if (!list.children.length) list.appendChild(el("li", "No source cells cited."));
      out.appendChild(list);
      say("Answer ready. Formulas were not executed.");
    });
    out.classList.remove("busy");
  }

  async function poll() {
    const b = api();
    if (!b || busy || !status?.connected) return;
    const my = gen;
    try { const s = await b.getSpreadsheetStatus(); if (my === gen && !busy) render(s); }
    catch (e) { if (my === gen && !busy) say(`Status unavailable: ${errText(e)}. Last displayed snapshot is not a fresh observation.`, "error"); }
  }

  g("sheet-select").addEventListener("click", select);
  g("sheet-clear").addEventListener("click", clear);
  g("sheet-watch").addEventListener("click", watch);
  g("sheet-form").addEventListener("submit", ask);
  g("sheet-sheet").addEventListener("change", renderPreview);
  g("sheet-op").addEventListener("change", syncOp);
  render({ connected: false, watchEnabled: false, stale: false, sheets: [], changes: [] });
  const b0 = api();
  if (b0?.getSpreadsheetStatus) {
    const my = gen;
    b0.getSpreadsheetStatus().then((s) => { if (my === gen) render(s); }).catch((e) => say(errText(e), "error"));
  }
  pollTimer = setInterval(() => void poll(), 5000);
  window.addEventListener("pagehide", () => clearInterval(pollTimer));
})();
