import { createHash } from "node:crypto";

export interface CrmAuditChainEntry {
  id: number;
  action: string;
  entityType: string;
  entityId: number;
  actorLabel: string;
  payload: unknown;
  sha256Hash: string;
  prevHash: string | null;
  chainPosition: number;
}

function normalizeForHash(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalizeForHash);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
        .map(([key, child]) => [key, normalizeForHash(child)]),
    );
  }
  return value;
}

function canonicalJson(value: unknown): string {
  // Match PostgreSQL JSONB semantics first: Date.toJSON(), omitted undefined
  // object members, and nulls for undefined array slots. Then canonicalize
  // object keys independently of locale.
  const jsonCompatible = JSON.parse(JSON.stringify(value));
  return JSON.stringify(normalizeForHash(jsonCompatible));
}

export function hashCrmAuditEntry(entry: Omit<CrmAuditChainEntry, "id" | "sha256Hash">): string {
  const content = {
    version: 2,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId,
    actorLabel: entry.actorLabel,
    payload: entry.payload,
    prevHash: entry.prevHash,
    chainPosition: entry.chainPosition,
  };
  const digest = createHash("sha256").update(canonicalJson(content)).digest("hex");
  return `sha256:v2:${digest}`;
}

export interface CrmAuditVerification {
  status: "valid" | "valid_with_legacy_unverified" | "invalid";
  valid: boolean;
  structurallyValid: boolean;
  cryptographicallyAuthenticated: false;
  entriesChecked: number;
  legacyUnverifiableEntries: number;
  verifiedV2Entries: number;
  firstBrokenEntryId: number | null;
  prefixAnchored: boolean;
  truncated: boolean;
}

/**
 * The original CRM SHA-256 entries were unkeyed and serialized before their
 * JSONB payloads were persisted. PostgreSQL may reorder JSON object keys, so
 * they cannot safely be re-hashed from the stored representation. Treat those
 * records as legacy/unverifiable instead of claiming they passed verification.
 */
export function verifyCrmAuditChain(
  entries: CrmAuditChainEntry[],
  truncated = false,
): CrmAuditVerification {
  let legacyUnverifiableEntries = 0;
  let verifiedV2Entries = 0;
  let firstBrokenEntryId: number | null = null;

  const fail = (entry: CrmAuditChainEntry) => {
    if (firstBrokenEntryId === null) firstBrokenEntryId = entry.id;
  };

  const first = entries[0];
  const prefixAnchored = !first || (first.chainPosition === 0 && first.prevHash === null);

  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index];
    const prior = entries[index - 1];
    if (prior && (entry.prevHash !== prior.sha256Hash || entry.chainPosition !== prior.chainPosition + 1)) {
      fail(entry);
    }

    if (entry.sha256Hash.startsWith("sha256:v2:")) {
      if (hashCrmAuditEntry(entry) !== entry.sha256Hash) fail(entry);
      else verifiedV2Entries += 1;
    } else if (/^sha256:[0-9a-f]{64}$/.test(entry.sha256Hash)) {
      legacyUnverifiableEntries += 1;
    } else {
      fail(entry);
    }
  }

  if (!prefixAnchored && first) fail(first);
  const structurallyValid = firstBrokenEntryId === null && !truncated;
  const valid = structurallyValid && legacyUnverifiableEntries === 0;
  return {
    status: !structurallyValid
      ? "invalid"
      : legacyUnverifiableEntries > 0
        ? "valid_with_legacy_unverified"
        : "valid",
    valid,
    structurallyValid,
    cryptographicallyAuthenticated: false,
    entriesChecked: entries.length,
    legacyUnverifiableEntries,
    verifiedV2Entries,
    firstBrokenEntryId,
    prefixAnchored,
    truncated,
  };
}