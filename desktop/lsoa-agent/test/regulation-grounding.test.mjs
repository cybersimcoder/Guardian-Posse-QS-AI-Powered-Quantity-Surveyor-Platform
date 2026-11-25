import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const packPath = path.join(root, "regulations", "regulation-pack.json");
const main = fs.readFileSync(path.join(root, "src-main", "main.ts"), "utf8");
const grounding = fs.readFileSync(path.join(root, "src-main", "subject-grounding.ts"), "utf8");

const hash = (value) => crypto.createHash("sha256").update(JSON.stringify(value)).digest("hex");

test("curated local regulation pack has verifiable source and pack hashes", () => {
  const pack = JSON.parse(fs.readFileSync(packPath, "utf8"));
  assert.match(pack.packVersion, /^\d{4}\.\d+\.\d+$/);
  assert.ok(pack.sources.length >= 8);
  for (const source of pack.sources) {
    const { sourceHash, ...unsigned } = source;
    assert.match(sourceHash, /^[a-f0-9]{64}$/);
    assert.equal(hash(unsigned), sourceHash, source.sourceId);
    assert.ok(source.sourceTitle && source.citation && source.scope && source.versionOrStatus);
    assert.ok(source.contentExcerpt && Array.isArray(source.keywords));
  }
  const { packHash, ...unsignedPack } = pack;
  assert.equal(hash(unsignedPack), packHash);
});

test("approved platform excerpts remain bound to reviewed source documents", () => {
  const pack = JSON.parse(fs.readFileSync(packPath, "utf8"));
  const approvedPaths = new Set([
    "docs/compliance/rmf-process.md",
    "docs/offline-deployment/SOVEREIGN-PACKAGE.md",
    "docs/offline-edition/FINE_TUNING.md",
  ]);
  const platformSources = pack.sources.filter(source => source.documentPath);
  assert.equal(platformSources.length, approvedPaths.size);
  for (const source of platformSources) {
    assert.ok(approvedPaths.has(source.documentPath), `${source.sourceId} is not approved`);
    approvedPaths.delete(source.documentPath);
    const bytes = fs.readFileSync(path.resolve(root, "../..", source.documentPath));
    assert.equal(crypto.createHash("sha256").update(bytes).digest("hex"), source.documentSha256, source.sourceId);
    const readable = bytes.toString("utf8").replace(/[*`>]/g, "").replace(/\s+/g, " ");
    assert.ok(readable.includes(source.contentExcerpt.replace(/\s+/g, " ")), `${source.sourceId} excerpt is not in the document`);
  }
  assert.equal(approvedPaths.size, 0);
});

test("local grounding retrieves deterministically and binds v2 receipts", () => {
  assert.match(grounding, /sort\(\(a, b\) => b\.score - a\.score \|\| a\.source\.sourceId\.localeCompare/);
  assert.match(main, /retrieveSubjectSources\(instruction, pack, limit\)/);
  assert.match(main, /messages: buildSubjectMessages/);
  assert.match(grounding, /BEGIN LOCAL REGULATION CONTEXT/);
  assert.match(main, /regulationPackHash: pack\.packHash/);
  assert.match(main, /record\.version === "LSOA-LOCAL-RECEIPT-v2"/);
  assert.match(main, /: hmac\(key, legacyFields\)/);
});

test("Ollama remains loopback-only before local chat", () => {
  assert.match(main, /const loopbackHost = \["127\.0\.0\.1", "\[::1\]", "localhost"\]/);
  assert.match(main, /parsed\.protocol === "http:" && loopbackHost/);
  assert.match(main, /const scope = requireModelScope\(await getOllamaStatus\(current, signal\)\)/);
  assert.doesNotMatch(main, /cloudFallbackEnabled:\s*true/);
});