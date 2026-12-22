import express from "express";
import http from "node:http";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { generateTotpCode } from "../lib/platformMfa.js";

const state = vi.hoisted(() => {
  process.env.SESSION_SECRET = "test-hub-mfa-integration-session-secret-32chars";
  type UserRow = {
    id: string;
    email: string;
    name: string;
    passwordHash: string;
    role: string;
    active: boolean;
    createdAt: Date;
    lastLoginAt: Date | null;
    createdBy: string | null;
    mfaEnabled: boolean;
    mfaSecretEncrypted: string | null;
    mfaEnrolledAt: Date | null;
    mfaLastUsedStep: number | null;
    mfaRecoveryHashes: string[];
    mfaFailedAttempts: number;
    mfaLockedUntil: Date | null;
  };
  return {
    users: new Map<string, UserRow>(),
    sessions: [] as Record<string, unknown>[],
  };
});

vi.mock("@workspace/db", async () => {
  const schema = await import("@workspace/db/schema");
  const extractWhereValue = (cond: any): { col?: string; val?: unknown } => {
    const chunks = cond?.queryChunks;
    if (!Array.isArray(chunks)) return {};
    let col: string | undefined;
    let val: unknown;
    for (const c of chunks) {
      if (c && typeof c === "object" && "name" in c && typeof c.name === "string") col = c.name;
      if (c && typeof c === "object" && "value" in c && !("name" in c) && !Array.isArray(c.value)) val = c.value;
    }
    return { col, val };
  };
  const findUsers = (cond?: any) => {
    const all = [...state.users.values()];
    if (!cond) return all;
    const { col, val } = extractWhereValue(cond);
    if (col === "email") return all.filter(u => u.email === val);
    if (col === "id") return all.filter(u => u.id === val);
    return all;
  };
  const makeDb = () => ({
    select: (fields?: Record<string, unknown>) => ({
      from: (_table: unknown) => {
        const exec = (cond?: any) => {
          if (fields && "n" in fields) return Promise.resolve([{ n: state.users.size }]);
          return Promise.resolve(findUsers(cond));
        };
        const p: any = exec();
        p.where = (cond: any) => {
          const wp: any = exec(cond);
          wp.limit = () => exec(cond);
          return wp;
        };
        p.orderBy = () => exec();
        return p;
      },
    }),
    insert: (table: unknown) => ({
      values: (row: Record<string, unknown>) => {
        if (table === schema.userSessionsTable) {
          state.sessions.push(row);
          return Promise.resolve([row]);
        }
        const id = `user-${state.users.size + 1}`;
        const created = {
          id,
          email: String(row.email),
          name: String(row.name),
          passwordHash: String(row.passwordHash),
          role: String(row.role ?? "operator"),
          active: row.active !== false,
          createdAt: new Date(),
          lastLoginAt: null,
          createdBy: (row.createdBy as string | null) ?? null,
          mfaEnabled: false,
          mfaSecretEncrypted: null,
          mfaEnrolledAt: null,
          mfaLastUsedStep: null,
          mfaRecoveryHashes: [],
          mfaFailedAttempts: 0,
          mfaLockedUntil: null,
        };
        state.users.set(id, created);
        return {
          returning: () => Promise.resolve([created]),
        };
      },
    }),
    update: (_table: unknown) => ({
      set: (patch: Record<string, unknown>) => ({
        where: (cond: any) => {
          const matched = findUsers(cond);
          for (const u of matched) Object.assign(u, patch);
          return Promise.resolve(matched);
        },
      }),
    }),
    execute: () => Promise.resolve([]),
    transaction: async (fn: (tx: any) => Promise<unknown>) => fn(makeDb()),
  });
  return { ...schema, db: makeDb(), pool: {} };
});

import platformAuthRouter from "./platform-auth.js";

