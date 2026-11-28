// TEST ONLY. Not imported by either production entrypoint or package build.
import { randomUUID } from "node:crypto";
import { initialState, type State } from "./model.js";
import type { DocumentStore } from "./store.js";
import type { DocumentObjects } from "./storage.js";
import { documentService } from "./service.js";
import type { NotificationTransport } from "./notifications.js";
export const owner = { subject: "owner_test", email: "owner@example.test" };
export const reader = { subject: "reader_test", email: "reader@example.test" };
export const contributor = { subject: "contributor_test", email: "contributor@example.test" };
export const outsider = { subject: "outsider_test", email: "outsider@example.test" };
export function memoryStore(seed = initialState("Acceptance organization", owner)) {
  let state = structuredClone(seed), tail = Promise.resolve();
  const store: DocumentStore = {
    async transaction(fn) {
      let unlock!: () => void;
      const previous = tail;
      tail = new Promise(resolve => { unlock = resolve; });
      await previous;
      try {
        const next = structuredClone(state);
        const result = await fn(next);
        state = next;
        return result;
      } finally { unlock(); }
    },
  };
  return { store, read: () => structuredClone(state) };
}
export function testObjects() {
  const data = new Map<string, { bytes: Buffer; generation: string }>();
  let failDelete = false, failRead = false;
  const objects: DocumentObjects = {
    async upload(key) {
      return { uploadUrl: `https://objects.example.test/${key}`, expiresAt: new Date(Date.now() + 300000).toISOString(),
        headers: { "Content-Type": "application/octet-stream", "x-goog-if-generation-match": "0" } };
    },
    async read(key, generation) {
      if (failRead) throw new Error("storage_unavailable");
      const object = data.get(key);
      if (!object || generation && object.generation !== generation) throw new Error("object_missing");
      return { bytes: Buffer.from(object.bytes), generation: object.generation };
    },
    async delete(key) { if (failDelete) throw new Error("delete_failed"); data.delete(key); },
  };
  return { data, objects, failDelete: (v: boolean) => { failDelete = v; }, failRead: (v: boolean) => { failRead = v; } };
}
export function fixture(seed?: State, notifications?: NotificationTransport) {
  const memory = memoryStore(seed), storage = testObjects();
  let suspended = false, scannerFailure = false, infected = false;
  const deploymentId = randomUUID();
  const seededOwner = seed?.members.find(m => m.role === "owner");
  const service = documentService({
    store: memory.store, objects: storage.objects, deploymentId,
    expectedOwner: seededOwner ? { subject: seededOwner.subject!, email: seededOwner.email } : owner, notifications,
    scan: async () => { if (scannerFailure) throw new Error("scanner_unavailable"); return infected ? "infected" : "clean"; },
    assertAuthority: () => { if (suspended) throw new Error("authority_suspended"); },
  });
  return { ...memory, ...storage, service, deploymentId,
    suspend: () => { suspended = true; }, scannerFailure: (v: boolean) => { scannerFailure = v; },
    infected: () => { infected = true; } };
}
