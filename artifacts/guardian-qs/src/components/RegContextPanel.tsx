/**
 * RegContextPanel — Ambient Regulatory Intelligence
 *
 * Automatically surfaces the regulations relevant to the current page.
 * No user query needed — loads on mount based on pageContext prop.
 * Engineers always see the regulatory backdrop for what they're working on.
 */

import { useState } from "react";
import { useLocation } from "wouter";
import {
  BookOpen,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ChevronRight,
  ChevronDown,
  ExternalLink,
  Sparkles,
  Calculator,
  FileText,
} from "lucide-react";
import {
  REG_CONTEXT_MAP,
  type PageContext,
  type CoverageStatus,
  type ContextReg,
} from "@/data/reg-context-map";

interface Props {
  pageContext: PageContext;
  title?: string;
}

const COVERAGE_UI: Record<CoverageStatus, { icon: React.ReactNode; badge: string; dot: string }> = {
  covered: {
    icon: <CheckCircle2 className="w-3 h-3 flex-shrink-0" />,
    badge: "text-teal-400 bg-teal-400/10 border-teal-400/30",
    dot: "bg-teal-400",
  },
  partial: {
    icon: <AlertTriangle className="w-3 h-3 flex-shrink-0" />,
    badge: "text-orange-400 bg-orange-400/10 border-orange-400/30",
    dot: "bg-orange-400",
  },
  gap: {
    icon: <XCircle className="w-3 h-3 flex-shrink-0" />,
    badge: "text-red-400 bg-red-400/10 border-red-400/30",
    dot: "bg-red-400",
  },
};

const LABEL: Record<CoverageStatus, string> = {
  covered: "Covered",
  partial: "Partial",
  gap: "Gap",
};

function RegRow({ reg }: { reg: ContextReg }) {
  const [expanded, setExpanded] = useState(false);
  const ui = COVERAGE_UI[reg.coverage];
  const regAssistHref = `/reg-assist?q=${encodeURIComponent(reg.askQ)}`;

  return (
    <div className="border border-border/40 rounded-lg bg-card/50 overflow-hidden">
      {/* Header row */}
      <button
        onClick={() => setExpanded(v => !v)}
        className="w-full flex items-start gap-2 p-2.5 text-left hover:bg-primary/5 transition-colors group"
      >
        <div className={`w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0 ${ui.dot}`} />
        <div className="flex-1 min-w-0">
          <p className="text-[11px] font-mono font-bold text-foreground truncate">{reg.citation}</p>
          <p className="text-[10px] text-muted-foreground truncate">{reg.title}</p>
        </div>
        <div className="flex items-center gap-1 flex-shrink-0">
          <span className={`hidden sm:flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-semibold border ${ui.badge}`}>
            {ui.icon}
            <span>{LABEL[reg.coverage]}</span>
          </span>
          {expanded
            ? <ChevronDown className="w-3 h-3 text-muted-foreground" />
            : <ChevronRight className="w-3 h-3 text-muted-foreground" />}
        </div>
      </button>

      {/* Expanded detail */}
      {expanded && (
        <div className="px-2.5 pb-2.5 space-y-2 border-t border-border/30 pt-2">
          <p className="text-[11px] text-foreground leading-relaxed">{reg.keyRequirement}</p>
          <div className="rounded-md bg-primary/5 border border-primary/15 px-2 py-1.5">
            <p className="text-[9px] font-semibold text-primary uppercase tracking-wider mb-0.5">Platform</p>
            <p className="text-[10px] text-muted-foreground leading-relaxed">{reg.platformNote}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={regAssistHref}
              className="inline-flex items-center gap-1 text-[10px] text-primary hover:text-primary/80 transition-colors font-medium"
            >
              <Sparkles className="w-2.5 h-2.5" />
              Ask AI for full guidance
              <ExternalLink className="w-2.5 h-2.5" />
            </a>
            {reg.toolLink && (
              <a
                href={reg.toolLink.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[10px] text-teal-400 hover:text-teal-300 transition-colors font-medium border border-teal-400/25 bg-teal-400/8 hover:bg-teal-400/15 px-1.5 py-0.5 rounded"
              >
                <Calculator className="w-2.5 h-2.5" />
                {reg.toolLink.label}
                <ExternalLink className="w-2.5 h-2.5" />
              </a>
            )}
            {reg.blogLink && (
              <a
                href={reg.blogLink.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[10px] text-amber-400 hover:text-amber-300 transition-colors font-medium border border-amber-400/25 bg-amber-400/10 hover:bg-amber-400/20 px-1.5 py-0.5 rounded"
              >
                <FileText className="w-2.5 h-2.5" />
                {reg.blogLink.label}
                <ExternalLink className="w-2.5 h-2.5" />
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function RegContextPanel({ pageContext, title }: Props) {
  const [collapsed, setCollapsed] = useState(false);
  const regs = REG_CONTEXT_MAP[pageContext] ?? REG_CONTEXT_MAP.general;

  const covered = regs.filter(r => r.coverage === "covered").length;
  const partial  = regs.filter(r => r.coverage === "partial").length;
  const gap      = regs.filter(r => r.coverage === "gap").length;

  return (
    <div className="flex flex-col border border-border/40 rounded-xl bg-background/80 overflow-hidden">
      {/* Panel header */}
      <button
        onClick={() => setCollapsed(v => !v)}
        className="flex items-center gap-2 px-3 py-2.5 hover:bg-primary/5 transition-colors border-b border-border/30"
      >
        <div className="w-5 h-5 rounded-md bg-primary/15 border border-primary/30 flex items-center justify-center flex-shrink-0">
          <BookOpen className="w-3 h-3 text-primary" />
        </div>
        <div className="flex-1 text-left min-w-0">
          <p className="text-[11px] font-semibold text-foreground truncate">
            {title ?? "Regulatory Context"}
          </p>
          <p className="text-[9px] text-muted-foreground">
            {regs.length} regs · <span className="text-teal-400">{covered} covered</span>
            {partial > 0 && <span className="text-orange-400"> · {partial} partial</span>}
            {gap > 0 && <span className="text-red-400"> · {gap} gap</span>}
          </p>
        </div>
        {collapsed
          ? <ChevronRight className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
          : <ChevronDown className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />}
      </button>

      {/* Regulation list */}
      {!collapsed && (
        <div className="p-2 space-y-1.5 max-h-[520px] overflow-y-auto scrollbar-thin scrollbar-track-transparent scrollbar-thumb-border">
          {regs.map((reg, i) => (
            <RegRow key={i} reg={reg} />
          ))}

          {/* Footer link */}
          <a
            href="/reg-assist"
            className="flex items-center justify-center gap-1.5 w-full mt-1 py-1.5 rounded-lg border border-primary/20 bg-primary/5 hover:bg-primary/10 transition-colors text-[10px] text-primary font-medium"
          >
            <Sparkles className="w-2.5 h-2.5" />
            Ask the full Regulatory Intelligence
          </a>
        </div>
      )}
    </div>
  );
}
