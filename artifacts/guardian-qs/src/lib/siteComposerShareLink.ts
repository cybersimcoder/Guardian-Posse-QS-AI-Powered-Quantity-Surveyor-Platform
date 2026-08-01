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

export interface BrandParams {
  name: string;
  color: string;
  logoDataUrl: string;
}

/**
 * Encode brand params into a base64 query-string value.
 * Logos >= 10 240 bytes are stripped so they never inflate the URL.
 */
export function encodeParams(p: BrandParams): string {
  const toEncode = {
    n: p.name,
    c: p.color,
    // strip logos that are already too large to fit — keeps the URL under
    // control even before the 8 KB guard fires for the remaining cases.
    l: p.logoDataUrl.length < 10240 ? p.logoDataUrl : "",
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
