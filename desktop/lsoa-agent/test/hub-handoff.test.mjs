import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { parseHubHandoff, HubSetupInbox } = require("../dist/hub-handoff.js");
const link = hub => `jacob-agent://connect-hub?hub=${encodeURIComponent(hub)}`;

test("address handoff accepts local and HTTPS VPN API destinations without changing authority", () => {
  for (const hub of ["http://127.0.0.1:8080/api", "http://[::1]:8080/api", "https://hub.example/api", "https://localhost/api"]) {
    assert.equal(parseHubHandoff(link(hub)), hub);
  }
  assert.equal(parseHubHandoff(link("https://hub.example")), "https://hub.example/api");
});

test("address handoff rejects credentials, commands, duplicate parameters and unsafe destinations", () => {
  for (const value of [
    undefined, "", "jacob-agent://connect-hub", link(""), link("http://10.0.0.2:8080/api"),
    link("https://user:secret@hub.example/api"), link("https://hub.example/api?token=private"),
    link("https://hub.example/api#private"), link("file:///etc/passwd"), link("javascript:alert(1)"),
    link("https://hub.example/api/api"), link("http://localhost:5173/api"),
    link("https://hub.example/app"), `${link("https://hub.example/api")}&approved=true`,
    `${link("https://hub.example/api")}&hub=https%3A%2F%2Fother.example%2Fapi`,
    "https://connect-hub?hub=https://hub.example/api",
    "jacob-agent://connect-hub/run?hub=https://hub.example/api",
    `${link("https://hub.example/api")}#execute`, "x".repeat(2049),
  ]) assert.throws(() => parseHubHandoff(value), String(value));
});

test("setup inbox is transient, one-use, and invalid requests cannot replace a valid draft", () => {
  const inbox = new HubSetupInbox();
  assert.equal(inbox.take(), null);
  assert.equal(inbox.accept(link("https://hub.example/api")), true);
  assert.equal(inbox.accept(link("http://remote.example/api")), false);
  assert.equal(inbox.take(), "https://hub.example/api");
  assert.equal(inbox.take(), null);
});
