import { Printer } from "lucide-react";
import { DownloadGate } from "@/components/DownloadGate";
import { attachPrintSourceIntegrity } from "@/lib/printSourceIntegrity";

interface PrintButtonProps {
  label?: string;
  className?: string;
}

export default function PrintButton({ label = "Print / Save PDF", className = "" }: PrintButtonProps) {
  return (
    <DownloadGate
      label={label}
      onProceed={async () => {
        await attachPrintSourceIntegrity();
        window.print();
      }}
      className={`flex items-center gap-2 px-4 py-2 rounded-lg border border-border bg-card text-muted-foreground text-sm font-medium hover:text-foreground hover:border-primary/40 hover:bg-primary/5 transition-all print:hidden ${className}`}
    >
      <Printer className="w-4 h-4" />
      {label}
    </DownloadGate>
  );
}
