import express from "express";
import type { Server } from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { fullHubDeliveryRouter, readFullHubDelivery, releaseCatalogueRouter } from "./full-hub-delivery.js";

const servers: Server[] = [];
const roots: string[] = [];
function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-hub-delivery-"));
  roots.push(root);
  for (const [name, data] of [
    ["scripts/offline/install-mac-hub.sh", "#!/bin/bash\n# fixture installer\n"],
    ["scripts/offline/check-full-hub-links.mjs", "// fixture checker\n"],
    ["docs/offline-edition/FULL_HUB_INSTALL.md", "# Fixture source installation\n"],
  ]) {
    const file = path.join(root, name!);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, data!);
  }
  fs.writeFileSync(path.join(root, ".env.offline"), "fixture-secret-must-never-be-served");
  return root;
}
async function start(root: string) {
  const app = express();
  for (const prefix of ["/api/kojie/full-hub", "/api-server/api/kojie/full-hub"])
    app.use(prefix, fullHubDeliveryRouter(() => root));
  // Fixture cloud wall: writes and unrelated routes must still encounter it.
  app.use((_req, res) => { res.status(401).json({ error: "fixture_auth_gate" }); });
  const server = app.listen(0, "127.0.0.1");
  servers.push(server);
  await new Promise<void>(resolve => server.once("listening", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw Error("Missing fixture listener");
  return `http://127.0.0.1:${address.port}`;
}
afterEach(async () => {
  await Promise.all(servers.splice(0).map(server => new Promise<void>((resolve, reject) =>
    server.close(error => error ? reject(error) : resolve()))));
  for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true });
});

describe("full Hub source delivery", () => {
  it.each(["/api", "/api-server/api"])("serves exact bytes and current digest under %s", async prefix => {
    const root = fixture(), base = await start(root), endpoint = base + prefix + "/kojie/full-hub";
    const response = await fetch(endpoint);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const manifest = await response.json();
    expect(manifest).toMatchObject({
      completeSourceCheckoutRequired: true, nativeReleaseIncluded: false,
      independentReleaseSignatureVerified: false, status: "TARGET_ACCEPTANCE_REQUIRED",
    });
    for (const entry of manifest.files) {
      const download = await fetch(endpoint + "/" + entry.name);
      const bytes = Buffer.from(await download.arrayBuffer());
      expect(createHash("sha256").update(bytes).digest("hex")).toBe(entry.sha256);
      expect(download.headers.get("x-content-sha256")).toBe(entry.sha256);
      expect(download.headers.get("content-disposition")).toContain("attachment;");
    }
    expect(await (await fetch(endpoint + "/SHA256SUMS")).text()).toContain("install-mac-hub.sh");
    fs.appendFileSync(path.join(root, "scripts/offline/install-mac-hub.sh"), "# changed source\n");
    const fresh = await (await fetch(endpoint)).json();
    expect(fresh.files[0].sha256).not.toBe(manifest.files[0].sha256);
    expect((await fetch(endpoint + "/install-mac-hub.sh?sha256=" + manifest.files[0].sha256)).status).toBe(409);
    expect((await fetch(endpoint + "/install-mac-hub.sh?sha256=" + fresh.files[0].sha256)).status).toBe(200);
  });

  it("denies arbitrary files and leaves writes/unrelated routes behind the auth wall", async () => {
    const base = await start(fixture()), endpoint = base + "/api/kojie/full-hub";
    for (const name of [".env.offline", "prototype", "constructor", "unknown.sh", "..%2f.env.offline"]) {
      const response = await fetch(endpoint + "/" + name);
      expect(response.status).toBe(404);
      expect(await response.text()).not.toContain("fixture-secret");
    }
    expect((await fetch(endpoint, { method: "POST" })).status).toBe(401);
    expect((await fetch(base + "/api/telemetry/nodes")).status).toBe(401);
  });

  it("fails closed for partial or linked delivery with sanitized errors", async () => {
    const root = fixture(), base = await start(root), endpoint = base + "/api/kojie/full-hub";
    fs.unlinkSync(path.join(root, "scripts/offline/check-full-hub-links.mjs"));
    const response = await fetch(endpoint + "/install-mac-hub.sh");
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "full_hub_installation_files_unavailable" });
    fs.symlinkSync(path.join(root, ".env.offline"), path.join(root, "scripts/offline/check-full-hub-links.mjs"));
    expect(() => readFullHubDelivery(root)).toThrow("unlinked");
    expect((await fetch(endpoint)).status).toBe(503);
  });

  it("mounts real delivery before both cloud passes", () => {
    const app = fs.readFileSync(new URL("../app.ts", import.meta.url), "utf8");
    expect(app.indexOf("mountFullHubDelivery(app);")).toBeLessThan(app.indexOf("skipOfflineClerkDecoration(req"));
    expect(app.match(/skipOfflineClerkDecoration\(req, res, next\)/g)).toHaveLength(2);
  });

  it("serves the versioned GPJacob release catalogue read-only and fails closed when missing", async () => {
    const root = fixture();
    const cataloguePath = path.join(root, "config/gpjacob-release-catalogue.json");
    fs.mkdirSync(path.dirname(cataloguePath), { recursive: true });
    fs.writeFileSync(cataloguePath, JSON.stringify({
      schema: "gp.gpjacob.release-catalogue.v1",
      product: "GPJacob",
      roles: { "jacob-desktop": { platforms: [] }, "gpjacob-hub": { platforms: [] } },
    }));
    const app = express();
    app.use("/api/kojie/release-catalogue", releaseCatalogueRouter(() => root));
    const server = app.listen(0, "127.0.0.1");
    servers.push(server);
    await new Promise<void>(resolve => server.once("listening", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw Error("Missing fixture listener");
    const url = `http://127.0.0.1:${address.port}/api/kojie/release-catalogue`;
    const okRes = await fetch(url);
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get("cache-control")).toBe("no-store");
    expect((await okRes.json()).schema).toBe("gp.gpjacob.release-catalogue.v1");

    fs.unlinkSync(cataloguePath);
    const missingRes = await fetch(url);
    expect(missingRes.status).toBe(503);
    expect(await missingRes.json()).toEqual({ error: "release_catalogue_unavailable" });
  });
});
