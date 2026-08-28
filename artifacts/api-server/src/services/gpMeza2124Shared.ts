/**
 * Shared primitives for the GP-MEZA-21 through GP-MEZA-24 proof harness.
 *
 * These are technical verification records, not legal patentability findings
 * or compliance certifications. Retention is deliberately bounded so a live
 * keyed caller cannot turn the proof surface into an unbounded memory sink.
 */

import { createHash } from "node:crypto";

export const MEZA_EXECUTION_HONESTY =
  "Bounded process-lifetime host proof state only; not a durable authorization ledger, restart-survival claim, MCU/on-target timing, WCET, footprint, certification, compliance certification, patentability, novelty, non-obviousness, or filing-status evidence." as const;

export const GENESIS_HASH = "0".repeat(64);

export function canonicalJson(value: unknown): string {
  const normalize = (entry: unknown): unknown => {
    if (Array.isArray(entry)) return entry.map(normalize);
    if (entry && typeof entry === "object") {
      return Object.fromEntries(
        Object.entries(entry as Record<string, unknown>)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([key, child]) => [key, normalize(child)]),
      );
    }
    return entry;
  };
  return JSON.stringify(normalize(value));
}

export function digest(value: unknown): string {
  return createHash("sha256").update(canonicalJson(value)).digest("hex");
}

export const MEZA_FILING_INPUTS = {
  "GP-MEZA-21": {
    sourcePath: "patent-filing/applications/gp-meza-21-graph-network-provenance.md",
    sourceSha256: "bda843c047435472746fbffc4e7c21f1176f6e817656f5726a6eef368aea6c95",
    mechanismRevision: "gp-meza-21-path-provenance/v1",
  },
  "GP-MEZA-22": {
    sourcePath: "patent-filing/applications/gp-meza-22-egress-route-selector.md",
    sourceSha256: "f925bdad7f9e0cba90bd58ca4a4ea4d604ee21e6e3b248a9d570375206b25402",
    mechanismRevision: "gp-meza-22-egress-selector/v1",
  },
  "GP-MEZA-23": {
    sourcePath: "patent-filing/applications/gp-meza-23-network-twin-reconciliation.md",
    sourceSha256: "277424786fbd9b318b5be9f22e9691b4b7d0a2883d08e3e19ea74158ab800b95",
    mechanismRevision: "gp-meza-23-network-twin/v1",
  },
  "GP-MEZA-24": {
    sourcePath: "patent-filing/applications/gp-meza-24-network-trust-handoff.md",
    sourceSha256: "12c019450dcf208453f3702a76159c1cf9c62a113d32a06ab9587a8e35c769ac",
    mechanismRevision: "gp-meza-24-trust-handoff/v1",
  },
} as const;

export type MezaDocket = keyof typeof MEZA_FILING_INPUTS;

export function mezaCandidateBindingDigest(docket: MezaDocket): string {
  return digest({ docket, ...MEZA_FILING_INPUTS[docket] });
}

export function verifyMezaCandidateBinding(
  docket: MezaDocket,
  candidateBindingDigest: string,
): boolean {
  return candidateBindingDigest === mezaCandidateBindingDigest(docket);
}

export class BoundedReceipts<T extends { receiptHash: string }> {
  private readonly items: T[] = [];
  private sequence = 1;

  constructor(private readonly maxItems = 256) {}

  append(factory: (sequence: number, previousReceiptHash: string) => T): T {
    const item = factory(
      this.sequence++,
      this.items.at(-1)?.receiptHash ?? GENESIS_HASH,
    );
    this.items.push(item);
    if (this.items.length > this.maxItems) {
      this.items.splice(0, this.items.length - this.maxItems);
    }
    return item;
  }

  all(): readonly T[] {
    return this.items;
  }

  findReceipt(receiptHash: string): T | undefined {
    return this.items.find((item) => item.receiptHash === receiptHash);
  }
}

export function boundedSetAdd(
  set: Set<string>,
  order: string[],
  value: string,
  maxItems: number,
): void {
  if (set.has(value)) return;
  set.add(value);
  order.push(value);
  while (order.length > maxItems) {
    const evicted = order.shift();
    if (evicted) set.delete(evicted);
  }
}

/**
 * Fixed-memory, fail-closed identifier reservation.
 *
 * Hash collisions may reject a fresh identifier, but a previously reserved
 * identifier cannot become available again when its larger payload is evicted.
 */
export class BoundedIdReservation {
  private readonly bits: Uint8Array;

  constructor(private readonly bitCount = 65_536) {
    if (!Number.isInteger(bitCount) || bitCount < 64) {
      throw new Error("BoundedIdReservation requires at least 64 bits");
    }
    this.bits = new Uint8Array(Math.ceil(bitCount / 8));
  }

  private indices(value: string): number[] {
    const bytes = createHash("sha256").update(value).digest();
    return [0, 4, 8, 12].map(
      (offset) => bytes.readUInt32BE(offset) % this.bitCount,
    );
  }

  has(value: string): boolean {
    return this.indices(value).every(
      (index) => (this.bits[Math.floor(index / 8)] & (1 << (index % 8))) !== 0,
    );
  }

  reserve(value: string): boolean {
    const indices = this.indices(value);
    if (
      indices.every(
        (index) => (this.bits[Math.floor(index / 8)] & (1 << (index % 8))) !== 0,
      )
    ) {
      return false;
    }
    for (const index of indices) {
      this.bits[Math.floor(index / 8)] |= 1 << (index % 8);
    }
    return true;
  }
}