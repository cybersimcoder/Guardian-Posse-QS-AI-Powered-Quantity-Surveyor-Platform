/** A reviewed dedicated entry only. Never fall back to the shared API or a caller's return URL. */
export function documentDestination(value: string | undefined): string | undefined {
  if (!value || /[\s\\]/.test(value)) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash ||
      url.port || url.pathname !== '/documents.html') return undefined;
    return url.href;
  } catch { return undefined; }
}
