/**
 * Drift guard — forward-plan-engine opengraph image
 *
 * Checks that public/opengraph.jpg:
 *   1. Exists and is non-empty
 *   2. Is a valid JPEG: SOI magic bytes, at least one parseable SOF marker, EOI present
 *   3. Has width ≥ 1200 px and height ≥ 630 px
 *
 * LinkedIn and Twitter scrapers require at least 1200×630 for a
 * summary_large_image card; a missing or undersized image produces a
 * blank or broken share card on every post.
 *
 * Run via:
 *   pnpm --filter @workspace/forward-plan-engine exec vitest run \
 *     src/pages/__tests__/opengraph.drift.test.ts
 */

import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
// __tests__ → pages → src → forward-plan-engine root → public/
const IMAGE_PATH = resolve(here, "../../../public/opengraph.jpg");

// ── JPEG parser ───────────────────────────────────────────────────────────────

interface JpegInfo {
  width: number;
  height: number;
  hasEoi: boolean;
  hasSos: boolean; // at least one SOS (Start of Scan) marker found — confirms image scan data is present
}

/**
 * Parse a JPEG buffer and extract image dimensions, checking structural validity.
 *
 * JPEG segment structure (outside entropy-coded scan data):
 *   0xFF <marker> [2-byte-length] [data]
 *
 * The SOS (0xDA) marker is followed by a header (with a normal length field),
 * then entropy-coded scan data that does NOT follow segment formatting and can
 * contain any byte values (0xFF 0x00 is a stuffed 0xFF; 0xFF 0xD9 is EOI).
 * After SOS we scan the raw bytes for the next non-stuffed marker.
 *
 * EOI detection: we scan the entire buffer for 0xFF 0xD9 so it is found even
 * if it appears at the very end (most encoders write it as the last 2 bytes).
 */
