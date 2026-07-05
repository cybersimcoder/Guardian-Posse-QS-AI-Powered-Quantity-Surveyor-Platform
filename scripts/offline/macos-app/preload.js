/**
 * Preload script — exposes a minimal, safe IPC bridge to the setup renderer.
 * contextIsolation: true means renderer JS cannot access Node APIs directly.
 */
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("gpSetup", {
  /** Listen for installer progress events from main.js */
  onInstaller: (cb) => {
    ipcRenderer.on("installer", (_event, payload) => cb(payload));
  },
  /** Tell main.js the user clicked Cancel */
  cancel: () => ipcRenderer.send("installer-cancel"),
});

contextBridge.exposeInMainWorld("gpModelSwitcher", {
  /** Listen for pull-progress events from main.js */
  onProgress: (cb) => {
    ipcRenderer.on("model-switcher-progress", (_event, payload) => cb(payload));
  },
  /** Ask main.js to run `ollama pull <model>` and update .env.offline */
  pull: (model) => ipcRenderer.send("model-switcher-pull", model),
  /** Cancel a running pull */
  cancel: () => ipcRenderer.send("model-switcher-cancel"),
  /** Resolve with the AI_LOCAL_MODEL value currently stored in .env.offline */
  getCurrentModel: () => ipcRenderer.invoke("model-switcher-get-current"),
});
