/**
 * Preload — runs in an isolated context before the renderer loads.
 *
 * We expose a tiny `window.fieldToolkit` surface so the bundled web app
 * can detect it's running inside the desktop shell and adapt UI hints
 * (e.g., hide "Download for Windows" CTAs). No privileged APIs leak.
 */
import { contextBridge } from "electron";

contextBridge.exposeInMainWorld("fieldToolkit", {
  isDesktop: true,
  platform: process.platform,
  version: process.env.npm_package_version ?? "0.1.0",
});
