import { Printer } from "lucide-react";

interface PrintButtonProps {
  label?: string;
  className?: string;
}

export default function PrintButton({ label = "Print / Save PDF", className = "" }: PrintButtonProps) {
  return (
    <button
      onClick={() => window.print()}
      className={`flex items-center gap-2 px-4 py-2 rounded-lg border border-border bg-card text-muted-foreground text-sm font-medium hover:text-foreground hover:border-primary/40 hover:bg-primary/5 transition-all print:hidden ${className}`}
    >
      <Printer className="w-4 h-4" />
      {label}
    </button>
  );
}
