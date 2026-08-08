/**
 * Unit tests for siteComposerShareLink helpers.
 *
 * Guards three behaviours:
 *  1. Typical payloads (name + colour, no logo) stay well under 8 KB.
 *  2. A maximal name (60 chars) with no logo still stays under 8 KB.
 *  3. A logo just under the 10 240-byte strip threshold inflates the
 *     URL past 8 KB and is flagged as overLimit=true.
 *  4. A logo at or above 10 240 bytes is stripped, and the resulting
 *     URL stays under 8 KB (overLimit=false).
 *
 * These tests do NOT depend on React or jsdom — they exercise pure
 * TypeScript helpers and run in the default vitest Node pool.
 */

import { describe, it, expect } from "vitest";
import {
  encodeParams,
  decodeParams,
  buildShareUrl,
  SHARE_URL_LIMIT_BYTES,
  SVG_LOGO_STRIP_BYTES,
  type BrandParams,
} from "../siteComposerShareLink";

const BASE = "https://example.com/site-composer-preview";

// ── encodeParams / decodeParams round-trip ────────────────────────────────────

describe("encodeParams / decodeParams round-trip", () => {
  it("round-trips name and colour without a logo", () => {
    const p: BrandParams = { name: "Acme Corp", color: "#3B82F6", logoDataUrl: "" };
    const decoded = decodeParams(encodeParams(p));
    expect(decoded.name).toBe("Acme Corp");
    expect(decoded.color).toBe("#3B82F6");
    expect(decoded.logoDataUrl).toBe("");
  });

  it("round-trips a small logo (< 10 240 bytes)", () => {
    const logo = "data:image/png;base64," + "A".repeat(100);
    const p: BrandParams = { name: "Brand", color: "#6366F1", logoDataUrl: logo };
    const decoded = decodeParams(encodeParams(p));
    expect(decoded.logoDataUrl).toBe(logo);
  });

  it("strips a logo that is >= 10 240 bytes", () => {
    const logo = "data:image/png;base64," + "A".repeat(10240);
    const p: BrandParams = { name: "Brand", color: "#6366F1", logoDataUrl: logo };
    const decoded = decodeParams(encodeParams(p));
    // stripped at encode time — should come back empty
    expect(decoded.logoDataUrl).toBe("");
  });

  it("returns safe defaults for corrupt input", () => {
    const decoded = decodeParams("not-valid-base64!!!");
    expect(decoded.name).toBeUndefined();
  });
});

// ── buildShareUrl — byte-length guard ────────────────────────────────────────

describe("buildShareUrl — URL length guard", () => {
  it("typical payload (short name, no logo) is under the 8 KB limit", () => {
    const brand: BrandParams = { name: "Acme Corp", color: "#6366F1", logoDataUrl: "" };
    const { byteLength, overLimit } = buildShareUrl(brand, BASE);
    expect(overLimit).toBe(false);
    expect(byteLength).toBeLessThan(SHARE_URL_LIMIT_BYTES);
  });

  it("maximal name (60 chars) with no logo stays under the 8 KB limit", () => {
    const brand: BrandParams = {
      name: "A".repeat(60),
      color: "#F43F5E",
      logoDataUrl: "",
    };
    const { byteLength, overLimit } = buildShareUrl(brand, BASE);
    expect(overLimit).toBe(false);
    expect(byteLength).toBeLessThan(SHARE_URL_LIMIT_BYTES);
  });

  it("logo just under the 10 240-byte strip threshold inflates the URL past 8 KB (overLimit=true)", () => {
    // 10 239 chars slip past the '<10240' gate and produce a URL well above 8 KB
    const logo =
      "data:image/png;base64," + "A".repeat(10239 - "data:image/png;base64,".length);
    const brand: BrandParams = { name: "Brand", color: "#6366F1", logoDataUrl: logo };
    const { byteLength, overLimit } = buildShareUrl(brand, BASE);
    // The URL should be over the safe limit
    expect(overLimit).toBe(true);
    expect(byteLength).toBeGreaterThan(SHARE_URL_LIMIT_BYTES);
  });

  it("logo at the 10 240-byte strip threshold is dropped — URL returns under 8 KB (overLimit=false)", () => {
    const logo = "data:image/png;base64," + "A".repeat(10240);
    const brand: BrandParams = { name: "Brand", color: "#6366F1", logoDataUrl: logo };
    const { byteLength, overLimit } = buildShareUrl(brand, BASE);
    expect(overLimit).toBe(false);
    expect(byteLength).toBeLessThan(SHARE_URL_LIMIT_BYTES);
  });

  it("the returned url string contains the encoded param", () => {
    const brand: BrandParams = { name: "Test", color: "#10B981", logoDataUrl: "" };
    const { url } = buildShareUrl(brand, BASE);
    expect(url).toContain("?b=");
    expect(url.startsWith(BASE)).toBe(true);
  });

  it("SHARE_URL_LIMIT_BYTES is 8192", () => {
    expect(SHARE_URL_LIMIT_BYTES).toBe(8192);
  });

  it("removing an oversized logo (setting logoDataUrl to '') clears the overLimit flag (#808)", () => {
    // Step 1 — logo just under the strip threshold inflates the URL
    const bigLogo = "data:image/png;base64," + "A".repeat(10239 - "data:image/png;base64,".length);
    const brandWithLogo: BrandParams = { name: "BrandX", color: "#6366F1", logoDataUrl: bigLogo };
    const withLogo = buildShareUrl(brandWithLogo, BASE);
    expect(withLogo.overLimit).toBe(true);

    // Step 2 — user removes the logo (X button clears logoDataUrl)
    const brandNoLogo: BrandParams = { name: "BrandX", color: "#6366F1", logoDataUrl: "" };
    const withoutLogo = buildShareUrl(brandNoLogo, BASE);
    expect(withoutLogo.overLimit).toBe(false);
    expect(withoutLogo.byteLength).toBeLessThan(SHARE_URL_LIMIT_BYTES);
  });
});

