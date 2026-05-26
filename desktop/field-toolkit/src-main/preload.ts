// Preload script — runs in an isolated context with access to a limited
// set of Node primitives. We expose ONLY what the renderer truly needs.
// Today that's nothing beyond the build version, but having the file in
// place keeps the door open for future IPC (e.g. "export to USB").

import { contextBridge } from "electron";

contextBridge.exposeInMainWorld("kojieFieldToolkit", {
  version: process.env.npm_package_version ?? "0.0.0",
  platform: process.platform,
  // Explicit flag the renderer can read to confirm it's running inside
  // the desktop shell vs. the SaaS web build.
  isDesktop: true,
});
