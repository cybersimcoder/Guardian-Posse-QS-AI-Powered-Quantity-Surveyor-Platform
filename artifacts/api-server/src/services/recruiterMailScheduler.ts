// ─────────────────────────────────────────────────────────────────────────────
//  recruiterMailScheduler.ts — polls Gmail INBOX every N minutes and turns
//  replies into pipeline-stage transitions.
//
//  Dedicated TALENT_SCOUT_GMAIL_* credentials, independent of shared Gmail.
//  Never substitutes the shared account or adopts its numeric IMAP positions.
//
//  Flow per poll:
//   1. Connect IMAP, open INBOX.
//   2. Pull messages with UID > durable watermark for this authenticated
//      inbox and UIDVALIDITY. The DB unique index on the namespaced
//      gmail_uid is the durable dedup.
//   3. Process oldest-first up to a per-poll cap so a burst > cap doesn't
//      cause permanent message loss (architect fix #2 — slice(-N) silently
//      skipped older messages forever).
//   4. For each message, parse headers + body and resolve the outbound it
//      replies to, in two stages:
//        (a) In-Reply-To header → recruiter_messages.resend_message_id (we
//            store Gmail Message-IDs in that column for Gmail-sent rows —
//            see gmailSend.ts). Covers clients that thread correctly.
//        (b) Sender fallback — if (a) misses, map the From: address to a
//            known recruiting_contacts row and attribute the inbound to
//            that contact's most-recent sent/replied outreach. Catches
//            candidates who reply by composing a NEW message (no/garbled
//            In-Reply-To), which (a) alone silently dropped.
//   5. On match: insert inbound row + flip outbound to 'replied' + bump
//      pipeline to 'replied' — all inside a single DB transaction so we
//      never end up with an inbound row but no pipeline transition
//      (architect fix #3).
//   6. On no match: skip silently (it's just inbox noise).
//
//  Honesty: this does not parse threads, doesn't dedupe quoted-reply text,
//  and doesn't handle bounces (DSN parsing is a separate problem). The
//  primary path detects first-party replies whose mail client honors
//  In-Reply-To (Gmail, Outlook, Apple Mail, most others). The sender
//  fallback is best-effort and intentionally conservative: it fires ONLY
//  for a From: address that already exists as a contact we have actually
//  emailed (a sent/replied outbound exists), so an unrelated note from a
//  known contact could in theory be attributed to their latest outreach —
//  an acceptable tradeoff versus silently losing warm replies.
// ─────────────────────────────────────────────────────────────────────────────

import {
  db,
  recruiterMessagesTable,
  recruitingContactsTable,
  recruitingPipelineStageEventsTable,
} from "@workspace/db";
import { eq, sql, and, inArray, desc } from "drizzle-orm";
import { ensureScoutPriorityTables } from "./scoutPriorities.js";
import { emitPersistedOutcome } from "./governedOutcomeEmitter.js";
import { candidateMailboxCredentials, candidateMailboxUidPrefix, candidateMailboxUidKey } from "./candidateMailbox.js";

const POLL_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes
const IMAP_HOST = "imap.gmail.com";
const IMAP_PORT = 993;
// Per-poll work cap. Older-first processing means this is a throughput
// limit, not a loss boundary — anything beyond gets picked up next tick.
const MAX_MESSAGES_PER_POLL = 100;

let pollTimer: NodeJS.Timeout | null = null;
let initialPollTimer: NodeJS.Timeout | null = null;
let pollInflight = false;
let lastSeenUid = 0;
let restoredMailboxPrefix: string | null = null;

function isConfigured(): boolean {
  return candidateMailboxCredentials() !== null;
}

function stripBrackets(id: string | null | undefined): string | null {
  if (!id) return null;
  return String(id).trim().replace(/^<|>$/g, "") || null;
}

function extractBodyText(parsed: any): string {
  if (typeof parsed?.text === "string" && parsed.text.length > 0) return parsed.text;
  const html = typeof parsed?.html === "string" ? parsed.html : "";
  if (html) return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return "";
}

/**
 * Restore only the authenticated mailbox's UIDVALIDITY namespace. Legacy
 * numeric UIDs remain untouched and cannot establish this mailbox's position.
 * A failed read aborts the poll and is retried, never treated as restoration.
 */
