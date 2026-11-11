// Shared pure policy: importing this module never imports the entrypoint/app.
export function canonicalHostedOrigins(raw: string | undefined): string[] | null {
  try {
    const parsed: unknown = JSON.parse(raw ?? "");
    if (!Array.isArray(parsed) || !parsed.length || parsed.length > 16) return null;
    const origins: string[] = [];
    for (const value of parsed) {
      if (typeof value !== "string" || value.includes("*")) return null;
      const url = new URL(value);
      if (url.protocol !== "https:" || url.origin !== value ||
          url.username || url.password || url.hostname === "localhost" ||
          url.hostname === "[::1]" || /^\d+\.\d+\.\d+\.\d+$/.test(url.hostname)) return null;
      if (origins.includes(value)) return null;
      origins.push(value);
    }
    return origins;
  } catch { return null; }
}