describe("Hub offline RFC 6238 TOTP MFA lifecycle (CMMC IA.L2-3.5.3)", () => {
  const app = express();
  app.use(express.json());
  app.use("/api", platformAuthRouter);
  const server = http.createServer(app);
  let baseUrl = "";
  const originalPolicy = process.env.PLATFORM_MFA_POLICY;

  beforeAll(async () => {
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address();
    if (!addr || typeof addr === "string") throw new Error("Server did not bind");
    baseUrl = `http://127.0.0.1:${addr.port}/api`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => server.close(err => (err ? reject(err) : resolve())));
  });

  beforeEach(() => {
    state.users.clear();
    state.sessions.length = 0;
    process.env.PLATFORM_MFA_POLICY = "privileged";
  });

  afterEach(() => {
    if (originalPolicy === undefined) delete process.env.PLATFORM_MFA_POLICY;
    else process.env.PLATFORM_MFA_POLICY = originalPolicy;
  });

  it("forces privileged superAdmin to enroll MFA, rejects challenge token on /platform/me, verifies TOTP & recovery codes, and supports admin reset", async () => {
    // 1. Setup creates first superAdmin and requires MFA enrollment before issuing a full session token
    const setupRes = await fetch(`${baseUrl}/platform/setup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "admin@hub.local",
        name: "Hub Admin",
        password: "SuperSecurePassword123!",
      }),
    });
    expect(setupRes.status).toBe(200);
    const setupBody = await setupRes.json() as any;
    expect(setupBody.mfaEnrollmentRequired).toBe(true);
    expect(setupBody.token).toBeUndefined();
    expect(typeof setupBody.mfaEnrollToken).toBe("string");

    // 2. Scoped enrollment token must NEVER be accepted by /platform/me
    const blockedMe = await fetch(`${baseUrl}/platform/me`, {
      headers: { Authorization: `Bearer ${setupBody.mfaEnrollToken}` },
    });
    expect(blockedMe.status).toBe(401);

    // 3. Start MFA enrollment -> returns Base32 secret, otpauth URI, and 8 recovery codes
    const startRes = await fetch(`${baseUrl}/platform/mfa/enroll/start`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mfaEnrollToken: setupBody.mfaEnrollToken }),
    });
    expect(startRes.status).toBe(200);
    const startBody = await startRes.json() as any;
    expect(startBody.manualEntryKey).toMatch(/^[A-Z2-7]{32}$/);
    expect(startBody.otpauthUri).toContain("otpauth://totp/");
    expect(startBody.recoveryCodes).toHaveLength(8);

    // 4. Confirm MFA enrollment with valid 6-digit TOTP code -> returns full MFA-stamped JWT
    const firstCode = generateTotpCode(startBody.manualEntryKey);
    const confirmRes = await fetch(`${baseUrl}/platform/mfa/enroll/confirm`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mfaEnrollToken: setupBody.mfaEnrollToken, code: firstCode }),
    });
    expect(confirmRes.status).toBe(200);
    const confirmBody = await confirmRes.json() as any;
    expect(typeof confirmBody.token).toBe("string");
    expect(confirmBody.amr).toEqual(["pwd", "otp"]);
    expect(confirmBody.user.mfaEnabled).toBe(true);

    // 5. Full JWT now succeeds on /platform/me
    const meRes = await fetch(`${baseUrl}/platform/me`, {
      headers: { Authorization: `Bearer ${confirmBody.token}` },
    });
    expect(meRes.status).toBe(200);

    // 6. Subsequent login returns mfaRequired + mfaChallengeToken (never full JWT)
    const loginRes = await fetch(`${baseUrl}/platform/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "admin@hub.local", password: "SuperSecurePassword123!" }),
    });
    expect(loginRes.status).toBe(200);
    const loginBody = await loginRes.json() as any;
    expect(loginBody.mfaRequired).toBe(true);
    expect(loginBody.token).toBeUndefined();
    expect(typeof loginBody.mfaChallengeToken).toBe("string");

    // 7. Replaying the same TOTP step used at enrollment must fail
    const replayRes = await fetch(`${baseUrl}/platform/mfa/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mfaChallengeToken: loginBody.mfaChallengeToken, code: firstCode }),
    });
    expect(replayRes.status).toBe(401);

    // 8. Valid single-use recovery code succeeds and decrements remaining count
    const recRes = await fetch(`${baseUrl}/platform/mfa/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mfaChallengeToken: loginBody.mfaChallengeToken,
        recoveryCode: startBody.recoveryCodes[0],
      }),
    });
    expect(recRes.status).toBe(200);
    const recBody = await recRes.json() as any;
    expect(recBody.amr).toEqual(["pwd", "mfa_recovery"]);
    expect(recBody.remainingRecoveryCodes).toBe(7);

    // 9. Reusing the consumed recovery code fails
    const recReuseRes = await fetch(`${baseUrl}/platform/mfa/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mfaChallengeToken: loginBody.mfaChallengeToken,
        recoveryCode: startBody.recoveryCodes[0],
      }),
    });
    expect(recReuseRes.status).toBe(401);

    // 10. superAdmin reset-mfa clears MFA and revokes sessions
    const resetRes = await fetch(`${baseUrl}/platform/users/${confirmBody.user.id}/reset-mfa`, {
      method: "POST",
      headers: { Authorization: `Bearer ${recBody.token}` },
    });
    expect(resetRes.status).toBe(200);
    const resetBody = await resetRes.json() as any;
    expect(resetBody.sessionsRevoked).toBe(true);
  });
});
