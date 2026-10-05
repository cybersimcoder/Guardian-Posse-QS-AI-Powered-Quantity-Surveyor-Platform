import { afterEach, describe, expect, it } from "vitest";
import { mkdtemp, mkdir, writeFile, symlink, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { readMacHubProductInventory } from "./macHubProductInventory.js";

const roots: string[] = [];
afterEach(async () => { await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true }))); });
async function root() {
  const value = await mkdtemp(path.join(tmpdir(), "hub-products-test-"));
  roots.push(value);
  await mkdir(path.join(value, "artifacts"));
  return value;
}
describe("native Hub payload inventory", () => {
  it("requires an explicit absolute delivery root and never guesses installation", async () => {
    expect((await readMacHubProductInventory("")).state).toBe("unavailable");
    expect((await readMacHubProductInventory("relative")).state).toBe("unavailable");
  });
  it("distinguishes delivered web payloads from source-only products without claiming activation", async () => {
    const dir = await root();
    await mkdir(path.join(dir, "artifacts", "guardian-qs", "dist", "public"), { recursive: true });
    await writeFile(path.join(dir, "artifacts", "guardian-qs", "dist", "public", "index.html"), "<html>test</html>");
    await mkdir(path.join(dir, "artifacts", "source-only"));
    const data = await readMacHubProductInventory(dir);
    expect(data.state).toBe("available");
    expect(data.products).toHaveLength(2);
    expect(data.products[0]).toMatchObject({ id: "guardian-qs", payloadState: "built-payload-present" });
    expect(data.products[0].payloadModifiedAt).not.toBeNull();
    expect(data.products[1]).toMatchObject({ payloadState: "source-only", payloadModifiedAt: null });
    expect(JSON.stringify(data)).not.toContain(dir);
  });
  it("does not follow artifact or payload symlinks outside the delivery root", async () => {
    const dir = await root();
    await symlink(tmpdir(), path.join(dir, "artifacts", "outside-product"));
    await mkdir(path.join(dir, "artifacts", "test-product"));
    await symlink(tmpdir(), path.join(dir, "artifacts", "test-product", "dist"));
    const data = await readMacHubProductInventory(dir);
    expect(data.products).toHaveLength(1);
    expect(data.products[0].payloadState).toBe("unavailable");
  });
  it("bounds the inventory and reports truncation", async () => {
    const dir = await root();
    await Promise.all(Array.from({ length: 51 }, (_, n) =>
      mkdir(path.join(dir, "artifacts", `product-${String(n).padStart(2, "0")}`))));
    const data = await readMacHubProductInventory(dir);
    expect(data.products).toHaveLength(50);
    expect(data.truncated).toBe(true);
  });
});
