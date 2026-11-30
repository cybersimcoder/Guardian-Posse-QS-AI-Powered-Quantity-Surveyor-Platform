import { BrowserWindow, type IpcMainInvokeEvent } from "electron";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { isConnectorWindow } from "./connector-window";

/** PR 154's read-only dashboard, without importing unrelated canonical UI features. */
export class SpiderClawDashboard {
  private window: BrowserWindow | null = null;
  private page = pathToFileURL(path.join(__dirname, "renderer", "spiderclaw-dashboard.html")).href;
  private mainPage = pathToFileURL(path.join(__dirname, "renderer", "index.html")).href;

  acceptsMain(event: IpcMainInvokeEvent, parent: BrowserWindow) {
    return isConnectorWindow(event.sender, event.senderFrame, parent.webContents, this.mainPage);
  }

  acceptsReader(event: IpcMainInvokeEvent, parent: BrowserWindow | null) {
    return (parent && this.acceptsMain(event, parent))
      || isConnectorWindow(event.sender, event.senderFrame, this.window?.webContents, this.page);
  }

  async open(parent: BrowserWindow) {
    if (this.window && !this.window.isDestroyed()) {
      if (this.window.isMinimized()) this.window.restore();
      this.window.focus();
      return;
    }
    const window = new BrowserWindow({
      parent, title: "SpiderClaw · Guardian Posse", backgroundColor: "#08100f",
      width: 1040, height: 760, minWidth: 410, minHeight: 540, show: false,
      webPreferences: {
        preload: path.join(__dirname, "spiderclaw-dashboard-preload.js"),
        contextIsolation: true, nodeIntegration: false, sandbox: true,
        webviewTag: false, allowRunningInsecureContent: false,
      },
    });
    this.window = window;
    window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    window.webContents.on("will-navigate", event => event.preventDefault());
    window.webContents.on("will-redirect", event => event.preventDefault());
    window.on("closed", () => { if (this.window === window) this.window = null; });
    try {
      await window.loadFile(path.join(__dirname, "renderer", "spiderclaw-dashboard.html"));
      if (!window.isDestroyed()) window.show();
    } catch (error) {
      if (!window.isDestroyed()) window.destroy();
      if (this.window === window) this.window = null;
      throw error;
    }
  }
}
