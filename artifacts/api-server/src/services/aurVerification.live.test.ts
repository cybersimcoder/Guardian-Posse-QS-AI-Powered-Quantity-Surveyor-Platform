/** Real PostgreSQL, transaction-local table clones and fixture secrets only. No customer evidence is changed. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { ensureAuditEvidenceSchema } from "./auditEvidenceSchema.js";
import { recordAuditEventInTransaction } from "./auditTrailReceipt.js";
import { captureAurVerificationBundleInTransaction } from "./aurVerification.js";
import { configurationFromEnvironment, verifyAurBundle, sha256 } from "@workspace/governance-documents/aur-integrity";
const A = "aur-public-development-fixture-a".repeat(2), B = "aur-public-development-fixture-b".repeat(2);
const fixture = { eventType: "data_access" as const, actor: "aur-fixture@example.invalid",
  resourceId: "isolated-fixture", actionSummaryHash: sha256("fixture"), outcome: "success" as const };
const enabled = process.env.REPLIT_DEPLOYMENT !== "1" && !!process.env.DATABASE_URL;
describe.runIf(enabled)("AUR native-writer PostgreSQL qualification (not hardware acceptance)", () => {
  afterEach(() => vi.unstubAllEnvs());
  async function isolated(run: (tx: Parameters<Parameters<typeof db.transaction>[0]>[0]) => Promise<void>) {
    await ensureAuditEvidenceSchema();
    await db.transaction(async tx => {
      await tx.execute(sql`CREATE TEMP TABLE audit_trail_receipts (LIKE public.audit_trail_receipts INCLUDING ALL) ON COMMIT DROP`);
      await tx.execute(sql`CREATE TEMP SEQUENCE aur_qualification_id`);
      await tx.execute(sql`ALTER SEQUENCE pg_temp.aur_qualification_id OWNED BY pg_temp.audit_trail_receipts.id`);
      await tx.execute(sql`ALTER TABLE pg_temp.audit_trail_receipts ALTER COLUMN id SET DEFAULT nextval('pg_temp.aur_qualification_id')`);
      await run(tx);
    });
  }
  function signing(key = A, id = "legacy", retired = "[]") {
    vi.stubEnv("COMPLIANCE_RECEIPT_KEY", key); vi.stubEnv("COMPLIANCE_RECEIPT_KEY_ID", id);
    vi.stubEnv("COMPLIANCE_RECEIPT_KEY_RING", retired); vi.stubEnv("COMPLIANCE_RECEIPT_LEGACY_KEY_ID", "legacy");
  }
  const verify = async (tx: Parameters<Parameters<typeof db.transaction>[0]>[0]) =>
    verifyAurBundle(await captureAurVerificationBundleInTransaction(tx), configurationFromEnvironment(process.env));
  it("reads across database pages, rotates keys, and verifies more than 1000 original receipts", async () => {
    signing();
    await isolated(async tx => {
      for (let n = 0; n < 1005; n++) await recordAuditEventInTransaction(tx, fixture);
      signing(B, "second", JSON.stringify([{ keyId: "legacy", key: A }]));
      const rotated = await recordAuditEventInTransaction(tx, fixture);
      expect(rotated).toMatchObject({ formatVersion: 2, keyed: true, keyId: "second", aurSerial: 1006 });
      const result = await verify(tx);
      expect(result).toMatchObject({ cryptographicallyValid: true, verifiedCount: 1006, count: 1006 });
      const bundle = await captureAurVerificationBundleInTransaction(tx);
      expect(verifyAurBundle(bundle, configurationFromEnvironment(process.env), result.snapshotDigest).completeForPinnedSnapshot).toBe(true);
      signing(B, "second"); expect((await verify(tx)).missingKeyCount).toBe(1005);
      signing(A, "legacy"); await expect(recordAuditEventInTransaction(tx, fixture)).rejects.toThrow("AUR_PREDECESSOR_KEY");
    });
  });
  it("retains unkeyed originals, signs a history snapshot and detects later modification", async () => {
    signing("");
    await isolated(async tx => {
      const original = await recordAuditEventInTransaction(tx, fixture);
      expect(original).toMatchObject({ keyed: false, aurTag: null, keyId: null });
      signing();
      const firstSigned = await recordAuditEventInTransaction(tx, fixture);
      expect(firstSigned?.prefixSnapshotDigest).toMatch(/^[a-f0-9]{64}$/);
      expect(await verify(tx)).toMatchObject({ verdict: "historical-gaps", unsignedCount: 1, verifiedCount: 1,
        authenticatedSuffixFromSerial: 2, authenticatedSuffixCount: 1 });
      await tx.execute(sql`UPDATE pg_temp.audit_trail_receipts SET actor='modified@example.invalid' WHERE aur_serial=1`);
      expect((await verify(tx)).verdict).toBe("invalid");
    });
  });
  it("does not sign using a verify-only retired key and rejects reused IDs with a different secret", async () => {
    signing();
    await isolated(async tx => {
      await recordAuditEventInTransaction(tx, fixture);
      signing(B); await expect(recordAuditEventInTransaction(tx, fixture)).rejects.toThrow("AUR_PREDECESSOR_KEY");
      signing("", "second", JSON.stringify([{ keyId: "legacy", key: A }]));
      expect(await recordAuditEventInTransaction(tx, fixture)).toMatchObject({ keyed: false, aurTag: null });
      signing(B, "second", JSON.stringify([{ keyId: "legacy", key: A }]));
      expect(await recordAuditEventInTransaction(tx, fixture)).toMatchObject({ keyed: true, keyId: "second" });
      expect(await verify(tx)).toMatchObject({ verdict: "historical-gaps", unsignedCount: 1, authenticatedSuffixFromSerial: 3 });
    });
  });
  it("rejects cycling back to an older key ID with a different secret", async () => {
    const C = "aur-public-development-fixture-c".repeat(2), D = "aur-public-development-fixture-d".repeat(2);
    signing();
    await isolated(async tx => {
      await recordAuditEventInTransaction(tx, fixture);
      signing(B, "second", JSON.stringify([{ keyId: "legacy", key: A }]));
      await recordAuditEventInTransaction(tx, fixture);
      signing(C, "third", JSON.stringify([{ keyId: "legacy", key: A }, { keyId: "second", key: B }]));
      await recordAuditEventInTransaction(tx, fixture);
      signing(D, "legacy", JSON.stringify([{ keyId: "second", key: B }, { keyId: "third", key: C }]));
      await expect(recordAuditEventInTransaction(tx, fixture)).rejects.toThrow("AUR_KEY_ID_REUSE");
      const bundle = await captureAurVerificationBundleInTransaction(tx);
      expect(bundle.receipts.length).toBe(3);
    });
  });
});
