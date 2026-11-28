import { randomUUID } from "node:crypto";
import type { Identity } from "../authority.js";
import { canRead, document, ensure, event, membership, type State } from "./model.js";
import type { NotificationTransport } from "./notifications.js";

type Notice = State["notifications"][number];
type Transaction = <T>(identity: Identity, fn: (s: State) => Promise<T> | T) => Promise<T>;
const HOUR = 3600_000;
function authorized(s: State, n: Notice) {
  const actor = s.members.find(m => m.id === n.actor && m.status === "active");
  const target = s.members.find(m => m.id === n.memberId && m.status !== "revoked");
  ensure(actor?.role === "owner" && target, 403, "notification_authority_revoked");
  if (!n.documentId) {
    ensure(target.status === "invited" && !target.subject &&
      Date.now() >= Date.parse(target.invitedAt) &&
      Date.now() - Date.parse(target.invitedAt) < 7 * 86400_000 &&
      n.scope === target.invitedAt, 403, "invitation_expired_or_claimed");
  } else {
    const d = document(s, n.documentId);
    ensure(d.status === "available" && target.status === "active" && canRead(target, d) &&
      d.grants.includes(target.id) && n.scope === (d.grantVersions[target.id] ?? "legacy"),
    403, "notification_grant_revoked");
  }
  return target;
}

export function notificationWorkflow(transaction: Transaction, transport?: NotificationTransport) {
  return {
    async queue(identity: Identity, input: { id?: string; memberId?: string }) {
      ensure(transport, 503, "document_notifications_not_configured");
      return transaction(identity, s => {
        const actor = membership(s, identity);
        ensure(actor.role === "owner", 403, "owner_required");
        const target = s.members.find(m => m.id === input.memberId && m.role !== "owner");
        ensure(target, 400, "notification_recipient_required");
        const d = input.id ? document(s, input.id) : undefined;
        const n: Notice = { id: randomUUID(), actor: actor.id, memberId: target.id,
          documentId: d?.id, scope: d ? d.grantVersions[target.id] ?? "legacy" : target.invitedAt,
          status: "queued", attempts: 0, createdAt: new Date().toISOString() };
        authorized(s, n);
        // One notice for this exact invitation/grant; request IDs cannot bypass deduplication.
        const existing = s.notifications.find(x => x.memberId === n.memberId &&
          x.documentId === n.documentId && x.scope === n.scope);
        if (existing) return existing.id;
        ensure(s.notifications.length < 1000, 409, "notification_capacity_reached");
        const recent = s.notifications.filter(x => Date.now() - Date.parse(x.createdAt) < HOUR);
        ensure(recent.filter(x => x.actor === actor.id).length < 20 &&
          recent.filter(x => x.memberId === target.id).length < 5, 429, "notification_rate_limit");
        s.notifications.push(n); event(s, actor, "notification_queued", n.id);
        return n.id;
      });
    },
    async dispatch(identity: Identity, id: string) {
      ensure(transport, 503, "document_notifications_not_configured");
      const claim = await transaction(identity, s => {
        const actor = membership(s, identity);
        ensure(actor.role === "owner", 403, "owner_required");
        const n = s.notifications.find(x => x.id === id && x.actor === actor.id);
        ensure(n, 404, "notification_not_found");
        if (n.status === "provider_accepted") return null;
        const target = authorized(s, n);
        // Provider deduplication expires after 24h; stop much earlier, including crash recovery.
        ensure(Date.now() - Date.parse(n.createdAt) < HOUR && n.attempts < 3, 409, "notification_retry_exhausted");
        ensure(!n.lastAttemptAt || Date.now() - Date.parse(n.lastAttemptAt) >= 60_000, 429, "notification_retry_later");
        n.attempts++; n.status = "queued"; n.lastAttemptAt = new Date().toISOString(); delete n.failure;
        return { to: target.email, attempt: n.attempts };
      });
      if (!claim) return;
      let providerId: string | undefined;
      try {
        // Revalidate durable authority after claim and immediately before transport.
        await transaction(identity, s => { authorized(s, s.notifications.find(n => n.id === id)!); });
        providerId = (await transport.send({ to: claim.to, idempotencyKey: `document-notice/${id}` })).id;
      } catch {
        await transaction(identity, s => {
          const n = s.notifications.find(n => n.id === id)!;
          if (n.attempts === claim.attempt) { n.status = "failed"; n.failure = "notice_send_failed_or_authority_changed"; }
        });
        return;
      }
      await transaction(identity, s => {
        const n = s.notifications.find(n => n.id === id)!;
        if (n.attempts !== claim.attempt) return;
        n.status = "provider_accepted"; n.providerId = providerId;
        event(s, membership(s, identity), "notification_provider_accepted", id);
      });
    },
  };
}
