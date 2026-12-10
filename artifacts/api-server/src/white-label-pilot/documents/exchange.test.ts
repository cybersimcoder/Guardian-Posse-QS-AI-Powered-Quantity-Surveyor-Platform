import { afterEach, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { fixture, owner, reader, contributor, outsider } from "./fixtures.test-support.js";
import { sha256 } from "../authority.js";
const command = (action: string, data = {}) => ({ action, ...data, nonCuiAcknowledged: true });
const input = { name: "synthetic.txt", size: 4, sha256: sha256("test"), nonCuiAcknowledged: true };
afterEach(() => vi.useRealTimers());
async function setup() {
  const send = vi.fn(async () => ({ id: "sandbox-provider-id" }));
  const f = fixture(undefined, { send });
  await f.service.change(owner, command("invite", { email: reader.email, role: "reader" }));
  const invited = f.read().members.find(m => m.email === reader.email)!;
  return { ...f, send, invited };
}
async function available(f: Awaited<ReturnType<typeof setup>>) {
  const ticket = await f.service.upload(owner, input);
  f.data.set(f.read().documents.find(d => d.id === ticket.id)!.objectKey, { bytes: Buffer.from("test"), generation: "1" });
  await f.service.complete(owner, ticket.id);
  return ticket.id;
}
it("durably deduplicates invitations and provider acceptance without delivery/read claims", async () => {
  const f = await setup();
  const body = command("notify", { memberId: f.invited.id });
  await f.service.change(owner, body);
  await f.service.change(owner, body);
  expect(f.send).toHaveBeenCalledTimes(1);
  expect(f.read().notifications).toHaveLength(1);
  expect(f.read().notifications[0].status).toBe("provider_accepted");
  const ws = await f.service.snapshot(owner);
  expect(ws.notifications?.[0].deliveryEvidence).toBe("not_collected");
  expect(JSON.stringify(ws)).not.toContain("sandbox-provider-id");
  // Neither receiving nor claiming an invitation silently grants upload or per-file access.
  expect((await f.service.snapshot(reader)).me.role).toBe("reader");
  await expect(f.service.upload(reader, input)).rejects.toMatchObject({ status: 403 });
  await expect(f.service.download(reader, randomUUID())).rejects.toMatchObject({ status: 404 });
});
it("records provider failure, bounds retries and preserves the same provider idempotency key", async () => {
  vi.useFakeTimers();
  const f = await setup();
  f.send.mockRejectedValueOnce(new Error("private provider detail"));
  await f.service.change(owner, command("notify", { memberId: f.invited.id }));
  const id = f.read().notifications[0].id;
  expect(f.read().notifications[0].status).toBe("failed");
  expect(JSON.stringify(await f.service.snapshot(owner))).not.toContain("private provider detail");
  await expect(f.service.change(owner, command("retryNotification", { notificationId: id })))
    .rejects.toMatchObject({ status: 429 });
  vi.advanceTimersByTime(61000);
  await f.service.change(owner, command("retryNotification", { notificationId: id }));
  expect(f.send.mock.calls[0]).toEqual(f.send.mock.calls[1]);
  expect(f.read().notifications[0].status).toBe("provider_accepted");
});
it("never sends expired/revoked/forged invitations, or to an unauthorized organization", async () => {
  const f = await setup();
  for (const who of [outsider, reader])
    await expect(f.service.change(who, command("notify", { memberId: f.invited.id }))).rejects.toMatchObject({ status: 403 });
  await expect(f.service.change(owner, command("notify", { memberId: randomUUID() }))).rejects.toMatchObject({ status: 400 });
  await f.store.transaction(s => { s.members[1].invitedAt = new Date(Date.now() - 8 * 86400000).toISOString(); });
  await expect(f.service.change(owner, command("notify", { memberId: f.invited.id }))).rejects.toMatchObject({ status: 403 });
  await expect(f.service.snapshot(reader)).rejects.toMatchObject({ status: 403 });
  await f.service.change(owner, command("revokeMember", { memberId: f.invited.id }));
  await expect(f.service.snapshot(reader)).rejects.toMatchObject({ status: 403 });
  expect(f.send).not.toHaveBeenCalled();
});
it("requires a current file grant for notices and rechecks revocation for old emails", async () => {
  const f = await setup(), id = await available(f);
  const memberId = (await f.service.snapshot(reader)).me.id;
  const notice = command("notify", { id, memberId });
  await expect(f.service.change(owner, notice)).rejects.toMatchObject({ status: 403 });
  await f.service.change(owner, command("grant", { id, memberId }));
  await f.service.change(owner, notice);
  await f.service.change(owner, command("grant", { id, memberId }));
  await f.service.change(owner, notice);
  expect(f.send).toHaveBeenCalledTimes(1);
  expect((await f.service.download(reader, id)).bytes.toString()).toBe("test");
  await f.service.change(owner, command("revokeGrant", { id, memberId }));
  await expect(f.service.change(owner, notice)).rejects.toMatchObject({ status: 403 });
  await expect(f.service.download(reader, id)).rejects.toMatchObject({ status: 404 });
});
it("bounds failed retries by attempts and age; rejects retry after grant revocation", async () => {
  vi.useFakeTimers();
  const f = await setup(), id = await available(f);
  const memberId = (await f.service.snapshot(reader)).me.id;
  await f.service.change(owner, command("grant", { id, memberId }));
  f.send.mockRejectedValue(new Error("offline"));
  await f.service.change(owner, command("notify", { id, memberId }));
  const n = f.read().notifications[0].id;
  for (let i = 0; i < 2; i++) {
    vi.advanceTimersByTime(61000);
    await f.service.change(owner, command("retryNotification", { notificationId: n }));
  }
  vi.advanceTimersByTime(61000);
  await expect(f.service.change(owner, command("retryNotification", { notificationId: n }))).rejects.toMatchObject({ status: 409 });
  expect(f.send).toHaveBeenCalledTimes(3);
  await f.service.change(owner, command("revokeGrant", { id, memberId }));
  await expect(f.service.change(owner, command("retryNotification", { notificationId: n }))).rejects.toMatchObject({ status: 403 });
});
it("makes interrupted queued attempts recoverable without duplicate delivery", async () => {
  vi.useFakeTimers();
  const f = await setup();
  f.send.mockRejectedValue(new Error("timeout after provider may have accepted"));
  await f.service.change(owner, command("notify", { memberId: f.invited.id }));
  const n = f.read().notifications[0];
  await f.store.transaction(s => { s.notifications[0].status = "queued"; });
  vi.advanceTimersByTime(61000);
  f.send.mockResolvedValue({ id: "recovered" });
  await f.service.change(owner, command("retryNotification", { notificationId: n.id }));
  expect(f.send.mock.calls[0]).toEqual(f.send.mock.calls[1]);
  expect(f.read().notifications[0].status).toBe("provider_accepted");
});
it("does not restart an ambiguous send outside its bounded retry window", async () => {
  vi.useFakeTimers();
  const f = await setup();
  f.send.mockRejectedValue(new Error("timeout"));
  await f.service.change(owner, command("notify", { memberId: f.invited.id }));
  const n = f.read().notifications[0];
  vi.advanceTimersByTime(3600_001);
  await expect(f.service.change(owner, command("retryNotification", { notificationId: n.id })))
    .rejects.toMatchObject({ status: 409 });
  expect(f.send).toHaveBeenCalledTimes(1);
});
it("serializes concurrent notice requests without sending twice", async () => {
  const f = await setup();
  const requests = await Promise.allSettled([1, 2, 3].map(() =>
    f.service.change(owner, command("notify", { memberId: f.invited.id }))));
  expect(requests.some(r => r.status === "fulfilled")).toBe(true);
  expect(f.read().notifications).toHaveLength(1);
  expect(f.send).toHaveBeenCalledTimes(1);
});
it("retains reader limits and scans returned originals under existing contributor authority", async () => {
  const f = await setup(), id = await available(f);
  const readerId = (await f.service.snapshot(reader)).me.id;
  await f.service.change(owner, command("grant", { id, memberId: readerId }));
  await expect(f.service.upload(reader, { ...input, returnFor: id })).rejects.toMatchObject({ status: 403 });
  await f.service.change(owner, command("invite", { email: contributor.email, role: "contributor" }));
  const memberId = (await f.service.snapshot(contributor)).me.id;
  await expect(f.service.upload(contributor, { ...input, returnFor: id })).rejects.toMatchObject({ status: 403 });
  await f.service.change(owner, command("grant", { id, memberId }));
  await expect(f.service.upload(contributor, { ...input, size: 10485761, returnFor: id })).rejects.toThrow();
  const ticket = await f.service.upload(contributor, { ...input, returnFor: id });
  expect(f.read().documents.find(d => d.id === ticket.id)?.status).toBe("pending_upload");
  await expect(f.service.download(owner, ticket.id)).rejects.toMatchObject({ status: 409 });
  const row = f.read().documents.find(d => d.id === ticket.id)!;
  f.data.set(row.objectKey, { bytes: Buffer.from("test"), generation: "2" });
  await f.service.change(owner, command("revokeGrant", { id, memberId }));
  await expect(f.service.complete(contributor, ticket.id)).rejects.toMatchObject({ status: 403 });
  expect(f.read().documents.find(d => d.id === ticket.id)?.status).toBe("pending_upload");
  await f.service.complete(owner, ticket.id);
  expect((await f.service.download(owner, ticket.id)).bytes.toString()).toBe("test");
});
it("does not silently use a shared mail configuration", async () => {
  const f = fixture();
  expect((await f.service.snapshot(owner)).notificationsConfigured).toBe(false);
  await expect(f.service.change(owner, command("notify", { memberId: randomUUID() }))).rejects.toMatchObject({ status: 503 });
});
it("denies expired file grants even when an old email is reused", async () => {
  vi.useFakeTimers();
  const f = await setup(), id = await available(f);
  const memberId = (await f.service.snapshot(reader)).me.id;
  await f.service.change(owner, command("grant", { id, memberId }));
  await f.service.change(owner, command("notify", { id, memberId }));
  vi.advanceTimersByTime(8 * 86400_000);
  expect((await f.service.snapshot(reader)).documents).toHaveLength(0);
  await expect(f.service.download(reader, id)).rejects.toMatchObject({ status: 404 });
  await expect(f.service.change(owner, command("notify", { id, memberId }))).rejects.toMatchObject({ status: 403 });
  expect(f.send).toHaveBeenCalledTimes(1);
});
