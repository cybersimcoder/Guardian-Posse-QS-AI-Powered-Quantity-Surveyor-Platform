import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { ApiController } from "./controller.mjs";
import { listenControl } from "./protocol.mjs";
import { nativeHost, safePath, controlLocation, processRows, nativeAdapter,
  sourceDigest, hash, fail } from "./native.mjs";
import { processTable, cwd, command, isStartCommand } from "../lifecycle/processes.mjs";

export function assertHubAncestor(root) {
  const rows = processTable();
  let selected = rows.get(process.ppid);
  for (let i = 0; selected && i < 12; i++) {
    if (selected.uid !== process.getuid()) break;
    if (path.basename(selected.executable) === "bash" && cwd(selected.pid) === root &&
        isStartCommand(command(selected.pid), selected.executable, root)) return;
    selected = rows.get(selected.ppid);
  }
  fail("ACTIVE_HUB_ANCESTRY_REQUIRED");
}

export async function serve(options) {
  nativeHost();
  const root = safePath(options.root, "directory");
  assertHubAncestor(root);
  safePath(path.join(root, "scripts/offline/start.sh"));
  if (!/^\d{1,5}$/.test(options.port ?? "") || +options.port < 1 || +options.port > 65535)
    fail("EXPLICIT_API_PORT_REQUIRED");
  if (String(process.env.PORT ?? "8080") !== options.port) fail("API_PORT_ENVIRONMENT_MISMATCH");
  const pnpm = options.pnpm ? safePath(fs.realpathSync(options.pnpm)) : null;
  const initial = options.entry
    ? { kind: "compiled", entry: safePath(options.entry), sha256: hash(fs.readFileSync(options.entry)) }
    : { kind: "source", digest: sourceDigest(root) };
  if (initial.kind === "source" && !pnpm) fail("SELECTED_PNPM_REQUIRED");
  const location = controlLocation(root, true);
  // Occupied/stale state requires review. Never adopt, delete, or signal it.
  fs.mkdirSync(location.lease, { mode: 0o700 });
  const epoch = randomUUID();
  const identity = processRows().find(row => row.pid === process.pid);
  if (!identity || identity.uid !== process.getuid()) fail("MANAGER_IDENTITY_UNAVAILABLE");
  const record = event => {
    const fd = fs.openSync(path.join(location.lease, "operations.jsonl"),
      fs.constants.O_CREAT | fs.constants.O_APPEND | fs.constants.O_WRONLY | fs.constants.O_NOFOLLOW, 0o600);
    try {
      fs.writeSync(fd, JSON.stringify({ schema: "gp.api-component.operation.v1",
        epoch, time: new Date().toISOString(), ...event,
        evidence: "LOCAL_UNSIGNED_OPERATION_RECORD_NOT_GOVERNANCE_ACCEPTANCE" }) + "\n");
      fs.fsyncSync(fd);
    } finally { fs.closeSync(fd); }
  };
  const adapter = nativeAdapter({ root, port: +options.port, pnpm, record });
  const verify = adapter.verify;
  adapter.verify = descriptor => { assertHubAncestor(root); verify(descriptor); };
  const controller = new ApiController(adapter, initial, epoch);
  fs.writeFileSync(location.record, JSON.stringify({
    schema: "gp.api-component.manager.v1", root, epoch, identity, port: +options.port,
  }) + "\n", { flag: "wx", mode: 0o600 });
  const { server, connections } = await listenControl(location.socket, controller, epoch);
  let shuttingDown = false;
  for (const signal of ["SIGTERM", "SIGINT", "SIGHUP"]) process.on(signal, async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    try {
      await controller.shutdown();
      record({ phase: "STOPPED", generation: controller.generation });
      for (const socket of connections) socket.destroy();
      await new Promise(resolve => server.close(resolve));
      fs.renameSync(location.lease, path.join(location.selected, `completed-${epoch}`));
      process.exit(0);
    } catch {
      // Retain the lease and ownership on failed termination; no new API or
      // automatic stale-lock cleanup. The Hub lifecycle can inspect descendants.
      console.error("API_COMPONENT_SHUTDOWN_NOT_VERIFIED");
      shuttingDown = false;
    }
  });
  try {
    record({ phase: "STARTING", generation: 0 });
    await controller.initialize();
    record({ phase: "READY", generation: controller.generation,
      current: controller.current, identity: controller.child.identity });
  } catch {
    console.error("API_COMPONENT_START_NOT_VERIFIED");
    // Keep the controller and any owned API group visible for diagnosis.
  }
  return { controller, server };
}
