import test from "node:test";
import assert from "node:assert/strict";
import { collectOperations, parseArguments } from "./collect-hub-pi1-operations.mjs";

const now = Date.parse("2026-10-13T21:00:00Z");
const health = () => ({
  status: "ok", timestamp: new Date(now).toISOString(),
  runtime: { platform: "darwin", arch: "arm64", scope: "api-host" },
  services: Object.fromEntries(["postgres", "ollama", "nucleus_encoder", "nucleus_decoder"]
    .map(name => [name, { status: "ok" }])),
});
const send = async () => new Response(JSON.stringify(health()), { headers: { "content-type": "application/json" } });
const resources = () => ({ uptimeSeconds: 123, totalMemoryMiB: 24000, freeMemoryMiB: 12000, loadAverage: [1, 1, 1] });
const df = "Filesystem 1024-blocks Used Available Capacity Mounted on\n/dev/disk 1000000 100000 900000 10% /\n";
const base = { now, resources, send, home: "/fixture", uid: 501 };
const hubRun = (tool, args) => {
  if (tool === "df") return df;
  if (tool === "/bin/launchctl") return args[0] === "print-disabled"
    ? 'disabled services = {\n"com.guardianposse.hub" => enabled\n}'
    : "state = running\npid = 456\nlast exit code = 0\nSECRET_MUST_NOT_APPEAR";
  if (tool === "/usr/bin/plutil") return "true";
  if (tool === "/sbin/route") return "interface: en0";
  if (tool === "/usr/sbin/ipconfig") return "192.168.68.59";
  if (tool === "/usr/sbin/networksetup") return "Hardware Port: Ethernet\nDevice: en0\nEthernet Address: private-address\n";
  if (tool === "/sbin/ifconfig") return "en0: flags\n\tinet 192.168.68.59 netmask 0xffffff00\n\tstatus: active\n";
  throw new Error(`Unexpected command ${tool} ${args}`);
};

test("wrong-host Hub and Pi collection never executes native tools or HTTP", async () => {
  const forbidden = () => { throw new Error("Native call should not happen"); };
  for (const role of ["hub", "pi1"]) {
    const r = await collectOperations({ ...base, role, platform: "linux", arch: "x64", run: forbidden, read: forbidden, send: forbidden });
    assert.equal(r.status, "UNSUPPORTED_HOST");
  }
});

test("Hub snapshot selects known fields, is unsigned, and never grants readiness", async () => {
  const r = await collectOperations({ ...base, role: "hub", platform: "darwin", arch: "arm64", run: hubRun });
  assert.equal(r.supervisor.pid, 456);
  assert.equal(r.startup.runAtLoad, true);
  assert.equal(r.startup.requiredPolicy, "after-unlock-and-sign-in");
  assert.equal(r.startup.loginDisabled, false);
  assert.equal(r.wiredInterfaces.interfaces[0].link, "active");
  assert.equal(r.network.ipv4, "192.168.68.59");
  assert.equal(r.hub.services.postgres, "ok");
  assert.equal(r.hardwareAcceptance, "NOT_VERIFIED");
  assert.equal(r.signature, "NOT_PROVIDED");
  assert.equal(r.authority, "NONE");
  assert.ok(!JSON.stringify(r).includes("SECRET_MUST_NOT_APPEAR"));
});

test("unauthorized, HTML, oversized, stale, and non-Mac health remains unknown", async () => {
  const variants = [
    new Response("denied", { status: 401 }),
    new Response("<html>login</html>", { headers: { "content-type": "text/html" } }),
    new Response(JSON.stringify({ x: "x".repeat(65537) }), { headers: { "content-type": "application/json" } }),
    new Response(JSON.stringify({ ...health(), timestamp: "2020-01-01T00:00:00Z" }), { headers: { "content-type": "application/json" } }),
    new Response(JSON.stringify({ ...health(), runtime: { platform: "linux", arch: "arm64", scope: "api-host" } }), { headers: { "content-type": "application/json" } }),
  ];
  for (const response of variants) {
    const r = await collectOperations({ ...base, role: "hub", platform: "darwin", arch: "arm64",
      run: hubRun, send: async () => response });
    assert.equal(r.hub.observation, "UNKNOWN");
  }
});

test("Hub transport uses only fixed loopback GET, no redirects or credentials", async () => {
  await collectOperations({ ...base, role: "hub", hubPort: 8090, platform: "darwin", arch: "arm64",
    run: hubRun, send: async (url, init) => {
      assert.equal(url, "http://127.0.0.1:8090/api/hub/health");
      assert.equal(init.method, "GET");
      assert.equal(init.redirect, "error");
      assert.equal(init.headers, undefined);
      return send();
    } });
});

