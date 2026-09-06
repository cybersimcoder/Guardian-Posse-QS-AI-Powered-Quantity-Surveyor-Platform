import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("CMMC source custody upgrade shape", () => {
  it("adds nullable framework custody metadata and a separate source table without mutating legacy rows", () => {
    const schema = fs.readFileSync(path.resolve("../../lib/db/src/schema/compliance-foundation.ts"), "utf8");
    const framework = schema.slice(schema.indexOf("export const complianceFrameworkVersionsTable"), schema.indexOf("export const complianceFrameworkSourceObjectsTable"));
    for (const field of ["importedBy", "reverifiedBy", "approvedBy", "lastReverifiedAt", "approvedAt"]) {
      expect(framework).toMatch(new RegExp(`${field}: timestamp|${field}: text`));
    }
    expect(framework).not.toMatch(/importedBy: text\([^)]*\)\.notNull|reverifiedBy: text\([^)]*\)\.notNull|approvedBy: text\([^)]*\)\.notNull/);
    expect(schema).toContain('pgTable("compliance_framework_source_objects"');
    expect(schema).not.toContain("update(complianceFrameworkVersionsTable).set({ authoritativeLocalSource: true");
  });
});