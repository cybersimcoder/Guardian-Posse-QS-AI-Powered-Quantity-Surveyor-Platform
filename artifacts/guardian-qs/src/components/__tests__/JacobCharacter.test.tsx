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
    const image = screen.getByRole("img", { name: /Jacob.*workwear.*introducing himself/ });
    expect(image.getAttribute("src")).toContain("jacob-workwear.webp");
    expect(image.getAttribute("width")).toBe("478");
    expect(image.getAttribute("height")).toBe("845");
    expect(image.getAttribute("loading")).toBe("eager");
    expect(image.getAttribute("src")).not.toMatch(/^https?:/);
  });
  it("uses the approved workwear character for legacy greeting callers", () => {
    render(<JacobCharacter pose="wave" size={180} />);
    expect(screen.getByRole("img", { name: /Jacob.*workwear.*greeting you/ }).getAttribute("src")).toContain("jacob-workwear.webp");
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
  it("keeps the shared derivative small enough for offline delivery", () => {
    for (const name of ["jacob-workwear.webp", "jacob-icon-256.png"]) {
      const image = resolve(repoRoot, `lib/brand-tokens/src/assets/${name}`);
      expect(statSync(image).size).toBeLessThan(100_000);
    }
  });
  it("introduces Jacob on both product routes without removing preparation and authority boundaries", () => {
    const product = readFileSync(resolve(repoRoot, "artifacts/lsoa-desktop-agent/src/pages/home.tsx"), "utf8");
    const consolePage = readFileSync(resolve(repoRoot, "artifacts/lsoa-desktop-agent/src/pages/console.tsx"), "utf8");
    const dashboard = readFileSync(resolve(repoRoot, "artifacts/guardian-qs/src/pages/LsoaDashboard.tsx"), "utf8");
    expect(product).toContain('data-testid="img-jacob-hero"');
    expect(product).toContain("Advice never grants permission.");
    expect(product).toContain("A registration does not attest the machine");
    expect(product).toContain("<form onSubmit={requestInfo}");
    expect(consolePage).toContain("img-console-jacob-header");
    expect(consolePage).toContain("This web console is for planning only");
    expect(dashboard).toContain('data-testid="img-dashboard-jacob-header"');
    expect(dashboard).toContain('data-testid="img-dashboard-jacob"');
  });
});
