import express from "express";
import { createRequire } from "node:module";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { AddressInfo } from "node:net";

const { query } = vi.hoisted(() => ({
  query: vi.fn(async () => ({ rows: [] })),
}));

vi.mock("@workspace/db", () => ({ pool: { query } }));

const require = createRequire(import.meta.url);
const sharedCatalogPackage = require("@workspace/cyber-overwatch") as typeof import("@workspace/cyber-overwatch");
const { default: router } = await import("./sc-skill-packs.js");

describe("SpiderClaw knowledge-pack executor distinction", () => {
  let server: ReturnType<express.Express["listen"]>;
  let origin: string;

  beforeAll(async () => {
    const app = express();
    app.use("/spiderclaw", router);
    server = app.listen(0, "127.0.0.1");
    await new Promise<void>((resolve) => server.once("listening", resolve));
    origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) =>
      server.close((error) => error ? reject(error) : resolve()),
    );
  });

  it("returns canonical executor metadata separately from reference-only knowledge packs", async () => {
    const response = await fetch(`${origin}/spiderclaw/skill-packs`);
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.overwatchCatalog).toEqual(sharedCatalogPackage.CATALOG);
    expect(body.knowledgePackCapability).toBe("reference_only_not_executable");
    expect(body.packs.length).toBeGreaterThan(0);
    expect(sharedCatalogPackage.verifyCatalogIntegrity(body.overwatchCatalog)).toBe(true);
  });
});