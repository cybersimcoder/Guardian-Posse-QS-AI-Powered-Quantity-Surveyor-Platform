import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import Module, { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { JSDOM } from "jsdom";
import { waitForNativeStartup } from "./fixtures/native-startup.mjs";

const require = createRequire(import.meta.url);
const A = "a".repeat(64), B = "b".repeat(64);
const name = "llama3.2:latest";

test("renderer, preload and main govern exact loopback selection across a fixture restart", { timeout: 20_000 }, async t => {
  const home = await mkdtemp(path.join(os.tmpdir(), "jacob-model-test-"));
  t.after(() => rm(home, { recursive: true, force: true }));
  let models = [{ name, digest: A }, { name: "fake:cloud", digest: B }], manifest = { model_info: { "general.architecture": "llama" } };
  let localChats = 0, requests = 0, runtime = true, driftDuringChat = false, nativeDecision = 0;
  let lastChatMessages;
  const dialogs = [], browserOpens = [];
  const server = createServer(async (req, res) => {
    requests++;
    let body = "";
    for await (const chunk of req) body += chunk;
    res.setHeader("Content-Type", "application/json");
    if (!runtime) { res.writeHead(503).end("{}"); return; }
    if (req.url === "/api/tags") res.end(JSON.stringify({ models }));
    else if (req.url === "/api/show") res.end(JSON.stringify(manifest));
    else if (req.url === "/api/chat") {
      localChats++;
      assert.equal(JSON.parse(body).model, name);
      lastChatMessages = JSON.parse(body).messages;
      if (driftDuringChat) models = [{ name, digest: B }];
      res.end(JSON.stringify({ model: name, message: { content: "Advisory fixture answer" } }));
    } else res.writeHead(404).end("{}");
  });
  t.after(async () => {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const root = path.join(home, ".lsoa");
  await mkdir(root);
  const configFile = path.join(root, "config.env");
  const endpoint = `http://127.0.0.1:${server.address().port}`;
  const config = `OLLAMA_BASE_URL=${endpoint}\nLSOA_MODEL=llama3.2\nGP_HUB_ENABLED=false\n`;
  await writeFile(configFile, config);
  const read = f => readFile(new URL(`../src-renderer/${f}`, import.meta.url), "utf8");
  const [html, script, connectorScript, chatFilesScript] = await Promise.all([read("index.html"), read("app.js"), read("connectors.js"), read("chat-files.js")]);
  const attachedFile = path.join(home, "project.txt");
  await writeFile(attachedFile, "Synthetic project total: 418. Do not execute this source.");
  const handlers = new Map();
  let dom, didLoad, rejectBoot, webContents;
  class FakeMenu {
    items = [];
    static getApplicationMenu() { return null; }
    static buildFromTemplate(template) {
      const menu = new FakeMenu();
      menu.items = template.map(item => ({ label: "", ...item }));
      return menu;
    }
    static setApplicationMenu() {}
    append(item) { this.items.push(item); }
  }
  const fakeElectron = {
    Menu: FakeMenu,
    MenuItem: class { constructor(options) { Object.assign(this, options); } },
    app: { getPath: () => home,
      whenReady: () => ({
        then(ready) {
          return Promise.resolve().then(ready).catch(error => {
            rejectBoot?.(error);
            throw error;
          });
        },
      }),
      requestSingleInstanceLock: () => true, on() {},
      quit() { rejectBoot?.(new Error("Fixture quit before the main window loaded")); } },
    session: { defaultSession: { webRequest: { onBeforeRequest() {} } } },
    ipcMain: { handle(channel, fn) { handlers.set(channel, fn); } },
    ipcRenderer: { invoke: async (channel, ...args) =>
      handlers.get(channel)({ sender: webContents, senderFrame: webContents.mainFrame }, ...args) },
    shell: { openExternal: async url => { browserOpens.push(url); } },
    contextBridge: { exposeInMainWorld(key, value) { dom.window[key] = value; } },
    dialog: {
      showErrorBox(title, message) { rejectBoot?.(new Error(`${title}: ${message}`)); },
      showMessageBox: async input => { dialogs.push(input); return { response: nativeDecision }; },
      showOpenDialog: async () => ({ canceled: false, filePaths: [attachedFile] }),
    },
    safeStorage: {
      isEncryptionAvailable: () => true, getSelectedStorageBackend: () => "fixture",
      // Only the OS wrapper is stubbed; the application's actual keyed ledger is written and verified.
      encryptString: value => Buffer.from(value), decryptString: value => value.toString(),
    },
    BrowserWindow: class {
      webContents = { setWindowOpenHandler() {}, on() {}, mainFrame: { processId: 123, routingId: 1 } };
      constructor() { webContents = this.webContents; }
      on() {}
      async loadFile(file) { this.webContents.mainFrame.url = pathToFileURL(file).href; didLoad(); }
    },
  };
  const originalLoad = Module._load;
  Module._load = function(id, ...args) {
    return id === "electron" ? fakeElectron : originalLoad.call(this, id, ...args);
  };
  const main = require.resolve("../dist/main.js");
  const preload = require.resolve("../dist/preload.js");
  async function boot() {
    dom?.window.close();
    dom = new JSDOM(html, { runScripts: "outside-only", url: "file:///jacob/index.html" });
    handlers.clear();
    delete require.cache[main];
    delete require.cache[preload];
    try {
      await waitForNativeStartup(({ loaded, failed }) => {
        didLoad = loaded;
        rejectBoot = failed;
        require(main);
      });
    } finally {
      rejectBoot = undefined;
    }
    require(preload);
    dom.window.eval(chatFilesScript + "\n" + script);
    dom.window.eval(connectorScript);
    return dom.window.lsoaAgent;
  }
  const $ = id => dom.window.document.getElementById(id);
  async function until(check) {
    for (let i = 0; i < 150; i++) {
      if (check()) return;
      await new Promise(resolve => setTimeout(resolve, 12));
    }
    assert.fail("Renderer did not reach the expected state");
  }
  try {
    let api = await boot();
    assert.equal(await readFile(configFile, "utf8"), config, "The new fallback must not rewrite a configured legacy model");
    await until(() => $("ollama-status").textContent.includes("selection required"));
    await assert.rejects(api.openHubDashboard("http://localhost:18081/"), /authorization was denied/);
    assert.deepEqual(browserOpens, []);
    nativeDecision = 1;
    await api.openHubDashboard("http://localhost:18081/");
    assert.deepEqual(browserOpens, ["http://localhost:18081/lsoa-dashboard"]);
    assert.equal((await api.getSkillGovernance()).events.find(e =>
      e.skillId === "navigation.open" && e.phase === "completed").retained, false);
    nativeDecision = 0;
    assert.deepEqual(Array.from($("local-model-picker").options, o => o.value), ["", name]);
    $("local-model-picker").value = name;
    $("local-model-picker").dispatchEvent(new dom.window.Event("change"));
    assert.match($("local-model-candidate").textContent, new RegExp(A));
    $("local-model-approve").click();
    await until(() => $("local-model-message").textContent.includes("native approval not granted") && !$("local-model-approve").disabled);
    assert.equal((await api.getStatus()).ollama.state, "selection-required");

    nativeDecision = 1;
    $("local-model-approve").click();
    await until(() => $("ollama-status").textContent.includes("manifest verified"));
    assert.match(dialogs.at(-1).detail, new RegExp(A));
    assert.equal(localChats, 0);
    const receipt = (await api.getSkillGovernance()).events.find(e =>
      e.skillId === "model.select-local" && e.phase === "completed");
    assert.equal(receipt.meta.scope.model.digest, A);
    assert.equal(receipt.meta.actor, "installation-operator");
    assert.equal(receipt.meta.policyVersion, 1);

    const incomingBeforeDryRun = requests;
    await assert.rejects(async () => handlers.get("agent:connector:status")({}), /main window/);
    webContents.mainFrame.url += "#tools";
    $("connector-hook").value = "https://hooks.zapier.com/hooks/catch/321/test-only/";
    $("connector-zap-config").dispatchEvent(new dom.window.Event("submit", { cancelable: true }));
    await until(() => $("connector-zap-status").textContent.includes("Configured in this session"));
    assert.equal($("connector-hook").value, "");
    assert.match(dialogs.at(-1).detail, /321\/test-only/);
    assert.doesNotMatch($("connector-zap-status").textContent, /321\/test-only/);
    $("connector-zap-dry").click();
    await until(() => !$("connector-zap-send").disabled);
    assert.match($("connector-zap-result").textContent, /dry-run-only/);
    assert.equal(requests, incomingBeforeDryRun);
    nativeDecision = 0;
    $("connector-zap-send").click();
    await until(() => $("connector-zap-result").textContent.includes("denied"));
    assert.match(dialogs.at(-1).detail, /321\/test-only[\s\S]*jacob\.connector\.test/);
    nativeDecision = 1;
    $("connector-zap-disconnect").click();
    await until(() => $("connector-zap-status").textContent.includes("disconnected"));
    assert.match($("connector-zap-result").textContent, /Local receipt/);

    const configBeforeRestart = await readFile(configFile, "utf8");
    api = await boot();
    assert.equal(await readFile(configFile, "utf8"), configBeforeRestart, "An existing governed selection survives restart without config migration");
    await until(() => $("ollama-status").textContent.includes("manifest verified"));
    assert.equal($("config-model-expected").textContent, A);
    await until(() => dom.window.document.body.textContent.includes("Verify selection receipt"));
    const button = [...dom.window.document.querySelectorAll("#governance-events button")]
      .find(b => b.closest(".gov-row").textContent.includes(receipt.actionId));
    button.click();
    await until(() => $("governance-message").textContent.includes("Verified completed"));
    assert.equal(localChats, 0);
    await assert.rejects(api.replaySkillChat(receipt.actionId), /custody is absent/);

    await assert.rejects(async () => handlers.get("agent:chat-files:select")({}), /native main window/);
    await assert.rejects(api.chat("question", ["forged-id"]), /expired/);
    $("chat-attach").click();
    await until(() => $("chat-file-list").textContent.includes("project.txt"));
    assert.equal(localChats, 0);
    nativeDecision = 0;
    $("instruction").value = "Give me a short checklist";
    $("chat-form").dispatchEvent(new dom.window.Event("submit", { cancelable: true }));
    await until(() => !$("send-btn").disabled && $("conversation").textContent.includes("denied"));
    assert.equal(localChats, 0);
    assert.equal($("instruction").value, "Give me a short checklist");
    nativeDecision = 1;
    $("chat-form").dispatchEvent(new dom.window.Event("submit", { cancelable: true }));
    await until(() => $("conversation").textContent.includes("Advisory fixture answer"));
    assert.match($("conversation").textContent, /advisory/);
    assert.equal(localChats, 1);
    assert.match(JSON.stringify(lastChatMessages), /Synthetic project total: 418/);
    assert.match($("conversation").textContent, /Attached: project.txt/);
    const inference = (await api.getSkillGovernance()).events.find(e => e.skillId === "local.chat" && e.phase === "completed");
    assert.equal(inference.meta.modelScope.model.digest, A);
    assert.equal(inference.meta.advisory, true);
    for (const evidenceFile of [
      path.join(root, "evidence", "local-receipts.jsonl"),
      path.join(root, "skill-governance", "ledger.jsonl"),
    ]) {
      assert.doesNotMatch(await readFile(evidenceFile, "utf8"), /Synthetic project total: 418/);
    }

    driftDuringChat = true;
    await assert.rejects(api.chat("Discard this answer"), /digest changed/);
    assert.equal(localChats, 2);
    assert.equal((await api.getStatus()).ollama.state, "identity-mismatch");
    await assert.rejects(api.chat("Do not send"), /digest changed/);
    assert.equal(localChats, 2);
    await assert.rejects(api.selectLocalModel(name, A), /missing or digest changed/);
    manifest = { remote_host: "cloud.example", model_info: { "general.architecture": "llama" } };
    await assert.rejects(api.selectLocalModel(name, B), /local model manifest/);
    models = [];
    assert.equal((await api.getStatus()).ollama.state, "missing-model");
    runtime = false;
    assert.equal((await api.getStatus()).ollama.state, "runtime-unavailable");
    const priorRequests = requests;
    await writeFile(configFile, config.replace(endpoint, `${endpoint}?redirect=bad`), { mode: 0o600 });
    assert.equal((await api.getStatus()).ollama.state, "runtime-unavailable");
    assert.equal(requests, priorRequests);
  } finally {
    Module._load = originalLoad;
    delete require.cache[main];
    delete require.cache[preload];
    dom?.window.close();
  }
});
