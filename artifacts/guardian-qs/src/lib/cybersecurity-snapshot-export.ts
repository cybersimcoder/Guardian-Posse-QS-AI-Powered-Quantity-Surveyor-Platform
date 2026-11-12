import type { LandingTelemetry } from "@workspace/api-client-react";
import coreSource from "./cybersecurity-snapshot-core.mjs?raw";
import { EXPORT_SCHEMA, verifySnapshotExport } from "./cybersecurity-snapshot-core.mjs";

export const SNAPSHOT_EXPORT_LIMIT = 1024 * 1024;

export function snapshotExportFilename(eventId: string) {
  const safeId = eventId.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 80) || "observation";
  return `gp-cybersecurity-${safeId}.json`;
}

export async function prepareSnapshotExport(snapshot: LandingTelemetry, selectedEventId: string) {
  // Copy before awaiting hashing: neither polling nor another caller can change
  // which exact bytes were checked and then offered for download.
  const document = JSON.parse(JSON.stringify({ schema: EXPORT_SCHEMA, selectedEventId, snapshot }));
  const json = JSON.stringify(document, null, 2) + "\n";
  if (new TextEncoder().encode(json).byteLength > SNAPSHOT_EXPORT_LIMIT)
    throw Error("Snapshot exceeds the 1 MiB export limit");
  if (!globalThis.crypto?.subtle) throw Error("Secure browser hashing is unavailable; use an HTTPS browser");
  await verifySnapshotExport(document, async text => {
    const digest = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  });
  return { json, filename: snapshotExportFilename(selectedEventId) };
}

export function downloadPublicFile(contents: string, filename: string, type: string) {
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const anchor = document.createElement("a");
  try {
    anchor.href = url; anchor.download = filename;
    anchor.hidden = true;
    document.body.appendChild(anchor);
    anchor.click();
  } finally {
    anchor.remove();
    // Allow the browser to consume the object URL before releasing it.
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

/** The downloaded verifier uses the very same core source as this UI. */
export const offlineSnapshotVerifier = `#!/usr/bin/env node
// Run with Node.js 20+: node verify-cybersecurity-snapshot.mjs snapshot.json
// Offline only. No network, dependencies, private keys, or data writes.
${coreSource}

import { openSync, fstatSync, readSync, closeSync, constants } from "node:fs";
import { createHash } from "node:crypto";
try {
  if (process.argv.length !== 3) throw Error("Usage: node verify-cybersecurity-snapshot.mjs snapshot.json");
  const fd = openSync(process.argv[2], constants.O_RDONLY | constants.O_NONBLOCK);
  let bytes;
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > ${SNAPSHOT_EXPORT_LIMIT})
      throw Error("Expected a JSON file no larger than 1 MiB");
    const buffer = Buffer.alloc(${SNAPSHOT_EXPORT_LIMIT} + 1);
    let total = 0;
    while (total < buffer.length) {
      const read = readSync(fd, buffer, total, buffer.length - total, null);
      if (!read) break;
      total += read;
    }
    if (total > ${SNAPSHOT_EXPORT_LIMIT}) throw Error("Export exceeds 1 MiB");
    bytes = buffer.subarray(0, total);
  } finally { closeSync(fd); }
  const result = await verifySnapshotExport(JSON.parse(bytes.toString("utf8")),
    text => createHash("sha256").update(text, "utf8").digest("hex"));
  console.log(JSON.stringify({
    status: "CHECKSUM_AND_EVENT_MEMBERSHIP_VERIFIED",
    selectedEventId: result.event.id,
    snapshotGeneratedAt: result.snapshot.generatedAt,
    environment: result.snapshot.environment,
    digest: result.digest,
    assurance: "Unsigned snapshot integrity and selected-event membership only. Not proof of publisher identity, independent provenance, mitigation, current security status, or compliance.",
    freshness: "Historical snapshot; live-window expiry does not invalidate its checksum. No freshness claim.",
    selection: "The local event selection is not independently authenticated."
  }, null, 2));
} catch {
  console.error("VERIFICATION_FAILED: invalid, unsupported, altered, oversized, unreadable, or incomplete export. No integrity claim established.");
  process.exitCode = 1;
}
`;
