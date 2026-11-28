import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Identity } from "../authority.js";

export const MAX_BYTES = 10 * 1024 * 1024;
export const EXTENSIONS = [".txt", ".csv", ".pdf"];
export const memberSchema = z.object({
  id: z.uuid(), email: z.email(), subject: z.string().nullable(),
  role: z.enum(["owner", "contributor", "reader"]),
  status: z.enum(["invited", "active", "revoked"]), invitedAt: z.string(),
});
export const documentSchema = z.object({
  id: z.uuid(), name: z.string(), size: z.number().int().positive().max(MAX_BYTES), sha256: z.string(),
  status: z.enum(["pending_upload", "available", "quarantined", "deletion_pending", "deleted"]),
  createdAt: z.string(), uploadedBy: z.uuid(), objectKey: z.string(),
  generation: z.string().nullable(), grants: z.array(z.string()),
  grantVersions: z.record(z.string(), z.string()).default({}),
  grantExpirations: z.record(z.string(), z.string()).default({}),
  returnFor: z.uuid().optional(),
});
export const notificationSchema = z.object({
  id: z.uuid(), actor: z.uuid(), memberId: z.uuid(), documentId: z.uuid().optional(),
  // Bind a notice to one invitation/grant generation, not merely the same document URL.
  scope: z.string(), status: z.enum(["queued", "provider_accepted", "failed"]),
  attempts: z.number().int().min(0).max(3), createdAt: z.iso.datetime(),
  lastAttemptAt: z.iso.datetime().optional(), failure: z.string().optional(),
  providerId: z.string().optional(),
});
export const stateSchema = z.object({
  name: z.string(), accent: z.enum(["navy", "teal", "plum"]),
  members: z.array(memberSchema).max(100),
  documents: z.array(documentSchema).max(500),
  notifications: z.array(notificationSchema).max(1000).default([]),
  activity: z.array(z.object({
    id: z.uuid(), at: z.string(), actor: z.string(), action: z.string(), target: z.string(),
  })).max(2000),
});
export type State = z.infer<typeof stateSchema>;
export type Member = State["members"][number];
export type Document = State["documents"][number];
export class DocumentError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export function ensure(condition: unknown, status: number, message: string): asserts condition {
  if (!condition) throw new DocumentError(status, message);
}
export function event(s: State, actor: Member, action: string, target: string) {
  // Bounded pilot, never silently discard historical audit entries.
  ensure(s.activity.length < 2000, 409, "activity_capacity_reached");
  s.activity.push({ id: randomUUID(), at: new Date().toISOString(), actor: actor.id, action, target });
}
export function membership(s: State, identity: Identity): Member {
  let member = s.members.find(m => m.subject === identity.subject && m.status === "active" && m.email === identity.email);
  if (!member) {
    member = s.members.find(m => !m.subject && m.email === identity.email && m.status === "invited" &&
      Date.now() >= Date.parse(m.invitedAt) && Date.now() - Date.parse(m.invitedAt) < 7 * 86400_000);
    ensure(member, 403, "organization_membership_required");
    // Explicit owner invitation, claimed only by this provider's verified primary email.
    ensure(!s.members.some(m => m.subject === identity.subject && m.status === "active"), 403, "identity_already_bound");
    member.subject = identity.subject;
    member.status = "active";
    event(s, member, "invitation_accepted", member.id);
  }
  return member;
}
export const canManage = (m: Member, d: Document) => m.role === "owner" || m.role === "contributor" && d.uploadedBy === m.id;
export const canRead = (m: Member, d: Document) => canManage(m, d) || d.grants.includes(m.id) &&
  (!d.grantExpirations[m.id] || Date.parse(d.grantExpirations[m.id]) > Date.now());
export function document(s: State, id: string): Document {
  const d = s.documents.find(d => d.id === id);
  ensure(d && d.status !== "deleted", 404, "document_not_found");
  return d;
}
export function filename(value: string) {
  ensure(value.length > 0 && value.length <= 160 && !/[\u0000-\u001f\u007f/\\]/.test(value) &&
    !value.startsWith(".") && EXTENSIONS.some(ext => value.toLowerCase().endsWith(ext)), 400, "unsupported_filename");
  return value.normalize("NFC");
}
export function initialState(name: string, owner: Identity): State {
  return { name, accent: "navy", members: [{ id: randomUUID(), ...owner, role: "owner", status: "active",
    invitedAt: new Date().toISOString() }], documents: [], activity: [], notifications: [] };
}
