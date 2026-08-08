/**
 * siteComposerShareLink.ts
 *
 * Pure helpers for encoding / decoding brand params into the share-link
 * query string used by SiteComposerPreview.
 *
 * Extracted here so they can be unit-tested without React.
 */

/** Safe upper bound for a shareable URL.  Browser minimum is ~80 KB but
 *  many HTTP proxies reject headers above 8 KB, so we use 8 192 bytes. */
export const SHARE_URL_LIMIT_BYTES = 8192;

/**
 * Strip threshold for binary (PNG / JPEG) logos.
 * Logos at or above this length are dropped before encoding.
 */
export const LOGO_STRIP_BYTES = 10240;

/**
 * Strip threshold for SVG logos (data:image/svg+xml…).
 * SVG is plain text, so even a "small" SVG can balloon the share URL well
 * past the 8 KB proxy-safe limit once base64-encoded inside the JSON
 * payload.  We apply a much stricter 2 KB cap so an SVG logo can never
 * inflate the link past the limit.  Task #809.
 */
export const SVG_LOGO_STRIP_BYTES = 2048;

export interface BrandParams {
  name: string;
  color: string;
  logoDataUrl: string;
}

/**
 * Encode brand params into a base64 query-string value.
 *
 * Logos are stripped before encoding when:
 *   • the logo is an SVG data URL and exceeds SVG_LOGO_STRIP_BYTES (2 KB), OR
 *   • the logo is a binary image and exceeds LOGO_STRIP_BYTES (10 KB).
 *
 * This keeps the share URL under the 8 KB proxy-safe limit for all logo types.
 */
export function encodeParams(p: BrandParams): string {
  const isSvg = p.logoDataUrl.startsWith("data:image/svg+xml");
  const threshold = isSvg ? SVG_LOGO_STRIP_BYTES : LOGO_STRIP_BYTES;
  const toEncode = {
    n: p.name,
    c: p.color,
    l: p.logoDataUrl.length < threshold ? p.logoDataUrl : "",
  };
  return btoa(unescape(encodeURIComponent(JSON.stringify(toEncode))));
}

/** Decode a base64 query-string value back into brand params. */
export function decodeParams(raw: string): Partial<BrandParams> {
  try {
    const obj = JSON.parse(
      decodeURIComponent(escape(atob(raw))),
    ) as { n?: string; c?: string; l?: string };
    return {
      name: obj.n ?? "",
      color: obj.c ?? "#6366F1",
      logoDataUrl: obj.l ?? "",
    };
  } catch {
    return {};
  }
}

export interface ShareUrlResult {
  /** The fully-constructed share URL string. */
  url: string;
  /** Byte length of the URL (UTF-8). */
  byteLength: number;
  /** true when the URL would exceed the 8 KB proxy-safe limit. */
  overLimit: boolean;
}

/**
 * Build the complete share URL and check it against the size limit.
 *
 * @param brand  Current brand params.
 * @param baseHref  Base URL to attach params to (e.g. window.location.href).
 */
export function buildShareUrl(
  brand: BrandParams,
  baseHref: string,
): ShareUrlResult {
  const encoded = encodeParams(brand);
  const url = new URL(baseHref);
  url.searchParams.set("b", encoded);
  const urlStr = url.toString();
  const byteLength = new TextEncoder().encode(urlStr).length;
  return { url: urlStr, byteLength, overLimit: byteLength > SHARE_URL_LIMIT_BYTES };
}
