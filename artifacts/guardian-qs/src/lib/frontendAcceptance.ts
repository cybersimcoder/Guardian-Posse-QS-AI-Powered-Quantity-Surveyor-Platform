import type { Plugin } from "vite";

/** Opt-in for this dev frontend only; not an authentication or OS boundary. */
export function frontendAcceptanceEnabled(env: Record<string, string | undefined>): boolean {
  const value = env.GP_FRONTEND_ACCEPTANCE;
  if (value === undefined || value === "0") return false;
  if (value !== "1") throw new Error("invalid_frontend_acceptance_opt_in");
  if (env.NODE_ENV !== "development" || env.VITE_GP_AUTH_MODE !== "local" || env.REPLIT_DEPLOYMENT)
    throw new Error("frontend_acceptance_requires_local_development");
  return true;
}

export const acceptanceCsp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "connect-src 'self'",
  "font-src 'self' data:",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "worker-src 'self' blob:",
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

export function stripAcceptanceHtml(html: string): string {
  return html.replace(
    /<!-- GP_EXTERNAL_(TRACKING|FONTS|PIXEL)_START -->[\s\S]*?<!-- GP_EXTERNAL_\1_END -->/g,
    "",
  );
}

export function stripAcceptanceFonts(css: string): string {
  return css.replace(/^@import url\(['"]https:\/\/fonts\.googleapis\.com\/[^'"]+['"]\);\s*$/gm, "");
}

export function frontendAcceptancePlugin(): Plugin {
  return {
    name: "guardian-frontend-acceptance",
    enforce: "pre",
    config(_config, env) {
      if (env.isPreview) throw new Error("frontend_acceptance_is_dev_server_only");
    },
    configResolved(config) {
      if (config.command !== "serve" || config.isProduction)
        throw new Error("frontend_acceptance_is_dev_server_only");
    },
    transformIndexHtml: { order: "pre", handler: stripAcceptanceHtml },
    transform(code, id) {
      if (id.split("?")[0].replaceAll("\\", "/").endsWith("/src/index.css"))
        return { code: stripAcceptanceFonts(code), map: null };
    },
  };
}
