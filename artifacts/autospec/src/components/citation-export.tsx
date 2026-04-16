/**
 * CitationExport — Shared component for AutoSpec regulatory citation export
 *
 * Generates a formatted regulatory citation for use in engineering submittals,
 * audit packages, and OSHA/NRC/ISA compliance documentation. Follows IEEE/APA
 * reference format adapted for engineering calculation notes.
 */

import { useState } from "react";
import { Copy, CheckCircle2, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

interface CitationExportProps {
  toolName: string;
  standard: string;
  standardCode: string;
  calcSummary?: string;
  className?: string;
}

export function CitationExport({ toolName, standard, standardCode, calcSummary, className = "" }: CitationExportProps) {
  const [copied, setCopied] = useState(false);

  const today = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  const isoDate = new Date().toISOString().split("T")[0];

  const citation = [
    `CPWE AI, "AutoSpec — ${toolName}," calculation tool, ${today}.`,
    `Standard reference: ${standard} (${standardCode}).`,
    calcSummary ? `Calculation summary: ${calcSummary}.` : null,
    `URL: https://autospec.cpweai.com · Accessed: ${today}.`,
    `Note: Results are engineering estimates only. Verify against applicable code edition and site-specific conditions before use in regulatory submittals.`,
  ].filter(Boolean).join(" ");

  const footnoteCitation = `[AutoSpec/${standardCode}, ${isoDate}] CPWE AI AutoSpec — ${toolName}. ${standard} (${standardCode}). calc. note. ${isoDate}.`;

  const copy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className={`border-slate-600 text-slate-400 hover:text-white hover:border-slate-400 text-xs gap-1.5 ${className}`}
        >
          <FileText className="h-3.5 w-3.5" />
          Copy Citation
        </Button>
      </PopoverTrigger>
      <PopoverContent className="bg-slate-900 border-slate-700 w-96 p-4 space-y-3" align="end">
        <div>
          <p className="text-xs font-semibold text-white mb-1">Full Citation</p>
          <div className="bg-slate-800 rounded p-2 text-xs text-slate-300 font-mono leading-relaxed">{citation}</div>
          <Button
            size="sm"
            variant="outline"
            className="mt-2 w-full border-slate-600 text-slate-300 hover:text-white text-xs"
            onClick={() => copy(citation)}
          >
            {copied ? <CheckCircle2 className="h-3.5 w-3.5 mr-1 text-green-400" /> : <Copy className="h-3.5 w-3.5 mr-1" />}
            {copied ? "Copied!" : "Copy Full Citation"}
          </Button>
        </div>
        <div>
          <p className="text-xs font-semibold text-white mb-1">Footnote / Short Format</p>
          <div className="bg-slate-800 rounded p-2 text-xs text-slate-300 font-mono leading-relaxed">{footnoteCitation}</div>
          <Button
            size="sm"
            variant="outline"
            className="mt-2 w-full border-slate-600 text-slate-300 hover:text-white text-xs"
            onClick={() => copy(footnoteCitation)}
          >
            {copied ? <CheckCircle2 className="h-3.5 w-3.5 mr-1 text-green-400" /> : <Copy className="h-3.5 w-3.5 mr-1" />}
            Copy Footnote
          </Button>
        </div>
        <p className="text-[10px] text-slate-500">For formal engineering packages, supplement with project-specific calculation notes and licensed engineer review.</p>
      </PopoverContent>
    </Popover>
  );
}
