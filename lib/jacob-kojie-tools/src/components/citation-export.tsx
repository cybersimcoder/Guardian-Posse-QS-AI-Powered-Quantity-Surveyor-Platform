/**
 * CitationExport — Shared component for AutoSpec regulatory citation export
 *
 * Supports two call signatures:
 *   1. Legacy (older tools): toolName + standard + standardCode + calcSummary as individual props
 *   2. Rich data (newer tools): data={...} with toolName, inputs, outputs, and standards array
 *
 * Generates IEEE/APA-formatted engineering citations for regulatory submittals,
 * audit packages, and OSHA/NRC/ISA compliance documentation.
 */

import { useState } from "react";
import { Link } from "wouter";
import { Copy, CheckCircle2, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

interface CitationData {
  toolName: string;
  inputs?: Record<string, unknown>;
  outputs?: Record<string, unknown>;
  standards?: string[];
}

interface CitationExportProps {
  toolName?: string;
  standard?: string;
  standardCode?: string;
  calcSummary?: string;
  data?: CitationData;
  className?: string;
}

export function CitationExport({
  toolName: propToolName,
  standard: propStandard,
  standardCode: propStandardCode,
  calcSummary,
  data,
  className = "",
}: CitationExportProps) {
  const [copied, setCopied] = useState(false);

  const today = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  const isoDate = new Date().toISOString().split("T")[0];

  const resolvedName       = data?.toolName ?? propToolName ?? "Engineering Calculator";
  const resolvedStandards  = data?.standards?.join("; ") ?? (propStandard ? `${propStandard} (${propStandardCode})` : "");
  const resolvedCode       = propStandardCode ??
    (data?.standards?.[0]
      ? data.standards[0]
          .replace(/\s*[\(（][^)）]*[\)）]/g, "")
          .trim()
          .split(/[\s,]+/)
          .filter(Boolean)
          .slice(0, 3)
          .join("-")
          .replace(/[^A-Za-z0-9-]/g, "")
          .slice(0, 20)
      : "AutoSpec");

  const outputSummary = data?.outputs
    ? Object.entries(data.outputs)
        .filter(([, v]) => v !== undefined && v !== null && v !== "")
        .slice(0, 4)
        .map(([k, v]) => `${k}: ${v}`)
        .join(", ")
    : calcSummary;

  const citation = [
    `Guardian Posse, LLC, "AutoSpec — ${resolvedName}," calculation tool, ${today}.`,
    resolvedStandards ? `Standard reference: ${resolvedStandards}.` : null,
    outputSummary ? `Calculation summary: ${outputSummary}.` : null,
    `URL: https://autospec.cpweai.com · Accessed: ${today}.`,
    `Note: Results are engineering estimates only. Verify against applicable code edition and site-specific conditions before use in regulatory submittals.`,
  ].filter(Boolean).join(" ");

  const footnoteCitation = `[AutoSpec/${resolvedCode}, ${isoDate}] Guardian Posse, LLC AutoSpec — ${resolvedName}. ${resolvedStandards}. calc. note. ${isoDate}.`;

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
        <Link
          href="/pro"
          className="block border-t border-slate-700 pt-3 mt-1 text-[11px] text-slate-400 hover:text-white transition-colors"
        >
          Need a stamped, PE-ready spec sheet with a revision block? <span className="text-primary font-semibold">AutoSpec Pro →</span>
        </Link>
      </PopoverContent>
    </Popover>
  );
}
