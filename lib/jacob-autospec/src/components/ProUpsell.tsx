import { Link } from "wouter";
import { FileText, FolderGit2 } from "lucide-react";

/**
 * ProUpsell — inline gate shown near calculator results.
 * The math is free; this surfaces the Pro layer (save + stamped export)
 * without blocking any calculation.
 */
export function ProUpsell({ className = "" }: { className?: string }) {
  return (
    <div
      className={`border border-primary/30 bg-primary/[0.04] rounded-lg p-4 flex flex-col sm:flex-row sm:items-center gap-3 ${className}`}
    >
      <div className="flex-1">
        <p className="text-sm font-semibold text-foreground flex items-center gap-2">
          <FolderGit2 className="h-4 w-4 text-primary" />
          Keep this calculation
        </p>
        <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
          Save it to a project and export a stamped, PE-ready spec sheet with a revision block — on AutoSpec Pro.
          The math here stays free.
        </p>
      </div>
      <Link
        href="/pro"
        className="shrink-0 inline-flex items-center justify-center gap-1.5 font-mono text-[11px] font-bold tracking-wider uppercase bg-primary text-primary-foreground rounded px-3.5 py-2.5 hover:bg-primary/90 transition-colors"
      >
        <FileText className="h-3.5 w-3.5" />
        See AutoSpec Pro
      </Link>
    </div>
  );
}
