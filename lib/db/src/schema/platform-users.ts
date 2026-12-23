/**
 * Platform User Identity — local account system for offline / air-gapped deployments.
 *
 * Works in parallel with Clerk:
 *   - Cloud-connected customers: Clerk JWT (existing path, unchanged)
 *   - Offline / Pi / customer-owned Hub: platform JWT from this table
 *
 * The first user is created via POST /api/platform/setup (no auth required if
 * the table is empty — first-boot setup wizard).  Subsequent users are created
 * via invite tokens.
 *
 * Roles (least → most privilege):
 *   viewer     — read-only access to dashboards and evidence packages
 *   operator   — can run compliance checks, view all data, submit evidence
 *   admin      — can invite/deactivate users, manage roles below admin
 *   superAdmin — full control including deactivating other admins; only the
 *                first user on a fresh deployment is superAdmin by default
 */
import { pgTable, text, timestamp, boolean, uuid, integer, bigint, jsonb } from "drizzle-orm/pg-core";

export const platformUsersTable = pgTable("platform_users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  /** scrypt hash: "<hex-salt>:<hex-derived-key>" */
  passwordHash: text("password_hash").notNull(),
  /** viewer | operator | admin | superAdmin */
  role: text("role").notNull().default("operator"),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  lastLoginAt: timestamp("last_login_at"),
  /** email of the admin who provisioned this account (null = self-registered at first boot) */
  createdBy: text("created_by"),
  /** Offline RFC 6238 TOTP MFA (CMMC Level 2 IA.L2-3.5.3) */
  mfaEnabled: boolean("mfa_enabled").notNull().default(false),
  /** AES-256-GCM envelope: "v1:<iv>:<tag>:<ciphertext>" */
  mfaSecretEncrypted: text("mfa_secret_encrypted"),
  mfaEnrolledAt: timestamp("mfa_enrolled_at"),
  /** Last accepted 30s TOTP counter step to prevent replay */
  mfaLastUsedStep: bigint("mfa_last_used_step", { mode: "number" }),
  /** Salted SHA-256 hashes of remaining single-use offline recovery codes */
  mfaRecoveryHashes: jsonb("mfa_recovery_hashes").$type<string[]>().notNull().default([]),
  mfaFailedAttempts: integer("mfa_failed_attempts").notNull().default(0),
  mfaLockedUntil: timestamp("mfa_locked_until"),
});

export const platformInvitesTable = pgTable("platform_invites", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull(),
  /** viewer | operator | admin */
  role: text("role").notNull().default("operator"),
  /** sha256 of the 32-byte random invite token; plaintext is sent to the invitee */
  tokenHash: text("token_hash").notNull().unique(),
  createdBy: text("created_by").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  usedAt: timestamp("used_at"),
});

/**
 * Offline TOTP MFA state for platform_users (CMMC IA.L2-3.5.3 / IA.L2-3.5.4).
 * Secret is stored AES-256-GCM encrypted at rest via dbCrypto.ts; lastUsedStep
 * enforces atomic replay resistance so no 6-digit code can be accepted twice.
 */
export const platformUserMfaTable = pgTable("platform_user_mfa", {
  userId: uuid("user_id").primaryKey(),
  method: text("method").notNull().default("TOTP"),
  secretCiphertext: text("secret_ciphertext").notNull(),
  enabled: boolean("enabled").notNull().default(false),
  enrolledAt: timestamp("enrolled_at").defaultNow().notNull(),
  verifiedAt: timestamp("verified_at"),
  lastUsedStep: bigint("last_used_step", { mode: "number" }),
  failedAttempts: integer("failed_attempts").notNull().default(0),
  lockedUntil: timestamp("locked_until"),
  lastCrtaTag: text("last_crta_tag"),
});

/**
 * Offline WebAuthn / FIDO2 credentials (YubiKey FIPS, macOS Touch ID) for
 * platform_users (CMMC IA.L2-3.5.3 / IA.L2-3.5.4). Stores only the verified
 * SPKI public key PEM and monotonic sign_count for clone/replay detection.
 */
export const platformUserWebAuthnTable = pgTable("platform_user_webauthn_credentials", {
  credentialId: text("credential_id").primaryKey(),
  userId: uuid("user_id").notNull(),
  label: text("label").notNull(),
  /** Hardware-Key | Biometric */
  authenticatorKind: text("authenticator_kind").notNull().default("Hardware-Key"),
  publicKeyPem: text("public_key_pem").notNull(),
  /** COSE algorithm id: -7 (ES256), -8 (EdDSA), -257 (RS256) */
  coseAlg: integer("cose_alg").notNull().default(-7),
  signCount: bigint("sign_count", { mode: "number" }).notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  lastUsedAt: timestamp("last_used_at"),
  lastCrtaTag: text("last_crta_tag"),
});
