import { useRef, useState } from "react";
import { Download, BarChart2, Copy, Check, Star } from "lucide-react";
import { toPng } from "html-to-image";
import { DownloadGate } from "@/components/DownloadGate";

interface ChartExportPanelProps {
  title: string;
  subtitle?: string;
  filename?: string;
  structuredOutput: object;
  children: React.ReactNode;
}

export default function ChartExportPanel({
  title,
  subtitle,
  filename = "chart-output",
  structuredOutput,
  children,
}: ChartExportPanelProps) {
  const chartRef = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);

  const exportPng = async () => {
    if (!chartRef.current) return;
    try {
      const dataUrl = await toPng(chartRef.current, {
        cacheBust: true,
        backgroundColor: "#0f1117",
        pixelRatio: 2,
      });
      const link = document.createElement("a");
      link.download = `${filename}.png`;
      link.href = dataUrl;
      link.click();
    } catch (err) {
      console.error("Chart export failed:", err);
    }
  };

  const copyJson = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(structuredOutput, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch { /* non-fatal */ }
  };

  return (
    <div className="bg-card border border-orange-500/20 rounded-xl overflow-hidden">
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-orange-500/15 bg-orange-500/5 flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-orange-500/15 border border-orange-500/25 flex items-center justify-center shrink-0">
            <BarChart2 className="w-4 h-4 text-orange-400" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold text-sm text-foreground">{title}</span>
              <span className="text-[13px] font-mono font-bold uppercase tracking-widest text-orange-400 bg-orange-500/10 border border-orange-500/25 rounded px-1.5 py-0.5 flex items-center gap-1">
                <Star className="w-2.5 h-2.5" /> Premium Visual
              </span>
            </div>
            {subtitle && <p className="text-[13px] text-muted-foreground mt-0.5">{subtitle}</p>}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={copyJson}
            className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-orange-300 border border-border hover:border-orange-500/40 rounded-lg px-3 py-1.5 transition-colors"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-green-400" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? "Copied!" : "Copy JSON"}
          </button>
          <DownloadGate
            onProceed={exportPng}
            label="Download Chart PNG"
            className="flex items-center gap-1.5 text-xs bg-orange-500 hover:bg-orange-400 text-black font-bold rounded-lg px-3 py-1.5 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download PNG
          </DownloadGate>
        </div>
      </div>

      <div ref={chartRef} className="p-4 bg-[#0f1117]">
        {children}
      </div>

      <div className="px-5 py-2.5 border-t border-border/40 bg-muted/5">
        <p className="text-[13px] text-muted-foreground">
          <strong className="text-orange-400/80">Report-ready:</strong> Click{" "}
          <strong className="text-foreground">Copy JSON</strong> to paste structured chart data into AI prompts or
          engineering reports. PNG download requires a subscription — all data remains yours.
        </p>
      </div>
    </div>
  );
}
