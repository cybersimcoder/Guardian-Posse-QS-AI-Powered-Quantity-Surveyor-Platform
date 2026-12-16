"use strict";
const { pathToFileURL } = require("node:url");
function sameOrigin(candidate, base) {
  try {
    const a = new URL(candidate), b = new URL(base);
    return !a.username && !a.password && ["http:", "https:"].includes(a.protocol) && a.origin === b.origin;
  } catch { return false; }
}
function trustedFileEvent(event, window, file) {
  if (!window || window.isDestroyed() || event.sender !== window.webContents ||
      event.senderFrame !== window.webContents.mainFrame) return false;
  try {
    const u = new URL(event.senderFrame.url);
    u.search = ""; u.hash = "";
    return u.href === pathToFileURL(file).href;
  } catch { return false; }
}
module.exports = { sameOrigin, trustedFileEvent };
