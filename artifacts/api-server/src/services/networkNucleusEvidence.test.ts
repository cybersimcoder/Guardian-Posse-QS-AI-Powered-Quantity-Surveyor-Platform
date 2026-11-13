import { afterEach, describe, expect, it, vi } from "vitest";
import { chmod, mkdtemp, readFile, readdir, rm, stat, writeFile, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash, createHmac, hkdfSync } from "node:crypto";
import { createNetworkNucleusEvidence } from "./networkNucleusEvidence.js";
import { nc2DecodeStrict } from "../lib/embeddedCodec.js";
import { canonical } from "../lib/guardian-governor.js";

const dirs: string[] = [];
afterEach(async () => { for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true }); });
const report = () => ({
  schema: "gp.hub-pi1.operations-observation.v1", capturedAt: "2026-10-14T00:00:00Z",
  role: "hub", status: "OBSERVATION_ONLY", signature: "NOT_PROVIDED",
  network: { observation: "OBSERVED", defaultInterface: "en0", ipv4: "192.168.68.20" },
  limitations: Array(12).fill("Local observations only; not verified hardware acceptance."),
});
async function fixture() {
  const root = await mkdtemp(join(tmpdir(), "gp-network-evidence-"));
  dirs.push(root);
  const rows = new Map<string, any[]>();
  const deps = {
    root, secret: () => "fixture-custody-key-not-a-real-secret",
    collect: async () => report(),
    persist: async (owner: string, manifest: any) => {
      rows.set(owner, [...(rows.get(owner) ?? []), structuredClone(manifest)]);
      return structuredClone(manifest);
    },
    history: async (owner: string) => structuredClone(rows.get(owner) ?? []),
  };
  return { root, rows, deps, service: createNetworkNucleusEvidence(deps) };
}
describe("retained capture recovery", () => {
  it("verifies retained bytes after service reconstruction and links a fresh observation without changing history", async () => {
    const f = await fixture();
    const first = await f.service.capture("platform:one");
    const original = structuredClone(f.rows.get("platform:one"));
    const restarted = createNetworkNucleusEvidence(f.deps);
    expect((await restarted.get("platform:one", first.id))?.record).toEqual(first);
    const next = await restarted.capture("platform:one", first.id);
    expect(next.id).not.toBe(first.id);
    expect(next.previousRecordId).toBe(first.id);
    expect(next.previousArtifactSha256).toBe(first.artifactSha256);
    expect(f.rows.get("platform:one")![0]).toEqual(original![0]);
    expect((await restarted.list("platform:one"))).toHaveLength(2);
  });
  it("does not collect under a different owner or when the predecessor is missing", async () => {
    const f = await fixture();
    const first = await f.service.capture("platform:one");
    const collect = vi.fn(f.deps.collect);
    const restarted = createNetworkNucleusEvidence({ ...f.deps, collect });
    await expect(restarted.capture("platform:two", first.id)).rejects.toThrow("previous_evidence_not_found");
    expect(collect).not.toHaveBeenCalled();
    expect(await restarted.get("platform:two", first.id)).toBeNull();
  });
});
const artifactPath = (root: string, owner: string, id: string) =>
  join(root, createHash("sha256").update(owner).digest("hex"), `${id}.nc2.enc`);

