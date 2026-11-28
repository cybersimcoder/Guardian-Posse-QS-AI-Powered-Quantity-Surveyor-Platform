import { randomUUID } from "node:crypto";
import {
  ChangeWhiteLabelDocumentsBody, RequestWhiteLabelDocumentUploadBody,
  GetWhiteLabelDocumentsResponse,
} from "@workspace/api-zod/documents";
import type { Identity } from "../authority.js";
import { sha256 } from "../authority.js";
import { MAX_BYTES, EXTENSIONS, memberSchema, canManage, canRead, document, ensure, event, filename, membership, type State } from "./model.js";
import type { DocumentStore } from "./store.js";
import type { DocumentObjects, MalwareScanner } from "./storage.js";
import type { NotificationTransport } from "./notifications.js";
import { notificationWorkflow } from "./notification-workflow.js";

export function documentService(deps: {
  store: DocumentStore; objects: DocumentObjects; scan: MalwareScanner;
  deploymentId: string; assertAuthority: () => void;
  expectedOwner: Identity;
  notifications?: NotificationTransport;
}) {
  async function transaction<T>(identity: Identity, fn: (s: State) => Promise<T> | T): Promise<T> {
    deps.assertAuthority();
    return deps.store.transaction(async state => {
      const owners = state.members.filter(m => m.role === "owner" && m.status === "active");
      ensure(owners.length === 1 && owners[0].subject === deps.expectedOwner.subject &&
        owners[0].email === deps.expectedOwner.email, 503, "document_owner_binding_mismatch");
      membership(state, identity);
      const result = await fn(state);
      deps.assertAuthority();
      return result;
    });
  }
  async function erase(identity: Identity, id: string) {
    const d = await transaction<ReturnType<typeof document>>(identity, s => {
      const m = membership(s, identity), d = document(s, id);
      ensure(canManage(m, d), 403, "document_management_denied");
      return { ...d };
    });
    try { await deps.objects.delete(d.objectKey); } catch {
      return { status: "deletion_pending" as const };
    }
    // A previously issued PUT can still create its object for five minutes.
    // Keep a tombstone pending until that capability is definitely expired.
    if (Date.now() - Date.parse(d.createdAt) < 6 * 60_000) return { status: "deletion_pending" as const };
    return transaction<{ status: "deleted" }>(identity, s => {
      const m = membership(s, identity), current = document(s, id);
      ensure(canManage(m, current) && current.status === "deletion_pending", 409, "deletion_state_changed");
      current.status = "deleted";
      current.generation = null;
      event(s, m, "document_deleted", id);
      return { status: "deleted" };
    });
  }
  let activeTransfers = 0;
  const notices = notificationWorkflow(transaction, deps.notifications);
  async function boundedTransfer<T>(fn: () => Promise<T>): Promise<T> {
    ensure(activeTransfers < 4, 429, "document_transfer_capacity_reached");
    activeTransfers++;
    try { return await fn(); } finally { activeTransfers--; }
  }
  const api = {
    async snapshot(identity: Identity) {
      return transaction(identity, s => {
        const m = membership(s, identity);
        const visible = s.documents.filter(d => d.status !== "deleted" && canRead(m, d));
        const publicMember = ({ id, email, role, status }: typeof m) => ({ id, email, role, status });
        return GetWhiteLabelDocumentsResponse.parse({
          name: s.name, accent: s.accent, me: publicMember(m), nonCuiOnly: true,
          maxBytes: MAX_BYTES, allowedExtensions: EXTENSIONS,
          documents: visible.map(row => {
            const { objectKey: _key, generation: _version, grantVersions: _grants, ...d } = row;
            return ({
            ...d, canManage: canManage(m, row),
            grants: m.role === "owner" ? d.grants : [],
            grantExpirations: m.role === "owner" ? d.grantExpirations : {},
          }); }),
          members: (m.role === "owner" ? s.members : [m]).map(publicMember),
          notificationsConfigured: !!deps.notifications,
          notifications: s.notifications.filter(n => m.role === "owner" || n.memberId === m.id).map(n => ({
            id: n.id, memberId: n.memberId, documentId: n.documentId, status: n.status,
            attempts: n.attempts, createdAt: n.createdAt, failure: n.failure, deliveryEvidence: "not_collected",
          })),
          activity: m.role === "owner" ? s.activity.slice(-200).reverse()
            : s.activity.filter(e => e.actor === m.id || visible.some(d =>
              d.id === e.target && ["access_granted", "upload_verified"].includes(e.action)))
              .slice(-100).reverse(),
        });
      });
    },
    async upload(identity: Identity, input: unknown) {
      const body = RequestWhiteLabelDocumentUploadBody.strict().parse(input);
      ensure(body.nonCuiAcknowledged === true, 400, "non_cui_confirmation_required");
      const d = await transaction<ReturnType<typeof document>>(identity, s => {
        const m = membership(s, identity);
        ensure(m.role !== "reader", 403, "upload_role_required");
        if (body.returnFor) {
          const parent = document(s, body.returnFor);
          ensure(parent.status === "available" && canRead(m, parent), 403, "return_document_access_required");
        }
        ensure(s.documents.length < 500 && s.documents.filter(d => d.status !== "deleted")
          .reduce((n, d) => n + d.size, 0) + body.size <= 1024 * MAX_BYTES, 409, "document_capacity_reached");
        const id = randomUUID();
        const row = { id, name: filename(body.name), size: body.size, sha256: body.sha256,
          status: "pending_upload" as const, createdAt: new Date().toISOString(), uploadedBy: m.id,
          objectKey: `wl-documents/${deps.deploymentId}/${id}`, generation: null, grants: [], grantVersions: {}, grantExpirations: {},
          ...(body.returnFor ? { returnFor: body.returnFor } : {}) };
        s.documents.push(row);
        event(s, m, "upload_reserved", id);
        return { ...row };
      });
      const ticket = await deps.objects.upload(d.objectKey, d.size);
      // Recheck membership if the signing request was delayed or revoked.
      await transaction(identity, s => {
        const m = membership(s, identity);
        ensure(canManage(m, document(s, d.id)) && document(s, d.id).status === "pending_upload", 403, "upload_revoked");
        if (d.returnFor) ensure(canRead(m, document(s, d.returnFor)) &&
          document(s, d.returnFor).status === "available", 403, "return_document_access_required");
      });
      return { id: d.id, ...ticket };
    },
    async complete(identity: Identity, id: string) {
      const d = await transaction<ReturnType<typeof document>>(identity, s => {
        const m = membership(s, identity), d = document(s, id);
        ensure(canManage(m, d), 403, "document_management_denied");
        ensure(d.status === "pending_upload" || d.status === "available", 409, "document_not_pending");
        return { ...d };
      });
      if (d.status === "available") return { status: "available" as const };
      const object = await deps.objects.read(d.objectKey);
      const extension = d.name.slice(d.name.lastIndexOf(".")).toLowerCase();
      let valid = object.bytes.length === d.size && sha256(object.bytes) === d.sha256;
      if (extension === ".pdf") valid &&= object.bytes.subarray(0, 5).toString() === "%PDF-";
      else {
        try { new TextDecoder("utf-8", { fatal: true }).decode(object.bytes); }
        catch { valid = false; }
        valid &&= !object.bytes.includes(0);
      }
      // Scanner outage leaves pending, not falsely clean or quarantined.
      const clean = valid && await deps.scan(object.bytes) === "clean";
      return transaction<{ status: "available" | "quarantined" }>(identity, s => {
        const m = membership(s, identity), current = document(s, id);
        ensure(canManage(m, current) && current.status === "pending_upload", 409, "document_state_changed");
        if (current.returnFor) ensure(canRead(m, document(s, current.returnFor)) &&
          document(s, current.returnFor).status === "available", 403, "return_document_access_required");
        current.status = clean ? "available" : "quarantined";
        current.generation = object.generation;
        event(s, m, clean ? "upload_verified" : "upload_quarantined", id);
        return { status: current.status };
      });
    },
    async download(identity: Identity, id: string) {
      const d = await transaction<ReturnType<typeof document>>(identity, s => {
        const m = membership(s, identity), d = document(s, id);
        ensure(canRead(m, d), 404, "document_not_found");
        ensure(d.status === "available" && d.generation, 409, "document_not_available");
        return { ...d };
      });
      const object = await deps.objects.read(d.objectKey, d.generation!);
      ensure(object.generation === d.generation && object.bytes.length === d.size &&
        sha256(object.bytes) === d.sha256, 409, "document_integrity_failed");
      return transaction<{ name: string; bytes: Buffer }>(identity, s => {
        const m = membership(s, identity), current = document(s, id);
        ensure(canRead(m, current) && current.status === "available" &&
          current.generation === d.generation, 403, "document_access_revoked");
        event(s, m, "download_authorized", id);
        return { name: current.name, bytes: object.bytes };
      });
    },
    async change(identity: Identity, input: unknown) {
      const b = ChangeWhiteLabelDocumentsBody.strict().parse(input);
      ensure(b.nonCuiAcknowledged === true, 400, "non_cui_confirmation_required");
      if (b.action === "notify" || b.action === "retryNotification") {
        const id = b.action === "notify" ? await notices.queue(identity, b) : b.notificationId;
        ensure(id, 400, "notification_id_required");
        await notices.dispatch(identity, id);
        return { status: "committed" as const };
      }
      await transaction(identity, s => {
        const m = membership(s, identity);
        if (b.action === "branding") {
          ensure(m.role === "owner", 403, "owner_required");
          ensure(b.name && b.name.trim() && b.name.length <= 80 && !/[\u0000-\u001f]/.test(b.name) &&
            ["navy", "teal", "plum"].includes(b.accent ?? ""), 400, "invalid_branding");
          s.name = b.name.trim(); s.accent = b.accent as typeof s.accent;
          event(s, m, "branding_updated", "workspace");
        } else if (b.action === "invite") {
          ensure(m.role === "owner", 403, "owner_required");
          const email = b.email?.trim().toLowerCase();
          ensure(email && memberSchema.shape.email.safeParse(email).success && b.role, 400, "invalid_invitation");
          ensure(s.members.length < 100 && !s.members.some(x => x.email === email && x.status !== "revoked"),
            409, "member_exists_or_capacity_reached");
          const member = { id: randomUUID(), email, role: b.role, subject: null,
            status: "invited" as const, invitedAt: new Date().toISOString() };
          s.members.push(member); event(s, m, "member_invited_no_email_sent", member.id);
        } else if (b.action === "revokeMember") {
          ensure(m.role === "owner", 403, "owner_required");
          const target = s.members.find(x => x.id === b.memberId);
          ensure(target && target.role !== "owner" && target.status !== "revoked", 400, "invalid_member");
          target.status = "revoked";
          for (const d of s.documents) d.grants = d.grants.filter(id => id !== target.id);
          event(s, m, "member_revoked", target.id);
        } else {
          ensure(b.id, 400, "document_id_required");
          const d = document(s, b.id);
          ensure(canManage(m, d), 403, "document_management_denied");
          if (b.action === "delete") {
            if (d.status !== "deletion_pending") {
              d.status = "deletion_pending"; d.grants = [];
              event(s, m, "document_deletion_requested", d.id);
            }
          } else if (b.action === "rename") {
            ensure(d.status === "available" && b.name, 409, "document_not_available");
            const name = filename(b.name);
            ensure(name.slice(name.lastIndexOf(".")).toLowerCase() === d.name.slice(d.name.lastIndexOf(".")).toLowerCase(),
              400, "file_extension_cannot_change");
            d.name = name; event(s, m, "document_renamed", d.id);
          } else {
            ensure(m.role === "owner" && d.status === "available", 403, "owner_and_available_document_required");
            const target = s.members.find(x => x.id === b.memberId && x.status === "active");
            ensure(target && target.role !== "owner" && target.id !== d.uploadedBy, 400, "eligible_active_member_required");
            if (b.action === "grant" && d.grants.includes(target.id) && canRead(target, d)) return;
            d.grants = d.grants.filter(id => id !== target.id);
            delete d.grantVersions[target.id];
            delete d.grantExpirations[target.id];
            if (b.action === "grant") {
              d.grants.push(target.id); d.grantVersions[target.id] = randomUUID();
              d.grantExpirations[target.id] = new Date(Date.now() + 7 * 86400_000).toISOString();
            }
            event(s, m, b.action === "grant" ? "access_granted" : "access_revoked", d.id);
          }
        }
      });
      return b.action === "delete" ? erase(identity, b.id!) : { status: "committed" as const };
    },
  };
  return {
    ...api,
    complete: (identity: Identity, id: string) => boundedTransfer(() => api.complete(identity, id)),
    download: (identity: Identity, id: string) => boundedTransfer(() => api.download(identity, id)),
  };
}
export type DocumentsService = ReturnType<typeof documentService>;
