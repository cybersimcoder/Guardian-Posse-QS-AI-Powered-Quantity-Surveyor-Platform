import { it, expect } from "vitest";
import { mkdtemp, rm, writeFile, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { backupDocuments, restoreDocuments } from "./backup.js";
import { fixture, owner, reader, memoryStore, testObjects } from "./fixtures.test-support.js";
import { documentService } from "./service.js";
import { sha256 } from "../authority.js";

it("backs up exact separate objects, restores new generations with grants, and rejects corrupt or wrong-bound backups", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "document-backup-"));
  try {
    const f = fixture(), content = Buffer.from("Private non-CUI backup original\n");
    const ticket = await f.service.upload(owner, { name: "backup.txt", size: content.length,
      sha256: sha256(content), nonCuiAcknowledged: true });
    const row = f.read().documents[0];
    f.data.set(row.objectKey, { bytes: content, generation: "old-generation" });
    await f.service.complete(owner, ticket.id);
    await f.service.change(owner, { action: "invite", email: reader.email, role: "reader", nonCuiAcknowledged: true });
    const memberId = (await f.service.snapshot(reader)).me.id;
    await f.service.change(owner, { action: "grant", id: ticket.id, memberId, nonCuiAcknowledged: true });
    const binding = { deploymentId: f.deploymentId, workspace: "test", ownerSubject: owner.subject };
    const directory = path.join(root, "snapshot");
    await backupDocuments(f.store, f.objects, directory, binding);
    expect((await readFile(path.join(directory, "metadata.json"), "utf8")).includes(content.toString())).toBe(false);
    const target = testObjects();
    target.objects.restore = async (key, bytes) => {
      if (target.data.has(key)) throw new Error("would_overwrite");
      target.data.set(key, { bytes, generation: "restored-generation" }); return "restored-generation";
    };
    const state = await restoreDocuments(target.objects, directory, binding);
    expect(state.documents[0].generation).toBe("restored-generation");
    const restored = documentService({ store: memoryStore(state).store, objects: target.objects,
      deploymentId: f.deploymentId, expectedOwner: owner, scan: async () => "clean", assertAuthority() {} });
    expect((await restored.download(reader, ticket.id)).bytes.equals(content)).toBe(true);
    await expect(restoreDocuments(target.objects, directory, { ...binding, workspace: "other" })).rejects.toThrow("binding_mismatch");
    await writeFile(path.join(directory, `${ticket.id}.bytes`), "corrupt");
    await expect(restoreDocuments(target.objects, directory, binding)).rejects.toThrow("backup_object_integrity_failed");
    await writeFile(path.join(directory, "metadata.json"), "{}");
    await expect(restoreDocuments(target.objects, directory, binding)).rejects.toThrow("backup_metadata_integrity_failed");
  } finally { await rm(root, { recursive: true, force: true }); }
});
