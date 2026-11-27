/* global lsoaAgent */
const chatFiles = (() => {
  const list = document.getElementById("chat-file-list");
  const status = document.getElementById("chat-file-status");
  const attach = document.getElementById("chat-attach");
  let files = [];
  let busy = false;
  let pending = false;
  const supported = typeof lsoaAgent.selectChatFile === "function" && typeof lsoaAgent.removeChatFile === "function";
  function render() {
    list.replaceChildren();
    attach.disabled = !supported || busy || pending || files.length >= 4;
    for (const file of files) {
      const row = document.createElement("div");
      row.className = "chat-file-row";
      const label = document.createElement("span");
      label.textContent = `${file.name} · ${file.bytes.toLocaleString()} bytes · snapshot ${file.sha256.slice(0, 12)}…`;
      const remove = document.createElement("button");
      remove.className = "secondary-button";
      remove.type = "button";
      remove.textContent = "Remove";
      remove.setAttribute("aria-label", `Remove ${file.name}`);
      remove.disabled = busy || pending;
      remove.addEventListener("click", () => update(() => lsoaAgent.removeChatFile(file.id)));
      row.append(label, remove);
      list.append(row);
    }
  }
  async function update(operation) {
    if (busy || pending) return;
    pending = true;
    status.textContent = "Reading your selection locally…";
    render();
    try {
      files = await operation();
      status.textContent = files.length
        ? `${files.length} file(s) ready for your question. Snapshots stay attached until removed or Jacob closes. Local-chat approval controls inference and optional encrypted retention.`
        : "No files attached. Choose a file when you want Jacob to read it.";
    } catch (error) {
      status.textContent = error.message || "Could not attach this file. Choose a supported text file or spreadsheet.";
    } finally { pending = false; render(); }
  }
  attach.addEventListener("click", () => update(() => lsoaAgent.selectChatFile()));
  if (!supported) status.textContent = "File attachments need the updated native Jacob build.";
  render();
  return {
    ids: () => files.map(file => file.id),
    names: () => files.map(file => file.name),
    isPending: () => pending,
    setBusy(value) { busy = value; render(); },
  };
})();
