import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { canonicalBinding, CODEC_BINDING_SCHEMA, loadCodecArtifactBinding,
  assertVerifiedCodecBinding, hostedCodecProfile } from "./codec-artifact-binding.js";
const sha = (value: string | Buffer) => createHash("sha256").update(value).digest("hex");
function fixture(work: (f: any) => void) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "gp-binding-fixture-"));
  fs.chmodSync(directory, 0o700);
  const bundle = path.join(directory, "governor.mjs"), manifestPath = path.join(directory, "codec-binding.json");
  fs.writeFileSync(bundle, "inert synthetic artifact; never evaluated\n");
  fs.mkdirSync(path.join(directory, "chunks"));
  const chunk = path.join(directory, "chunks/app-A1.mjs");
  fs.writeFileSync(chunk, "inert lazy application; never evaluated\n");
  const expected = { source: sha("synthetic codec source"), settings: sha("synthetic compiler settings") };
  const manifest: any = {
    schema: CODEC_BINDING_SCHEMA, generator: "gp-governor-build-v2", nodeMajor: 22,
    codecSourceSha256: expected.source, buildSettingsDigest: expected.settings,
    bundleSha256: sha(fs.readFileSync(bundle)),
    files: [{ path: "chunks/app-A1.mjs", sha256: sha(fs.readFileSync(chunk)) },
      { path: "governor.mjs", sha256: sha(fs.readFileSync(bundle)) }],
  };
  let bytes: Buffer;
  function write(text = canonicalBinding(manifest) + "\n") {
    bytes = Buffer.from(text); fs.writeFileSync(manifestPath, bytes); return sha(bytes);
  }
  const pin = write();
  try { work({ directory, bundle, chunk, manifestPath, expected, manifest, pin, write,
    load: (p = pin) => loadCodecArtifactBinding(pathToFileURL(bundle), p, expected) }); }
  finally { fs.rmSync(directory, { recursive: true, force: true }); }
}
describe("packaged codec binding (inert private fixtures; not release adoption)", () => {
  it("binds exact bundle/source bytes and creates an immutable internal capability", () => fixture(f => {
    const binding = f.load();
    expect(binding.bundleSha256).toBe(sha(fs.readFileSync(f.bundle)));
    expect(binding.manifestDigest).toBe(f.pin);
    expect(Object.isFrozen(binding)).toBe(true);
    expect(() => assertVerifiedCodecBinding(binding)).not.toThrow();
    expect(hostedCodecProfile(binding).artifactBinding?.manifestDigest).toBe(f.pin);
  }));
  it.each([{}, null, undefined, { manifestDigest: "0".repeat(64) }])("does not trust caller-shaped binding objects", value => {
    expect(() => assertVerifiedCodecBinding(value)).toThrow();
  });
  it("does not treat a source checkout as a packaged artifact", () => fixture(f => {
    expect(() => loadCodecArtifactBinding(pathToFileURL(f.bundle), f.pin)).toThrow(/BUILD_IDENTITY_MISSING/);
  }));
  it("rejects a wrong approved pin", () => fixture(f => {
    expect(() => f.load("0".repeat(64))).toThrow(/PIN_MISMATCH/);
  }));
  it("rejects modified bundle bytes even with an unchanged manifest", () => fixture(f => {
    fs.appendFileSync(f.bundle, "tampered");
    expect(() => f.load()).toThrow(/BUNDLE_MISMATCH/);
  }));
  it("rejects changed lazy-chunk bytes even when the entry bytes are unchanged", () => fixture(f => {
    fs.appendFileSync(f.chunk, "changed");
    expect(() => f.load()).toThrow(/BUNDLE_MISMATCH/);
  }));
  it("rejects a pinned but incomplete runtime inventory", () => fixture(f => {
    f.manifest.files.shift();
    expect(() => f.load(f.write())).toThrow(/INVENTORY_MISMATCH/);
  }));
  it("rejects missing and unexpected runtime files", () => fixture(f => {
    fs.unlinkSync(f.chunk);
    expect(() => f.load()).toThrow(/INVENTORY_MISMATCH/);
    fs.writeFileSync(path.join(f.directory, "chunks/extra.mjs"), "inert");
    expect(() => f.load()).toThrow(/INVENTORY_MISMATCH/);
  }));
  it.each(["../escape.mjs", "/tmp/escape.mjs", "chunks/../governor.mjs",
    "chunks/nested/app.mjs", "chunks/app.js", "chunks/app\\evil.mjs"])(
    "rejects unsafe runtime path %s before reading it", name => fixture(f => {
      f.manifest.files[0].path = name;
      expect(() => f.load(f.write())).toThrow(/MANIFEST_INVALID/);
    }));
  it.each(["duplicate path", "unsorted", "missing entry", "contradictory entry hash", "unknown field", "too many"])(
    "rejects %s in a selected canonical inventory", variant => fixture(f => {
      if (variant === "duplicate path") f.manifest.files.splice(1, 0, { ...f.manifest.files[0] });
      if (variant === "unsorted") f.manifest.files.reverse();
      if (variant === "missing entry") f.manifest.files.pop();
      if (variant === "contradictory entry hash") f.manifest.files[1].sha256 = "0".repeat(64);
      if (variant === "unknown field") f.manifest.files[0].extra = true;
      if (variant === "too many") f.manifest.files = Array.from({ length: 33 }, () => ({ ...f.manifest.files[0] }));
      expect(() => f.load(f.write())).toThrow(/MANIFEST_INVALID/);
    }));
  it("rejects v1 even when explicitly pinned, without a legacy fallback", () => fixture(f => {
    delete f.manifest.files;
    f.manifest.schema = "gp.hosted-codec-artifact-binding.v1";
    f.manifest.generator = "gp-governor-build-v1";
    expect(() => f.load(f.write())).toThrow(/MANIFEST_INVALID/);
  }));
  it("rejects duplicate keys inside a runtime-file record", () => fixture(f => {
    const text = (canonicalBinding(f.manifest) + "\n").replace(
      '"path":"chunks/app-A1.mjs"', '"path":"decoy","path":"chunks/app-A1.mjs"');
    expect(() => f.load(f.write(text))).toThrow(/MANIFEST_INVALID/);
  }));
  it.each(["file", "directory"])("rejects a linked chunk %s", variant => fixture(f => {
    if (variant === "file") {
      fs.unlinkSync(f.chunk); fs.symlinkSync(f.bundle, f.chunk);
    } else {
      fs.renameSync(path.join(f.directory, "chunks"), path.join(f.directory, "elsewhere"));
      fs.symlinkSync(path.join(f.directory, "elsewhere"), path.join(f.directory, "chunks"));
    }
    expect(() => f.load()).toThrow(/UNSAFE/);
  }));
  it("rejects an over-limit total package even when each file is individually bounded", () => fixture(f => {
    const bytes = Buffer.alloc(16 * 1024 * 1024 - 1, 0x61);
    fs.writeFileSync(f.chunk, bytes); f.manifest.files[0].sha256 = sha(bytes);
    expect(() => f.load(f.write())).toThrow(/FILE_UNSAFE/);
  }));
  it.each(["schema", "generator", "nodeMajor", "codecSourceSha256", "buildSettingsDigest", "bundleSha256"])(
    "rejects an internally wrong manifest %s even when its bytes match the selected test pin", field => fixture(f => {
      f.manifest[field] = field === "nodeMajor" ? 26 : "wrong";
      expect(() => f.load(f.write())).toThrow(/MANIFEST_INVALID/);
    }));
  it.each(["duplicate", "unknown", "whitespace", "nonobject", "invalid UTF-8"])(
    "rejects %s before considering the manifest authoritative", variant => fixture(f => {
      let text = canonicalBinding(f.manifest) + "\n";
      if (variant === "duplicate") text = '{"schema":"decoy",' + text.slice(1);
      if (variant === "unknown") { f.manifest.extra = true; text = canonicalBinding(f.manifest) + "\n"; }
      if (variant === "whitespace") text = " " + text;
      if (variant === "nonobject") text = "[]\n";
      let pin = f.write(text);
      if (variant === "invalid UTF-8") {
        const bytes = Buffer.from([0xff]); fs.writeFileSync(f.manifestPath, bytes); pin = sha(bytes);
      }
      expect(() => f.load(pin)).toThrow();
    }));
  it.each(["governor.mjs", "codec-binding.json"])("rejects a missing or linked %s", name => fixture(f => {
    const file = path.join(f.directory, name), other = path.join(f.directory, "elsewhere");
    fs.renameSync(file, other);
    expect(() => f.load()).toThrow();
    fs.symlinkSync(other, file);
    expect(() => f.load()).toThrow();
  }));
  it("rejects a linked ancestor", () => fixture(f => {
    const link = path.join(f.directory, "linked");
    fs.symlinkSync(f.directory, link);
    expect(() => loadCodecArtifactBinding(pathToFileURL(path.join(link, "governor.mjs")), f.pin, f.expected)).toThrow(/PATH_UNSAFE/);
  }));
  it("rejects an oversized manifest", () => fixture(f => {
    const text = " ".repeat(16_385);
    expect(() => f.load(f.write(text))).toThrow(/FILE_UNSAFE/);
  }));
});