test("Pi snapshot is local-only and explicitly does not authenticate Hub acceptance", async () => {
  const calls = [];
  const run = (tool, args) => {
    calls.push([tool, args]);
    if (tool === "df") return df;
    if (tool === "systemctl") return "LoadState=loaded\nActiveState=active\nSubState=running\nUnitFileState=enabled\nRestart=always\nNRestarts=2\nMainPID=300\nExecMainStatus=0";
    if (tool === "ip") return JSON.stringify(args[1] === "address"
      ? [{ addr_info: [{ family: "inet", scope: "global", local: "192.168.68.61" }] }]
      : [{ dst: "default", dev: "eth0", metric: 100 }]);
    if (tool === "/usr/local/sbin/pi-fleet-agent") return JSON.stringify({
      localEnrollmentConfigured: true, role: "sovereign", publicKeyFingerprintSha256: "a".repeat(64),
      freshSignedHeartbeatAccepted: true, lastAcceptedHeartbeat: { verifiedAt: new Date(now - 30000).toISOString() },
      privateKey: "NEVER_EXPORT_THIS",
    });
    throw new Error("Unexpected command");
  };
  const r = await collectOperations({ ...base, role: "pi1", platform: "linux", arch: "arm64", run,
    read: () => "Raspberry Pi 5 Model B\0", send: () => assert.fail("Pi must not probe a peer") });
  assert.equal(r.supervisor.bootEnabled, "enabled");
  assert.equal(r.supervisor.restartCount, 2);
  assert.equal(r.network.ipv4, "192.168.68.61");
  assert.equal(r.identity.cachedHeartbeat.ageSeconds, 30);
  assert.equal(r.identity.hubAuthoritativeAcceptance, "NOT_VERIFIED");
  assert.equal(r.identity.pi1Assignment, "NOT_VERIFIED");
  assert.ok(!JSON.stringify(r).includes("NEVER_EXPORT_THIS"));
  assert.ok(calls.every(([tool, args]) => tool !== "systemctl" || args[0] === "show"));
});

test("missing services, identity permissions and malformed routes remain unknown", async () => {
  const r = await collectOperations({ ...base, role: "pi1", platform: "linux", arch: "arm64",
    read: () => "Raspberry Pi 5", run: () => { throw new Error("Access denied"); } });
  for (const key of ["supervisor", "network", "identity", "disk"]) assert.equal(r[key].observation, "UNKNOWN");
});

test("an ancient acknowledgement cannot become fresh through a reported flag", async () => {
  const r = await collectOperations({ ...base, role: "pi1", platform: "linux", arch: "arm64",
    read: () => "Raspberry Pi 5", run: (tool) => {
      if (tool !== "/usr/local/sbin/pi-fleet-agent") throw new Error();
      return JSON.stringify({ localEnrollmentConfigured: true, freshSignedHeartbeatAccepted: true,
        lastAcceptedHeartbeat: { verifiedAt: "2020-01-01T00:00:00Z" } });
    } });
  assert.equal(r.identity.cachedHeartbeat.locallyReportedFresh, false);
});

test("CLI rejects writes-in-watch-mode, duplicate args, remote ports and unrelated operations", () => {
  assert.deepEqual(parseArguments(["--role", "hub"]), { role: "hub", hubPort: 8080, output: undefined, watch: null });
  for (const args of [
    ["--role", "hub", "--restart", "yes"], ["--role", "hub", "--hub-port", "0"],
    ["--role", "hub", "--hub-port", "http://remote"], ["--role", "hub", "--role", "pi1"],
    ["--role", "hub", "--watch-seconds", "1"], ["--role", "pi1", "--hub-port", "8080"],
    ["--role", "hub", "--output", "existing.json", "--watch-seconds", "30"],
  ]) assert.throws(() => parseArguments(args));
});

test("unknown login policy is not silently declared enabled", async () => {
  const r = await collectOperations({ ...base, role: "hub", platform: "darwin", arch: "arm64",
    run: (tool, args) => tool === "/bin/launchctl" && args[0] === "print-disabled"
      ? 'disabled services = {\n"com.guardianposse.hub" => mysterious\n}' : hubRun(tool, args) });
  assert.equal(r.startup.loginDisabled, "UNKNOWN");
});
