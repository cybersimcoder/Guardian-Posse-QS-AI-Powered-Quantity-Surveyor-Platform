import { useEffect, useState } from "react";

// "Active project" is the most-recent project the user opened. It's stored in
// localStorage so that calculator pages (which don't know the project from the
// URL) can pin to it without forcing the user to pick from a dropdown every
// time. AppLayout.tsx auto-sets this whenever the user visits /projects/:id.

const KEY = "guardian_active_project";
const EVT = "guardian_active_project_changed";

export interface ActiveProject {
  id: number;
  name: string;
}

export function getActiveProject(): ActiveProject | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.id === "number" && typeof parsed?.name === "string") {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function setActiveProject(p: ActiveProject | null): void {
  if (p == null) {
    localStorage.removeItem(KEY);
  } else {
    localStorage.setItem(KEY, JSON.stringify(p));
  }
  // Custom event so other tabs/components in the same tab can react.
  window.dispatchEvent(new CustomEvent(EVT));
}

export function useActiveProject(): ActiveProject | null {
  const [value, setValue] = useState<ActiveProject | null>(() => getActiveProject());
  useEffect(() => {
    const refresh = () => setValue(getActiveProject());
    window.addEventListener(EVT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(EVT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);
  return value;
}

// Best-effort humanizer for a calc slug → display label.
// "/dcgl-calculator" → "DCGL Calculator"
export function humanizeCalcSlug(slug: string): string {
  const cleaned = slug.replace(/^\/+/, "");
  const upper = new Set(["dcgl", "alara", "mda", "dac", "evm", "tcpi", "eac", "pue", "psv",
    "rwp", "nda", "pqc", "hndl", "kat", "pid", "rtd", "rs485", "poe", "scada", "plc",
    "iec", "nist", "raid", "rlc", "555", "ai", "api", "ups", "ip"]);
  return cleaned
    .split("/")
    .map((segment) =>
      segment
        .split("-")
        .map((w) => (upper.has(w.toLowerCase()) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)))
        .join(" "),
    )
    .join(" / ");
}
