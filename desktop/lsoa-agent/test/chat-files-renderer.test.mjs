import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { JSDOM } from "jsdom";
const html = fs.readFileSync(new URL("../src-renderer/index.html", import.meta.url), "utf8");
const source = fs.readFileSync(new URL("../src-renderer/chat-files.js", import.meta.url), "utf8");
const app = fs.readFileSync(new URL("../src-renderer/app.js", import.meta.url), "utf8");

test("native attachment selection, cancellation, removal, busy state and errors", async () => {
  const dom = new JSDOM(html, { runScripts: "outside-only" });
  const w = dom.window, get = id => w.document.getElementById(id);
  const selected = [{ id: "opaque-id", name: '<img src=x onerror="alert(1)">.txt', bytes: 24, sha256: "a".repeat(64) }];
  let next = selected, removed;
  w.lsoaAgent = { selectChatFile: async () => next, removeChatFile: async id => { removed = id; return []; } };
  vm.runInContext(source + "\nglobalThis.filesApi = chatFiles;", dom.getInternalVMContext());
  const settle = () => new Promise(resolve => setTimeout(resolve, 0));
  get("chat-attach").click(); await settle();
  assert.equal(get("chat-file-list").querySelector("img"), null);
  assert.match(get("chat-file-list").textContent, /img src/);
  assert.deepEqual(Array.from(w.filesApi.ids()), ["opaque-id"]);
  w.filesApi.setBusy(true);
  assert.equal(get("chat-attach").disabled, true);
  assert.equal(get("chat-file-list").querySelector("button").disabled, true);
  w.filesApi.setBusy(false);
  next = selected; // Native picker cancellation returns the unchanged selection.
  get("chat-attach").click(); await settle();
  assert.equal(w.filesApi.ids().length, 1);
  get("chat-file-list").querySelector("button").click(); await settle();
  assert.equal(removed, "opaque-id");
  assert.equal(get("chat-file-list").children.length, 0);
  w.lsoaAgent.selectChatFile = async () => { throw new Error("Export to UTF-8 first."); };
  get("chat-attach").click(); await settle();
  assert.match(get("chat-file-status").textContent, /UTF-8/);
  assert.equal(get("chat-attach").disabled, false);
  dom.window.close();
});
test("chat sends selected opaque IDs, shows source names and preserves a failed question", async () => {
  const input = { value: "Read my project" }, messages = [];
  const elements = { instruction: input, "composer-note": {} };
  let sent;
  const context = vm.createContext({
    busy: false, $: id => elements[id],
    chatFiles: { isPending: () => false, ids: () => ["chosen"], names: () => ["project.txt"] },
    addMessage: (...args) => messages.push(args), setLoading() {}, refresh: async () => {},
    lsoaAgent: { chat: async (...args) => { sent = args; return { response: "Total 418" }; } },
  });
  input.focus = () => {};
  const start = app.indexOf("async function send(event)");
  const end = app.indexOf("\nasync function ", start + 10);
  const errorHelper = app.slice(app.indexOf("const rawError ="), app.indexOf("const escapeHtml ="));
  vm.runInContext(errorHelper + "\n" + app.slice(start, end), context);
  await vm.runInContext("send({preventDefault(){}})", context);
  assert.equal(sent[0], "Read my project");
  assert.deepEqual(Array.from(sent[1]), ["chosen"]);
  assert.match(messages[0][2], /project.txt/);
  assert.equal(input.value, "");
  input.value = "Try again";
  context.lsoaAgent.chat = async () => { throw new Error("Not authorized"); };
  await vm.runInContext("send({preventDefault(){}})", context);
  assert.equal(input.value, "Try again");
});
test("main process picker is window-bound and composed input uses existing governed chat", () => {
  const main = fs.readFileSync(new URL("../src-main/main.ts", import.meta.url), "utf8");
  assert.match(main, /requireChatWindow\(event\)/);
  assert.match(main, /localChat\(chatAttachments\.compose\(instruction, attachmentIds\)\)/);
  assert.match(main, /chatAttachments\.clear\(\)/);
  assert.match(html, /chat-files.js[\s\S]*app.js/);
  assert.doesNotMatch(source, /fetch\(|localStorage|filePath/);
});