function parseJpeg(buf: Buffer): JpegInfo {
  if (buf.length < 4) {
    throw new Error("Buffer too short to be a valid JPEG");
  }
  if (buf[0] !== 0xff || buf[1] !== 0xd8) {
    throw new Error(
      `Not a JPEG — SOI is 0x${buf[0].toString(16)}${buf[1].toString(16)}, expected 0xFFD8`,
    );
  }

  const sofMarkers = new Set([
    0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7,
    0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
  ]);

  let width = 0;
  let height = 0;
  let hasEoi = false;
  let hasSos = false;

  // ── Walk segments ──────────────────────────────────────────────────────────
  let i = 2; // past SOI

  while (i < buf.length - 1) {
    // Skip any 0xFF fill bytes between markers
    if (buf[i] === 0xff) {
      while (i < buf.length && buf[i] === 0xff) i++;
    } else {
      // Not a marker start — we are inside entropy-coded scan data after SOS;
      // the outer loop should never reach here under normal control flow, but
      // guard defensively.
      break;
    }

    if (i >= buf.length) break;

    const marker = buf[i];
    i++;

    // Standalone markers (no payload)
    if (marker === 0xd8) continue; // SOI
    if (marker === 0xd9) { hasEoi = true; break; } // EOI
    if (marker >= 0xd0 && marker <= 0xd7) continue; // RST0–RST7

    // All other markers carry a 2-byte length field
    if (i + 2 > buf.length) {
      throw new Error(
        `Truncated JPEG: marker 0xFF${marker.toString(16).toUpperCase()} at offset ${i - 1} has no room for its length field`,
      );
    }
    const segLen = buf.readUInt16BE(i);
    if (segLen < 2) {
      throw new Error(
        `Corrupt JPEG: segment 0xFF${marker.toString(16).toUpperCase()} at offset ${i - 1} reports length ${segLen} (< 2)`,
      );
    }
    const segEnd = i + segLen; // first byte after this segment's data
    if (segEnd > buf.length) {
      throw new Error(
        `Truncated JPEG: segment 0xFF${marker.toString(16).toUpperCase()} at offset ${i - 1} declares length ${segLen} but only ${buf.length - i} bytes remain`,
      );
    }

    // Extract dimensions from the first SOF marker we find
    if (sofMarkers.has(marker) && width === 0) {
      if (segLen < 7) {
        throw new Error(`Corrupt JPEG: SOF segment too short (length=${segLen})`);
      }
      // SOF payload: length(2) + precision(1) + height(2) + width(2)
      height = buf.readUInt16BE(i + 3);
      width = buf.readUInt16BE(i + 5);
    }

    // SOS (0xDA): after the header, entropy-coded scan data follows with no
    // segment-length framing. Scan raw bytes for the next real marker.
    if (marker === 0xda) {
      hasSos = true;
      i = segEnd; // skip SOS header
      // Scan entropy-coded data for the next non-stuffed marker
      while (i < buf.length - 1) {
        if (buf[i] === 0xff) {
          const next = buf[i + 1];
          if (next === 0x00 || (next >= 0xd0 && next <= 0xd7)) {
            // Stuffed 0xFF or RST marker inside scan data — skip it
            i += 2;
          } else {
            // Real marker — hand back to the main loop (which expects i at 0xFF)
            break;
          }
        } else {
          i++;
        }
      }
      continue;
    }

    i = segEnd;
  }

  // ── EOI scan fallback ──────────────────────────────────────────────────────
  // If we exited the loop without finding EOI through segment walking (e.g.
  // multi-scan JPEGs), do a final linear scan of the last 4 KB.
  if (!hasEoi) {
    const scanStart = Math.max(0, buf.length - 4096);
    for (let k = scanStart; k < buf.length - 1; k++) {
      if (buf[k] === 0xff && buf[k + 1] === 0xd9) {
        hasEoi = true;
        break;
      }
    }
  }

  if (width === 0 || height === 0) {
    throw new Error(
      "Could not locate an SOF marker in the JPEG — file may be corrupt or use an unsupported encoding",
    );
  }

  return { width, height, hasEoi, hasSos };
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe("forward-plan-engine opengraph image", () => {
  it("exists at public/opengraph.jpg", () => {
    expect(
      existsSync(IMAGE_PATH),
      `opengraph.jpg not found at ${IMAGE_PATH} — add the file to artifacts/forward-plan-engine/public/`,
    ).toBe(true);
  });

  it("is a non-empty file", () => {
    const buf = readFileSync(IMAGE_PATH);
    expect(buf.length, "opengraph.jpg is empty (0 bytes)").toBeGreaterThan(0);
  });

  it("is a structurally valid JPEG (SOI magic, SOF found, SOS present, EOI present)", () => {
    const buf = readFileSync(IMAGE_PATH);
    let info: JpegInfo;
    try {
      info = parseJpeg(buf);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(`JPEG structural validation failed: ${msg}`);
    }
    expect(
      info.hasSos,
      "opengraph.jpg has no SOS (Start of Scan) marker — the file contains no image scan data and cannot be a valid JPEG",
    ).toBe(true);
    expect(
      info.hasEoi,
      "opengraph.jpg is missing the EOI (End of Image) marker — the file may be truncated",
    ).toBe(true);
  });

  it("has width ≥ 1200 px (LinkedIn/Twitter minimum for large card)", () => {
    const buf = readFileSync(IMAGE_PATH);
    const { width } = parseJpeg(buf);
    expect(
      width,
      `opengraph.jpg width is ${width}px — must be ≥ 1200px for social share cards`,
    ).toBeGreaterThanOrEqual(1200);
  });

  it("has height ≥ 630 px (LinkedIn/Twitter minimum for large card)", () => {
    const buf = readFileSync(IMAGE_PATH);
    const { height } = parseJpeg(buf);
    expect(
      height,
      `opengraph.jpg height is ${height}px — must be ≥ 630px for social share cards`,
    ).toBeGreaterThanOrEqual(630);
  });
});
