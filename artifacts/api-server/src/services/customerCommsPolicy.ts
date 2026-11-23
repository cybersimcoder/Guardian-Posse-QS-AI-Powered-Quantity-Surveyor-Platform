import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";

export class CommsError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export function fail(status: number, message: string): never { throw new CommsError(status, message); }
export type Actor = { email: string; id: string; role: string };
export type Message = {
  id: string; author: string; recipient: string; channel: "messenger" | "email" | "video";
  subject: string; body: string; status: string; digest: string; expiresAt: string; read: boolean;
  reviewedDigest?: string; offer?: string; answer?: string; providerId?: string; providerResult?: string;
};
export type State = {
  version: 1; epoch: number; days: number; domains: string[];
  recipients: { email: string; approved: boolean }[]; messages: Message[];
  connections: Record<string, { email: string; generation: string }>;
  audit: { id: string; action: string; at: string; actorRef?: string }[];
};
export const initialState = (): State => ({ version: 1, epoch: 0, days: 30, domains: [], recipients: [], messages: [], connections: {}, audit: [] });
export const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
export const actionSchema = z.object({
  action: z.enum(["recipient", "policy", "draft", "review", "send", "read", "delete", "connect", "disconnect", "readback", "signal", "end"]),
  id: z.string().uuid().optional(), email: z.string().email().max(254).optional(), approved: z.boolean().optional(),
  days: z.number().int().min(1).max(90).optional(), domains: z.array(z.string().max(253)).max(20).optional(),
  channel: z.enum(["messenger", "email", "video"]).optional(), classification: z.literal("NON_CUI").optional(),
  nonCuiConfirmed: z.boolean().optional(), subject: z.string().max(200).optional(), body: z.string().max(16000).optional(),
  recipient: z.string().email().max(254).optional(), digest: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  authorized: z.boolean().optional(), signalType: z.enum(["offer", "answer"]).optional(), sdp: z.string().max(32000).optional(),
}).strict();
export type Command = z.infer<typeof actionSchema>;
export function audit(s: State, action: string, now = Date.now()) {
  s.audit.push({ id: randomUUID(), action, at: new Date(now).toISOString() });
}
export function approved(s: State, email: string) {
  return s.domains.includes(email.split("@")[1]) && s.recipients.some(r => r.email === email && r.approved);
}
export function expire(s: State, now = Date.now()) {
  for (const m of s.messages) if (Date.parse(m.expiresAt) <= now && m.status !== "deleted") {
    m.body = ""; m.subject = ""; delete m.offer; delete m.answer; delete m.reviewedDigest;
    m.status = "deleted"; audit(s, "retention_deleted", now);
  }
}
function reviewDigest(s: State, m: Message) {
  return digest([s.epoch, m.id, m.author, m.recipient, m.channel, m.subject, m.body, m.expiresAt, s.connections[m.author]?.generation ?? null]);
}
export function view(s: State, actor: Actor) {
  return {
    classification: "NON_CUI" as const, role: actor.role, email: actor.email,
    days: s.days, domains: s.domains, recipients: s.recipients,
    messages: s.messages.filter(m => m.author === actor.email || (
      m.recipient === actor.email && approved(s, actor.email) && ["sent", "active", "ended"].includes(m.status)
    )).map(({ providerId: _providerId, ...m }) => ({ ...m, digest: reviewDigest(s, m) })),
    connected: !!s.connections[actor.email], audit: actor.role === "superuser" ? s.audit.slice(-100) : [],
    limits: [
      "NON-CUI only. Classification checks and human attestation cannot identify every unmarked restricted document.",
      "Gmail is owner-bound. Provider acceptance/readback is not proof of delivery to an external recipient.",
      "Video uses native WebRTC host candidates without a qualified TURN relay; cross-network connectivity is not guaranteed.",
      "Local deletion does not recall delivered mail or erase provider copies, backups, or participant recordings.",
    ],
  };
}
/** All content and signaling remain encrypted, including subjects and recipient addresses.
 * AAD and a derived key bind ciphertext to the exact workspace/project. */
