import { describe, expect, it } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";
import {
  INSTALLATION_READINESS_DOMAINS,
  buildInstallationReadinessReceipt,
  digestInstallationReadiness,
} from "./installationReadiness.js";

describe("installation readiness receipt", () => {
  it("emits the shared nine-domain contract with a tamper-evident READY hash", () => {
    const receipt = buildInstallationReadinessReceipt({
      releaseVersion: "test-release",
      bundleDigest: "a".repeat(64),
      targetArchitecture: "arm64",
      dependencies: [{ name: "postgresql", present: true }],
      readiness: Object.fromEntries(
        INSTALLATION_READINESS_DOMAINS.map((domain) => [domain, { ready: true, detail: `${domain} passed` }]),
      ),
    });

    expect(receipt.status).toBe("READY");
    expect(Object.keys(receipt.readiness as object).sort()).toEqual([...INSTALLATION_READINESS_DOMAINS].sort());
    expect(receipt.receiptHash).toBe(digestInstallationReadiness(receipt));
  });

  it("does not issue READY while a required runtime check is incomplete", () => {
    const receipt = buildInstallationReadinessReceipt({
      readiness: { api: { ready: true, detail: "passed" } },
      dependencies: [{ name: "runtime", present: false }],
    });

    expect(receipt.status).toBe("NOT_READY");
    expect((receipt.selfAssessment as { independentCertification: boolean }).independentCertification).toBe(false);
  });

  it("stays compatible with the portable offline verifier", () => {
    const dir = mkdtempSync(resolve(tmpdir(), "installation-readiness-ts-"));
    const verifier = resolve(process.cwd(), "../../scripts/offline/verify-installation-receipt.mjs");
    try {
      for (const ready of [true, false]) {
        const receipt = buildInstallationReadinessReceipt({
          releaseVersion: "cross-contract-test",
          bundleDigest: `sha256:${"a".repeat(64)}`,
          targetArchitecture: "linux/arm64",
          componentVersions: { api: "test" },
          dependencies: [{ name: "runtime", present: ready }],
          readiness: Object.fromEntries(
            INSTALLATION_READINESS_DOMAINS.map((domain) => [
              domain,
              { ready, detail: ready ? `${domain} passed` : `${domain} pending` },
            ]),
          ),
        });
        const file = resolve(dir, ready ? "ready.json" : "not-ready.json");
        writeFileSync(file, JSON.stringify(receipt));
        const result = spawnSync(process.execPath, [
          verifier,
          "verify",
          "--file",
          file,
          "--expected-architecture",
          "linux/arm64",
        ]);
        expect(result.status, result.stderr.toString()).toBe(ready ? 0 : 2);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});