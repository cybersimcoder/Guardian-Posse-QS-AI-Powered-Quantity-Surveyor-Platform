import { truncateHash } from "@/lib/utils";
import { ShieldCheck } from "lucide-react";

interface CrtaReceiptProps {
  hash: string | null | undefined;
  className?: string;
}

export function CrtaReceipt({ hash, className }: CrtaReceiptProps) {
  if (!hash) {
    return (
      <div className={`flex items-center gap-1.5 text-muted-foreground font-mono text-xs ${className || ''}`}>
        <ShieldCheck className="w-3.5 h-3.5 opacity-50" />
        <span>UNVERIFIED</span>
      </div>
    );
  }

  return (
    <div className={`flex items-center gap-1.5 text-primary font-mono text-xs ${className || ''}`}>
      <ShieldCheck className="w-3.5 h-3.5" />
      <span className="truncate" title={hash}>sha256:{truncateHash(hash)}</span>
    </div>
  );
}
