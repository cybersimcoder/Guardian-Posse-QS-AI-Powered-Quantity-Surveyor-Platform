import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import {
  acceptanceCsp, frontendAcceptanceEnabled, frontendAcceptancePlugin,
  stripAcceptanceFonts, stripAcceptanceHtml,
} from "./frontendAcceptance";

describe("frontend acceptance isolation", () => {
  it("is off by default and rejects malformed or nonlocal activation", () => {
    expect(frontendAcceptanceEnabled({})).toBe(false);
    expect(frontendAcceptanceEnabled({ GP_FRONTEND_ACCEPTANCE: "0" })).toBe(false);
    const local = { GP_FRONTEND_ACCEPTANCE: "1", NODE_ENV: "development", VITE_GP_AUTH_MODE: "local" };
    expect(frontendAcceptanceEnabled(local)).toBe(true);
    for (const env of [
      { ...local, GP_FRONTEND_ACCEPTANCE: "true" },
      { ...local, NODE_ENV: "production" },
      { ...local, VITE_GP_AUTH_MODE: "clerk" },
      { ...local, REPLIT_DEPLOYMENT: "1" },
    ]) expect(() => frontendAcceptanceEnabled(env)).toThrow();
  });

  it("refuses builds even when opted in with a development environment", () => {
    const hook = frontendAcceptancePlugin().configResolved as (config: unknown) => void;
    expect(() => hook({ command: "build", isProduction: false })).toThrow();
    expect(() => hook({ command: "serve", isProduction: true })).toThrow();
    const configure = frontendAcceptancePlugin().config as (_config: unknown, env: unknown) => void;
    expect(() => configure({}, { isPreview: true })).toThrow();
    expect(() => hook({ command: "serve", isProduction: false })).not.toThrow();
  });

  it("removes actual tracking scripts, pixel and HTML fonts, preserving app entry", () => {
    const html = readFileSync("index.html", "utf8");
    for (const external of ["fbevents.js", "fbq(", "facebook.com/tr", "fonts.googleapis.com", "fonts.gstatic.com"])
      expect(html).not.toContain(external);
    const fixture = html.replace(
      "</head>",
      `<!-- GP_EXTERNAL_TRACKING_START --><script>!function(){fbq('track','PageView');}("https://connect.facebook.net/en_US/fbevents.js");</script><!-- GP_EXTERNAL_TRACKING_END -->` +
        `<!-- GP_EXTERNAL_FONTS_START --><link rel="preconnect" href="https://fonts.googleapis.com" />` +
        `<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin /><!-- GP_EXTERNAL_FONTS_END --></head>`,
    );
    const result = stripAcceptanceHtml(fixture);
    for (const external of ["fbevents.js", "fbq(", "facebook.com/tr", "fonts.googleapis.com", "fonts.gstatic.com"])
      expect(result).not.toContain(external);
    expect(result).toContain('src="/src/main.tsx"');
    expect(stripAcceptanceHtml(result)).toBe(result);
  });

  it("removes remote CSS fonts without removing local style imports", () => {
    const css = readFileSync("src/index.css", "utf8");
    const result = stripAcceptanceFonts(css);
    expect(result).not.toContain("fonts.googleapis.com");
    expect(result).toContain('@import "tailwindcss"');
    expect(result).toContain("@workspace/brand-tokens/palette.css");
  });

  it("uses a self-only CSP for connections, fonts and scripts", () => {
    expect(acceptanceCsp).toContain("connect-src 'self'");
    expect(acceptanceCsp).toContain("script-src 'self' 'unsafe-inline'");
    expect(acceptanceCsp).toContain("font-src 'self' data:");
    expect(acceptanceCsp).toContain("frame-src 'none'");
    expect(acceptanceCsp).not.toMatch(/https?:|wss?:|\*/);
  });

  it("never initializes PostHog in acceptance mode, even when configured", async () => {
    vi.resetModules();
    vi.stubEnv("VITE_GP_FRONTEND_ACCEPTANCE", "1");
    vi.stubEnv("VITE_POSTHOG_KEY", "synthetic-not-a-credential");
    vi.doMock("posthog-js", () => ({ default: { init: vi.fn(), identify: vi.fn(), capture: vi.fn(), reset: vi.fn() } }));
    try {
      const analytics = await import("./analytics");
      analytics.initPostHog();
      analytics.identifyUser("synthetic");
      analytics.trackEvent("synthetic");
      expect(analytics.posthog.init).not.toHaveBeenCalled();
      expect(analytics.posthog.identify).not.toHaveBeenCalled();
      expect(analytics.posthog.capture).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllEnvs();
      vi.doUnmock("posthog-js");
      vi.resetModules();
    }
  });

  it("preserves configured analytics outside acceptance mode", async () => {
    vi.resetModules();
    vi.stubEnv("VITE_GP_FRONTEND_ACCEPTANCE", "0");
    vi.stubEnv("VITE_POSTHOG_KEY", "synthetic-not-a-credential");
    vi.doMock("posthog-js", () => ({ default: { init: vi.fn() } }));
    try {
      const analytics = await import("./analytics");
      analytics.initPostHog();
      analytics.initPostHog();
      expect(analytics.posthog.init).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllEnvs();
      vi.doUnmock("posthog-js");
      vi.resetModules();
    }
  });
});
