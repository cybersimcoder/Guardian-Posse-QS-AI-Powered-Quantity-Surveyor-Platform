import { Sun, Moon } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

/**
 * ThemeToggle — Sun/Moon button wired to next-themes.
 *
 * The provider lives in `main.tsx` (attribute="class" → toggles `.light`/
 * `.dark` on <html>). Light-mode CSS variables are defined in `index.css`
 * under the `.light` selector. Mounted state guards against SSR-style
 * hydration mismatches even though we ship a pure SPA — keeps React happy
 * if next-themes ever resolves the system theme on first paint.
 */
export function ThemeToggle({ className = "" }: { className?: string }) {
  const { t } = useTranslation();
  const { theme, setTheme, resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const current = (theme === "system" ? resolvedTheme : theme) ?? "dark";
  const next = current === "dark" ? "light" : "dark";
  const label = next === "light" ? t("common.switchToLight", "Switch to light mode") : t("common.switchToDark", "Switch to dark mode");

  return (
    <button
      type="button"
      onClick={() => setTheme(next)}
      aria-label={label}
      title={label}
      className={`p-2 rounded-lg border border-border/60 text-muted-foreground hover:border-primary/40 hover:text-primary transition-colors ${className}`}
    >
      {mounted && current === "dark"
        ? <Sun className="w-4 h-4" />
        : <Moon className="w-4 h-4" />}
    </button>
  );
}
