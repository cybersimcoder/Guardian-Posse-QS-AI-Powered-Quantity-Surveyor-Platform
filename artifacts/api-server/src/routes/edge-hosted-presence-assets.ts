import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export function readHostedPresenceInstaller(moduleUrl: string): Buffer {
  const modulePath = fileURLToPath(moduleUrl);
  const sourceRoute = /[/\\]src[/\\]routes[/\\]pi-telemetry\.(ts|js)$/.test(modulePath);
  const file = process.env.NODE_ENV === "development" && sourceRoute
    ? path.resolve(path.dirname(modulePath), "../assets/edge-hosted-presence.cjs")
    : path.join(path.dirname(modulePath), "edge-hosted-presence.cjs");
  const body = fs.readFileSync(file);
  if (!body.toString("utf8").startsWith("#!/usr/bin/env node\n")) {
    throw new Error("Unexpected hosted presence helper asset");
  }
  return body;
}