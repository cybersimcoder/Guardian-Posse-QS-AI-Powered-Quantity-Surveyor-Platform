import { readFileSync, readdirSync } from "node:fs";
import { resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import assert from "node:assert/strict";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = path => readFileSync(resolve(root, path), "utf8");
const css = read("lib/brand-tokens/src/pcm-theme.css");
const forest = read("lib/brand-tokens/src/forest-chrome.css");

function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = resolve(dir, entry.name);
    return entry.isDirectory() ? files(path) : [path];
  });
}

function rgb(hex) {
  let value = hex.slice(1);
  if (value.length === 3) value = [...value].map(c => c + c).join("");
  return [0, 2, 4].map(i => parseInt(value.slice(i, i + 2), 16) / 255);
}

function legacyNeutral(hex) {
  const [r, g, b] = rgb(hex);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), delta = max - min;
  const saturation = max ? delta / max : 0;
  let hue = !delta ? 0 : max === r ? ((g - b) / delta) % 6
    : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
  hue = (hue * 60 + 360) % 360;
  return max < .23 && (saturation < .3 || (hue > 185 && hue < 260));
}

test("product roots explicitly opt in without changing the legacy global palette", () => {
  for (const app of ["kojie-tools", "guardianposse-grid"]) {
    const entry = read(`artifacts/${app}/src/main.tsx`);
    assert.match(entry, /import "@workspace\/brand-tokens\/pcm-theme.css"/);
    assert.match(entry, /documentElement.classList.add\("gp-pcm-theme"\)/);
  }
  const exports = JSON.parse(read("lib/brand-tokens/package.json")).exports;
  assert.equal(exports["./pcm-theme.css"], "./src/pcm-theme.css");
  assert.match(css, /\.gp-pcm-theme\s*,/);
  assert.doesNotMatch(css, /:root\s*\{/);
});

test("theme uses the approved forest/grid palette and remains screen-only", () => {
  for (const token of ["base", "panel", "muted", "border", "gold", "mint", "grid"]) {
    assert.ok(css.includes(`--gp-forest-${token}`), token);
    assert.ok(forest.includes(`--gp-forest-${token}`), token);
  }
  assert.match(css, /@media screen/);
  assert.match(css, /@media \(forced-colors: active\)/);
  assert.doesNotMatch(css, /!important/);
  assert.match(css, /--gp-nuclear-panel: hsl\(var\(--gp-forest-panel\)\)/);
});

test("chart, status, code, customer and document exclusions stay explicit", () => {
  for (const selector of ["svg", "canvas", "pre", "code", ".recharts-wrapper", ".gp-doc",
    '[role="status"]', '[role="alert"]', '[data-pcm-theme="preserve"]']) {
    assert.ok(css.includes(selector), selector);
  }
  assert.doesNotMatch(css, /--(?:clr|status|verification|destructive)[\w-]*\s*:/);
  assert.doesNotMatch(css, /\[class[^\n]*bg-black\//);
});

test("audited opaque neutral background utilities have compatibility coverage", () => {
  let count = 0;
  const uncovered = [];
  for (const app of ["kojie-tools", "guardianposse-grid"]) {
    for (const path of files(resolve(root, `artifacts/${app}/src`))) {
      if (!path.endsWith(".tsx") || path.includes(".test.") || path.includes("__tests__")) continue;
      for (const [, hex] of readFileSync(path, "utf8").matchAll(/bg-\[(#[\da-fA-F]{3,6})\](?!\/)/g)) {
        if (![4, 7].includes(hex.length) || !legacyNeutral(hex)) continue;
        count++;
        if (!css.includes(`bg-[${hex}]`)) uncovered.push(`${hex}: ${relative(root, path)}`);
      }
    }
  }
  assert.ok(count > 100);
  assert.deepEqual(uncovered, []);
  console.log(`Audited ${count} opaque legacy background occurrences; chart/status/code exclusions still apply.`);
});

test("nuclear calculator routes opt in through their existing authenticated shell", () => {
  const shell = read("artifacts/guardian-qs/src/components/layout/AppLayout.tsx");
  assert.match(shell, /isPcmNuclearRoute\(location\)/);
  assert.match(shell, /gp-pcm-theme gp-pcm-calculators/);
  assert.match(shell, /ProjectShell/);
  assert.match(read("lib/brand-tokens/src/navTheme.ts"), /bg-card text-primary/);
});
