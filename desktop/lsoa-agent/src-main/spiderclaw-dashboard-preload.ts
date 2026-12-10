import { contextBridge, ipcRenderer } from "electron";

// Intentionally not the main window's configuration, filesystem or execution bridge.
contextBridge.exposeInMainWorld("spiderClawDashboard", {
  readLatest: () => ipcRenderer.invoke("agent:overwatch:spiderclaw-latest"),
});
