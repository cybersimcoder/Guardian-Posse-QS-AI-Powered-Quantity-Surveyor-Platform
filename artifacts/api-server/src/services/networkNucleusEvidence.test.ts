import { afterEach, describe, expect, it } from "vitest";
import { mkdtemp, readFile, readdir, rm, stat, writeFile, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { createNetworkNucleusEvidence } from "./networkNucleusEvidence.js";
import { nc2DecodeStrict } from "../lib/embeddedCodec.js";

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
});
