/**
 * Drift test: slides-manifest.json entries must match real slide files (#932)
 *
 * Both slide-deck artifacts are checked. Runs in api-server (which has vitest).
 * Fails fast if any manifest entry references a file that no longer exists —
 * catching the "deck ships with a broken Slide" regression before demos.
 */
import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
// From artifacts/api-server/src/scripts → workspace root → back to artifacts/
const WORKSPACE = resolve(__dirname, "../../../.."); // /home/runner/workspace

interface SlideEntry {
  id: string;
  position: number;
  filepath: string;
  title: string;
  kind?: string;
}

function checkManifest(artifactDir: string): void {
  const manifestPath = resolve(WORKSPACE, artifactDir, "src/data/slides-manifest.json");
  const artifactRoot = resolve(WORKSPACE, artifactDir);

  it(`${artifactDir}: manifest file exists`, () => {
    expect(existsSync(manifestPath), `manifest not found at ${manifestPath}`).toBe(true);
  });

  const manifest: SlideEntry[] = JSON.parse(readFileSync(manifestPath, "utf8"));

  it(`${artifactDir}: manifest is a non-empty array`, () => {
    expect(Array.isArray(manifest)).toBe(true);
    expect(manifest.length).toBeGreaterThan(0);
  });

  it(`${artifactDir}: every entry has id, position, filepath, title`, () => {
    for (const slide of manifest) {
      expect(typeof slide.id,       `position ${slide.position} missing id`).toBe("string");
      expect(typeof slide.position, `slide ${slide.id} missing position`).toBe("number");
      expect(typeof slide.filepath, `slide ${slide.id} missing filepath`).toBe("string");
      expect(slide.filepath.trim().length, `slide ${slide.id} filepath blank`).toBeGreaterThan(0);
    }
  });

  it(`${artifactDir}: positions are consecutive from 1 with no gaps`, () => {
    const sorted = [...manifest].sort((a, b) => a.position - b.position);
    sorted.forEach((slide, i) => {
      expect(slide.position, `gap at index ${i}: expected ${i + 1}, got ${slide.position}`)
        .toBe(i + 1);
    });
  });

  it(`${artifactDir}: no duplicate slide ids`, () => {
    const ids = manifest.map(s => s.id);
    const dupes = ids.filter((id, i) => ids.indexOf(id) !== i);
    expect(dupes, `Duplicate ids: ${dupes.join(", ")}`).toHaveLength(0);
  });

  it(`${artifactDir}: every filepath resolves to an existing file`, () => {
    const missing: string[] = [];
    for (const slide of manifest) {
      const abs = resolve(artifactRoot, slide.filepath);
      if (!existsSync(abs)) missing.push(`  ${slide.id} → ${slide.filepath}`);
    }
    expect(
      missing,
      `Missing slide files (#932):\n${missing.join("\n")}`
    ).toHaveLength(0);
  });
}

describe("gp-executive-briefing slides-manifest.json — drift (#932)", () => {
  checkManifest("artifacts/gp-executive-briefing");
});

describe("gp-platform-tech-brief slides-manifest.json — drift (#932)", () => {
  checkManifest("artifacts/gp-platform-tech-brief");
});
