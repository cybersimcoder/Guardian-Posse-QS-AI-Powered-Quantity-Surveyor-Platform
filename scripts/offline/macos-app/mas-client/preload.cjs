/**
 * Mac App Store client preload. Exposes two calls ONLY to Jacob's packaged
 * first-run page (a local file in the top frame):
 *   review(choice)  — check an address and return the exact URL (no connection)
 *   confirm(choice) — save the confirmed choice and open it
 * Remote Hub or hosted pages get nothing. The main process checks the sender
 * again independently (policy.cjs), so this is defence in depth.
 */
"use strict";
const { contextBridge, ipcRenderer } = require("electron");

function isFirstRunPage() {
  try {
    return window.top === window
      && window.location.protocol === "file:"
      && window.location.pathname.endsWith("/mas-client/first-run.html");
  } catch {
    return false;
  }
}

if (isFirstRunPage()) {
  contextBridge.exposeInMainWorld("gpClient", {
    review: (choice) => ipcRenderer.invoke("mas-client:review", choice),
    confirm: (choice) => ipcRenderer.invoke("mas-client:confirm", choice),
  });
}
