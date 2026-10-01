#!/usr/bin/env node
// Availability is not execution, receipt relay, or effective enforcement.
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

export function fieldStatusMatches(value, requireReady = false) {
  const shape = value !== null && typeof value === "object"
    && Number.isInteger(value.phase) && value.phase >= 0 && value.phase <= 4
    && typeof value.ok === "boolean"
    && typeof value.keys?.provisioned === "boolean";
  return shape && (!requireReady
    || (value.phase === 4 && value.ok === true && value.keys.provisioned === true));
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const args = process.argv.slice(2);
  if (args.length !== 1 || !["--shape", "--ready"].includes(args[0])) {
    console.error("Usage: check-spiderclaw-field-status.mjs --shape|--ready < response.json");
    process.exitCode = 2;
  } else {
    try {
      let size = 0;
      const chunks = [];
      for await (const chunk of process.stdin) {
        size += chunk.length;
        if (size > 65536) throw new Error("Oversized status");
        chunks.push(chunk);
      }
      const value = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      process.exitCode = fieldStatusMatches(value, args[0] === "--ready") ? 0 : 1;
    } catch {
      // Never echo raw bodies or parse errors that could contain identifiers.
      process.exitCode = 1;
    }
  }
}