import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);
}

export function truncateHash(hash: string, length: number = 8): string {
  if (!hash) return "";
  if (hash.length <= length * 2) return hash;
  return `${hash.slice(0, length)}...${hash.slice(-length)}`;
}

export function getOmegaColorClass(score: number): string {
  if (score >= 0.7) return "text-primary border-primary bg-primary/10";
  if (score >= 0.4) return "text-muted-foreground border-border bg-muted";
  return "text-destructive border-destructive bg-destructive/10";
}
