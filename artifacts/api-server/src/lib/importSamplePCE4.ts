/**
 * Idempotent boot-time import of the "Project Controls Engineer 4" scout
 * + its 11 dev-discovered Apollo contacts + 11 draft messages.
 *
 * The data was captured from the dev DB (see sample-pce4-seed.json) so the
 * same 11 EVMS specialists at NNSA, DCMA, Savannah River, etc. show up in
 * production without burning a second Apollo `mixed_people/api_search` call.
 *
 * Skip conditions (any one bails out as a no-op):
 *   - A sequence named "Project Controls Engineer 4" already exists.
 *
 * On import we let Postgres auto-assign new ids (so we never collide with
 * prod's existing sequences/contacts/messages). The old → new id map is
 * built in-process and used to rewrite each message's `sequence_id` and
 * `contact_id` foreign keys before insert.
 *
 * Contacts are deduplicated against existing prod rows by (lower(email))
 * when an email is present — if a person with the same address already
 * exists we reuse that id rather than creating a duplicate.
 */

import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

type SeedSeq = {
  id: number;
  name: string;
  role_title: string;
  brief: string;
  requirements: string | null;
  weights_json: unknown;
  tags_json: unknown;
  status: string;
  created_by: string | null;
  bem_classification_json: unknown;
  bem_cell_weights_json: unknown;
};

type SeedContact = {
  id: number;
  full_name: string;
  first_name: string | null;
  last_name: string | null;
  title: string | null;
  email: string | null;
  phone: string | null;
  linkedin_url: string | null;
  company_name: string | null;
  location: string | null;
  source: string | null;
  external_id: string | null;
  email_confidence: number | null;
  enrichment_raw: unknown;
  owner_email: string | null;
};

type SeedMessage = {
  id: number;
  sequence_id: number;
  contact_id: number;
  channel: string;
  subject: string | null;
  body_md: string | null;
  body_html: string | null;
  status: string;
  candidate_score: number | null;
  approved_by: string | null;
  approved_at: string | null;
  sent_at: string | null;
  resend_message_id: string | null;
  failure_reason: string | null;
  in_reply_to_id: string | null;
  gmail_uid: string | null;
};

type SeedPayload = { seq: SeedSeq; contacts: SeedContact[]; messages: SeedMessage[] };

function loadPayload(): SeedPayload | null {
  // Resolve sample-pce4-seed.json next to this compiled file. We try several
  // candidates because tsx (dev) and the bundled dist (prod) put us in
  // different parents — same trick used by ingest-jd-knowledge.ts.
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    join(here, "sample-pce4-seed.json"),
    join(here, "..", "lib", "sample-pce4-seed.json"),
    join(here, "..", "..", "src", "lib", "sample-pce4-seed.json"),
    join(process.cwd(), "src", "lib", "sample-pce4-seed.json"),
    join(process.cwd(), "artifacts", "api-server", "src", "lib", "sample-pce4-seed.json"),
  ];
  for (const p of candidates) {
    if (existsSync(p)) {
      try {
        return JSON.parse(readFileSync(p, "utf8")) as SeedPayload;
      } catch (err) {
        console.error(`[import-pce4] failed to parse ${p}:`, err);
        return null;
      }
    }
  }
  console.warn("[import-pce4] sample-pce4-seed.json not found in any expected location");
  return null;
}

