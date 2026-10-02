import { contextBridge, ipcRenderer } from "electron";

const lsoaAgent = {
  getAppInfo: () => ipcRenderer.invoke("app:info"),
  getStatus: () => ipcRenderer.invoke("agent:status"),
  getConfig: () => ipcRenderer.invoke("agent:config"),
  chat: (instruction: string) => ipcRenderer.invoke("agent:chat", instruction),
  getEvidence: () => ipcRenderer.invoke("agent:evidence"),
  verifyEvidence: () => ipcRenderer.invoke("agent:evidence:verify"),
  exportEvidence: () => ipcRenderer.invoke("agent:evidence:export"),
  saveHubConfig: (payload: { hubUrl: string; enabled: boolean }) =>
    ipcRenderer.invoke("agent:hub:config", payload),
  connectHub: () => ipcRenderer.invoke("agent:hub:connect"),
  disconnectHub: () => ipcRenderer.invoke("agent:hub:disconnect"),
  enrollSpiderClaw: (payload: { ticket: string; nodeId: string }) =>
    ipcRenderer.invoke("agent:spiderclaw:enroll", payload),
  getOverwatchCatalog: () => ipcRenderer.invoke("agent:overwatch:catalog"),
  runOverwatchSkill: (skillId: "host.processes" | "host.listeners" | "host.security-posture") =>
    ipcRenderer.invoke("agent:overwatch:skill", skillId),
  scanOverwatch: () => ipcRenderer.invoke("agent:overwatch:scan"),
  getOverwatchWatchStatus: () => ipcRenderer.invoke("agent:overwatch:watch:status"),
  setOverwatchWatch: (enabled: boolean) => ipcRenderer.invoke("agent:overwatch:watch:set", enabled),
  refreshOverwatchPeerCatalog: () => ipcRenderer.invoke("agent:overwatch:peer-refresh"),
  selectTrainingInput: (kind: "plan" | "model" | "corpus" | "approval" | "evaluation" | "key") =>
    ipcRenderer.invoke("training:select", kind),
  getTrainingStatus: () => ipcRenderer.invoke("training:status"),
  startTraining: () => ipcRenderer.invoke("training:start"),
  cancelTraining: () => ipcRenderer.invoke("training:cancel"),
};

contextBridge.exposeInMainWorld("lsoaAgent", lsoaAgent);