import { createServer, type Server } from "node:http";
import express from "express";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => {
  process.env.SESSION_SECRET = "totp-mfa-test-secret-with-strong-entropy-2026";
  process.env.PLATFORM_ENCRYPTION_KEY = "totp-mfa-test-encryption-key-2026";

  type MfaRow = {
    user_id: string;
    method: string;
    secret_ciphertext: string;
    enabled: boolean;
    enrolled_at: Date;
    verified_at: Date | null;
    last_used_step: number | null;
    failed_attempts: number;
    locked_until: Date | null;
    last_crta_tag: string | null;
  };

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
  };

  return {
    mfaRows: new Map<string, MfaRow>(),
    users: new Map<string, UserRow>(),
  };
});

vi.mock("@workspace/db", () => {
  const pool = {
    query: vi.fn(async (sqlText: string, params: unknown[] = []) => {
      const q = sqlText.replace(/\s+/g, " ").trim();
      if (q.startsWith("SELECT to_regclass")) {
        return { rows: [{ tbl: "platform_user_mfa" }] };
      }
      if (q.startsWith("CREATE TABLE IF NOT EXISTS platform_user_mfa")) {
        return { rows: [] };
      }
      if (q.startsWith("SELECT user_id, method, secret_ciphertext")) {
        const row = state.mfaRows.get(String(params[0]));
        return { rows: row ? [row] : [] };
      }
      if (q.startsWith("SELECT user_id, enabled FROM platform_user_mfa")) {
        const ids = (params[0] as string[]) ?? [];
        return {
          rows: ids
            .map((id) => state.mfaRows.get(id))
            .filter(Boolean)
            .map((r) => ({ user_id: r!.user_id, enabled: r!.enabled })),
        };
      }
      if (q.startsWith("INSERT INTO platform_user_mfa")) {
        const userId = String(params[0]);
        const secretCiphertext = String(params[1]);
        state.mfaRows.set(userId, {
          user_id: userId,
          method: "TOTP",
          secret_ciphertext: secretCiphertext,
          enabled: false,
          enrolled_at: new Date(),
          verified_at: null,
          last_used_step: null,
          failed_attempts: 0,
          locked_until: null,
          last_crta_tag: null,
        });
        return { rows: [] };
      }
      if (q.includes("SET failed_attempts = $2")) {
        const row = state.mfaRows.get(String(params[0]));
        if (row) {
          row.failed_attempts = Number(params[1]);
          row.locked_until = (params[2] as Date | null) ?? null;
          if (params[3]) row.last_crta_tag = String(params[3]);
        }
        return { rows: [] };
      }
      if (q.includes("SET enabled = CASE WHEN $4::boolean")) {
        const userId = String(params[0]);
        const step = Number(params[1]);
        const crtaTag = params[2] ? String(params[2]) : null;
        const activate = params[3] === true;
        const row = state.mfaRows.get(userId);
        if (!row) return { rows: [] };
        if (row.last_used_step !== null && row.last_used_step >= step) {
          return { rows: [] };
        }
        if (activate) row.enabled = true;
        row.verified_at = new Date();
        row.last_used_step = step;
        row.failed_attempts = 0;
        row.locked_until = null;
        if (crtaTag) row.last_crta_tag = crtaTag;
        return { rows: [{ user_id: userId }] };
      }
      if (q.startsWith("DELETE FROM platform_user_mfa")) {
        state.mfaRows.delete(String(params[0]));
        return { rows: [] };
      }
      return { rows: [] };
    }),
  };

  const makeSelectChain = () => ({
    from: () => ({
      where: (expr: any) => ({
        limit: async () => {
          const all = Array.from(state.users.values());
          // Match by email or id stored in drizzle eq() query chunks
          const needle = JSON.stringify(expr);
          const match = all.find((u) => needle.includes(u.id) || needle.includes(u.email));
          return match ? [match] : [];
        },
      }),
      orderBy: async () => Array.from(state.users.values()),
    }),
  });

  const db = {
    select: () => makeSelectChain(),
    update: () => ({
      set: () => ({
        where: () => Promise.resolve([]),
      }),
    }),
  };

  return {
    pool,
    db,
    platformUsersTable: {
      id: "id",
      email: "email",
      name: "name",
      passwordHash: "password_hash",
      role: "role",
      active: "active",
      createdAt: "created_at",
      lastLoginAt: "last_login_at",
      createdBy: "created_by",
    },
    platformInvitesTable: {
      id: "id",
      email: "email",
      role: "role",
      tokenHash: "token_hash",
      createdBy: "created_by",
      createdAt: "created_at",
      expiresAt: "expires_at",
      usedAt: "used_at",
    },
    userSessionsTable: {},
  };
});

import {
  buildTotpOtpAuthUri,
  computeTotpAtStep,
  decodeBase32,
  emitMfaCrtaReceipt,
  encodeBase32,
  generateTotpSecret,
  isMfaRequiredByCmmcPolicy,
  verifyTotpCode,
  TOTP_PERIOD_SECONDS,
} from "./platformTotpMfa.js";
import {
  generatePlatformToken,
  requirePlatformAdmin,
  requirePlatformAuth,
  verifyPlatformToken,
} from "../middleware/security.js";
import { macHubReadinessRouter } from "../routes/mac-hub-readiness.js";

