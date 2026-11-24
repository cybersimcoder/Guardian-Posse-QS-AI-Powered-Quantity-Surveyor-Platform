// Disposable late-import fixture. Never loads project data or configuration.
import fs from "node:fs";
import path from "node:path";
import { ApplicationLifecycle, exposeApplicationShutdown } from "../../../lib/nucleus-sdk/dist/applicationLifecycle.js";

const directory = process.argv[2];
const mark = name => fs.writeFileSync(path.join(directory, name), name);
mark("imports-started");
while (!fs.existsSync(path.join(directory, "finish-imports")))
  await new Promise(resolve => setTimeout(resolve, 20));
const lifecycle = new ApplicationLifecycle();
// Match executables that expose their callback before finishing the same
// synchronous registration turn. An early notification must not interrupt it.
exposeApplicationShutdown(lifecycle);
const timer = setInterval(() => {}, 1000);
lifecycle.quiesce(() => clearInterval(timer));
lifecycle.finalize(async () => mark("late-registration-cleaned"));
