import React from "react";
import { RefreshCw } from "lucide-react";

export function getApiBase(): string {
  const base = import.meta.env.BASE_URL ?? "/kojie-tools/";
  const origin = window.location.origin;
  const stripped = base.endsWith("/") ? base.slice(0, -1) : base;
  const apiPath = stripped.replace(/\/[^/]+$/, "");
  return `${origin}${apiPath}`;
}

export function Badge({ children, color = "primary", className = "" }: { children: React.ReactNode; color?: string; className?: string }) {
  const colors: Record<string, string> = {
    primary: "bg-primary/15 text-primary border border-primary/30",
    green:   "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30",
    amber:   "bg-amber-500/15 text-amber-400 border border-amber-500/30",
    red:     "bg-red-500/15 text-red-400 border border-red-500/30",
    sky:     "bg-sky-500/15 text-sky-400 border border-sky-500/30",
    violet:  "bg-violet-500/15 text-violet-400 border border-violet-500/30",
    orange:  "bg-orange-500/15 text-orange-400 border border-orange-500/30",
    slate:   "bg-slate-500/15 text-slate-400 border border-slate-500/30",
  };
  return (
    <span className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-medium ${colors[color] ?? colors.primary} ${className}`}>
      {children}
    </span>
  );
}

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`rounded-xl border border-border/50 bg-card p-4 ${className}`}>{children}</div>;
}

export function SectionTitle({ icon, children, className = "" }: { icon?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div className={`flex items-center gap-2 mb-3 ${className}`}>
      {icon && <span className="text-muted-foreground">{icon}</span>}
      <h3 className="text-sm font-semibold tracking-tight">{children}</h3>
    </div>
  );
}

export function Btn({
  children, onClick, variant = "primary", disabled = false, loading = false, size = "md", className = "", ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "outline";
  loading?: boolean;
  size?: "sm" | "md" | "xs";
}) {
  const v = {
    primary:   "bg-primary text-primary-foreground hover:bg-primary/90",
    secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80",
    outline:   "bg-transparent border border-border/50 text-foreground hover:bg-muted/50",
    ghost:     "bg-transparent text-muted-foreground hover:bg-muted/50",
    danger:    "bg-red-600 text-white hover:bg-red-700",
  }[variant];
  const s = size === "xs" ? "px-2 py-0.5 text-[10px] gap-1" : size === "sm" ? "px-2.5 py-1 text-xs gap-1" : "px-3 py-1.5 text-sm gap-1.5";
  return (
    <button
      onClick={onClick}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${v} ${s} ${className}`}
      {...props}
    >
      {loading && <RefreshCw className="w-3 h-3 animate-spin" />}
      {children}
    </button>
  );
}
