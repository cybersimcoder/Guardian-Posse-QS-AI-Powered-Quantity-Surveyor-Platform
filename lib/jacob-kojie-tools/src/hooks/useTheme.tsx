import { createContext, useContext, useEffect } from "react";

// ─────────────────────────────────────────────────────────────────────────────
//  Theme — dark-only.
//
//  Light mode was removed 2026-05-28: the brand system (Cormorant gold on
//  studio-navy) does not transfer to a light palette without a full visual
//  redesign, and a half-finished light theme was hurting credibility on
//  customer demos. Hook signature is preserved so existing consumers
//  compile unchanged — `toggle` is a no-op, `theme` is always "dark".
//  Stale localStorage entries are cleared on mount.
// ─────────────────────────────────────────────────────────────────────────────

type Theme = "dark";

const STORAGE_KEY = "kj_theme";

interface ThemeContextValue {
  theme: Theme;
  toggle: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "dark",
  toggle: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    const html = document.documentElement;
    html.classList.remove("light");
    html.classList.add("dark");
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* non-fatal */ }
  }, []);

  return (
    <ThemeContext.Provider value={{ theme: "dark", toggle: () => { /* dark-only */ } }}>
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);
