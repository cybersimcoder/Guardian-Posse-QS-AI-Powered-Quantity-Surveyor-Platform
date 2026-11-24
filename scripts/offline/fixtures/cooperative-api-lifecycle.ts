// Disposable regression runtime using the maintained API lifecycle/schedulers.
// Not the full API: this never opens the project database or imports routes.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { applicationLifecycle as lifecycle, exposeApiShutdown, backgroundInterval, backgroundNow }
  from "../../../artifacts/api-server/src/lib/applicationLifecycle.js";

const directory = process.argv[2];
if (!directory) throw Error("DISPOSABLE_FIXTURE_DIRECTORY_REQUIRED");
const mark = (name: string) => fs.writeFileSync(path.join(directory, name), name);
let active = false;
exposeApiShutdown();
process.on("SIGTERM", () => mark("unexpected-signal"));
process.on("SIGINT", () => mark("unexpected-signal"));
const server = http.createServer((_req, res) => res.end("fixture"));
lifecycle.drain(() => new Promise<void>((resolve, reject) => {
  server.close(error => error ? reject(error) : resolve()); server.closeIdleConnections();
}));
lifecycle.finalize(async () => {
  if (active) throw Error("WORK_NOT_DRAINED");
  mark("persistence-closed");
});
backgroundInterval(async () => {
  if (lifecycle.draining) mark("unexpected-tick");
}, 20);
backgroundNow(async () => {
  active = true;
  mark("work-started");
  while (!fs.existsSync(path.join(directory, "finish-work"))) {
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  mark("work-retained");
  active = false;
});
server.listen(0, "127.0.0.1", () => process.stdout.write("FIXTURE_READY\n"));
