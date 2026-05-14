import { useEffect, useState } from "react";

// ─────────────────────────────────────────────────────────────────────────────
//  Theme — light/dark preference for logged-in (AppLayout) pages only.
//
//  The public marketing pages stay dark to preserve brand. AppLayout calls
//  useAppTheme() on mount which adds/removes `.light` on <html> and stores
//  the preference in localStorage. On unmount (e.g. when navigating to /auth)
//  the class is removed so the public pages render dark again.
// ─────────────────────────────────────────────────────────────────────────────

const KEY = "kojie_ts_theme";
export type ThemeMode = "dark" | "light";

export function getStoredTheme(): ThemeMode {
  if (typeof window === "undefined") return "dark";
  return localStorage.getItem(KEY) === "light" ? "light" : "dark";
}

function applyClass(mode: ThemeMode) {
  if (typeof document === "undefined") return;
  document.documentElement.classList.toggle("light", mode === "light");
}

/**
 * Mounts the user's stored theme onto <html> while the consuming component
 * is mounted, and returns [mode, setMode]. Unmounting always clears the
 * `.light` class so public pages stay dark.
 */
export function useAppTheme(): [ThemeMode, (m: ThemeMode) => void] {
  const [mode, setModeState] = useState<ThemeMode>(() => getStoredTheme());

  useEffect(() => {
    applyClass(mode);
    return () => {
      // Restore dark when the AppLayout unmounts (e.g. user signs out and
      // is bounced to the public /auth page).
      document.documentElement.classList.remove("light");
    };
  }, [mode]);

  function setMode(next: ThemeMode) {
    localStorage.setItem(KEY, next);
    setModeState(next);
  }

  return [mode, setMode];
}
