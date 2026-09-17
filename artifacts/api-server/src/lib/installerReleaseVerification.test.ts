import { afterEach, describe, expect, it } from "vitest";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { inventoryInstallerReleases, verifyInstallerRelease } from "./installerReleaseVerification.js";

const roots: string[] = [];
afterEach(() => { roots.splice(0).forEach(root => fs.rmSync(root, { recursive: true, force: true })); });
function fixture(platform = "windows", evidence = true) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "installer-release-")); roots.push(root);
  const release = path.join(root, "component-1.0.0"); fs.mkdirSync(release);
  const payload = Buffer.from("real delivered bytes"); fs.writeFileSync(path.join(release, "payload.bin"), payload);
  const archive = path.join(release, "payload.zip"); fs.writeFileSync(archive, payload);
  const manifest: any = {
    schema: "gp.component-release-manifest.v1", archive: { path: "payload.zip", sha256: crypto.createHash("sha256").update(payload).digest("hex") },
    files: [{ path: "payload.bin", sha256: crypto.createHash("sha256").update(payload).digest("hex") }],
  };
  if (evidence) manifest.platformEvidence = {
    attestation: { verifiedBy: "gp-installer-release-verifier", verifierVersion: "1", platform, archiveSha256: manifest.archive.sha256, evidenceDigest: "a".repeat(64) },
    authenticode: { status: "Valid", timestamped: true },
    developerIdInstaller: { status: "Valid" }, notarization: { status: "Accepted" }, staple: { status: "Valid" },
  };
  const { privateKey, publicKey } = crypto.generateKeyPairSync("ed25519");
  const manifestBytes = Buffer.from(`${JSON.stringify(manifest)}\n`); fs.writeFileSync(path.join(release, "release-manifest.json"), manifestBytes);
  fs.writeFileSync(path.join(release, "release-signature.json"), JSON.stringify({ algorithm: "Ed25519", keyId: "fixture", signature: crypto.sign(null, manifestBytes, privateKey).toString("base64") }));
  const pem = publicKey.export({ type: "spki", format: "pem" }).toString();
  return { root, releasePath: "component-1.0.0", trust: JSON.stringify({ fixture: { publicKeyPem: pem } }) };
}
const input = (releasePath: string, platform = "windows") => ({ componentId: "component", platform, architecture: platform === "windows" ? "x86_64" : "aarch64", format: platform === "windows" ? "zip" : "tar.gz", releasePath });

describe("InstallerPi release verification", () => {
  it("rejects source/unsigned and checksum-only releases", () => {
    const f = fixture(); fs.rmSync(path.join(f.root, f.releasePath, "release-signature.json"));
    expect(verifyInstallerRelease(f.root, input(f.releasePath), { trustedKeysJson: f.trust }).customerReady).toBe(false);
    const g = fixture(); fs.rmSync(path.join(g.root, g.releasePath, "release-signature.json"));
    expect(verifyInstallerRelease(g.root, input(g.releasePath)).missingPrerequisites.join(" ")).toMatch(/signature/i);
  });
  it("rejects wrong key, tampering, and traversal", () => {
    const f = fixture(); expect(verifyInstallerRelease(f.root, input(f.releasePath), { trustedKeysJson: JSON.stringify({ wrong: {} }) }).customerReady).toBe(false);
    fs.writeFileSync(path.join(f.root, f.releasePath, "payload.bin"), "tampered");
    expect(verifyInstallerRelease(f.root, input(f.releasePath), { trustedKeysJson: f.trust }).customerReady).toBe(false);
    expect(verifyInstallerRelease(f.root, { ...input(f.releasePath), releasePath: "../" }, { trustedKeysJson: f.trust }).customerReady).toBe(false);
  });
  it("requires Windows timestamp and macOS notarization/staple evidence", () => {
    const f = fixture(); const manifestFile = path.join(f.root, f.releasePath, "release-manifest.json");
    const manifest = JSON.parse(fs.readFileSync(manifestFile, "utf8")); manifest.platformEvidence.authenticode.timestamped = false;
    fs.writeFileSync(manifestFile, JSON.stringify(manifest)); expect(verifyInstallerRelease(f.root, input(f.releasePath), { trustedKeysJson: f.trust }).customerReady).toBe(false);
    const m = fixture("macos"); const mm = JSON.parse(fs.readFileSync(path.join(m.root, m.releasePath, "release-manifest.json"))); delete mm.platformEvidence.notarization;
    fs.writeFileSync(path.join(m.root, m.releasePath, "release-manifest.json"), JSON.stringify(mm));
    expect(verifyInstallerRelease(m.root, input(m.releasePath, "macos"), { trustedKeysJson: m.trust }).customerReady).toBe(false);
  });
  it("passes a fully verified signed fixture", () => {
    const f = fixture(); expect(verifyInstallerRelease(f.root, input(f.releasePath), { trustedKeysJson: f.trust })).toMatchObject({ customerReady: true, keyId: "fixture", signatureClass: "Ed25519 release manifest" });
  });
  it("discovers delivered archives and verifies checksum sidecars without calling them customer-ready", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "installer-inventory-")); roots.push(root);
    const archive = "nucleus-sdk-1.0.0-windows-x86_64.zip";
    const bytes = Buffer.from("delivered developer archive");
    fs.writeFileSync(path.join(root, archive), bytes);
    fs.writeFileSync(path.join(root, `${archive}.sha256`), `${crypto.createHash("sha256").update(bytes).digest("hex")}  ${archive}\n`);
    const release = inventoryInstallerReleases(root).find(item => item.componentId === "nucleus-sdk" && item.platform === "windows");
    expect(release).toMatchObject({
      status: "unsigned-developer-build",
      customerReady: false,
      archiveSha256: crypto.createHash("sha256").update(bytes).digest("hex"),
    });
    expect(release?.missingPrerequisites.join(" ")).not.toMatch(/archive is not available/i);
    expect(release?.missingPrerequisites.join(" ")).toMatch(/signature/i);
  });
  it("finds repository release archives independently of the process working directory", () => {
    const release = inventoryInstallerReleases().find(item => item.componentId === "nucleus-sdk" && item.platform === "windows");
    expect(release?.archiveSha256).toMatch(/^[a-f0-9]{64}$/);
    expect(release?.status).toBe("unsigned-developer-build");
    expect(release?.missingPrerequisites.join(" ")).not.toMatch(/archive is not available/i);
  });
});