describe("Offline TOTP MFA (CMMC IA.L2-3.5.3 / IA.L2-3.5.4)", () => {
  it("encodes and decodes RFC 4648 Base32 accurately", () => {
    const raw = Buffer.from("12345678901234567890", "ascii");
    const b32 = encodeBase32(raw);
    expect(b32).toBe("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
    expect(decodeBase32(b32).equals(raw)).toBe(true);
  });

  it("matches the RFC 6238 SHA-1 test vector (T=59 -> step 1 -> 287082)", () => {
    const rfcSecretBase32 = encodeBase32(Buffer.from("12345678901234567890", "ascii"));
    expect(computeTotpAtStep(rfcSecretBase32, 1)).toBe("287082");
  });

  it("accepts valid code once and rejects replay of the same or older step (IA.L2-3.5.4)", () => {
    const secret = generateTotpSecret();
    const nowMs = 1_800_000_000_000;
    const step = Math.floor(nowMs / 1000 / TOTP_PERIOD_SECONDS);
    const code = computeTotpAtStep(secret, step);

    const first = verifyTotpCode(secret, code, { nowMs, lastUsedStep: null });
    expect(first).toEqual({ ok: true, step });

    const replay = verifyTotpCode(secret, code, { nowMs, lastUsedStep: step });
    expect(replay).toEqual({ ok: false, reason: "replayed_code" });

    const prevCode = computeTotpAtStep(secret, step - 1);
    const olderReplay = verifyTotpCode(secret, prevCode, { nowMs, lastUsedStep: step });
    expect(olderReplay).toEqual({ ok: false, reason: "replayed_code" });

    const nextStep = step + 1;
    const nextCode = computeTotpAtStep(secret, nextStep);
    const nextOk = verifyTotpCode(secret, nextCode, {
      nowMs: nowMs + TOTP_PERIOD_SECONDS * 1000,
      lastUsedStep: step,
    });
    expect(nextOk).toEqual({ ok: true, step: nextStep });
  });

  it("enforces the CMMC IA.L2-3.5.3 policy matrix (all network logins; privileged local logins)", () => {
    // Network access: required for BOTH privileged and non-privileged
    expect(isMfaRequiredByCmmcPolicy("superAdmin", "network")).toBe(true);
    expect(isMfaRequiredByCmmcPolicy("admin", "network")).toBe(true);
    expect(isMfaRequiredByCmmcPolicy("operator", "network")).toBe(true);
    expect(isMfaRequiredByCmmcPolicy("viewer", "network")).toBe(true);

    // Local console access: required for privileged only
    expect(isMfaRequiredByCmmcPolicy("superAdmin", "local")).toBe(true);
    expect(isMfaRequiredByCmmcPolicy("admin", "local")).toBe(true);
    expect(isMfaRequiredByCmmcPolicy("operator", "local")).toBe(false);
    expect(isMfaRequiredByCmmcPolicy("viewer", "local")).toBe(false);
  });

  it("builds a valid otpauth://totp URI and emits signed PMFA-CR VeriGate CRTA receipts", () => {
    const secret = generateTotpSecret();
    const uri = buildTotpOtpAuthUri({
      issuer: "Guardian Posse Hub",
      accountName: "kojie@guardianposse.com",
      secretBase32: secret,
    });
    expect(uri).toContain("otpauth://totp/");
    expect(uri).toContain(`secret=${secret}`);
    expect(uri).toContain("digits=6");
    expect(uri).toContain("period=30");

    const receipt = emitMfaCrtaReceipt({
      event: "verified",
      userId: "11111111-1111-4111-8111-111111111111",
      email: "kojie@guardianposse.com",
      role: "superAdmin",
      accessScope: "local",
      step: 60000000,
    });
    expect(receipt.receipt).toBe("PMFA-CR");
    expect(receipt.signed).toBe(true);
    expect(typeof receipt.crtaTag).toBe("string");
    expect(receipt.cmmc).toContain("IA.L2-3.5.3");
    expect(receipt.cmmc).toContain("IA.L2-3.5.4");
  });

  it("embeds and enforces MFA claims in platform JWTs when PLATFORM_ENFORCE_CMMC_MFA=1", () => {
    const noMfaToken = generatePlatformToken("u-1", "admin@guardianposse.com", "Admin", "admin");
    const mfaToken = generatePlatformToken("u-1", "admin@guardianposse.com", "Admin", "admin", {
      verified: true,
      method: "TOTP",
      verifiedAt: "2026-12-22T12:00:00.000Z",
      crtaTag: "pmfa-tag-123",
    });

    expect(verifyPlatformToken(noMfaToken)?.mfaVerified).toBeUndefined();
    expect(verifyPlatformToken(mfaToken)).toMatchObject({
      userId: "u-1",
      role: "admin",
      mfaVerified: true,
      mfaMethod: "TOTP",
      mfaCrtaTag: "pmfa-tag-123",
    });

    process.env.PLATFORM_ENFORCE_CMMC_MFA = "1";
    try {
      const makeRes = () => {
        const res: any = { statusCode: 200, body: null };
        res.status = (code: number) => {
          res.statusCode = code;
          return res;
        };
        res.json = (body: unknown) => {
          res.body = body;
          return res;
        };
        return res;
      };

      const reqNoMfa: any = { headers: { authorization: `Bearer ${noMfaToken}` }, socket: { remoteAddress: "127.0.0.1" } };
      const resNoMfa = makeRes();
      let passedNoMfa = false;
      requirePlatformAuth(reqNoMfa, resNoMfa, () => {
        requirePlatformAdmin(reqNoMfa, resNoMfa, () => {
          passedNoMfa = true;
        });
      });
      expect(passedNoMfa).toBe(false);
      expect(resNoMfa.statusCode).toBe(403);
      expect(resNoMfa.body.error).toBe("platform_mfa_required");

      const reqMfa: any = { headers: { authorization: `Bearer ${mfaToken}` }, socket: { remoteAddress: "127.0.0.1" } };
      const resMfa = makeRes();
      let passedMfa = false;
      requirePlatformAuth(reqMfa, resMfa, () => {
        requirePlatformAdmin(reqMfa, resMfa, () => {
          passedMfa = true;
        });
      });
      expect(passedMfa).toBe(true);
    } finally {
      delete process.env.PLATFORM_ENFORCE_CMMC_MFA;
    }
  });
});

describe("Mac Hub /mission-auth real TOTP verification (replaces Phase 1 stub)", () => {
  let server: Server;
  let baseUrl = "";
  const operatorId = "22222222-2222-4222-8222-222222222222";

  beforeAll(async () => {
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      (req as any).verifiedIsAdmin = true;
      (req as any).verifiedEmail = "admin@guardianposse.com";
      next();
    });
    app.use("/readiness", macHubReadinessRouter);
    server = createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address();
    if (!addr || typeof addr === "string") throw new Error("Failed to bind test server");
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    if (server?.listening) {
      await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
    }
  });

  beforeEach(() => {
    state.mfaRows.clear();
    state.users.clear();
    state.users.set(operatorId, {
      id: operatorId,
      email: "kojie@guardianposse.com",
      name: "Kojie",
      passwordHash: "unused",
      role: "superAdmin",
      active: true,
      createdAt: new Date(),
      lastLoginAt: null,
      createdBy: null,
    });
  });

  it("requires a real WebAuthn assertion (rejects bare mfaToken string) for Hardware-Key", async () => {
    const res = await fetch(`${baseUrl}/readiness/mission-auth`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        operatorId,
        mfaMethod: "Hardware-Key",
        mfaToken: "fake-hardware-token",
      }),
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain("WebAuthn assertion required");
  });

  it("rejects arbitrary unverified TOTP strings and accepts a real enrolled TOTP once (rejecting replay)", async () => {
    const { beginPlatformTotpEnrollment, verifyStoredPlatformTotp } = await import("./platformTotpMfa.js");
    const enrolled = await beginPlatformTotpEnrollment({
      userId: operatorId,
      email: "kojie@guardianposse.com",
    });

    // Activate enrollment using step-1 so current step is still fresh for mission-auth
    const currentStep = Math.floor(Date.now() / 1000 / TOTP_PERIOD_SECONDS);
    const enrollCode = computeTotpAtStep(enrolled.secret, currentStep - 1);
    const activated = await verifyStoredPlatformTotp({
      userId: operatorId,
      email: "kojie@guardianposse.com",
      role: "superAdmin",
      code: enrollCode,
      accessScope: "local",
      requireEnabled: false,
      activateOnSuccess: true,
    });
    expect(activated.ok).toBe(true);

    // Bad TOTP code is rejected with 401
    const badRes = await fetch(`${baseUrl}/readiness/mission-auth`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        operatorId,
        mfaMethod: "TOTP",
        mfaToken: "000000",
      }),
    });
    expect(badRes.status).toBe(401);

    // Real current-step TOTP code succeeds and emits MORI-CR + PMFA-CR
    const validCode = computeTotpAtStep(enrolled.secret, currentStep);
    const goodRes = await fetch(`${baseUrl}/readiness/mission-auth`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        operatorId,
        mfaMethod: "TOTP",
        mfaToken: validCode,
      }),
    });
    expect(goodRes.status).toBe(200);
    const goodBody = await goodRes.json();
    expect(goodBody.ok).toBe(true);
    expect(goodBody.receipt).toBe("MORI-CR");
    expect(goodBody.mfaReceipt.receipt).toBe("PMFA-CR");
    expect(goodBody.mfaReceipt.signed).toBe(true);

    // Replaying the exact same TOTP code is rejected with 401 mfa_code_replayed
    const replayRes = await fetch(`${baseUrl}/readiness/mission-auth`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        operatorId,
        mfaMethod: "TOTP",
        mfaToken: validCode,
      }),
    });
    expect(replayRes.status).toBe(401);
    const replayBody = await replayRes.json();
    expect(replayBody.error).toBe("mfa_code_replayed");
  });
});