// ── SVG logo — strict threshold guard (#809) ──────────────────────────────────

describe("SVG logo stripping — task #809", () => {
  it("SVG_LOGO_STRIP_BYTES constant is 2048", () => {
    expect(SVG_LOGO_STRIP_BYTES).toBe(2048);
  });

  it("an SVG logo under 2 048 bytes is kept and round-trips", () => {
    // A small inline SVG (< 2 KB) should pass through encodeParams unchanged.
    const svg = "data:image/svg+xml," + "<svg xmlns='http://www.w3.org/2000/svg'><circle r='10'/></svg>";
    expect(svg.length).toBeLessThan(SVG_LOGO_STRIP_BYTES);
    const p: BrandParams = { name: "Brand", color: "#6366F1", logoDataUrl: svg };
    const decoded = decodeParams(encodeParams(p));
    expect(decoded.logoDataUrl).toBe(svg);
  });

  it("an SVG logo at or above 2 048 bytes is stripped (#809)", () => {
    // Build an SVG data URL that is >= SVG_LOGO_STRIP_BYTES characters.
    const padding = "x".repeat(SVG_LOGO_STRIP_BYTES);
    const svg = `data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'><!-- ${padding} --></svg>`;
    expect(svg.length).toBeGreaterThanOrEqual(SVG_LOGO_STRIP_BYTES);
    const p: BrandParams = { name: "Brand", color: "#6366F1", logoDataUrl: svg };
    const decoded = decodeParams(encodeParams(p));
    expect(decoded.logoDataUrl).toBe("");
  });

  it("a large SVG logo does NOT inflate the share URL past 8 KB (#809)", () => {
    // Without the SVG guard a 4 KB SVG data URL would push the share URL
    // well above the 8 KB proxy-safe limit.  With the guard it stays clean.
    const bigSvg =
      "data:image/svg+xml," +
      "<svg xmlns='http://www.w3.org/2000/svg'>" +
      "<!-- " + "x".repeat(4000) + " -->" +
      "</svg>";
    expect(bigSvg.length).toBeGreaterThan(SVG_LOGO_STRIP_BYTES);
    const p: BrandParams = { name: "Acme", color: "#6366F1", logoDataUrl: bigSvg };
    const { byteLength, overLimit } = buildShareUrl(p, BASE);
    expect(overLimit).toBe(false);
    expect(byteLength).toBeLessThan(SHARE_URL_LIMIT_BYTES);
  });

  it("base64-encoded SVG (data:image/svg+xml;base64,…) above threshold is also stripped", () => {
    const payload = "data:image/svg+xml;base64," + "A".repeat(SVG_LOGO_STRIP_BYTES);
    expect(payload.startsWith("data:image/svg+xml")).toBe(true);
    const p: BrandParams = { name: "Brand", color: "#6366F1", logoDataUrl: payload };
    const decoded = decodeParams(encodeParams(p));
    expect(decoded.logoDataUrl).toBe("");
  });
});
