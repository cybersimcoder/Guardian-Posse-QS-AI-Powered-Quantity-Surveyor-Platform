import { afterEach, describe, expect, it } from "vitest";
import { mkdtemp, readFile, stat, symlink, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import {
  LocalHubDocumentWriterError,
  writeLocalHubDocument,
} from "./localHubDocumentWriter.js";

const originalEnv = {
  root: process.env.GP_LOCAL_HUB_DIR,
  id: process.env.GP_LOCAL_HUB_ID,
};
const temporaryRoots: string[] = [];

afterEach(async () => {
  if (originalEnv.root === undefined) delete process.env.GP_LOCAL_HUB_DIR;
  else process.env.GP_LOCAL_HUB_DIR = originalEnv.root;
  if (originalEnv.id === undefined) delete process.env.GP_LOCAL_HUB_ID;
  else process.env.GP_LOCAL_HUB_ID = originalEnv.id;
  await Promise.all(temporaryRoots.splice(0).map(root => rm(root, { recursive: true, force: true })));
});

describe("local Hub document writer", () => {
  it("requires explicit absolute root and Hub binding", async () => {
    delete process.env.GP_LOCAL_HUB_DIR;
    process.env.GP_LOCAL_HUB_ID = "hub-test";
    await expect(writeLocalHubDocument({ basename: "doc.json", bytes: "{}" })).rejects.toMatchObject({
      code: "LOCAL_HUB_UNCONFIGURED",
    });
  });

  it("writes exact bytes with custody modes and a matching SHA-256 receipt", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "gp-local-hub-"));
    temporaryRoots.push(root);
    const parentModeBefore = (await stat(path.dirname(root))).mode & 0o7777;
    const rootModeBefore = (await stat(root)).mode & 0o7777;
    process.env.GP_LOCAL_HUB_DIR = root;
    process.env.GP_LOCAL_HUB_ID = "hub-test";
    const bytes = Buffer.from('{"assessment-results":{"uuid":"fixed"}}');
    const receipt = await writeLocalHubDocument({
      basename: "assessment.json",
      segments: ["oscal", "assessment-results"],
      bytes,
    });
    const target = path.join(root, "hub-test", "documents", "oscal", "assessment-results", "assessment.json");
    expect(receipt.relativePath).toBe(path.relative(root, target));
    expect(receipt.bytes).toBe(bytes.length);
    expect(receipt.sha256).toBe(createHash("sha256").update(bytes).digest("hex"));
    expect(await readFile(target)).toEqual(bytes);
    expect((await stat(target)).mode & 0o777).toBe(0o600);
    expect((await stat(path.dirname(target))).mode & 0o777).toBe(0o700);
    expect((await stat(path.dirname(root))).mode & 0o7777).toBe(parentModeBefore);
    expect((await stat(root)).mode & 0o7777).toBe(rootModeBefore);
  });

  it("does not create a missing configured root", async () => {
    const root = path.join(await mkdtemp(path.join(tmpdir(), "gp-local-hub-")), "missing");
    temporaryRoots.push(path.dirname(root));
    process.env.GP_LOCAL_HUB_DIR = root;
    process.env.GP_LOCAL_HUB_ID = "hub-test";
    await expect(writeLocalHubDocument({ basename: "doc.json", bytes: "{}" })).rejects.toMatchObject({
      code: "LOCAL_HUB_INVALID_CONFIGURATION",
    });
  });

  it("rejects unsafe basenames and symlinked custody directories", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "gp-local-hub-"));
    temporaryRoots.push(root);
    process.env.GP_LOCAL_HUB_DIR = root;
    process.env.GP_LOCAL_HUB_ID = "hub-test";
    await expect(writeLocalHubDocument({ basename: "../escape.json", bytes: "no" })).rejects.toMatchObject({
      code: "LOCAL_HUB_UNSAFE_PATH",
    } satisfies Partial<LocalHubDocumentWriterError>);

    const outside = await mkdtemp(path.join(tmpdir(), "gp-local-hub-outside-"));
    temporaryRoots.push(outside);
    await symlink(outside, path.join(root, "hub-test"));
    await expect(writeLocalHubDocument({ basename: "doc.json", bytes: "no" })).rejects.toMatchObject({
      code: "LOCAL_HUB_UNSAFE_PATH",
    });
  });

  it("copies a source file while retaining the same digest and byte count", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "gp-local-hub-"));
    temporaryRoots.push(root);
    process.env.GP_LOCAL_HUB_DIR = root;
    process.env.GP_LOCAL_HUB_ID = "hub-test";
    const source = path.join(root, "capture.pcap");
    const bytes = Buffer.from("pcap bytes");
    await writeFile(source, bytes, { mode: 0o600 });
    const receipt = await writeLocalHubDocument({ basename: "capture.pcap", sourcePath: source });
    expect(receipt.bytes).toBe(bytes.length);
    expect(receipt.sha256).toBe(createHash("sha256").update(bytes).digest("hex"));
  });
});