describe("network observations → Nucleus → retained evidence", () => {
  it("compresses actual source bytes, verifies exact restoration, and survives a fresh service instance", async () => {
    const f = await fixture();
    const r = await f.service.capture("platform:one");
    expect(r.savedBytes).toBe(r.inputBytes - r.codecBytes);
    expect(r.retainedBytes).toBe(r.codecBytes + 32);
    expect(r.codecBytes).toBeLessThan(r.inputBytes);
    expect(r.exactBytesVerified).toBe(true);
    expect(r.sourceSignature).toBe("NOT_PROVIDED");
    expect(r.pcmAcceptance).toBe("NOT_ESTABLISHED");
    const fresh = createNetworkNucleusEvidence(f.deps);
    expect(await fresh.list("platform:one")).toEqual([r]);
    const restored = await fresh.get("platform:one", r.id);
    expect(restored?.report).toEqual(report());
    expect(JSON.parse(nc2DecodeStrict(restored!.payload.toString("base64")).data)).toEqual(report());
    const file = artifactPath(f.root, "platform:one", r.id);
    expect((await stat(file)).mode & 0o077).toBe(0);
    expect((await readFile(file)).includes(Buffer.from("192.168.68.20"))).toBe(false);
    expect(JSON.stringify(f.rows.get("platform:one"))).not.toContain("192.168.68.20");
  });

  it("does not let a different account read or transplant the retained record", async () => {
    const f = await fixture();
    const r = await f.service.capture("platform:one");
    expect(await f.service.list("platform:two")).toEqual([]);
    expect(await f.service.get("platform:two", r.id)).toBeNull();
    f.rows.set("platform:two", structuredClone(f.rows.get("platform:one")!));
    await expect(f.service.list("platform:two")).rejects.toThrow("scope_or_integrity");
  });

  it("detects modified metrics, encrypted bytes, and missing artifacts rather than reporting success", async () => {
    const f = await fixture();
    const r = await f.service.capture("platform:one");
    const manifest = f.rows.get("platform:one")![0];
    manifest.record.codecBytes += 1;
    await expect(f.service.list("platform:one")).rejects.toThrow("manifest_integrity");
    manifest.record.codecBytes -= 1;
    const file = artifactPath(f.root, "platform:one", r.id);
    const bytes = await readFile(file);
    bytes[32] ^= 1;
    await writeFile(file, bytes);
    await expect(f.service.get("platform:one", r.id)).rejects.toThrow("artifact_integrity");
    await rm(file);
    await expect(f.service.list("platform:one")).rejects.toThrow();
  });

  it("requires a custody key, a supported source report, and bounded input before claiming retention", async () => {
    const f = await fixture();
    await expect(createNetworkNucleusEvidence({ ...f.deps, secret: () => undefined }).capture("one")).rejects.toThrow("key_unavailable");
    await expect(createNetworkNucleusEvidence({
      ...f.deps, collect: async () => ({ ...report(), status: "UNSUPPORTED_HOST" }),
    }).capture("one")).rejects.toThrow("unsupported");
    await expect(createNetworkNucleusEvidence({
      ...f.deps, collect: async () => ({ ...report(), oversized: "x".repeat(65537) }),
    }).capture("one")).rejects.toThrow("too_large");
    expect(f.rows.size).toBe(0);
    expect(await readdir(f.root)).toEqual([]);
  });

  it("keeps source gaps visible and rejects persistence failure without fake successful history", async () => {
    const f = await fixture();
    const gaps = createNetworkNucleusEvidence({
      ...f.deps, collect: async () => ({ ...report(), network: { observation: "UNKNOWN" } }),
    });
    const r = await gaps.capture("one");
    expect((await gaps.get("one", r.id))?.report.network).toEqual({ observation: "UNKNOWN" });
    await expect(createNetworkNucleusEvidence({
      ...f.deps, persist: async () => { throw new Error("fixture_db_unavailable"); },
    }).capture("two")).rejects.toThrow("db_unavailable");
    expect(await f.service.list("two")).toEqual([]);
  });

  it("rejects arbitrary artifact paths and symlink substitution", async () => {
    const f = await fixture();
    const r = await f.service.capture("one");
    expect(await f.service.get("one", "../../outside")).toBeNull();
    const file = artifactPath(f.root, "one", r.id);
    const outside = join(f.root, "untrusted-copy");
    await writeFile(outside, await readFile(file), { mode: 0o600 });
    await rm(file);
    await symlink(outside, file);
    await expect(f.service.get("one", r.id)).rejects.toThrow("unsafe_evidence_artifact");
  });

  it("retains both generations through session-key rotation and process reconstruction without rewriting evidence", async () => {
    const f = await fixture();
    let current = "fixture-old-session-key";
    const deps = { ...f.deps, secret: () => current };
    const first = await createNetworkNucleusEvidence(deps).capture("one");
    const oldManifest = structuredClone(f.rows.get("one")![0]);
    const oldBytes = await readFile(artifactPath(f.root, "one", first.id));
    current = "fixture-new-session-key";
    const second = await createNetworkNucleusEvidence(deps).capture("one");
    expect(f.rows.get("one")![1].custodyKeyId).not.toBe(oldManifest.custodyKeyId);
    const fresh = createNetworkNucleusEvidence(deps);
    expect(await fresh.list("one")).toEqual([first, second]);
    expect((await fresh.get("one", first.id))?.report).toEqual(report());
    expect(f.rows.get("one")![0]).toEqual(oldManifest);
    expect(await readFile(artifactPath(f.root, "one", first.id))).toEqual(oldBytes);
    // Historical reads work without an active session key; new capture cannot.
    const readOnly = createNetworkNucleusEvidence({ ...deps, secret: () => undefined });
    expect(await readOnly.list("one")).toEqual([first, second]);
    await expect(readOnly.capture("one")).rejects.toThrow("key_unavailable");
  });

  it("archives verified legacy keys before rotation, retaining old manifests and artifact hashes exactly", async () => {
    const f = await fixture();
    const record = await f.service.capture("one");
    const row = f.rows.get("one")![0];
    delete row.custodyKeyId;
    const key = Buffer.from(hkdfSync("sha256", f.deps.secret(), "one", "gp.network-nucleus.custody.v1", 32));
    row.mac = createHmac("sha256", key).update(canonical({ ownerScope: "one", record })).digest("hex");
    const folder = join(f.root, createHash("sha256").update("one").digest("hex"), ".custody-keys");
    await rm(folder, { recursive: true });
    const originalManifest = structuredClone(row);
    const originalBytes = await readFile(artifactPath(f.root, "one", record.id));
    // Rotation before any verified archival cannot recover a lost legacy key.
    await expect(createNetworkNucleusEvidence({
      ...f.deps, secret: () => "fixture-original-key-unavailable",
    }).list("one")).rejects.toThrow("manifest_integrity");
    await expect(readdir(folder)).rejects.toThrow();
    expect(await f.service.list("one")).toEqual([record]);
    const rotated = createNetworkNucleusEvidence({ ...f.deps, secret: () => "fixture-rotated" });
    expect(await rotated.list("one")).toEqual([record]);
    expect(row).toEqual(originalManifest);
    expect(await readFile(artifactPath(f.root, "one", record.id))).toEqual(originalBytes);
  });

  it("fails closed for missing, substituted, permissive or corrupt historical keys", async () => {
    const f = await fixture();
    const r = await f.service.capture("one");
    const row = f.rows.get("one")![0];
    const folder = join(f.root, createHash("sha256").update("one").digest("hex"), ".custody-keys");
    const file = join(folder, `${row.custodyKeyId}.key`);
    const original = await readFile(file);
    await chmod(file, 0o644);
    await expect(f.service.get("one", r.id)).rejects.toThrow("unsafe_custody_key");
    await chmod(file, 0o600);
    await writeFile(file, Buffer.alloc(32, 7), { mode: 0o600 });
    await expect(f.service.get("one", r.id)).rejects.toThrow("custody_key_integrity");
    await writeFile(file, original);
    const outside = join(f.root, "fixture-key-copy");
    await writeFile(outside, original, { mode: 0o600 });
    await rm(file);
    await symlink(outside, file);
    await expect(f.service.get("one", r.id)).rejects.toThrow();
    await rm(file);
    await expect(f.service.get("one", r.id)).rejects.toThrow();
  });

  it("does not archive a legacy key for altered evidence, and binds the new key id to the manifest", async () => {
    const f = await fixture();
    const r = await f.service.capture("one");
    const row = f.rows.get("one")![0];
    await createNetworkNucleusEvidence({ ...f.deps, secret: () => "fixture-other-generation" }).capture("one");
    row.custodyKeyId = f.rows.get("one")![1].custodyKeyId;
    await expect(f.service.get("one", r.id)).rejects.toThrow("manifest_integrity");
    delete row.custodyKeyId;
    const folder = join(f.root, createHash("sha256").update("one").digest("hex"), ".custody-keys");
    await rm(folder, { recursive: true });
    await expect(f.service.get("one", r.id)).rejects.toThrow("manifest_integrity");
    await expect(readdir(folder)).rejects.toThrow();
  });
});