export function sealState(s: State, scope: string, secret: string): string {
  if (secret.length < 32) fail(503, "communications_custody_key_unavailable");
  const key = Buffer.from(hkdfSync("sha256", secret, "gp-comms-v1", scope, 32));
  const iv = randomBytes(12), cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(scope));
  return Buffer.concat([iv, cipher.update(JSON.stringify(s)), cipher.final(), cipher.getAuthTag()]).toString("base64");
}
export function openState(value: string, scope: string, secret: string): State {
  if (secret.length < 32) fail(503, "communications_custody_key_unavailable");
  const bytes = Buffer.from(value, "base64");
  const decipher = createDecipheriv("aes-256-gcm", Buffer.from(hkdfSync("sha256", secret, "gp-comms-v1", scope, 32)), bytes.subarray(0, 12));
  decipher.setAAD(Buffer.from(scope)); decipher.setAuthTag(bytes.subarray(-16));
  const state = JSON.parse(Buffer.concat([decipher.update(bytes.subarray(12, -16)), decipher.final()]).toString());
  if (state.version !== 1) fail(503, "unsupported_custody_version");
  return state;
}
export function apply(s: State, actor: Actor, cmd: Command, now = Date.now()): Message | undefined {
  expire(s, now);
  const admin = () => { if (actor.role !== "superuser") fail(403, "workspace_superuser_required"); };
  if (cmd.action === "policy") {
    admin();
    if (!cmd.domains || !cmd.days || cmd.domains.some(d => !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/.test(d))) fail(400, "valid_exact_domains_and_days_required");
    s.domains = [...new Set(cmd.domains)]; s.days = cmd.days; s.epoch++;
    for (const m of s.messages) if (m.channel === "video" && m.status === "active" && !approved(s, m.recipient)) {
      m.status = "ended"; delete m.offer; delete m.answer;
    }
    // Shortening policy also shortens existing records, never extends old retention.
    for (const m of s.messages) m.expiresAt = new Date(Math.min(Date.parse(m.expiresAt), now + s.days * 86400000)).toISOString();
  } else if (cmd.action === "recipient") {
    admin(); const email = cmd.email?.toLowerCase();
    if (!email || typeof cmd.approved !== "boolean" || !s.domains.includes(email.split("@")[1])) fail(400, "approved_exact_domain_required");
    const r = s.recipients.find(r => r.email === email);
    if (r) r.approved = cmd.approved; else s.recipients.push({ email, approved: cmd.approved });
    s.epoch++;
    if (!cmd.approved) for (const m of s.messages) if (m.recipient === email && m.channel === "video" && m.status === "active") { m.status = "ended"; delete m.offer; delete m.answer; }
  } else if (cmd.action === "disconnect") {
    delete s.connections[actor.email]; s.epoch++;
  } else if (cmd.action === "draft") {
    if (actor.role === "viewer") fail(403, "author_role_required");
    if (cmd.classification !== "NON_CUI" || cmd.nonCuiConfirmed !== true) fail(400, "non_cui_attestation_required");
    if (!cmd.channel || !cmd.recipient || cmd.subject === undefined || cmd.body === undefined) fail(400, "draft_fields_required");
    if (/[\r\n]/.test(cmd.subject) || /\b(CUI|UCNI|SGI|classified|controlled unclassified|safeguards information)\b/i.test(`${cmd.subject} ${cmd.body}`)) fail(400, "restricted_content_blocked");
    const recipient = cmd.recipient.toLowerCase();
    if (!approved(s, recipient)) fail(403, "recipient_approval_required");
    let m = cmd.id ? s.messages.find(m => m.id === cmd.id && m.author === actor.email) : undefined;
    if (cmd.id && (!m || !["draft", "reviewed"].includes(m.status))) fail(409, "draft_not_editable");
    if (!m) {
      if (s.messages.length >= 500) fail(409, "project_message_capacity_reached");
      m = { id: randomUUID(), author: actor.email, recipient, channel: cmd.channel, subject: "", body: "", status: "draft", digest: "", expiresAt: "", read: false };
      s.messages.push(m);
    }
    Object.assign(m, { recipient, channel: cmd.channel, subject: cmd.subject, body: cmd.body, status: "draft",
      expiresAt: new Date(now + (cmd.channel === "video" ? 10 * 60000 : s.days * 86400000)).toISOString() });
    delete m.reviewedDigest;
  } else {
    const m = s.messages.find(m => m.id === cmd.id);
    if (!m) fail(404, "message_not_found");
    const author = m.author === actor.email;
    const recipient = m.recipient === actor.email && approved(s, actor.email);
    if (!author && !recipient) fail(404, "message_not_found");
    if (cmd.action === "delete") {
      if (!author) fail(403, "author_required");
      if (m.status === "dispatching") fail(409, "dispatch_outcome_unresolved");
      m.body = ""; m.subject = ""; m.status = "deleted"; delete m.offer; delete m.answer; delete m.reviewedDigest;
    } else if (cmd.action === "review" || cmd.action === "send") {
      if (!author || actor.role === "viewer" || !approved(s, m.recipient)) fail(403, "current_author_and_recipient_authority_required");
      if (cmd.digest !== reviewDigest(s, m) || cmd.authorized !== true) fail(409, "exact_content_recipient_authorization_required");
      if (cmd.action === "review") {
        if (!["draft", "reviewed"].includes(m.status)) fail(409, "not_reviewable");
        m.reviewedDigest = cmd.digest; m.status = "reviewed";
      } else {
        if (m.status !== "reviewed" || m.reviewedDigest !== cmd.digest) fail(409, "fresh_review_required");
        if (m.channel === "email" && !s.connections[actor.email]) fail(409, "owner_mailbox_not_connected");
        m.status = m.channel === "email" ? "dispatching" : m.channel === "video" ? "active" : "sent";
        audit(s, cmd.action, now); return m;
      }
    } else if (cmd.action === "read") {
      if (!recipient || !["sent", "active", "ended"].includes(m.status)) fail(403, "delivered_recipient_required");
      m.read = true;
    } else if (cmd.action === "signal") {
      if (m.channel !== "video" || m.status !== "active" || !approved(s, m.recipient)) fail(403, "active_video_authority_required");
      if (!cmd.sdp || !cmd.sdp.startsWith("v=0") || !cmd.signalType) fail(400, "valid_sdp_required");
      if (author && cmd.signalType === "offer" && !m.offer) m.offer = cmd.sdp;
      else if (recipient && !author && cmd.signalType === "answer" && m.offer && !m.answer) m.answer = cmd.sdp;
      else fail(409, "signal_role_or_sequence_invalid");
    } else if (cmd.action === "end") {
      if (m.channel !== "video" || m.status !== "active") fail(409, "active_video_required");
      m.status = "ended"; delete m.offer; delete m.answer;
    } else if (cmd.action === "readback") {
      if (!author || m.channel !== "email" || m.status !== "provider_accepted" || !m.providerId) fail(409, "accepted_owner_message_required");
      return m;
    } else fail(400, "unsupported_action");
  }
  audit(s, cmd.action, now);
}
