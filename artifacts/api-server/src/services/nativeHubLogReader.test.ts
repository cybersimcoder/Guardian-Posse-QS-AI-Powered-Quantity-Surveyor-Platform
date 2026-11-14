import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readHubLog, projectOperationalLine, READ_BYTES } from "./nativeHubLogReader.js";

let root: string;
beforeEach(async () => { root = await fs.mkdtemp(path.join(os.tmpdir(), "gp-log-read-")); });
afterEach(async () => { await fs.rm(root, { recursive: true, force: true }); });
const write = (text: string) => fs.writeFile(path.join(root, "api-server.log"), text, { mode: 0o600 });
describe("fixed native operational log reader", () => {
  it("omits credentials, request/model content and arbitrary fields even in nested JSON or plain text", () => {
    const secret = "BEARER-private-contents";
    const result = projectOperationalLine(JSON.stringify({ level: 50, time: 0, message: secret, body: secret,
      url: `/?api_key=${secret}`, authorization: secret, nested: { prompt: secret } }));
    expect(result).toEqual({ level: "error", reportedAt: "1970-01-01T00:00:00.000Z", content: "omitted",
      credentialsCollected: false, requestContentCollected: false });
    expect(JSON.stringify(projectOperationalLine(secret))).not.toContain(secret);
  });
  it("preserves byte offsets (including UTF-8), incomplete lines and incremental readback", async () => {
    await write("é\npartial");
    const first = await readHubLog(root, "api-server", null);
    expect(first.endOffset).toBe(3); expect(first.remainingBytes).toBe(7);
    await fs.appendFile(path.join(root, "api-server.log"), "\n");
    const next = await readHubLog(root, "api-server", first.cursor);
    expect(next.startOffset).toBe(3); expect(next.endOffset).toBe(11); expect(next.records).toHaveLength(1);
    expect((await readHubLog(root, "api-server", next.cursor)).bytes).toBe(0);
  });
  it("does not mistake a replacement larger than the old offset for the old file", async () => {
    await write("old\n"); const first = await readHubLog(root, "api-server", null);
    await fs.rename(path.join(root, "api-server.log"), path.join(root, "api-server.log.1"));
    await write("new-file-with-more-bytes\n");
    const next = await readHubLog(root, "api-server", first.cursor);
    expect(next.startOffset).toBe(0); expect(next.gap).toContain("replaced-or-truncated");
    expect(next.identity).not.toBe(first.identity);
  });
  it("detects copy-truncation/regrowth through its checkpoint and reports missing rotations", async () => {
    await write("old\n"); const first = await readHubLog(root, "api-server", null);
    await write("different-content\n");
    expect((await readHubLog(root, "api-server", first.cursor)).gap).toContain("replaced-or-truncated");
  });
  it("bounds records and bytes and explicitly omits an oversized fragment", async () => {
    await write("line\n".repeat(1000));
    const many = await readHubLog(root, "api-server", null);
    expect(many.records).toHaveLength(100); expect(many.endOffset).toBe(500);
    await write("x".repeat(READ_BYTES + 1));
    const large = await readHubLog(root, "api-server", null);
    expect(large.bytes).toBe(READ_BYTES); expect(large.gap).toBe("oversized-record-fragment-omitted");
    expect(JSON.stringify(large)).not.toContain("xxxx");
  });
  it("rejects traversal, symlink files/directories and writable-by-other sources", async () => {
    await expect(readHubLog(root, "../secret" as never, null)).rejects.toThrow("allowlisted");
    await fs.writeFile(path.join(root, "other"), "secret\n");
    await fs.symlink(path.join(root, "other"), path.join(root, "api-server.log"));
    await expect(readHubLog(root, "api-server", null)).rejects.toThrow();
    await fs.unlink(path.join(root, "api-server.log")); await write("test\n");
    await fs.chmod(path.join(root, "api-server.log"), 0o666);
    await expect(readHubLog(root, "api-server", null)).rejects.toThrow("Unsafe");
    const alias = `${root}-alias`; await fs.symlink(root, alias);
    try { await expect(readHubLog(alias, "api-server", null)).rejects.toThrow("Symlinked"); }
    finally { await fs.unlink(alias); }
  });
});
