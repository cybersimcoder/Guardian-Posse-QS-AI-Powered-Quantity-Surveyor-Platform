#!/usr/bin/env node
import { fileURLToPath } from "node:url";
import path from "node:path";
import { serve } from "./api-component/server.mjs";

export function parseSupervisorArgs(args) {
  const options = {};
  for (let i = 0; i < args.length; i += 2) {
    const key = args[i]?.slice(2);
    if (!["root", "port", "pnpm", "entry"].includes(key) || options[key] !== undefined ||
        !args[i].startsWith("--") || !args[i + 1] || args[i + 1].startsWith("--"))
      throw Error("EXPLICIT_API_SUPERVISOR_ARGUMENTS_REQUIRED");
    options[key] = args[i + 1];
  }
  if (!options.root || !path.isAbsolute(options.root) || !options.port)
    throw Error("EXPLICIT_API_SUPERVISOR_ARGUMENTS_REQUIRED");
  return options;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { await serve(parseSupervisorArgs(process.argv.slice(2))); }
  catch (e) {
    console.error(/^[A-Z][A-Z0-9_]{0,100}$/.test(e.code ?? e.message) ? e.code ?? e.message : "API_COMPONENT_START_REFUSED");
    process.exitCode = 1;
  }
}
