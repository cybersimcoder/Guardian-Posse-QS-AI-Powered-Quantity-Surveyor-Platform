import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { asc, eq } from "drizzle-orm";
import { complianceAuditLineageTable, db } from "@workspace/db";
import { appendComplianceAuditLineage } from "./complianceAuditLineage.js";

describe("canonical compliance lineage serialization", () => {
  it("uses a PostgreSQL transaction-scoped per-tenant advisory lock before reading the head", () => {
    const source = fs.readFileSync(path.resolve("src/services/complianceAuditLineage.ts"), "utf8");
    const lock = source.indexOf("pg_advisory_xact_lock");
    const head = source.indexOf(".orderBy(desc(complianceAuditLineageTable.id))");
    const insert = source.indexOf("tx.insert(complianceAuditLineageTable)");
    expect(lock).toBeGreaterThan(-1);
    expect(head).toBeGreaterThan(lock);
    expect(insert).toBeGreaterThan(head);
    expect(source).toContain("hashtextextended(${tenantId}");
    expect(source).toContain("lockComplianceAuditTenant(tx, input.tenantId)");
  });

  it("does not permit an unlocked alternate append implementation in broker or routes", () => {
    const route = fs.readFileSync(path.resolve("src/routes/compliance-foundation.ts"), "utf8");
    const broker = fs.readFileSync(path.resolve("src/services/nuclearEvidenceBroker.ts"), "utf8");
    expect(route).toContain("appendComplianceAuditLineage");
    expect(broker).toContain("appendComplianceAuditLineage");
    expect(route).not.toContain("previousEventSha256: previous?.eventSha256");
    expect(broker).not.toContain("previousEventSha256: previous?.eventSha256");
  });

  it.runIf(process.env.EPHEMERAL_DATABASE_TESTS === "1")("serializes parallel appends without forks", async () => {
    // A unique tenant is the disposable isolation boundary. Rows are retained:
    // append-only ledgers must never be deleted merely to clean up a test.
    const tenantId = `test-lineage-${crypto.randomUUID()}`;
    await Promise.all(Array.from({ length: 12 }, (_, i) => db.transaction(tx =>
      appendComplianceAuditLineage(tx, {
        tenantId, actorId: "test:parallel-writer", eventType: "test.append",
        entityType: "test", entityId: String(i), payload: { i },
      }),
    )));
    const rows = await db.select().from(complianceAuditLineageTable)
      .where(eq(complianceAuditLineageTable.tenantId, tenantId))
      .orderBy(asc(complianceAuditLineageTable.id));
    expect(rows).toHaveLength(12);
    expect(rows.filter(row => row.previousEventSha256 === null)).toHaveLength(1);
    expect(new Set(rows.map(row => row.previousEventSha256).filter(Boolean)).size).toBe(11);
    for (let i = 1; i < rows.length; i++) expect(rows[i].previousEventSha256).toBe(rows[i - 1].eventSha256);
  });
});