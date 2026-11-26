import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

// Opt-in real Chromium fixture; never connects to a real Hub or loads Electron.
test("Chromium drives the actual Jacob renderer through receive, expiry, disconnect and a late reply", {
  skip: process.env.JACOB_CHROMIUM_TEST !== "1",
}, async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "jacob-network-browser-"));
  try {
    const source = await fs.readFile(new URL("../src-renderer/index.html", import.meta.url), "utf8");
    const jacob = await fs.readFile(new URL("../src-renderer/jacob.js", import.meta.url), "utf8");
    const styles = await fs.readFile(new URL("../src-renderer/style.css", import.meta.url), "utf8");
    const setup = `
      let clock = 1800000000000, release;
      Date.now = () => clock;
      const ticks = [];
      window.setInterval = (fn, ms) => ticks.push({ fn, ms });
      let pending = false;
      const networkFixture = () => ({ workspaceScope: 'a'.repeat(64), expiresAt: new Date(clock + 120000).toISOString(),
        summary: { source: 'local-hub-retained-network-observation', hubId: 'synthetic-hub',
          deviceScope: 'Hub host only; no Pi identity or whole-network verification',
          recordId: 'fixture-record', sourceDigest: 'b'.repeat(64), observedAt: new Date(clock).toISOString(),
          verification: 'retained-bytes-verified; source-unsigned',
          findings: { defaultRoute: 'observed', defaultInterface: 'en0', wiredInterfacesObserved: null },
          gaps: ['Source signature not provided.', 'Physical hardware acceptance not established.'] } });
      window.jacobFindings = {
        identity: async () => ({ publicKey: 'synthetic-public-key', fingerprint: 'c'.repeat(64), scope: 'process-local fixture' }),
        receive: async input => {
          if (!input.approved || !input.networkScope) throw Error('approval missing');
          if (pending) return new Promise(resolve => { release = resolve; });
          return { network: networkFixture() };
        },
        networkStatus: async () => { throw Error('synthetic connection lost'); },
        disconnect: async () => ({ status: 'disconnected' })
      };
    `;
    const interactions = `
      (async () => {
        const el = id => document.getElementById(id);
        const settle = () => new Promise(resolve => setTimeout(resolve, 20));
        const check = (v, msg) => { if (!v) throw Error(msg); };
        check(el('jacob-network-state').textContent.includes('Disconnected'), 'initial disconnect');
        el('jacob-identity').click(); await settle();
        check(el('jacob-key').textContent.includes('synthetic-public-key'), 'recipient key');
        el('jacob-network-mode').checked = true;
        el('jacob-api').value = 'http://127.0.0.1:8080/api';
        el('jacob-network-scope').value = 'a'.repeat(64);
        const receive = async () => { el('jacob-approved').checked = true; el('jacob-handoff').value = 'fixture-code'; el('jacob-receive').click(); await settle(); };
        await receive();
        check(!el('jacob-network-report').hidden, 'report visible');
        check(el('jacob-network-report').textContent.includes('source-unsigned'), 'unsigned warning');
        check(el('jacob-network-report').textContent.includes('Wired interfaces observed: unknown'), 'missing data');
        check(!el('jacob-approved').checked, 'consent consumed');
        clock += 120001; ticks.filter(t => t.ms === 1000).forEach(t => t.fn());
        check(el('jacob-network-report').textContent.includes('STALE'), 'expiry warning');
        await receive();
        el('jacob-network-refresh').click(); await settle();
        check(el('jacob-network-report').hidden, 'lost connection cleared report');
        pending = true; await receive();
        el('jacob-disconnect').click(); await settle();
        release({ network: networkFixture() }); await settle();
        check(el('jacob-network-report').hidden, 'late receive cannot restore');
        check(el('jacob-network-state').textContent.includes('Disconnected'), 'final disconnect');
        document.body.dataset.fixtureStatus = 'PASS';
      })().catch(error => { document.body.dataset.fixtureStatus = 'FAIL'; document.body.dataset.fixtureError = error.message; });
    `;
    const body = source.replace(/<meta\s+http-equiv="Content-Security-Policy"[\s\S]*?\/>/, "")
      .replace(/<script[\s\S]*?<\/script>/g, "").replace(/<link[^>]*stylesheet[^>]*>/g, "")
      .replace("</head>", `<style>${styles}</style></head>`)
      .replace("</body>", `<script>${setup}</script><script>${jacob}</script><script>${interactions}</script></body>`);
    const file = path.join(root, "fixture.html");
    await fs.writeFile(file, body);
    const result = spawnSync(process.env.CHROMIUM_BIN ?? "chromium", ["--headless", "--no-sandbox",
      "--disable-gpu", "--disable-background-networking", `--user-data-dir=${root}/profile`,
      "--virtual-time-budget=3000", "--dump-dom", `file://${file}`],
    { timeout: 30000, encoding: "utf8", maxBuffer: 2 * 1024 * 1024 });
    assert.equal(result.status, 0, result.error?.message ?? result.stderr.slice(-2000));
    assert.match(result.stdout, /data-fixture-status="PASS"/, result.stdout.match(/data-fixture-error="[^"]*"/)?.[0] ?? "Fixture did not finish");
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});
