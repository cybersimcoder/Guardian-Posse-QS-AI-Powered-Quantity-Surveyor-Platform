import { contextBridge, ipcRenderer } from "electron";

const lsoaAgent = {
  openSpiderClawDashboard: () => ipcRenderer.invoke("agent:overwatch:spiderclaw-open"),
  getPiRoster: () => ipcRenderer.invoke("agent:pis:roster"),
  openPiSignIn: () => ipcRenderer.invoke("agent:pis:sign-in"),
  signOutPis: () => ipcRenderer.invoke("agent:pis:sign-out"),
  createPiSetupCode: () => ipcRenderer.invoke("agent:pis:setup-code"),
  pairSpiderClawReader: () => ipcRenderer.invoke("agent:spiderclaw:pair-reader"),
  pairRemoteSpiderClawReader: () => ipcRenderer.invoke("agent:spiderclaw:pair-remote-reader"),
  revokeRemoteSpiderClawReaders: () => ipcRenderer.invoke("agent:spiderclaw:revoke-remote-readers"),
  unpairSpiderClawReader: () => ipcRenderer.invoke("agent:spiderclaw:unpair-reader"),
  prepareSpiderClawRecovery: (input: { api: string; hubId: string; initialIssuance?: string }) => ipcRenderer.invoke("agent:spiderclaw:recovery-prepare", input),
  getSpiderClawRecovery: () => ipcRenderer.invoke("agent:spiderclaw:recovery-status"),
  finishSpiderClawRecovery: () => ipcRenderer.invoke("agent:spiderclaw:recovery-finish"),
  readLatestSpiderClawObservation: () => ipcRenderer.invoke("agent:overwatch:spiderclaw-latest"),
  getConnectors: () => ipcRenderer.invoke("agent:connector:status"),
  configureConnector: (kind: "zapier" | "mcp", url: string, tool?: string, args?: string) =>
    ipcRenderer.invoke("agent:connector:configure", kind, url, tool, args),
  disconnectConnector: (kind: "zapier" | "mcp") => ipcRenderer.invoke("agent:connector:disconnect", kind),
  dryRunZapier: () => ipcRenderer.invoke("agent:connector:dry-run"),
  sendTestZapier: (id: string) => ipcRenderer.invoke("agent:connector:send", id),
  discoverMcp: () => ipcRenderer.invoke("agent:connector:discover"),
  readMcp: (id: string) => ipcRenderer.invoke("agent:connector:read", id),
  selectSpreadsheet: () => ipcRenderer.invoke("agent:spreadsheet:select"),
  getSpreadsheetStatus: () => ipcRenderer.invoke("agent:spreadsheet:status"),
  clearSpreadsheet: () => ipcRenderer.invoke("agent:spreadsheet:clear"),
  setSpreadsheetWatch: (enabled: boolean) => ipcRenderer.invoke("agent:spreadsheet:watch", enabled),
  askSpreadsheet: (input: { sheet: string; operation: "question" | "sum" | "missing" | "duplicates"; column?: string; question: string }) =>
    ipcRenderer.invoke("agent:spreadsheet:ask", input),
  listRecruitingTasks: (apiBase: string) => ipcRenderer.invoke("agent:recruiting:list", apiBase),
  runRecruitingTask: (apiBase: string, id: string) => ipcRenderer.invoke("agent:recruiting:run", apiBase, id),
  getSkillGovernance: () => ipcRenderer.invoke("agent:skills:status"),
  setGovernancePaused: (paused: boolean) => ipcRenderer.invoke("agent:skills:paused", paused),
  setSkillEnabled: (id: string, enabled: boolean) => ipcRenderer.invoke("agent:skills:enabled", id, enabled),
  verifySkillLedger: () => ipcRenderer.invoke("agent:skills:verify"),
  verifySkillReplay: (id: string) => ipcRenderer.invoke("agent:skills:replay", id),
  replaySkillChat: (id: string) => ipcRenderer.invoke("agent:skills:repeat-chat", id),
  deleteSkillReplay: (id: string) => ipcRenderer.invoke("agent:skills:delete", id),
  exportSkillTrainingDraft: (ids: string[]) => ipcRenderer.invoke("agent:skills:training-draft", ids),
  getNucleusIngressStatus: () => ipcRenderer.invoke("agent:nucleus:status"),
  configureNucleusIngress: (payload: { localHubUrl: string; guiUrl: string }) =>
    ipcRenderer.invoke("agent:nucleus:configure", payload),
  connectNucleusIngress: () => ipcRenderer.invoke("agent:nucleus:connect"),
  pointNucleusText: (text: string) => ipcRenderer.invoke("agent:nucleus:point-text", text),
  pointNucleusFile: () => ipcRenderer.invoke("agent:nucleus:point-file"),
  runNucleusIngress: (sourceId: string) => ipcRenderer.invoke("agent:nucleus:run", sourceId),
  openNucleusView: (view: "pcm" | "governance" | "verigate" | "gp_rtos") =>
    ipcRenderer.invoke("agent:nucleus:view", view),
  getAppInfo: () => ipcRenderer.invoke("app:info"),
  getStatus: () => ipcRenderer.invoke("agent:status"),
  selectLocalModel: (name: string, digest: string) => ipcRenderer.invoke("agent:model:select-local", name, digest),
  verifyModelSelection: (id: string) => ipcRenderer.invoke("agent:model:verify-selection", id),
  getConfig: () => ipcRenderer.invoke("agent:config"),
  selectChatFile: () => ipcRenderer.invoke("agent:chat-files:select"),
  removeChatFile: (id: string) => ipcRenderer.invoke("agent:chat-files:remove", id),
  chat: (instruction: string, attachmentIds: string[] = []) => ipcRenderer.invoke("agent:chat", instruction, attachmentIds),
  getEvidence: () => ipcRenderer.invoke("agent:evidence"),
  verifyEvidence: () => ipcRenderer.invoke("agent:evidence:verify"),
  exportEvidence: () => ipcRenderer.invoke("agent:evidence:export"),
  saveHubConfig: (payload: { hubUrl: string; enabled: boolean }) =>
    ipcRenderer.invoke("agent:hub:config", payload),
  connectHub: () => ipcRenderer.invoke("agent:hub:connect"),
  takeHubSetup: () => ipcRenderer.invoke("agent:hub:pending-setup"),
  onHubSetup: (callback: () => void) => {
    const listener = () => callback();
    ipcRenderer.on("agent:hub:setup-requested", listener);
    return () => ipcRenderer.removeListener("agent:hub:setup-requested", listener);
  },
  resealSkillKey: () => ipcRenderer.invoke("agent:skill-key:reseal"),
  setupLocalDependencies: () => ipcRenderer.invoke("agent:deps:setup"),
  disconnectHub: () => ipcRenderer.invoke("agent:hub:disconnect"),
  openHubDashboard: (url: string) => ipcRenderer.invoke("agent:hub:open-dashboard", url),
  runHubPreflight: (hubUrl: string) => ipcRenderer.invoke("agent:hub:preflight", hubUrl),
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
contextBridge.exposeInMainWorld("jacobFindings", {
  identity: () => ipcRenderer.invoke("agent:jacob:identity"),
  receive: (input: { api: string; handoffId: string; approved: boolean; networkScope?: string }) => ipcRenderer.invoke("agent:jacob:receive", input),
  disconnect: () => ipcRenderer.invoke("agent:jacob:disconnect"),
  networkStatus: () => ipcRenderer.invoke("agent:jacob:network-status"),
});