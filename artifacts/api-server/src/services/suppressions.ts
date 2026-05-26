// ─────────────────────────────────────────────────────────────────────────────
//  suppressions.ts — the "do not contact" ledger
//
//  Every outbound send path (email, sms, voice) MUST call `isSuppressed`
//  before touching a provider API. The ledger is append-only so the
//  audit trail survives. Channel-scoped so a STOP-to-SMS does not also
//  block the email path, and vice versa.
//
//  Lookup is case-insensitive on the email side (Postgres `lower(email)`
//  partial unique index) and exact on phone (E.164 is already canonical).
//  A row with channel='all' matches every channel — used for hard blocks
//  (e.g. recruiter-marked "do not ever contact").
// ─────────────────────────────────────────────────────────────────────────────

import { db, recruitingSuppressionsTable } from "@workspace/db";
import { sql } from "drizzle-orm";

export type SuppressionChannel = "email" | "sms" | "voice" | "all";
export type SuppressionReason = "unsubscribe" | "bounce" | "complaint" | "manual" | "dnc" | "stop-keyword";
export type SuppressionSource = "unsubscribe-link" | "gmail-bounce" | "twilio-stop" | "manual" | "dnc-scrub";

export interface SuppressionLookup {
  email?: string | null;
  phone?: string | null;
  channel: SuppressionChannel;
}

/**
 * Returns true iff the address is suppressed on the requested channel
 * (or has a channel='all' record). Safe to call with nullable inputs —
 * a missing address simply can't be suppressed (there's nothing to match).
 */
export async function isSuppressed({ email, phone, channel }: SuppressionLookup): Promise<boolean> {
  const e = email ? email.trim().toLowerCase() : null;
  const p = phone ? phone.trim() : null;
  if (!e && !p) return false;
  // One query, OR'd across both keys. The (lower(email), channel) +
  // (phone, channel) partial unique indexes make each branch an index
  // probe rather than a scan.
  const rows = await db.execute(sql`
    SELECT 1 FROM recruiting_suppressions
    WHERE channel IN (${channel}, 'all')
      AND (
        (${e ?? null}::text IS NOT NULL AND lower(email) = ${e ?? null}::text)
        OR
        (${p ?? null}::text IS NOT NULL AND phone = ${p ?? null}::text)
      )
    LIMIT 1
  `);
  return rows.rows.length > 0;
}

export interface SuppressInput {
  email?: string | null;
  phone?: string | null;
  channel: SuppressionChannel;
  reason: SuppressionReason;
  source?: SuppressionSource;
  notes?: string | null;
  createdBy?: string | null;
}

/**
 * Idempotent insert. Relies on the partial unique indexes to no-op when
 * the same (address, channel) is suppressed twice — repeated unsubscribe
 * clicks, repeated bounces, etc. We return the row count so the caller
 * can distinguish "already suppressed" from "newly suppressed" when it
 * matters (e.g. audit logging).
 */
export async function suppress(input: SuppressInput): Promise<{ inserted: boolean }> {
  const e = input.email ? input.email.trim().toLowerCase() : null;
  const p = input.phone ? input.phone.trim() : null;
  if (!e && !p) {
    throw new Error("suppress: at least one of email/phone is required");
  }
  // Enforce exactly-one-address per suppression row. The ledger has TWO
  // partial unique indexes (email,channel) and (phone,channel) — a row
  // with both fields populated can collide with one index while the
  // ON CONFLICT clause targets only the other, raising "duplicate key".
  // Splitting into two single-address rows is both safer and clearer:
  // unsubscribe-link emits email-only; Twilio STOP emits phone-only;
  // manual recruiter dual-block emits two rows (one per channel/address)
  // so each can be independently rescinded.
  const results: { inserted: boolean }[] = [];
  if (e) {
    const r = await db.execute(sql`
      INSERT INTO recruiting_suppressions (email, phone, channel, reason, source, notes, created_by)
      VALUES (${e}, ${null}, ${input.channel}, ${input.reason}, ${input.source ?? "manual"}, ${input.notes ?? null}, ${input.createdBy ?? null})
      ON CONFLICT (lower(email), channel) WHERE email IS NOT NULL DO NOTHING
      RETURNING id
    `);
    results.push({ inserted: r.rows.length > 0 });
  }
  if (p) {
    const r = await db.execute(sql`
      INSERT INTO recruiting_suppressions (email, phone, channel, reason, source, notes, created_by)
      VALUES (${null}, ${p}, ${input.channel}, ${input.reason}, ${input.source ?? "manual"}, ${input.notes ?? null}, ${input.createdBy ?? null})
      ON CONFLICT (phone, channel) WHERE phone IS NOT NULL DO NOTHING
      RETURNING id
    `);
    results.push({ inserted: r.rows.length > 0 });
  }
  return { inserted: results.some((r) => r.inserted) };
}

/** Per-contact suppression list, ordered newest-first. UI helper. */
export async function listSuppressionsForAddress(opts: { email?: string | null; phone?: string | null }) {
  const e = opts.email ? opts.email.trim().toLowerCase() : null;
  const p = opts.phone ? opts.phone.trim() : null;
  if (!e && !p) return [] as Array<{ id: number; email: string | null; phone: string | null; channel: string; reason: string; source: string; createdAt: Date }>;
  const r = await db.execute(sql`
    SELECT id, email, phone, channel, reason, source, created_at AS "createdAt"
    FROM recruiting_suppressions
    WHERE (${e ?? null}::text IS NOT NULL AND lower(email) = ${e ?? null}::text)
       OR (${p ?? null}::text IS NOT NULL AND phone = ${p ?? null}::text)
    ORDER BY created_at DESC
    LIMIT 100
  `);
  return r.rows as Array<{ id: number; email: string | null; phone: string | null; channel: string; reason: string; source: string; createdAt: Date }>;
}

// Schema reference (lint sentinel so removing the import is caught by tsc).
// We import the table to ensure the module compiles in a context where
// the schema exists; queries here are raw SQL because of the partial-
// index conflict targets.
void recruitingSuppressionsTable;
