import { Writable } from "node:stream";
import { describe, expect, it } from "vitest";
import { createLogger } from "./logger.js";

function captureJsonLogs() {
  const lines: Record<string, unknown>[] = [];
  const stream = new Writable({
    write(chunk, _enc, cb) {
      for (const line of chunk.toString("utf8").split("\n")) {
        const trimmed = line.trim();
        if (trimmed) lines.push(JSON.parse(trimmed));
      }
      cb();
    },
  });
  return { lines, logger: createLogger(stream, { level: "debug" }) };
}

describe("structured pino logger redaction", () => {
  it("redacts HTTP auth headers, cookies, and API keys", () => {
    const { lines, logger } = captureJsonLogs();
    logger.info(
      {
        req: {
          headers: {
            authorization: "Bearer synthetic-secret-jwt",
            cookie: "session=synthetic-cookie",
            "x-api-key": "synthetic-api-key",
            "x-admin-key": "synthetic-admin-key",
            "user-agent": "vitest",
          },
        },
        res: {
          headers: {
            "set-cookie": "sid=synthetic-sid",
          },
        },
      },
      "http request",
    );

    const record = lines[0] as any;
    expect(record.req.headers.authorization).toBe("[Redacted]");
    expect(record.req.headers.cookie).toBe("[Redacted]");
    expect(record.req.headers["x-api-key"]).toBe("[Redacted]");
    expect(record.req.headers["x-admin-key"]).toBe("[Redacted]");
    expect(record.res.headers["set-cookie"]).toBe("[Redacted]");
    expect(record.req.headers["user-agent"]).toBe("vitest");
  });

  it("redacts top-level and nested credential fields while preserving operational fields", () => {
    const { lines, logger } = captureJsonLogs();
    logger.warn(
      {
        event: "auth_attempt",
        email: "operator@example.invalid",
        role: "admin",
        password: "SyntheticPassword123!",
        inviteToken: "synthetic-invite-token",
        payload: {
          apiKey: "synthetic-nested-key",
          clientSecret: "synthetic-client-secret",
          otp: "123456",
          nested: {
            privateKey: "synthetic-private-key",
            accessToken: "synthetic-access-token",
          },
        },
      },
      "auth check",
    );

    const raw = JSON.stringify(lines[0]);
    expect(raw).not.toContain("SyntheticPassword123!");
    expect(raw).not.toContain("synthetic-invite-token");
    expect(raw).not.toContain("synthetic-nested-key");
    expect(raw).not.toContain("synthetic-client-secret");
    expect(raw).not.toContain("123456");
    expect(raw).not.toContain("synthetic-private-key");
    expect(raw).not.toContain("synthetic-access-token");

    const record = lines[0] as any;
    expect(record.event).toBe("auth_attempt");
    expect(record.email).toBe("operator@example.invalid");
    expect(record.role).toBe("admin");
    expect(record.password).toBe("[Redacted]");
    expect(record.payload.apiKey).toBe("[Redacted]");
    expect(record.payload.nested.privateKey).toBe("[Redacted]");
  });
});