async function restoreWatermark(prefix: string): Promise<void> {
  if (restoredMailboxPrefix === prefix) return;
  lastSeenUid = 0;
  restoredMailboxPrefix = null;
  const result = await db.execute<{ max_uid: string | null }>(sql`
    SELECT MAX(substring(gmail_uid FROM ${prefix.length + 1})::bigint)::text AS max_uid
    FROM recruiter_messages
    WHERE gmail_uid LIKE ${prefix + "%"}
      AND substring(gmail_uid FROM ${prefix.length + 1}) ~ '^[0-9]+$'
  `);
  const row = (result as any).rows?.[0] ?? (result as any)[0] ?? null;
  const max = row?.max_uid ? Number(row.max_uid) : 0;
  if (!Number.isSafeInteger(max) || max < 0) throw new Error("candidate_mailbox_watermark_invalid");
  if (max > 0) {
    lastSeenUid = max;
    console.info(`[recruiter-mail-scheduler] watermark restored: lastSeenUid=${max}`);
  }
  restoredMailboxPrefix = prefix;
}

async function processMessage(
  uid: number,
  uidKey: string,
  headers: Map<string, string>,
  bodyText: string,
  fromAddr: string | null,
): Promise<"matched" | "skipped" | "duplicate"> {
  const inReplyTo = stripBrackets(headers.get("in-reply-to") ?? null);

  // ── Stage (a): In-Reply-To → the Gmail Message-ID stored on the outbound.
  let outbound = inReplyTo
    ? (await db
        .select()
        .from(recruiterMessagesTable)
        .where(eq(recruiterMessagesTable.resendMessageId, inReplyTo))
        .limit(1))[0]
    : undefined;

  // ── Stage (b): sender fallback. Fires only when (a) found nothing AND the
  // From: address maps to a known contact we have actually emailed. This is
  // what catches candidates who reply by composing a new message instead of
  // hitting "reply" (no/garbled In-Reply-To) — previously a silent lead loss.
  let matchedBySender = false;
  if (!outbound && fromAddr) {
    const fromLower = fromAddr.trim().toLowerCase();
    // Never treat our own outbound (e.g. a self-CC that lands in INBOX) as a reply.
    if (fromLower && fromLower !== candidateMailboxCredentials()?.email) {
      const [contact] = await db
        .select({ id: recruitingContactsTable.id })
        .from(recruitingContactsTable)
        .where(sql`lower(${recruitingContactsTable.email}) = ${fromLower}`)
        .limit(1);
      if (contact) {
        const [ob] = await db
          .select()
          .from(recruiterMessagesTable)
          .where(and(
            eq(recruiterMessagesTable.contactId, contact.id),
            inArray(recruiterMessagesTable.status, ["sent", "replied"]),
            // Require a real send timestamp: Postgres `DESC` defaults to
            // NULLS FIRST, so without this a row with a null sentAt would
            // sort to the top and mis-attribute the reply. id DESC is a
            // deterministic tie-breaker for same-second sends.
            sql`${recruiterMessagesTable.sentAt} is not null`,
          ))
          .orderBy(desc(recruiterMessagesTable.sentAt), desc(recruiterMessagesTable.id))
          .limit(1);
        if (ob) { outbound = ob; matchedBySender = true; }
      }
    }
  }

  if (!outbound) return "skipped";

  // Architect fix #3: insert inbound + flip outbound + bump pipeline must
  // be atomic so a partial failure can't leave the system inconsistent
  // (inbound row exists but pipeline still says 'contacted', or vice versa).
  // The pipeline upsert uses the same monotonic CASE pattern as
  // approve-and-send so it can never downgrade a later stage.
  try {
    await ensureScoutPriorityTables();
    await db.transaction(async (tx) => {
      const [inboundMessage] = await tx.insert(recruiterMessagesTable).values({
        sequenceId: outbound.sequenceId,
        contactId: outbound.contactId,
        runId: outbound.runId,
        channel: "email",
        subject: headers.get("subject") ?? `Re: ${outbound.subject}`,
        bodyMd: bodyText.slice(0, 20000),
        status: "inbound",
        inReplyToId: inReplyTo,
        gmailUid: uidKey,
        sentAt: new Date(),
      }).returning({ id: recruiterMessagesTable.id });
      if (outbound.status === "sent") {
        await tx.update(recruiterMessagesTable).set({
          status: "replied",
        }).where(eq(recruiterMessagesTable.id, outbound.id));
      }
      await tx.execute(sql`SELECT pg_advisory_xact_lock(
        hashtextextended(${"recruiting_pipeline:" + outbound.contactId}, 0)
      )`);
      const [contact] = await tx.select({ ownerEmail: recruitingContactsTable.ownerEmail })
        .from(recruitingContactsTable).where(eq(recruitingContactsTable.id, outbound.contactId)).limit(1);
      if (!contact?.ownerEmail) throw new Error("reply_contact_owner_missing");
      const existingResult = await tx.execute(sql`
        SELECT id,stage,owner_email FROM recruiting_pipeline
        WHERE contact_id=${outbound.contactId} FOR UPDATE
      `);
      const existing = existingResult.rows[0];
      if (existing?.owner_email && existing.owner_email !== contact.ownerEmail) {
        throw new Error("reply_pipeline_owner_mismatch");
      }
      const updatedResult = await tx.execute(sql`
        INSERT INTO recruiting_pipeline (contact_id, stage, owner_email, last_activity_at)
        VALUES (${outbound.contactId}, 'replied', ${contact.ownerEmail}, NOW())
        ON CONFLICT (contact_id) DO UPDATE
          SET stage = CASE
            WHEN (CASE recruiting_pipeline.stage
                    WHEN 'new' THEN 0 WHEN 'contacted' THEN 1 WHEN 'replied' THEN 2
                    WHEN 'qualified' THEN 3 WHEN 'interview' THEN 4 WHEN 'offer' THEN 5
                    WHEN 'hired' THEN 6 WHEN 'rejected' THEN 7 ELSE -1
                  END) < 2
              THEN 'replied'
              ELSE recruiting_pipeline.stage
            END,
            owner_email = COALESCE(recruiting_pipeline.owner_email, EXCLUDED.owner_email),
            last_activity_at = NOW()
        RETURNING id,stage
      `);
      const updated = updatedResult.rows[0];
      if (updated && (existing?.stage ?? null) !== updated.stage) {
        await tx.insert(recruitingPipelineStageEventsTable).values({
          ownerEmail: contact.ownerEmail,
          contactId: outbound.contactId,
          pipelineId: Number(updated.id),
          fromStage: existing?.stage == null ? null : String(existing.stage),
          toStage: String(updated.stage),
          actor: "candidate",
          sourceRef: `message:${inboundMessage.id}`,
        });
      }
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/duplicate key|gmail_uid_unique/i.test(msg)) return "duplicate";
    throw err;
  }

  // The persisted inbound row/pipeline transition is the observed outcome.
  // It is not a claim that a model or draft caused the candidate's reply.
  if (outbound.approvedBy) {
    await emitPersistedOutcome({
      tenantId: "talent-scout",
      actorId: outbound.approvedBy,
      toolId: "talent-scout",
      action: "outreach.replied",
      entityType: "outreach",
      entityId: outbound.id,
      relatedId: outbound.contactId,
      outcome: "verified",
      contextBucket: "replied",
    });
  }

  const [contact] = await db
    .select()
    .from(recruitingContactsTable)
    .where(eq(recruitingContactsTable.id, outbound.contactId))
    .limit(1);
  console.info(JSON.stringify({
    ts: new Date().toISOString(), type: "AUDIT",
    action: matchedBySender ? "mail.reply.matched_by_sender" : "mail.reply.matched",
    contactId: outbound.contactId, sequenceId: outbound.sequenceId,
    outboundMessageId: outbound.id, inReplyTo, gmailUid: uid,
    contactEmail: contact?.email ?? null,
  }));

  // Best-effort triage: classify intent + draft a suggested reply for the
  // newly-inserted inbound. We deliberately:
  //  • do this OUTSIDE the transaction (LLM latency must not extend the DB tx
  //    or block other inbound messages in this poll batch),
  //  • swallow all failures (rate limits, network) — the recruiter UI shows
  //    an "Untriaged" pill + manual retry button if these stay null,
  //  • fire-and-forget at the bottom of handleMessage so failures here can't
  //    affect the matched/duplicate/skipped return value.
  // Heavy import is dynamic so cold-start of the poller isn't penalised when
  // there are no inbound replies to triage.
  void triageInboundBestEffort({
    outboundId: outbound.id,
    inboundUid: uid,
    inboundUidKey: uidKey,
    sequenceId: outbound.sequenceId,
    contactId: outbound.contactId,
    inboundBody: bodyText.slice(0, 20000),
    outboundSubject: outbound.subject,
    outboundBodyMd: outbound.bodyMd,
    contactFullName: contact?.fullName ?? "the candidate",
    contactFirstName: (contact?.fullName ?? "").split(" ")[0] ?? null,
    contactTitle: contact?.title ?? null,
    contactCompany: contact?.companyName ?? null,
    recruiterName: outbound.approvedBy ?? "the recruiter",
  });

  return "matched";
}

async function triageInboundBestEffort(args: {
  outboundId: number;
  inboundUid: number;
  inboundUidKey: string;
  sequenceId: number;
  contactId: number;
  inboundBody: string;
  outboundSubject: string;
  outboundBodyMd: string;
  contactFullName: string;
  contactFirstName: string | null;
  contactTitle: string | null;
  contactCompany: string | null;
  recruiterName: string;
}): Promise<void> {
  try {
    const { triageReply } = await import("./llmReplyTriage.js");
    const { fetchReplyFactCheck } = await import("./recruiterWebSignal.js");
    const { recruiterSequencesTable } = await import("@workspace/db");
    const [seq] = await db
      .select({ roleTitle: recruiterSequencesTable.roleTitle, brief: recruiterSequencesTable.brief })
      .from(recruiterSequencesTable).where(eq(recruiterSequencesTable.id, args.sequenceId)).limit(1);
    if (!seq) return;

    // Grounded fact-check runs in parallel with NOTHING (it's the first
    // dependency the triage needs). It's fail-soft: returns null on any
    // upstream error and the triage proceeds without it. We deliberately
    // do NOT short-circuit the triage on a fact-check failure — losing
    // an inbound classification because Gemini quota is exhausted would
    // be worse than losing the fact-check.
    const factCheck = await fetchReplyFactCheck({
      inboundBodyMd: args.inboundBody,
      candidate: { fullName: args.contactFullName, companyName: args.contactCompany },
      sequence: { roleTitle: seq.roleTitle },
    });

    const triaged = await triageReply({
      inboundBodyMd: args.inboundBody,
      outboundSubject: args.outboundSubject,
      outboundBodyMd: args.outboundBodyMd,
      scout: { roleTitle: seq.roleTitle, brief: seq.brief ?? "" },
      candidate: {
        fullName: args.contactFullName,
        firstName: args.contactFirstName,
        title: args.contactTitle,
        companyName: args.contactCompany,
      },
      recruiterName: args.recruiterName,
      factCheck,
    });

    // Write-once: only persist if no triage exists yet (triagedAt IS NULL).
    // The recruiter may have manually triaged from the inbox UI while this
    // best-effort call was in flight — in that case the manual result is
    // authoritative and we must NOT overwrite it with a possibly stale
    // proposal generated against an older scout brief.
    const { isNull, and } = await import("drizzle-orm");
    await db.update(recruiterMessagesTable).set({
      intentLabel: triaged.intent,
      intentConfidence: triaged.confidence,
      intentRationale: triaged.rationale,
      suggestedReplyMd: triaged.suggestedReplyMd,
      triagedAt: new Date(),
    }).where(and(
      eq(recruiterMessagesTable.gmailUid, args.inboundUidKey),
      isNull(recruiterMessagesTable.triagedAt),
    ));

    console.info(JSON.stringify({
      ts: new Date().toISOString(), type: "AUDIT", action: "mail.reply.triaged",
      outboundMessageId: args.outboundId, gmailUid: args.inboundUid,
      intent: triaged.intent, confidence: triaged.confidence,
    }));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(JSON.stringify({
      ts: new Date().toISOString(), type: "AUDIT", action: "mail.reply.triage_failed",
      outboundMessageId: args.outboundId, gmailUid: args.inboundUid, error: msg,
    }));
  }
}

type PollResult =
  | { ran: true; lastSeenUid: number; scanned: number; matched: number }
  | { ran: false; reason: "inflight" | "not_configured" }
  | { ran: false; reason: "failed"; error: string };

async function pollOnce(): Promise<PollResult> {
  if (pollInflight) return { ran: false, reason: "inflight" };
  const creds = candidateMailboxCredentials();
  if (!creds) return { ran: false, reason: "not_configured" };
  pollInflight = true;
  let scanned = 0, matched = 0;
  try {
    const { ImapFlow } = await import("imapflow");
    const { simpleParser } = await import("mailparser");
    const client = new ImapFlow({
      host: IMAP_HOST,
      port: IMAP_PORT,
      secure: true,
      auth: {
        user: creds.email,
        pass: creds.password,
      },
      logger: false,
      connectionTimeout: 15_000,
      greetingTimeout: 15_000,
      socketTimeout: 30_000,
    });
    // ImapFlow emits asynchronous 'error' events from its underlying TLSSocket
    // (e.g. socket timeouts after auth-failed disconnects). Without a listener
    // Node turns that into an uncaught 'error' event and crashes the whole
    // api-server process — which happened in prod after the App-Password auth
    // fail. Attach a no-op handler that logs at warn level so any post-connect
    // socket issue stays soft.
    client.on("error", (err: unknown) => {
      const anyErr = err as any;
      console.warn("[mail-poll] client error event:", JSON.stringify({
        message: err instanceof Error ? err.message : String(err),
        code: anyErr?.code ?? null,
      }));
    });
    try {
      await client.connect();
      const lock = await client.getMailboxLock("INBOX", { readOnly: true });
      try {
        const mailbox = client.mailbox;
        const prefix = candidateMailboxUidPrefix(creds.email, mailbox ? String(mailbox.uidValidity ?? "") : "");
        await restoreWatermark(prefix);
        const all = await client.search({ uid: `${lastSeenUid + 1}:*` }, { uid: true }) || [];
        // Architect fix #2: process OLDEST-first and cap at the front, not
        // the back. Anything beyond MAX_MESSAGES_PER_POLL gets picked up
        // next tick because we only advance lastSeenUid for messages we
        // actually processed.
        const sorted = [...all].map(Number).filter((n) => Number.isSafeInteger(n) && n > lastSeenUid).sort((a, b) => a - b);
        const slice = sorted.slice(0, MAX_MESSAGES_PER_POLL);
        scanned = slice.length;
        let skipped = 0, dup = 0;
        for (const uid of slice) {
          let raw: Buffer | null = null;
          try {
            const dl = await client.download(String(uid), undefined, { uid: true });
            const chunks: Buffer[] = [];
            for await (const c of dl.content as any) chunks.push(c as Buffer);
            raw = Buffer.concat(chunks);
          } catch (err) {
            console.warn(`[mail-poll] download uid=${uid} failed:`, err instanceof Error ? err.message : err);
            // Don't advance watermark past a failed UID — try again next poll.
            break;
          }
          if (!raw) break;
          const parsed = await simpleParser(raw);
          const headers = new Map<string, string>();
          for (const [k, v] of parsed.headers) {
            // mailparser yields raw string for most headers but `StructuredHeader`
            // objects (with `.value` and `.params`) for Content-Type / Disposition.
            // We only consume textual headers (in-reply-to, subject); coerce
            // safely so TS doesn't see the union as a `string`.
            const val = Array.isArray(v) ? v[0] : v;
            const str = typeof val === "string"
              ? val
              : (val && typeof (val as any).value === "string" ? (val as any).value : String(val));
            headers.set(k.toLowerCase(), str);
          }
          if (!headers.has("in-reply-to") && parsed.inReplyTo) headers.set("in-reply-to", String(parsed.inReplyTo));
          if (!headers.has("subject") && parsed.subject) headers.set("subject", String(parsed.subject));
          // Architect fix: distinguish a real processing exception (DB tx
          // failure, network blip during the inbound insert) from a clean
          // "no match" skip. On a real failure we must NOT advance the
          // watermark — that would silently lose the message forever.
          // Instead, stop this poll cycle and let the next tick retry.
          const fromAddr = (parsed.from as any)?.value?.[0]?.address
            ? String((parsed.from as any).value[0].address)
            : null;
          let result: "matched" | "skipped" | "duplicate" | "errored" = "skipped";
          try {
            result = await processMessage(uid, candidateMailboxUidKey(prefix, uid), headers, extractBodyText(parsed), fromAddr);
          } catch (err) {
            console.warn(`[mail-poll] processMessage uid=${uid} failed (will retry next poll):`, err instanceof Error ? err.message : err);
            result = "errored";
          }
          if (result === "errored") {
            // Audit the retry-pending state so operators can spot stuck UIDs.
            console.info(JSON.stringify({
              ts: new Date().toISOString(), type: "AUDIT", action: "mail.poll.retry_pending",
              uid, lastSeenUid,
            }));
            break;
          }
          if (result === "matched") matched++;
          else if (result === "duplicate") dup++;
          else skipped++;
          // Only advance after a successful pass through processMessage.
          if (uid > lastSeenUid) lastSeenUid = uid;
        }
        if (slice.length > 0) {
          console.info(JSON.stringify({
            ts: new Date().toISOString(), type: "AUDIT", action: "mail.poll",
            scanned: slice.length, queued: sorted.length, matched, skipped, duplicates: dup, lastSeenUid,
          }));
        }
      } finally {
        lock.release();
      }
    } finally {
      // close() also destroys sockets after a failed authentication attempt.
      client.close();
    }
    return { ran: true, lastSeenUid, scanned, matched };
  } catch (err) {
    // imapflow throws Error objects with `.responseText` / `.code` /
    // `.authenticationFailed` that carry the actual reason — surface them.
    const anyErr = err as any;
    const detail = {
      message: err instanceof Error ? err.message : String(err),
      code: anyErr?.code ?? null,
      responseText: anyErr?.responseText ?? null,
      authFailed: anyErr?.authenticationFailed ?? false,
      serverResponseCode: anyErr?.serverResponseCode ?? null,
    };
    console.warn("[mail-poll] poll failed:", JSON.stringify(detail));
    if (detail.authFailed || /AUTH|LOGIN|password/i.test(detail.responseText ?? "") || /AUTH|LOGIN/i.test(detail.message)) {
      console.warn(
        "[mail-poll] candidate mailbox authentication failed: verify TALENT_SCOUT_GMAIL_EMAIL and " +
        "TALENT_SCOUT_GMAIL_APP_PASSWORD belong to the approved recruiting account, and its " +
        "Workspace administrator permits IMAP and App Password access. Shared Gmail is not a fallback."
      );
    }
    return { ran: false, reason: "failed", error: detail.message };
  } finally {
    pollInflight = false;
  }
}

// Manual trigger — used by the admin-only POST /recruiter/mail/poll-now
// endpoint so an operator (or a roundtrip test) can force a poll without
// waiting up to 5 minutes for the next scheduled tick. Returns the full
// PollResult so the route can return useful status codes (200 ran / 409
// inflight / 503 failed).
export async function triggerPollOnce(): Promise<PollResult> {
  return pollOnce();
}

import { backgroundInterval, backgroundTimeout } from "../lib/applicationLifecycle.js";
export function startRecruiterMailScheduler(): void {
  if (!isConfigured()) {
    console.info("[recruiter-mail-scheduler] not started — dedicated TALENT_SCOUT_GMAIL_* credentials missing or mailbox identity mismatched");
    return;
  }
  if (pollTimer) return;
  console.info(`[recruiter-mail-scheduler] started — polling INBOX every ${POLL_INTERVAL_MS / 60000}m`);
  initialPollTimer = backgroundTimeout(() => {
    initialPollTimer = null;
    return pollOnce();
  }, 30_000);
  pollTimer = backgroundInterval(() => pollOnce(), POLL_INTERVAL_MS);
}

export function stopRecruiterMailScheduler(): void {
  if (initialPollTimer) { clearTimeout(initialPollTimer); initialPollTimer = null; }
  if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
}
