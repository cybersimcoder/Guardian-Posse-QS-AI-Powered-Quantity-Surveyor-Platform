import { afterEach, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { RelayCredentialStore } from "./relayCredentialStore.js";

const roots: string[] = [];
afterEach(() => { for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true }); });
function fixture() {
  const root = mkdtempSync(path.join(os.tmpdir(), "relay-custody-")); roots.push(root);
  const key = randomBytes(32), binding = { origin: "https://gpcybersecurity.com", relayId: "fixture-pinned" };
  return { root, key, binding, store: new RelayCredentialStore(root, key, binding) };
}
describe("encrypted pinned relay credential custody", () => {
  it("recovers exact credentials in a new instance without retaining plaintext", () => {
    const { root, key, binding, store } = fixture();
    store.write("fixture-not-a-live-secret");
    expect(readFileSync(path.join(root, "credential.json"), "utf8")).not.toContain("fixture-not-a-live-secret");
    expect(new RelayCredentialStore(root, key, binding).read()).toBe("fixture-not-a-live-secret");
    store.write("fixture-rotated"); expect(store.read()).toBe("fixture-rotated");
  });
  it("rejects a different origin, identity or key without adopting the record", () => {
    const { root, key, binding, store } = fixture(); store.write("fixture");
    expect(() => new RelayCredentialStore(root, randomBytes(32), binding).read()).toThrow();
    expect(() => new RelayCredentialStore(root, key, { ...binding, relayId: "other" }).read()).toThrow(/binding/);
    expect(() => new RelayCredentialStore(root, key, { ...binding, origin: "https://other.example" }).read()).toThrow(/binding/);
  });
  it("refuses corrupt and overly permissive custody rather than using a fallback", () => {
    const { root, store } = fixture(); store.write("fixture");
    writeFileSync(path.join(root, "credential.json"), "{broken"); expect(() => store.read()).toThrow();
    chmodSync(root, 0o755); expect(() => store.write("replacement")).toThrow(/private/);
  });
  it("does not race another writer or generate authority for missing storage", () => {
    const { root, store } = fixture(); expect(store.read()).toBeNull();
    writeFileSync(path.join(root, "credential.lock"), "", { mode: 0o600 });
    expect(() => store.write("fixture")).toThrow(); expect(store.read()).toBeNull();
  });
});
