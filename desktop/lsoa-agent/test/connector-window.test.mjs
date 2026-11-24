import test from "node:test";
import assert from "node:assert/strict";
import { isConnectorWindow } from "../dist/connector-window.js";

const page = "file:///Applications/Jacob%20Test/renderer/index.html";
const mainFrame = { url: page, processId: 123, routingId: 1 };
const sender = { mainFrame };

test("packaged main document stays authorized across dashboard, governance and tools hash navigation", () => {
  for (const hash of ["", "#dashboard", "#governance", "#tools", "#training"]) {
    // Electron may expose a distinct JS wrapper for the same native frame.
    const frame = { ...mainFrame, url: page + hash };
    assert.equal(isConnectorWindow(sender, frame, sender, page), true, hash);
  }
});

test("hash tolerance does not admit another window, child frame, process, URL or query", () => {
  const valid = { ...mainFrame, url: page + "#tools" };
  assert.equal(isConnectorWindow({ mainFrame }, valid, sender, page), false);
  assert.equal(isConnectorWindow(sender, valid, undefined, page), false);
  assert.equal(isConnectorWindow(sender, null, sender, page), false);
  for (const frame of [
    { ...valid, processId: 124 },
    { ...valid, routingId: 2 },
    { ...valid, routingId: undefined },
    { ...valid, processId: -1 },
    ...[
      page + "?unexpected=1#tools",
      page.replace("index.html", "other.html") + "#tools",
      page.replace("file:", "https:"),
      "https://example.invalid/#tools", "about:blank#tools", "not a URL",
    ].map(url => ({ ...valid, url })),
  ]) assert.equal(isConnectorWindow(sender, frame, sender, page), false, JSON.stringify(frame));
});
