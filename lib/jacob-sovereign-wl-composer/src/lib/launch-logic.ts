export const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
export const HEX_RE = /^#[0-9a-fA-F]{6}$/;
export type BrandingForm = { slug: string; name: string; tagline: string; primaryColor: string; secondaryColor: string; backgroundColor: string };

export function validateBranding(f: BrandingForm, requireSlug: boolean): string | null {
  if (requireSlug && !SLUG_RE.test(f.slug)) return 'Use a lowercase slug of letters, numbers and hyphens (up to 63 characters).';
  if (!f.name.trim() || f.name.length > 160) return 'Enter a workspace name of up to 160 characters.';
  if (f.tagline.length > 240) return 'Tagline must be 240 characters or fewer.';
  for (const c of [f.primaryColor, f.secondaryColor, f.backgroundColor]) if (!HEX_RE.test(c)) return 'Colors must be six-digit hex values such as #1f4d4a.';
  return null;
}

export function readableOn(hex: string): string {
  if (!HEX_RE.test(hex)) return '#000000';
  const n = parseInt(hex.slice(1), 16);
  const linear = (channel: number) => {
    const v = channel / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const lum = 0.2126 * linear((n >> 16) & 255) + 0.7152 * linear((n >> 8) & 255) + 0.0722 * linear(n & 255);
  return (lum + 0.05) / 0.05 >= 1.05 / (lum + 0.05) ? '#000000' : '#ffffff';
}

const base = () => ((import.meta as any).env?.BASE_URL as string | undefined) ?? '/';
export function runtimePath(slug: string): string {
  return `${base().replace(/\/?$/, '/')}workspace.html?workspace=${encodeURIComponent(slug)}`;
}

/** Accept only same-origin launch URLs for the requested slug; otherwise use the known runtime path. */
export function safeLaunchUrl(launchUrl: unknown, slug: string, origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost'): string {
  try {
    if (typeof launchUrl === 'string') {
      const u = new URL(launchUrl, origin);
      if (u.origin === origin && u.searchParams.get('workspace') === slug) return u.pathname + u.search;
    }
  } catch { /* fall through */ }
  return runtimePath(slug);
}

export function workspaceSlugFromSearch(search: string): string | null {
  const s = new URLSearchParams(search).get('workspace');
  return s && SLUG_RE.test(s) ? s : null;
}

export const isSuperuser = (role: unknown): boolean => role === 'superuser';

/** Composer deep link carrying only a validated slug. */
export function composerPath(page: 'setup' | 'customer-access' | 'governance' | 'launch', slug: string): string {
  if (!SLUG_RE.test(slug)) return `${base().replace(/\/?$/, '/')}${page}`;
  return `${base().replace(/\/?$/, '/')}${page}?workspace=${encodeURIComponent(slug)}`;
}

/** Local console needs BOTH a local-auth build and an explicit ?native=1; a URL alone grants nothing. */
export function localConsoleEnabled(search: string, authMode: unknown): boolean {
  const params = new URLSearchParams(search);
  return authMode === 'local' && params.get('native') === '1' && !params.has('workspace');
}
