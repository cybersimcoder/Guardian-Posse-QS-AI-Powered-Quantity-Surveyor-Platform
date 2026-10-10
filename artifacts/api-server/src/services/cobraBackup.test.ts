import { describe, expect, it } from "vitest";
import { gzipSync } from "node:zlib";
import { parseCobraBackup, isCobraFilename } from "./cobraBackup.js";
import { cobraFixture, encodeCobraTable, parent } from "./cobraBackup.fixture.js";
import { CobraCompoundFile } from "./cobraCompoundFile.js";

describe("read-only Cobra backup import", () => {
  it("reads compound/ministream/gzip tables and imports parent costs without adding child budgets", () => {
    const parsed = parseCobraBackup(cobraFixture());
    expect(parsed.projectName).toBe("Synthetic project");
    expect(parsed.activities).toHaveLength(1);
    expect(parsed.source.workPackages).toBe(1);
    expect(parsed.activities[0]).toMatchObject({ activityId: "CA-1", budgetedCost: 100, actualCost: 5, originalDuration: 2 });
    expect(parsed.pattern).toMatchObject({ total_planned_cost: 100, spi: 2, cpi: 4, total_actual_duration_days: null });
    expect(parsed.source.sha256).toMatch(/^[a-f0-9]{64}$/);
  });
  it("preserves exact decimal evidence separately from numeric register values", () => {
    const decimal = "100.123456789012345678901";
    const parsed = parseCobraBackup(cobraFixture({ accounts: [{ ...parent, BAC: decimal }] }));
    expect(parsed.source.controlAccountMonetaryValues[0].BAC).toBe(decimal);
    expect(parsed.pattern.source_control_accounts[0].BAC).toBe(decimal);
  });
  it("does not expose configuration, address or manager values or invent schedule evidence", () => {
    const parsed = parseCobraBackup(cobraFixture());
    expect(JSON.stringify(parsed)).not.toContain("PRIVATE-");
    expect(parsed.activities[0]).toMatchObject({ predecessors: [], successors: [], isCritical: false });
    expect(parsed.activities[0]).not.toHaveProperty("optimisticDuration");
    expect(parsed.activities[0]).not.toHaveProperty("totalFloat");
    expect(parsed.pattern.activities[0].float_days).toBeNull();
    expect(parsed.warnings.join(" ")).toContain("not an approved forward schedule");
  });
  it("accepts case-insensitive Cobra backup filenames, not a general SQL backup parser", () => {
    expect(isCobraFilename("source.BKCP")).toBe(true);
    expect(isCobraFilename("source.bak")).toBe(true);
    expect(isCobraFilename("source.bkcp.exe")).toBe(false);
    expect(() => parseCobraBackup(Buffer.from("SQL Server backup"))).toThrow(/SQL Server/);
  });
  it("rejects malformed binary and gzip tables instead of falling back to CSV", () => {
    expect(() => parseCobraBackup(cobraFixture({ accountBytes: Buffer.from("id,name\n1,fake") }))).toThrow(/gzip/);
    expect(() => parseCobraBackup(cobraFixture({ accountBytes: encodeCobraTable(["WP", "WP"], []) }))).toThrow(/Duplicate/);
    expect(() => parseCobraBackup(cobraFixture({ accountBytes: encodeCobraTable(["UNDECLARED"], []) }))).toThrow(/undescribed/);
  });
  it("rejects missing parent/child discrimination, duplicate IDs and invalid financial values", () => {
    expect(() => parseCobraBackup(cobraFixture({ accountBytes: encodeCobraTable(["CAWPID"], [{ CAWPID: "1" }]) }))).toThrow(/discriminator/);
    expect(() => parseCobraBackup(cobraFixture({ accounts: [parent, parent] }))).toThrow(/duplicate/);
    expect(() => parseCobraBackup(cobraFixture({ accounts: [{ ...parent, BAC: "NaN" }] }))).toThrow(/monetary/);
    expect(() => parseCobraBackup(cobraFixture({ accounts: [{ ...parent, BAC: "" }] }))).toThrow(/missing BAC/);
  });
  it("rejects empty and multi-program backups and malformed calendar dates", () => {
    expect(() => parseCobraBackup(cobraFixture({ accounts: [] }))).toThrow(/no parent/);
    expect(() => parseCobraBackup(cobraFixture({ program: [] }))).toThrow(/metadata/);
    expect(() => parseCobraBackup(cobraFixture({ accounts: [{ ...parent, PFD: "20250230" }] }))).toThrow(/calendar date/);
    const multiple = cobraFixture();
    Buffer.from("PROGRAM_2\0", "utf16le").copy(multiple, 512 + 128);
    multiple.writeUInt16LE(20, 512 + 128 + 64);
    expect(() => parseCobraBackup(multiple)).toThrow(/exactly one project/);
  });
  it("bounds sector traversal and decompression on untrusted uploads", () => {
    const cycle = cobraFixture();
    cycle.writeUInt32LE(0, cycle.length - 512);
    expect(() => new CobraCompoundFile(cycle)).toThrow(/Cyclic/);
    const oversized = gzipSync(Buffer.alloc(32 * 1024 * 1024 + 1));
    expect(() => parseCobraBackup(cobraFixture({ accountBytes: oversized }))).toThrow();
    expect(() => new CobraCompoundFile(Buffer.alloc(50 * 1024 * 1024 + 1))).toThrow(/50 MiB/);
  });
});
