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
