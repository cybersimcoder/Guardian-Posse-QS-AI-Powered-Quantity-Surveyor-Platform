import { Monitor, Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ThemeProvider, useTheme } from 'next-themes';
import type { ReactNode } from 'react';

const modes = [
  { value: 'light', label: 'Light', Icon: Sun },
  { value: 'dark', label: 'Dark', Icon: Moon },
  { value: 'system', label: 'System', Icon: Monitor },
] as const;

export function AppearanceProvider({ children }: { children: ReactNode }) {
  return <ThemeProvider attribute="class" defaultTheme="system" storageKey="gp-workspace-appearance">{children}</ThemeProvider>;
}

export function AppearanceControl() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return (
    <div role="group" aria-label="Appearance" className="inline-flex shrink-0 rounded-lg border border-input bg-card p-0.5 text-card-foreground">
      {modes.map(({ value, label, Icon }) => (
        <button
          key={value}
          type="button"
          aria-label={`${label} appearance`}
          aria-pressed={mounted && theme === value}
          title={`${label} appearance`}
          onClick={() => setTheme(value)}
          className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground aria-pressed:bg-secondary aria-pressed:text-accent"
        >
          <Icon size={16} aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}
