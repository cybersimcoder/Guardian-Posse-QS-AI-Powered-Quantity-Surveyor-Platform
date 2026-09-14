import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(resolve(process.cwd(), "src/pages/PiTelemetry.tsx"), "utf8");

describe("Pi Telemetry verification status", () => {
  it("shows verified receipts as Ed25519 and chain verified", () => {
    expect(source).toContain("Ed25519 signature and receipt chain verified");
    expect(source).toContain(">Verified</span>");
  });

  it("labels legacy and failed receipts instead of showing an unexplained icon", () => {
    expect(source).toContain("Legacy — unsigned");
    expect(source).toContain('pkt.crypto_status === "failed" ? "Failed"');
    expect(source).toContain("pkt.crypto_error");
  });
});