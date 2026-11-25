import { describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { sha256 } from "../authority.js";
import { fixture, owner, reader, contributor, outsider } from "./fixtures.test-support.js";
import { initialState } from "./model.js";
const command = (action: string, data = {}) => ({ action, ...data, nonCuiAcknowledged: true });
const bytes = Buffer.from("Original non-CUI acceptance bytes.\n", "utf8");
async function upload(f: ReturnType<typeof fixture>, who = owner, name = "original.txt", content = bytes) {
  const ticket = await f.service.upload(who, { name, size: content.length, sha256: sha256(content), nonCuiAcknowledged: true });
  const row = f.read().documents.find(d => d.id === ticket.id)!;
  f.data.set(row.objectKey, { bytes: Buffer.from(content), generation: "1" });
  return ticket.id;
}
async function invite(f: ReturnType<typeof fixture>, who = reader, role: "reader" | "contributor" = "reader") {
  await f.service.change(owner, command("invite", { email: who.email, role }));
  return (await f.service.snapshot(who)).me.id;
}
describe("dedicated White Label document custody", () => {
  it("shares exact bytes with a named reader; revocation stops old URLs and membership", async () => {
    const f = fixture(), id = await upload(f), memberId = await invite(f);
    await f.service.complete(owner, id);
    expect((await f.service.snapshot(reader)).documents).toEqual([]);
    await expect(f.service.download(reader, id)).rejects.toMatchObject({ status: 404 });
    await f.service.change(owner, command("grant", { id, memberId }));
    expect((await f.service.download(reader, id)).bytes.equals(bytes)).toBe(true);
    await f.service.change(owner, command("revokeGrant", { id, memberId }));
    await expect(f.service.download(reader, id)).rejects.toMatchObject({ status: 404 });
    await f.service.change(owner, command("grant", { id, memberId }));
    await f.service.change(owner, command("revokeMember", { memberId }));
    await expect(f.service.snapshot(reader)).rejects.toMatchObject({ status: 403 });
    expect(f.read().activity.map(a => a.action)).toContain("download_authorized");
    expect(JSON.stringify(f.read())).not.toContain(bytes.toString());
  });
  it("denies anonymous organization joins, identity/email substitution, and other deployment records", async () => {
    const f = fixture();
    await expect(f.service.snapshot(outsider)).rejects.toMatchObject({ status: 403 });
    await expect(f.service.snapshot({ ...owner, subject: "fake" })).rejects.toMatchObject({ status: 403 });
    const id = await upload(f); await f.service.complete(owner, id);
    const other = fixture(initialState("Other organization", outsider));
    await expect(other.service.download(outsider, id)).rejects.toMatchObject({ status: 404 });
    await expect(f.service.download(owner, randomUUID())).rejects.toMatchObject({ status: 404 });
  });
  it("enforces reader and contributor permissions on every mutation", async () => {
    const f = fixture(), readerId = await invite(f), contributorId = await invite(f, contributor, "contributor");
    const ownerFile = await upload(f); await f.service.complete(owner, ownerFile);
    await expect(f.service.upload(reader, { name: "x.txt", size: 1, sha256: sha256("x"), nonCuiAcknowledged: true }))
      .rejects.toMatchObject({ status: 403 });
    const own = await upload(f, contributor); await f.service.complete(contributor, own);
    await f.service.change(contributor, command("rename", { id: own, name: "renamed.txt" }));
    for (const action of ["rename", "delete", "grant", "revokeGrant"])
      await expect(f.service.change(contributor, command(action, { id: ownerFile, name: "x.txt", memberId: readerId })))
        .rejects.toMatchObject({ status: 403 });
    for (const action of ["invite", "revokeMember", "branding"])
      await expect(f.service.change(contributor, command(action, { memberId: contributorId, email: "x@example.test",
        role: "reader", name: "X", accent: "teal" }))).rejects.toMatchObject({ status: 403 });
    expect((await f.service.snapshot(reader)).members.map(m => m.id)).toEqual([readerId]);
    await expect(f.service.change(reader, command("rename", { id: own, name: "x.txt" })))
      .rejects.toMatchObject({ status: 403 });
  });
  it("blocks availability until verified; handles interrupted uploads and scanner outages honestly", async () => {
    const f = fixture(), id = await upload(f);
    await expect(f.service.download(owner, id)).rejects.toMatchObject({ status: 409 });
    const row = f.read().documents[0], object = f.data.get(row.objectKey)!;
    f.data.delete(row.objectKey);
    await expect(f.service.complete(owner, id)).rejects.toThrow("object_missing");
    expect(f.read().documents[0].status).toBe("pending_upload");
    f.data.set(row.objectKey, object); f.scannerFailure(true);
    await expect(f.service.complete(owner, id)).rejects.toThrow("scanner_unavailable");
    expect(f.read().documents[0].status).toBe("pending_upload");
    f.scannerFailure(false); await f.service.complete(owner, id);
    expect((await f.service.complete(owner, id)).status).toBe("available");
  });
  it("quarantines tampered, infected, binary-as-text and invalid PDF objects", async () => {
    for (const scenario of ["tamper", "infected", "binary", "pdf"]) {
      const f = fixture();
      const id = await upload(f, owner, scenario === "pdf" ? "x.pdf" : "x.txt",
        scenario === "binary" ? Buffer.from([0, 1, 255]) : bytes);
      if (scenario === "infected") f.infected();
      if (scenario === "tamper") f.data.get(f.read().documents[0].objectKey)!.bytes = Buffer.from("altered");
      expect((await f.service.complete(owner, id)).status).toBe("quarantined");
      await expect(f.service.download(owner, id)).rejects.toMatchObject({ status: 409 });
    }
  });
  it("rechecks authority and membership after storage reads and never serves missing/tampered bytes", async () => {
    const f = fixture(), id = await upload(f), memberId = await invite(f);
    await f.service.complete(owner, id);
    await f.service.change(owner, command("grant", { id, memberId }));
    f.failRead(true); await expect(f.service.download(reader, id)).rejects.toThrow();
    f.failRead(false);
    const original = f.objects.read;
    f.objects.read = async (...args) => {
      const result = await original(...args);
      await f.service.change(owner, command("revokeGrant", { id, memberId })); return result;
    };
    await expect(f.service.download(reader, id)).rejects.toMatchObject({ status: 403 });
    f.objects.read = original;
    f.data.get(f.read().documents[0].objectKey)!.bytes = Buffer.from("tamper");
    await expect(f.service.download(owner, id)).rejects.toMatchObject({ status: 409 });
    f.suspend(); await expect(f.service.snapshot(owner)).rejects.toThrow("authority_suspended");
  });
  it("removes access before object deletion and keeps failed or live-capability cleanup pending", async () => {
    const f = fixture(), id = await upload(f); await f.service.complete(owner, id);
    f.failDelete(true);
    expect((await f.service.change(owner, command("delete", { id }))).status).toBe("deletion_pending");
    await expect(f.service.download(owner, id)).rejects.toMatchObject({ status: 409 });
    f.failDelete(false);
    expect((await f.service.change(owner, command("delete", { id }))).status).toBe("deletion_pending");
    // Simulate expiry without slowing tests. Persisted tombstone survives restart.
    await f.store.transaction(s => { s.documents[0].createdAt = new Date(Date.now() - 7 * 60000).toISOString(); });
    f.data.set(f.read().documents[0].objectKey, { bytes, generation: "2" });
    expect((await f.service.change(owner, command("delete", { id }))).status).toBe("deleted");
    expect(f.data.size).toBe(0);
    expect((await f.service.snapshot(owner)).documents).toEqual([]);
  });
  it("requires explicit non-CUI confirmation, bounded file types/size, and safe branding", async () => {
    const f = fixture();
    for (const name of ["x.html", "../x.txt", ".hidden.txt", "x\r\n.txt", "x.exe"])
      await expect(f.service.upload(owner, { name, size: 1, sha256: sha256("x"), nonCuiAcknowledged: true })).rejects.toThrow();
    for (const size of [0, 10485761])
      await expect(f.service.upload(owner, { name: "x.txt", size, sha256: sha256("x"), nonCuiAcknowledged: true })).rejects.toThrow();
    await expect(f.service.upload(owner, { name: "x.txt", size: 1, sha256: sha256("x"), nonCuiAcknowledged: false }))
      .rejects.toMatchObject({ status: 400 });
    await expect(f.service.change(owner, { action: "branding", name: "Test", accent: "teal", nonCuiAcknowledged: false }))
      .rejects.toMatchObject({ status: 400 });
    await f.service.change(owner, command("branding", { name: "Accepted organization", accent: "teal" }));
    expect((await f.service.snapshot(owner)).name).toBe("Accepted organization");
    expect(JSON.stringify(await f.service.snapshot(owner))).not.toContain("objectKey");
  });
  it("serializes duplicate invitations and refuses implicit reinvitation or self owner revocation", async () => {
    const f = fixture();
    const results = await Promise.allSettled([1, 2].map(() =>
      f.service.change(owner, command("invite", { email: reader.email, role: "reader" }))));
    expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1);
    const ownerId = (await f.service.snapshot(owner)).me.id;
    await expect(f.service.change(owner, command("revokeMember", { memberId: ownerId }))).rejects.toMatchObject({ status: 400 });
    await expect(f.service.change(owner, command("grant", { id: randomUUID(), memberId: randomUUID() })))
      .rejects.toMatchObject({ status: 404 });
  });
  it("refuses a database owner that no longer matches the deployment authority", async () => {
    const f = fixture();
    await f.store.transaction(s => { s.members[0].subject = outsider.subject; s.members[0].email = outsider.email; });
    await expect(f.service.snapshot(outsider)).rejects.toMatchObject({ status: 503, message: "document_owner_binding_mismatch" });
  });
});
