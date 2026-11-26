import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const packageRoot = path.resolve(here, "..");
const preload = fs.readFileSync(path.join(packageRoot, "src-main", "preload.ts"), "utf8");
const main = fs.readFileSync(path.join(packageRoot, "src-main", "main.ts"), "utf8");

function section(source, start, end) {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from);
  assert.notEqual(from, -1, `Missing section start: ${start}`);
  assert.notEqual(to, -1, `Missing section end: ${end}`);
  return source.slice(from, to);
}

test("renderer receives a narrow, invoke-only LSOA IPC surface", () => {
  const expectedHandlers = [
    "app:info",
    "agent:status",
    "agent:config",
    "agent:chat",
    "agent:evidence",
    "agent:evidence:verify",
    "agent:evidence:export",
    "agent:hub:config",
    "agent:hub:connect",
    "agent:hub:disconnect",
  ];

  assert.match(preload, /contextBridge\.exposeInMainWorld\("lsoaAgent", lsoaAgent\)/);
  assert.doesNotMatch(preload, /exposeInMainWorld\([^)]*ipcRenderer/);
  for (const handler of expectedHandlers) {
    assert.match(preload, new RegExp(`ipcRenderer\\.invoke\\("${handler.replaceAll(":", "\\:")}"`));
    assert.match(main, new RegExp(`ipc\\.handle\\("${handler.replaceAll(":", "\\:")}"`));
  }
  assert.match(main, /ipcMain\.handle\(channel, skills\.govern\(channel, handler\)\)/);
});

test("public configuration never returns Hub credentials", () => {
  const publicConfig = section(main, "async function publicConfig()", "async function publicStatus()");
  assert.doesNotMatch(publicConfig, /token|secret|password|authorization/i);
  assert.match(publicConfig, /sessionIdHint/);
  assert.match(publicConfig, /hubConnected/);
});

test("Ollama-unavailable state is explicit and preserves local-only behavior", () => {
  const ollamaStatus = section(main, "async function getOllamaStatus", "async function runLocalChat");
  assert.match(ollamaStatus, /Ollama is not reachable on this machine/);
  assert.match(ollamaStatus, /isAllowedOllamaUrl\(endpoint\)/);
  assert.match(ollamaStatus, /only connects to Ollama on localhost or loopback HTTP/);

  const ollamaUrlGuard = section(main, "function isAllowedOllamaUrl", "function isAllowedHubUrl");
  assert.match(ollamaUrlGuard, /127\.0\.0\.1/);
  assert.match(ollamaUrlGuard, /::1/);
  assert.match(ollamaUrlGuard, /localhost/);
  assert.match(ollamaUrlGuard, /parsed\.protocol === "http:"/);

  const status = section(main, "async function publicStatus()", "async function connectHub()");
  assert.match(status, /localOnly: !config\.hubEnabled \|\| !hubFresh\(state\)/);
});

test("opted-in Hub session reconnects on launch and cannot reuse stale status", () => {
  assert.match(main, /await writeState\(\{ \.\.\.state, hubConnected: false, hubLastConfirmedAt: undefined \}\)/);
  assert.match(main, /void refreshHubConnection\(\)/);
  assert.match(main, /setInterval\(\(\) => \{ void refreshHubConnection\(\); \}, 60_000\)/);
  assert.match(main, /Date\.now\(\) - confirmedAt < 90_000/);
  assert.match(main, /if \(!config\.hubEnabled\) return/);
  assert.match(main, /Hub connection settings changed while registration was pending/);
  assert.match(main, /Guardian Hub did not confirm this agent's session/);
});

test("Electron renderer hardening remains enabled", () => {
  const createWindow = section(main, "async function createWindow()", "app.whenReady");
  assert.match(createWindow, /contextIsolation: true/);
  assert.match(createWindow, /nodeIntegration: false/);
  assert.match(createWindow, /sandbox: true/);
  assert.match(createWindow, /webviewTag: false/);
  assert.match(createWindow, /setWindowOpenHandler\(\(\) => \(\{ action: "deny" \}\)\)/);
  assert.match(createWindow, /on\("will-navigate", \(event\) => event\.preventDefault\(\)\)/);
  assert.match(createWindow, /on\("will-redirect", \(event\) => event\.preventDefault\(\)\)/);
});