export async function importSamplePCE4(): Promise<{ status: "skipped" | "imported"; seqId?: number; contacts?: number; messages?: number; reason?: string }> {
  const payload = loadPayload();
  if (!payload) return { status: "skipped", reason: "payload_missing" };

  const { seq, contacts, messages } = payload;

  // Idempotency: bail out if the scout already exists by name.
  const existing = await db.execute<{ id: number }>(sql`
    SELECT id FROM recruiter_sequences WHERE name = ${seq.name} LIMIT 1
  `);
  const existingRows = (existing as { rows?: { id: number }[] }).rows ?? (existing as unknown as { id: number }[]);
  if (Array.isArray(existingRows) && existingRows.length > 0) {
    return { status: "skipped", reason: "sequence_exists", seqId: existingRows[0].id };
  }

  // Insert sequence
  const seqInsert = await db.execute<{ id: number }>(sql`
    INSERT INTO recruiter_sequences
      (name, role_title, brief, requirements, weights_json, tags_json, status,
       created_by, bem_classification_json, bem_cell_weights_json)
    VALUES (
      ${seq.name}, ${seq.role_title}, ${seq.brief}, ${seq.requirements},
      ${JSON.stringify(seq.weights_json ?? {})}::jsonb,
      ${JSON.stringify(seq.tags_json ?? [])}::jsonb,
      ${seq.status}, ${seq.created_by},
      ${JSON.stringify(seq.bem_classification_json ?? {})}::jsonb,
      ${JSON.stringify(seq.bem_cell_weights_json ?? {})}::jsonb
    ) RETURNING id
  `);
  const seqRows = (seqInsert as { rows?: { id: number }[] }).rows ?? (seqInsert as unknown as { id: number }[]);
  const newSeqId = seqRows[0].id;

  // Insert each contact. Dedupe by email when present — if a prod row already
  // owns that address we reuse its id instead of inserting a duplicate (the
  // `email` column has no unique index but mailing twice from one address
  // would be embarrassing).
  const contactIdMap = new Map<number, number>();
  for (const c of contacts) {
    let newId: number | null = null;
    if (c.email) {
      const dup = await db.execute<{ id: number }>(sql`
        SELECT id FROM recruiting_contacts WHERE lower(email) = lower(${c.email}) LIMIT 1
      `);
      const dupRows = (dup as { rows?: { id: number }[] }).rows ?? (dup as unknown as { id: number }[]);
      if (Array.isArray(dupRows) && dupRows.length > 0) newId = dupRows[0].id;
    }
    if (newId === null) {
      const ins = await db.execute<{ id: number }>(sql`
        INSERT INTO recruiting_contacts
          (full_name, first_name, last_name, title, email, phone, linkedin_url,
           company_name, location, source, external_id, email_confidence,
           enrichment_raw, owner_email)
        VALUES (
          ${c.full_name}, ${c.first_name}, ${c.last_name}, ${c.title},
          ${c.email}, ${c.phone}, ${c.linkedin_url}, ${c.company_name},
          ${c.location}, ${c.source}, ${c.external_id}, ${c.email_confidence},
          ${c.enrichment_raw === null ? null : JSON.stringify(c.enrichment_raw)}::jsonb,
          ${c.owner_email}
        ) RETURNING id
      `);
      const insRows = (ins as { rows?: { id: number }[] }).rows ?? (ins as unknown as { id: number }[]);
      newId = insRows[0].id;
    }
    contactIdMap.set(c.id, newId);
  }

  // Insert messages with remapped foreign keys.
  let inserted = 0;
  for (const m of messages) {
    const newCid = contactIdMap.get(m.contact_id);
    if (!newCid) continue; // shouldn't happen — every message's contact was in the contacts list
    await db.execute(sql`
      INSERT INTO recruiter_messages
        (sequence_id, contact_id, channel, subject, body_md, body_html, status,
         candidate_score, approved_by, approved_at, sent_at, resend_message_id,
         failure_reason, in_reply_to_id, gmail_uid)
      VALUES (
        ${newSeqId}, ${newCid}, ${m.channel}, ${m.subject}, ${m.body_md},
        ${m.body_html}, ${m.status}, ${m.candidate_score}, ${m.approved_by},
        ${m.approved_at ? new Date(m.approved_at) : null},
        ${m.sent_at ? new Date(m.sent_at) : null},
        ${m.resend_message_id}, ${m.failure_reason}, ${m.in_reply_to_id}, ${m.gmail_uid}
      )
    `);
    inserted += 1;
  }

  return { status: "imported", seqId: newSeqId, contacts: contactIdMap.size, messages: inserted };
}
