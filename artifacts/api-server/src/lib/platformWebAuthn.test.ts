import { createHash, generateKeyPairSync, sign as cryptoSign } from "node:crypto";
import { createServer, type Server } from "node:http";
import express from "express";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => {
  process.env.SESSION_SECRET = "webauthn-mfa-test-secret-with-strong-entropy-2026";
  process.env.PLATFORM_ENCRYPTION_KEY = "webauthn-mfa-test-encryption-key-2026";

  type CredRow = {
    credential_id: string;
    user_id: string;
    label: string;
    authenticator_kind: string;
    public_key_pem: string;
    cose_alg: number;
    sign_count: number;
    created_at: Date;
    last_used_at: Date | null;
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
    creds: new Map<string, CredRow>(),
    users: new Map<string, UserRow>(),
  };
});

vi.mock("@workspace/db", () => {
  const pool = {
    query: vi.fn(async (sqlText: string, params: unknown[] = []) => {
      const q = sqlText.replace(/\s+/g, " ").trim();
      if (q.startsWith("SELECT to_regclass")) {
        return { rows: [{ tbl: "platform_user_webauthn_credentials" }] };
      }
      if (q.startsWith("CREATE TABLE IF NOT EXISTS platform_user_webauthn_credentials")) {
        return { rows: [] };
      }
      if (q.startsWith("SELECT credential_id, user_id, label")) {
        const userId = String(params[0]);
        return {
          rows: Array.from(state.creds.values()).filter((c) => c.user_id === userId),
        };
      }
      if (q.startsWith("SELECT DISTINCT user_id FROM platform_user_webauthn_credentials")) {
        const ids = new Set((params[0] as string[]) ?? []);
        const matched = new Set<string>();
        for (const c of state.creds.values()) {
          if (ids.has(c.user_id)) matched.add(c.user_id);
        }
        return { rows: Array.from(matched).map((user_id) => ({ user_id })) };
      }
      if (q.startsWith("INSERT INTO platform_user_webauthn_credentials")) {
        const [credential_id, user_id, label, authenticator_kind, public_key_pem, cose_alg, sign_count, last_crta_tag] =
          params as [string, string, string, string, string, number, number, string | null];
        state.creds.set(credential_id, {
          credential_id,
          user_id,
          label,
          authenticator_kind,
          public_key_pem,
          cose_alg,
          sign_count,
          created_at: new Date(),
          last_used_at: new Date(),
          last_crta_tag,
        });
        return { rows: [] };
      }
      if (q.startsWith("UPDATE platform_user_webauthn_credentials")) {
        const [credential_id, nextCount, crtaTag, user_id] = params as [string, number, string | null, string];
        const row = state.creds.get(credential_id);
        if (!row || row.user_id !== user_id) return { rows: [] };
        if (!((row.sign_count === 0 && nextCount === 0) || row.sign_count < nextCount)) {
          return { rows: [] };
        }
        row.sign_count = nextCount;
        row.last_used_at = new Date();
        if (crtaTag) row.last_crta_tag = crtaTag;
        return { rows: [{ credential_id }] };
      }
      if (q.startsWith("DELETE FROM platform_user_webauthn_credentials")) {
        const [credential_id, user_id] = params as [string, string];
        const row = state.creds.get(credential_id);
        if (row && row.user_id === user_id) {
          state.creds.delete(credential_id);
          return { rows: [{ credential_id }] };
        }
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
          const needle = JSON.stringify(expr);
          const match = all.find((u) => needle.includes(u.id) || needle.includes(u.email));
          return match ? [match] : [];
        },
      }),
      orderBy: async () => Array.from(state.users.values()),
    }),
  });

  return {
    pool,
    db: { select: () => makeSelectChain() },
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
    platformInvitesTable: {},
    userSessionsTable: {},
  };
});

import {
  issueWebAuthnChallenge,
  verifyAndStoreWebAuthnRegistration,
  verifyStoredWebAuthnAssertion,
} from "./platformWebAuthn.js";
import { generatePlatformToken } from "../middleware/security.js";
import { requirePiOperatorAdmin } from "../middleware/piOperatorAdmin.js";
import { macHubReadinessRouter } from "../routes/mac-hub-readiness.js";

function buildAuthData(rpId: string, flags: number, signCount: number): Buffer {
  const rpIdHash = createHash("sha256").update(rpId).digest();
  const buf = Buffer.alloc(37);
  rpIdHash.copy(buf, 0);
  buf[32] = flags;
  buf.writeUInt32BE(signCount, 33);
  return buf;
}

function buildClientData(type: "webauthn.create" | "webauthn.get", challenge: string, origin: string): Buffer {
  return Buffer.from(JSON.stringify({ type, challenge, origin }), "utf8");
}

