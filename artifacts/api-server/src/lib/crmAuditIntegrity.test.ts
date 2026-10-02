import { describe, expect, it } from "vitest";
import {
  hashCrmAuditEntry,
  verifyCrmAuditChain,
  type CrmAuditChainEntry,
} from "./crmAuditIntegrity.js";

function entry(
  id: number,
  prevHash: string | null,
  chainPosition: number,
  overrides: Partial<CrmAuditChainEntry> = {},
): CrmAuditChainEntry {
  const fields = {
    action: "meeting.created",
    entityType: "meeting",
    entityId: 42,
    actorLabel: "operator@example.test",
    payload: { heldAt: "2025-03-04T12:00:00.000Z", title: "Review" },
    prevHash,
    chainPosition,
  };
  const combined = { ...fields, ...overrides };
  return {
    ...combined,
    id: overrides.id ?? id,
    sha256Hash: overrides.sha256Hash ?? hashCrmAuditEntry(combined),
  };
}

describe("CRM audit chain integrity", () => {
  it("verifies a complete, versioned chain and binds actor attribution", () => {
    const first = entry(1, null, 0);
    const second = entry(2, first.sha256Hash, 1, { entityId: 43 });

    expect(verifyCrmAuditChain([first, second])).toMatchObject({
      status: "valid",
      valid: true,
      structurallyValid: true,
      cryptographicallyAuthenticated: false,
      verifiedV2Entries: 2,
      legacyUnverifiableEntries: 0,
      prefixAnchored: true,
    });
    expect(hashCrmAuditEntry({ ...first, actorLabel: "other@example.test" })).not.toBe(first.sha256Hash);
  });

  it("hashes the JSONB representation of dates, undefined values, and reordered keys", () => {
    const base = {
      action: "meeting.updated",
      entityType: "meeting",
      entityId: 7,
      actorLabel: "operator@example.test",
      prevHash: null,
      chainPosition: 0,
    };
    const beforeInsert = {
      ...base,
      payload: {
        heldAt: new Date("2025-06-01T10:30:00.000Z"),
        optional: undefined,
        nested: { zulu: 1, alpha: 2 },
        list: [undefined, new Date("2025-06-01T10:30:00.000Z")],
      },
    };
    const afterJsonbRoundTrip = {
      ...base,
      payload: {
        list: [null, "2025-06-01T10:30:00.000Z"],
        nested: { alpha: 2, zulu: 1 },
        heldAt: "2025-06-01T10:30:00.000Z",
      },
    };

    expect(hashCrmAuditEntry(beforeInsert)).toBe(hashCrmAuditEntry(afterJsonbRoundTrip));
  });

  it("reports legacy hashes as unverifiable instead of rewriting or blessing them", () => {
    const legacyHash = `sha256:${"a".repeat(64)}`;
    const legacy: CrmAuditChainEntry = {
      id: 1,
      action: "meeting.created",
      entityType: "meeting",
      entityId: 42,
      actorLabel: "Guardian Posse CRM",
      payload: { title: "Review" },
      sha256Hash: legacyHash,
      prevHash: null,
      chainPosition: 0,
    };
    const next = entry(2, legacyHash, 1);

    expect(verifyCrmAuditChain([legacy, next])).toMatchObject({
      status: "valid_with_legacy_unverified",
      valid: false,
      structurallyValid: true,
      legacyUnverifiableEntries: 1,
      verifiedV2Entries: 1,
    });
  });

  it("detects tampering, broken links, position gaps, and incomplete prefixes", () => {
    const first = entry(1, null, 0);
    const second = entry(2, first.sha256Hash, 1, { entityId: 43 });
    const tampered = { ...second, payload: { title: "changed" } };

    expect(verifyCrmAuditChain([first, tampered]).status).toBe("invalid");
    expect(verifyCrmAuditChain([first, { ...second, prevHash: "wrong" }]).status).toBe("invalid");
    expect(verifyCrmAuditChain([first, { ...second, chainPosition: 3 }]).status).toBe("invalid");
    expect(verifyCrmAuditChain([second]).prefixAnchored).toBe(false);
    expect(verifyCrmAuditChain([first], true).status).toBe("invalid");
  });
});