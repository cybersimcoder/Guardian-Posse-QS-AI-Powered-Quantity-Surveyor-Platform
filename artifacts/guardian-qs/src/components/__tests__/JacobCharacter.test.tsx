import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { JacobCharacter } from "@workspace/brand-tokens/JacobCharacter";

afterEach(cleanup);
const repoRoot = resolve(process.cwd(), "../..");

describe("Jacob's approved character", () => {
  it("renders the complete introduction pose from a bundled asset", () => {
    render(<JacobCharacter loading="eager" />);
    const image = screen.getByRole("img", { name: /Jacob.*introduces himself/ });
    expect(image.getAttribute("src")).toContain("jacob-introduce.webp");
    expect(image.getAttribute("width")).toBe("451");
    expect(image.getAttribute("height")).toBe("766");
    expect(image.getAttribute("loading")).toBe("eager");
    expect(image.getAttribute("src")).not.toMatch(/^https?:/);
  });
  it("uses the same approved character's waving pose with descriptive alt text", () => {
    render(<JacobCharacter pose="wave" size={180} />);
    expect(screen.getByRole("img", { name: /Jacob.*waving hello/ }).getAttribute("src")).toContain("jacob-wave.webp");
    expect(screen.getByTestId("img-jacob-wave").style.maxWidth).toBe("100%");
    expect(screen.getByTestId("img-jacob-wave").style.width).toBe("180px");
  });
  it("supports a decorative, motion-free version for operational headers", () => {
    render(<JacobCharacter pose="wave" alt="" animate={false} shadow={false} />);
    expect(screen.queryByRole("img")).toBeNull();
    const character = screen.getByTestId("img-jacob-wave");
    expect(character.getAttribute("data-animate")).toBe("false");
    expect(character.querySelector("img")?.alt).toBe("");
    expect(character.querySelector(".jacob-char-shadow")).toBeNull();
  });
  it("respects reduced motion and never uses an endlessly looping character animation", () => {
    const { container } = render(<JacobCharacter />);
    expect(container.querySelector("style")?.textContent).toContain("prefers-reduced-motion: reduce");
    expect(container.querySelector("style")?.textContent).toContain("animation:none");
    expect(container.querySelector("style")?.textContent).not.toContain("infinite");
  });
  it("keeps both bundled derivatives small enough for offline delivery", () => {
    for (const pose of ["introduce", "wave"]) {
      const image = resolve(repoRoot, `lib/brand-tokens/src/assets/jacob-${pose}.webp`);
      expect(statSync(image).size).toBeLessThan(100_000);
    }
  });
  it("introduces Jacob on both product routes without removing preparation and authority boundaries", () => {
    const product = readFileSync(resolve(repoRoot, "artifacts/lsoa-desktop-agent/src/pages/home.tsx"), "utf8");
    const consolePage = readFileSync(resolve(repoRoot, "artifacts/lsoa-desktop-agent/src/pages/console.tsx"), "utf8");
    const dashboard = readFileSync(resolve(repoRoot, "artifacts/guardian-qs/src/pages/LsoaDashboard.tsx"), "utf8");
    expect(product).toContain('data-testid="img-jacob-hero"');
    expect(product).toContain("This page does not inspect your device.");
    expect(product).toContain("does not offer an approved Jacob desktop binary");
    expect(product).toContain("<form onSubmit={requestInfo}");
    expect(consolePage).toContain("img-console-jacob-header");
    expect(consolePage).toContain("This web console is for planning only");
    expect(dashboard).toContain('data-testid="img-dashboard-jacob-header"');
    expect(dashboard).toContain('data-testid="img-dashboard-jacob"');
  });
});