describe("Offline WebAuthn / FIDO2 (YubiKey FIPS & Touch ID) + PCM Fresh-MFA Step-Up", () => {
  const userId = "33333333-3333-4333-8333-333333333333";
  const rpId = "127.0.0.1";
  const origin = "http://127.0.0.1:18080";

  beforeEach(() => {
    state.creds.clear();
    state.users.clear();
    state.users.set(userId, {
      id: userId,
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

  it("registers and verifies an ES256 (P-256 YubiKey) credential, rejects challenge replay, and detects signCount rollback", async () => {
    const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
    const spkiDer = publicKey.export({ format: "der", type: "spki" }) as Buffer;

    // 1. Register credential
    const regCh = issueWebAuthnChallenge({ userId, purpose: "register", rpId, expectedOrigin: origin });
    const regRes = await verifyAndStoreWebAuthnRegistration({
      userId,
      email: "kojie@guardianposse.com",
      role: "superAdmin",
      accessScope: "local",
      payload: {
        credentialId: "yubikey-fips-01",
        label: "YubiKey 5 FIPS",
        authenticatorKind: "Hardware-Key",
        clientDataJSON: buildClientData("webauthn.create", regCh.challenge, origin).toString("base64url"),
        authenticatorData: buildAuthData(rpId, 0x01 | 0x04, 1).toString("base64url"),
        publicKeySpki: spkiDer.toString("base64url"),
        publicKeyAlgorithm: -7,
      },
    });
    expect(regRes.ok).toBe(true);
    if (!regRes.ok) return;
    expect(regRes.crta.receipt).toBe("PWBA-CR");
    expect(regRes.crta.signed).toBe(true);

    // 2. Authenticate with signCount = 2 -> succeeds
    const authCh = issueWebAuthnChallenge({ userId, purpose: "authenticate", rpId, expectedOrigin: origin });
    const clientDataRaw = buildClientData("webauthn.get", authCh.challenge, origin);
    const authDataRaw = buildAuthData(rpId, 0x01 | 0x04, 2);
    const signedBytes = Buffer.concat([authDataRaw, createHash("sha256").update(clientDataRaw).digest()]);
    const sig = cryptoSign("sha256", signedBytes, privateKey);

    const authRes = await verifyStoredWebAuthnAssertion({
      userId,
      email: "kojie@guardianposse.com",
      role: "superAdmin",
      purpose: "authenticate",
      accessScope: "local",
      assertion: {
        credentialId: "yubikey-fips-01",
        clientDataJSON: clientDataRaw.toString("base64url"),
        authenticatorData: authDataRaw.toString("base64url"),
        signature: sig.toString("base64url"),
      },
    });
    expect(authRes.ok).toBe(true);
    if (!authRes.ok) return;
    expect(authRes.signCount).toBe(2);
    expect(authRes.crta.receipt).toBe("PWBA-CR");

    // 3. Replaying the exact same assertion/challenge is rejected (IA.L2-3.5.4)
    const replayRes = await verifyStoredWebAuthnAssertion({
      userId,
      email: "kojie@guardianposse.com",
      role: "superAdmin",
      purpose: "authenticate",
      accessScope: "local",
      assertion: {
        credentialId: "yubikey-fips-01",
        clientDataJSON: clientDataRaw.toString("base64url"),
        authenticatorData: authDataRaw.toString("base64url"),
        signature: sig.toString("base64url"),
      },
    });
    expect(replayRes.ok).toBe(false);
    if (!replayRes.ok) expect(replayRes.reason).toBe("invalid_or_expired_challenge");

    // 4. Fresh challenge with rolled-back signCount = 2 (<= stored 2) -> clone detected!
    const cloneCh = issueWebAuthnChallenge({ userId, purpose: "authenticate", rpId, expectedOrigin: origin });
    const cloneClientData = buildClientData("webauthn.get", cloneCh.challenge, origin);
    const cloneAuthData = buildAuthData(rpId, 0x01 | 0x04, 2);
    const cloneSigned = Buffer.concat([cloneAuthData, createHash("sha256").update(cloneClientData).digest()]);
    const cloneSig = cryptoSign("sha256", cloneSigned, privateKey);

    const cloneRes = await verifyStoredWebAuthnAssertion({
      userId,
      email: "kojie@guardianposse.com",
      role: "superAdmin",
      purpose: "authenticate",
      accessScope: "local",
      assertion: {
        credentialId: "yubikey-fips-01",
        clientDataJSON: cloneClientData.toString("base64url"),
        authenticatorData: cloneAuthData.toString("base64url"),
        signature: cloneSig.toString("base64url"),
      },
    });
    expect(cloneRes.ok).toBe(false);
    if (!cloneRes.ok) {
      expect(cloneRes.reason).toBe("webauthn_sign_count_rollback");
      expect(cloneRes.crta.event).toBe("clone_detected");
    }
  });

  it("enforces fresh MFA step-up TTL on Pi/PCM privileged operator middleware when PLATFORM_ENFORCE_CMMC_MFA=1", () => {
    const staleMfaToken = generatePlatformToken(userId, "kojie@guardianposse.com", "Kojie", "superAdmin", {
      verified: true,
      method: "WebAuthn:Hardware-Key",
      verifiedAt: new Date(Date.now() - 30 * 60 * 1000).toISOString(), // 30m ago (> 15m default TTL)
      crtaTag: "stale-tag",
    });
    const freshMfaToken = generatePlatformToken(userId, "kojie@guardianposse.com", "Kojie", "superAdmin", {
      verified: true,
      method: "WebAuthn:Hardware-Key",
      verifiedAt: new Date().toISOString(),
      crtaTag: "fresh-tag",
    });

    process.env.PLATFORM_ENFORCE_CMMC_MFA = "1";
    try {
      const makeRes = () => {
        const r: any = { statusCode: 200, body: null };
        r.status = (c: number) => {
          r.statusCode = c;
          return r;
        };
        r.json = (b: unknown) => {
          r.body = b;
          return r;
        };
        return r;
      };

      const staleReq: any = {
        headers: { authorization: `Bearer ${staleMfaToken}` },
        socket: { remoteAddress: "127.0.0.1" },
      };
      const staleRes = makeRes();
      let stalePassed = false;
      requirePiOperatorAdmin(staleReq, staleRes, () => {
        stalePassed = true;
      });
      expect(stalePassed).toBe(false);
      expect(staleRes.statusCode).toBe(403);
      expect(staleRes.body.error).toBe("platform_mfa_stepup_required");

      const freshReq: any = {
        headers: { authorization: `Bearer ${freshMfaToken}` },
        socket: { remoteAddress: "127.0.0.1" },
      };
      const freshRes = makeRes();
      let freshPassed = false;
      requirePiOperatorAdmin(freshReq, freshRes, () => {
        freshPassed = true;
      });
      expect(freshPassed).toBe(true);
    } finally {
      delete process.env.PLATFORM_ENFORCE_CMMC_MFA;
    }
  });
});

describe("Mac Hub /mission-auth with real Ed25519 Touch ID Biometric WebAuthn", () => {
  let server: Server;
  let baseUrl = "";
  const operatorId = "44444444-4444-4444-8444-444444444444";

  beforeAll(async () => {
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      (req as any).verifiedIsAdmin = true;
      (req as any).verifiedEmail = "kojie@guardianposse.com";
      next();
    });
    app.use("/readiness", macHubReadinessRouter);
    server = createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address();
    if (!addr || typeof addr === "string") throw new Error("Failed to bind");
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    if (server?.listening) {
      await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
    }
  });

  beforeEach(() => {
    state.creds.clear();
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

  it("issues a mission-auth challenge and verifies a real Ed25519 Biometric assertion with UV flag", async () => {
    const { publicKey, privateKey } = generateKeyPairSync("ed25519");
    const spkiDer = publicKey.export({ format: "der", type: "spki" }) as Buffer;
    const origin = baseUrl;
    const rpId = "127.0.0.1";

    // Register Touch ID biometric credential
    const regCh = issueWebAuthnChallenge({ userId: operatorId, purpose: "register", rpId, expectedOrigin: origin });
    const reg = await verifyAndStoreWebAuthnRegistration({
      userId: operatorId,
      email: "kojie@guardianposse.com",
      role: "superAdmin",
      accessScope: "local",
      payload: {
        credentialId: "mac-touchid-01",
        label: "MacBook Pro Touch ID",
        authenticatorKind: "Biometric",
        clientDataJSON: buildClientData("webauthn.create", regCh.challenge, origin).toString("base64url"),
        authenticatorData: buildAuthData(rpId, 0x01 | 0x04, 0).toString("base64url"),
        publicKeySpki: spkiDer.toString("base64url"),
        publicKeyAlgorithm: -8,
      },
    });
    expect(reg.ok).toBe(true);

    // Request mission-auth challenge via HTTP
    const chRes = await fetch(`${baseUrl}/readiness/mission-auth/challenge`, {
      method: "POST",
      headers: { "content-type": "application/json", origin },
      body: JSON.stringify({ operatorId }),
    });
    expect(chRes.status).toBe(200);
    const chBody = await chRes.json();
    expect(typeof chBody.challenge).toBe("string");

    // Sign mission-auth assertion with Ed25519 + UP|UV flags
    const clientDataRaw = buildClientData("webauthn.get", chBody.challenge, origin);
    const authDataRaw = buildAuthData(rpId, 0x01 | 0x04, 0);
    const signedBytes = Buffer.concat([authDataRaw, createHash("sha256").update(clientDataRaw).digest()]);
    const sig = cryptoSign(null, signedBytes, privateKey);

    const authRes = await fetch(`${baseUrl}/readiness/mission-auth`, {
      method: "POST",
      headers: { "content-type": "application/json", origin },
      body: JSON.stringify({
        operatorId,
        mfaMethod: "Biometric",
        assertion: {
          credentialId: "mac-touchid-01",
          clientDataJSON: clientDataRaw.toString("base64url"),
          authenticatorData: authDataRaw.toString("base64url"),
          signature: sig.toString("base64url"),
        },
      }),
    });
    expect(authRes.status).toBe(200);
    const authBody = await authRes.json();
    expect(authBody.ok).toBe(true);
    expect(authBody.receipt).toBe("MORI-CR");
    expect(authBody.mfaMethod).toBe("Biometric");
    expect(authBody.mfaReceipt.receipt).toBe("PWBA-CR");
    expect(authBody.mfaReceipt.userVerified).toBe(true);
    expect(authBody.mfaReceipt.signed).toBe(true);
  });
});
