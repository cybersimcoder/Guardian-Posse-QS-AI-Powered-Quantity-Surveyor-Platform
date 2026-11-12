import { afterAll, describe, expect, it, vi } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { pool } from "@workspace/db";
import { recordAuditEvent } from "./auditTrailReceipt.js";
import { keyConfiguration, verifyAurBundle } from "@workspace/governance-documents/aur-integrity";

describe.skipIf(process.env.EPHEMERAL_DATABASE_TESTS !== "1")("local AUR snapshot CLI in disposable PostgreSQL", () => {
  afterAll(async () => { vi.unstubAllEnvs(); await pool.end(); });
  it("executes the delivered CLI against a local socket and retains a complete private bundle", async () => {
    const syntheticKey = "synthetic-aur-cli-stream-key-".repeat(3);
    vi.stubEnv("COMPLIANCE_RECEIPT_KEY", syntheticKey);
    vi.stubEnv("COMPLIANCE_RECEIPT_KEY_ID", "synthetic-aur-cli");
    vi.stubEnv("COMPLIANCE_RECEIPT_KEY_RING", "[]");
    await recordAuditEvent({
      eventType: "admin_action", actor: "operator@example.test", resourceId: "fixture:alpha-cli",
      actionSummaryHash: createHash("sha256").update("synthetic declaration only").digest("hex"), outcome: "success",
    });
    const directory = mkdtempSync(path.join(tmpdir(), "gp-aur-cli-live-"));
    try {
      const root = fileURLToPath(new URL("../../../../", import.meta.url));
      const output = path.join(directory, "bundle.json");
      const stdout = execFileSync("pnpm", ["--filter", "@workspace/api-server", "exec", "tsx",
        path.join(root, "scripts/offline/export-aur-snapshot.mjs"),
        "--installation-admin-confirmed", "--output", output],
      { cwd: root, env: { ...process.env, GP_AUTH_MODE: "local" }, encoding: "utf8", timeout: 45000 });
      const result = JSON.parse(stdout.trim());
      const bundle = JSON.parse(readFileSync(output, "utf8"));
      expect(result.alphaReady).toBe(false);
      expect(bundle.capture.complete).toBe(true);
      expect(bundle.capture.totalCount).toBe(bundle.receipts.length);
      expect(bundle.receipts.some((row: { resourceId: string }) => row.resourceId === "fixture:alpha-cli")).toBe(true);
      const verified = verifyAurBundle(bundle, keyConfiguration({ currentKey: syntheticKey,
        currentKeyId: "synthetic-aur-cli" }), bundle.snapshotDigest);
      expect(verified.errors).toEqual([]);
      expect(verified.verifiedCount).toBeGreaterThan(0);
      expect(statSync(output).mode & 0o777).toBe(0o600);
      expect(stdout).not.toContain(syntheticKey);
    } finally { rmSync(directory, { recursive: true, force: true }); }
  }, 60000);
});
