import { readFileSync } from "node:fs";
import vm from "node:vm";
import test from "node:test";
import assert from "node:assert/strict";

const source = readFileSync(new URL("./private-browser-transport-probe.js", import.meta.url), "utf8");
const manifest = "a9a8f784c155802ba96cf687f01f808d3dbf8efe793b6b24b858304dce94d4e4";
const preview = "https://8080-cs-private-example.cloudshell.dev";

async function run({ origin = preview, hash = manifest, rejectOmitted = false } = {}) {
  const requests = [];
  const tables = [];
  const messages = [];
  const promise = vm.runInNewContext(source, {
    window: { location: { origin } }, URL, AbortController, setTimeout, clearTimeout,
    console: { table: rows => tables.push(rows), info: message => messages.push(message) },
    fetch: async (url, options) => {
      requests.push({ url, options });
      if (rejectOmitted && options.credentials === "omit") throw new TypeError("private cookie details");
      return {
        status: url.endsWith("/__gp_health") ? 200 : options.method === "POST" ? 400 : 401,
        json: async () => ({ status: "private-web-ready", manifestSha256: hash }),
      };
    },
  });
  await promise;
  return { requests, tables, messages };
}

test("probes only the verified same-origin VM with empty login bodies", async () => {
  const { requests, tables } = await run();
  assert.equal(requests.length, 6);
  for (const { url, options } of requests) {
    assert.equal(new URL(url).origin, preview);
    assert.equal(options.redirect, "error");
    assert.equal(options.cache, "no-store");
    assert.ok(!("Authorization" in (options.headers ?? {})));
    if (options.method === "POST") assert.equal(options.body, "{}");
  }
  assert.deepEqual(Array.from(tables[0], row => row.result), [200, 200, 401, 400, 401, 400]);
});

test("refuses a different or unverified installed release before API requests", async () => {
  const { requests, messages } = await run({ hash: "wrong-release" });
  assert.equal(requests.length, 1);
  assert.match(messages[0], /STOP/);
});

test("accepts nested Cloud Shell preview routing without changing the request origin", async () => {
  const origin = "https://8080-cs-private-example.cs-us-central1-example.cloudshell.dev";
  const { requests } = await run({ origin });
  assert.equal(requests.length, 6);
  for (const request of requests) assert.equal(new URL(request.url).origin, origin);
});

test("shows omitted-cookie failures without logging error content", async () => {
  const result = await run({ rejectOmitted: true });
  assert.equal(result.requests.length, 6);
  assert.equal(result.tables[0][1].result, "NETWORK_OR_REDIRECT_ERROR");
  assert.equal(result.tables[0][5].result, 400);
  assert.ok(!JSON.stringify(result.tables).includes("private cookie details"));
});

test("refuses other websites, deceptive suffixes and other preview ports", async () => {
  for (const origin of [
    "https://example.com", `${preview}.attacker.example`,
    preview.replace("8080-", "3000-"), preview.replace("https:", "http:"),
  ]) {
    await assert.rejects(run({ origin }), /Run only/);
  }
});
