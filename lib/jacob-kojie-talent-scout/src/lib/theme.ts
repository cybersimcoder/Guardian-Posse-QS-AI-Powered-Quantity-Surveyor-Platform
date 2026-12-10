import { useEffect } from "react";

// ─────────────────────────────────────────────────────────────────────────────
//  Theme — dark-only.
//
//  Light mode was removed 2026-05-28: the brand system (Cormorant gold on
//  studio-navy) does not transfer to a light palette without a full visual
//  redesign, and a half-finished light theme was hurting credibility on
//  recruiter demos. Hook signature is preserved so existing call sites
//  (AppLayout, etc.) compile unchanged — `setMode` is a no-op and `mode`
//  is always "dark". Stale localStorage entries are cleared on mount.
// ─────────────────────────────────────────────────────────────────────────────

const KEY = "kojie_ts_theme";
export type ThemeMode = "dark";

export function getStoredTheme(): ThemeMode {
  return "dark";
}

export function useAppTheme(): [ThemeMode, (m: ThemeMode) => void] {
  useEffect(() => {
    if (typeof document !== "undefined") {
      // Force `.dark` on <html> so Tailwind's dark: variant activates for
      // any component still using a light-baseline + dark: override pattern
      // (e.g. ScoutDetail clearance pill backgrounds). Clears any stale
      // .light class from the previous light/dark toggle implementation.
      const html = document.documentElement;
      html.classList.remove("light");
      html.classList.add("dark");
    }
    try { localStorage.removeItem(KEY); } catch { /* non-fatal */ }
  }, []);

  return ["dark", () => { /* dark-only, no-op */ }];
}
