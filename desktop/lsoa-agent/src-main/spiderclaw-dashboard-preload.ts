import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("spiderClawDashboard", {
  readLatest: () => ipcRenderer.invoke("agent:overwatch:spiderclaw-latest"),
});
