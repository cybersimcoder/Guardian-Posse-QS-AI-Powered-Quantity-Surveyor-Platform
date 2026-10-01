import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { createCatalog, serializeCatalog } from "./generate-product-catalog.mjs";

const sourceUrl = new URL("../src/pages/Products.tsx", import.meta.url);
const sourceBytes = await readFile(sourceUrl);
const sourceText = sourceBytes.toString("utf8");
const sourceHash = createHash("sha256").update(sourceBytes).digest("hex");

test("extracts all canonical offerings and preserves source commercial metadata", () => {
  const catalog = createCatalog(sourceText, sourceHash);

  assert.equal(catalog.schemaVersion, 1);
  assert.equal(catalog.catalogueType, "commercial-inventory");
  assert.match(catalog.notice, /not establish install readiness/);
  assert.equal(catalog.sourceHash, sourceHash);
  assert.equal(catalog.offerings.length, 21);

  const byId = Object.fromEntries(catalog.offerings.map((offering) => [offering.id, offering]));
  assert.deepEqual(
    catalog.offerings.map(({ id }) => id),
    ["guardian-qs", "verigate", "kojie-suite", "gp-rtos", "pen-testing-pi", "ai-governance", "guardian-crm", "forward-plan", "pcm4-nucleus-edge", "sovereign-wl", "kojie-free", "verigate-squared", "spiderclaw", "spiderclaw-v2", "nucleus-encoder", "nucleus-decoder", "nucleus-codebook", "pcm-chain", "otcomply-sdk", "mint-networking", "pq-messenger"],
  );
  assert.equal(byId["guardian-qs"].category, "PLATFORM · SAAS");
  assert.equal(byId["guardian-qs"].description, "Nuclear decommissioning project controls, calculation workflows, and evidence packaging with cited-source review and explicit human approval.");
  assert.equal(byId["verigate"].pricing[0].value, "$0 kit · $39,900/year one environment · $149,000/year five environments");
  assert.equal(byId["kojie-suite"].pricing[0].value, "$49/month or $499/year");
  assert.equal(byId["sovereign-wl"].commercialStatus, "enterprise");
  assert.ok(byId["sovereign-wl"].licenseNotes.some((note) => /separately licensed/i.test(note)));
  assert.equal(byId["kojie-free"].commercialStatus, "free");
  assert.equal(byId["verigate-squared"].commercialStatus, "proposed");
  assert.equal(byId["sovereign-wl"].href, "/sovereign-wl-composer");
});

test("catalog serialization is deterministic for an unchanged source and hash", () => {
  const first = serializeCatalog(createCatalog(sourceText, sourceHash));
  const second = serializeCatalog(createCatalog(sourceText, sourceHash));
  assert.equal(first, second);
});

test("rejects unsafe javascript routes", () => {
  const fixture = `export const PRODUCTS = [{
    id: "unsafe", group: "commercial", category: "CAT", name: "Unsafe",
    oneLiner: "Description", specs: [], ctaHref: "JaVaScRiPt:alert(1)"
  }];`;
  assert.throws(() => createCatalog(fixture, "0".repeat(64)), /unsafe or unsupported ctaHref/);
});