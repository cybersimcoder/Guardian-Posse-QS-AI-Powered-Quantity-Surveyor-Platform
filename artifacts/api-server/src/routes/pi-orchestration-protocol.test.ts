import { beforeEach, describe, expect, it } from "vitest";
import {
  canonicalCommand,
  createNodeCredential,
  decryptNodeCredential,
  encryptNodeCredential,
  parseOperation,
  signCommand,
  type PiCommandEnvelope,
} from "./pi-orchestration-protocol.js";

beforeEach(() => { process.env.PLATFORM_ENCRYPTION_KEY = "test-platform-encryption-key"; });

const command: PiCommandEnvelope = {
  version: "gp.pi-command.v1",
  commandId: "11111111-1111-4111-8111-111111111111",
  nodeId: "pi-07",
  sequence: 4,
  operation: "diagnostic.run",
  parameters: { diagnostic: "network" },
  issuedAt: "2026-09-01T12:00:00.000Z",
  expiresAt: "2026-09-01T12:05:00.000Z",
  approvalReference: "approval-1",
  proposalHash: null,
};

describe("compact Pi orchestration protocol", () => {
  it("creates random credentials and encrypts them for server-side signing", () => {
    const first = createNodeCredential();
    const second = createNodeCredential();
    expect(first).not.toBe(second);
    expect(decryptNodeCredential(encryptNodeCredential(first))).toBe(first);
  });

  it("signs the complete canonical command", () => {
    const credential = createNodeCredential();
    expect(signCommand(command, credential)).toHaveLength(43);
    expect(signCommand({ ...command, sequence: 5 }, credential)).not.toBe(signCommand(command, credential));
    expect(canonicalCommand(command)).toContain('"approvalReference":"approval-1"');
  });

  it("accepts only bounded allowlisted operations", () => {
    expect(parseOperation("agent.restart", { service: "spiderclaw" }).operation).toBe("agent.restart");
    expect(() => parseOperation("shell.exec", { command: "rm -rf /" })).toThrow("operation_not_allowed");
    expect(() => parseOperation("agent.restart", { service: "sshd" })).toThrow();
  });
});