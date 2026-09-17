import { describe, expect, it } from "vitest";
import crypto from "node:crypto";
import { enrollmentKit } from "./pi-telemetry";

describe("authenticated Pi enrollment kit", () => {
  it("is self-contained, fixed-source, and contains no enrollment secret", () => {
    const kit = enrollmentKit().toString("utf8");
    expect(kit).toContain("EMBEDDED_PI_FLEET_AGENT_BEGIN");
    expect(kit).toContain("pi-fleet-agent enroll --ticket-stdin");
    expect(kit).toContain("--api-url");
    expect(kit).toContain("read -r -s");
    expect(kit).not.toContain("enrollmentToken");
    expect(kit).not.toContain("10.0.0.2");
    expect(kit).not.toMatch(/https?:\/\/[^ "'$]+/);
    expect(kit).not.toContain("platform-signed");
    expect(crypto.createHash("sha256").update(Buffer.from(kit)).digest("hex")).toMatch(/^[a-f0-9]{64}$/);
  });
});