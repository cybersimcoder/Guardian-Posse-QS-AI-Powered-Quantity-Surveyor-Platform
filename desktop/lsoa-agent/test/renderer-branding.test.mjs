import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import test from "node:test";

const renderer = new URL("../src-renderer/", import.meta.url);
const html = readFileSync(new URL("index.html", renderer), "utf8");
const css = readFileSync(new URL("style.css", renderer), "utf8");
const assetPath = new URL("assets/jacob-nuclear.webp", renderer);

test("nuclear Jacob is bundled locally in the native welcome and persistent header", () => {
  const images = [...html.matchAll(/<img\b[^>]*src="([^"]+)"[^>]*>/g)];
  const characters = images.filter((image) => image[1] === "./assets/jacob-nuclear.webp");
  assert.equal(characters.length, 2);
  assert.match(characters[0][0], /alt=""/);
  assert.match(characters[1][0], /alt="Jacob in yellow nuclear workwear and a Guardian Posse vest"/);
  const image = readFileSync(assetPath);
  assert.equal(image.toString("ascii", 0, 4), "RIFF");
  assert.equal(image.toString("ascii", 8, 12), "WEBP");
  assert.ok(statSync(assetPath).size < 100_000, "Artwork must stay small for offline packaging");
  assert.match(css, /\.jacob-character\s*\{[^}]*max-width:\s*100%/);
});

test("character branding preserves local-only CSP, operational hooks, and advisory wording", () => {
  assert.match(html, /default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:;/);
  for (const id of ["refresh-btn", "ollama-status", "evidence-status", "hub-status", "model-chip", "conversation", "chat-form", "instruction"]) {
    assert.ok(html.includes(`id="${id}"`), `Missing existing operational hook ${id}`);
  }
  assert.match(html, /advisory only; they cannot approve or execute another action/);
  assert.doesNotMatch(html, /<img\b[^>]*src="https?:/);
  assert.doesNotMatch(html, /\bonload=|\bonerror=/i);
  assert.doesNotMatch(css, /\.jacob-character\s*\{[^}]*animation:/);
});

test("the existing renderer packager includes local artwork recursively", () => {
  const staging = readFileSync(new URL("../scripts/copy-renderer.mjs", import.meta.url), "utf8");
  assert.match(staging, /const source = resolve\(here, "\.\.\/src-renderer"\)/);
  assert.match(staging, /await cp\(source, target, \{ recursive: true \}\)/);
});
