import { describe, expect, it } from "vitest";
import { BRAND_BASELINE } from "@workspace/brand-tokens/brand-baseline";

// WCAG 2.2 relative luminance; evaluates token pairs, not entire rendered pages.
function luminance(hex: string) {
  const channels = hex.slice(1).match(/../g)!.map(value => parseInt(value, 16) / 255)
    .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}
function contrast(a: string, b: string) {
  const values = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (values[0] + 0.05) / (values[1] + 0.05);
}
describe("nuclear brand token contrast", () => {
  it.each([
    ["primary action", BRAND_BASELINE.ink, BRAND_BASELINE.nuclearYellow],
    ["identity green", BRAND_BASELINE.lsoaGreen, BRAND_BASELINE.navy],
    ["body text", "#f1f5f9", BRAND_BASELINE.navy],
    ["secondary text", "#cbd5e1", BRAND_BASELINE.navy],
    ["green link", "#5eead4", "#111c33"],
  ])("%s exceeds normal-text contrast without rounding", (_name, foreground, background) => {
    expect(contrast(foreground, background)).toBeGreaterThanOrEqual(4.5);
  });
  it("does not approve brand yellow as text on white", () => {
    expect(contrast(BRAND_BASELINE.nuclearYellow, "#ffffff")).toBeLessThan(4.5);
  });
});
