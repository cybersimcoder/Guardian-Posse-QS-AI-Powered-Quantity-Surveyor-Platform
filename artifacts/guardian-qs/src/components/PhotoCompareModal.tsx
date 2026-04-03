import { useState, useRef, useCallback } from "react";
import {
  X, Sparkles, CheckCircle2, AlertTriangle, Zap, Eye, Database, Shield,
  TrendingUp, ArrowLeftRight, GitCompare, MapPin, Clock, BarChart3
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";
const API_BASE = BASE_URL.replace("/guardian-qs", "/api-server");

// ── Types ─────────────────────────────────────────────────────────────────────
export interface ComparePhoto {
  id: number;
  url: string;
  building?: string;
  wing?: string;
  status?: string;
  captureDate?: string;
  isPanorama?: boolean;
  originalFilename?: string;
}

const AGENT_COLORS: Record<string, string> = {
  blue: "text-blue-400 bg-blue-500/10 border-blue-500/30",
  teal: "text-teal-400 bg-teal-500/10 border-teal-500/30",
  violet: "text-violet-400 bg-violet-500/10 border-violet-500/30",
  orange: "text-orange-400 bg-orange-500/10 border-orange-500/30",
};

const AGENT_ICONS: Record<string, React.ReactNode> = {
  AiOracle: <Eye className="w-3.5 h-3.5" />,
  DataWizard: <Database className="w-3.5 h-3.5" />,
  ComplianceChief: <Shield className="w-3.5 h-3.5" />,
  SecuritySentinel: <TrendingUp className="w-3.5 h-3.5" />,
};

const SENTIMENT_STYLE: Record<string, string> = {
  positive: "text-primary bg-primary/10 border-primary/20",
  warning: "text-orange-400 bg-orange-500/10 border-orange-500/20",
  neutral: "text-muted-foreground bg-muted/20 border-border",
};

// ── Drag slider component ─────────────────────────────────────────────────────
function CompareSlider({ photoA, photoB }: { photoA: ComparePhoto; photoB: ComparePhoto }) {
  const [sliderPct, setSliderPct] = useState(50);
  const [dragging, setDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const updateSlider = useCallback((clientX: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const pct = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    setSliderPct(pct);
  }, []);

  const onMouseMove = useCallback((e: React.MouseEvent) => {
    if (!dragging) return;
    updateSlider(e.clientX);
  }, [dragging, updateSlider]);

  const onTouchMove = useCallback((e: React.TouchEvent) => {
    updateSlider(e.touches[0].clientX);
  }, [updateSlider]);

  return (
    <div
      ref={containerRef}
      className="relative w-full aspect-video rounded-xl overflow-hidden cursor-col-resize select-none bg-black"
      onMouseMove={onMouseMove}
      onMouseUp={() => setDragging(false)}
      onMouseLeave={() => setDragging(false)}
      onTouchMove={onTouchMove}
      onTouchEnd={() => setDragging(false)}
    >
      {/* Photo B (right / "after") — full width base */}
      <img
        src={photoB.url}
        alt="Photo B"
        className="absolute inset-0 w-full h-full object-cover pointer-events-none"
        draggable={false}
      />

      {/* Photo A (left / "before") — clipped */}
      <div
        className="absolute inset-0 overflow-hidden pointer-events-none"
        style={{ width: `${sliderPct}%` }}
      >
        <img
          src={photoA.url}
          alt="Photo A"
          className="absolute inset-0 w-full h-full object-cover"
          style={{ width: `${10000 / sliderPct}%`, maxWidth: "none" }}
          draggable={false}
        />
      </div>

      {/* Labels */}
      <div className="absolute top-3 left-3 pointer-events-none">
        <div className="bg-black/70 backdrop-blur text-white text-[10px] font-mono px-2 py-1 rounded-md border border-white/20">
          PHOTO A {photoA.building ? `· ${photoA.building}` : ""}
        </div>
      </div>
      <div className="absolute top-3 right-3 pointer-events-none">
        <div className="bg-black/70 backdrop-blur text-white text-[10px] font-mono px-2 py-1 rounded-md border border-white/20">
          PHOTO B {photoB.building ? `· ${photoB.building}` : ""}
        </div>
      </div>

      {/* Divider line */}
      <div
        className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_8px_rgba(255,255,255,0.8)] pointer-events-none"
        style={{ left: `${sliderPct}%` }}
      />

      {/* Drag handle */}
      <div
        className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 z-10 w-10 h-10 rounded-full bg-white shadow-lg flex items-center justify-center cursor-col-resize"
        style={{ left: `${sliderPct}%` }}
        onMouseDown={e => { e.preventDefault(); setDragging(true); }}
        onTouchStart={() => setDragging(true)}
      >
        <ArrowLeftRight className="w-5 h-5 text-[#0a0f1c]" />
      </div>

      {/* Percent indicator */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 bg-black/60 backdrop-blur text-[10px] font-mono text-white px-2 py-0.5 rounded-full pointer-events-none">
        {Math.round(sliderPct)}% · {Math.round(100 - sliderPct)}%
      </div>
    </div>
  );
}

// ── Main modal ────────────────────────────────────────────────────────────────
interface PhotoCompareModalProps {
  open: boolean;
  onClose: () => void;
  photoA: ComparePhoto;
  photoB: ComparePhoto;
}

export function PhotoCompareModal({ open, onClose, photoA, photoB }: PhotoCompareModalProps) {
  const [analysing, setAnalysing] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const runAnalysis = async () => {
    setAnalysing(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/photos/compare`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ photoA, photoB }),
      });
      if (!res.ok) throw new Error();
      setResult(await res.json());
    } catch {
      setError("Analysis failed — please try again.");
    } finally {
      setAnalysing(false);
    }
  };

  const handleClose = () => {
    setResult(null);
    setError(null);
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={v => !v && handleClose()}>
      <DialogContent className="max-w-4xl bg-[#0a0f1c] border border-border text-foreground p-0 overflow-hidden">

        {/* Header */}
        <div className="relative bg-gradient-to-r from-[#0d1424] to-[#0a1220] border-b border-border px-6 pt-5 pb-4">
          <div className="absolute inset-0 bg-gradient-to-r from-primary/5 via-transparent to-cyan-500/5" />
          <div className="relative flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary to-cyan-500 flex items-center justify-center shadow-lg shadow-primary/20">
                <GitCompare className="w-5 h-5 text-background" />
              </div>
              <div>
                <p className="text-base font-display font-bold text-foreground tracking-wide">Photo Comparison</p>
                <p className="text-[10px] font-mono text-muted-foreground">4-Agent Visual Intelligence · Sovereign 144</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Badge variant="outline" className="text-[10px] font-mono border-primary/30 text-primary">AI-Assisted</Badge>
              <button onClick={handleClose} className="text-muted-foreground hover:text-foreground transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>

        <ScrollArea className="max-h-[85vh]">
          <div className="p-6 space-y-5">

            {/* Photo metadata strip */}
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: "PHOTO A", photo: photoA, accent: "border-primary/30 bg-primary/5" },
                { label: "PHOTO B", photo: photoB, accent: "border-cyan-500/30 bg-cyan-500/5" },
              ].map(({ label, photo, accent }) => (
                <div key={label} className={`rounded-xl border p-3 ${accent}`}>
                  <p className="text-[9px] font-mono text-muted-foreground uppercase tracking-wider mb-1">{label}</p>
                  <div className="flex items-center gap-2 flex-wrap">
                    {photo.building && (
                      <span className="flex items-center gap-1 text-[10px] text-foreground">
                        <MapPin className="w-3 h-3 text-primary" /> {photo.building}{photo.wing ? ` / ${photo.wing}` : ""}
                      </span>
                    )}
                    {photo.captureDate && (
                      <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
                        <Clock className="w-3 h-3" /> {photo.captureDate}
                      </span>
                    )}
                    <Badge className={`text-[9px] ${photo.status === "analyzed" ? "bg-primary/10 text-primary border-primary/20" : "bg-muted/20 text-muted-foreground border-border"}`}>
                      {photo.status === "analyzed" ? "✓ Analyzed" : "Pending"}
                    </Badge>
                    {photo.isPanorama && <Badge className="text-[9px] bg-purple-500/10 text-purple-400 border-purple-500/20">360°</Badge>}
                  </div>
                </div>
              ))}
            </div>

            {/* Comparison slider */}
            <CompareSlider photoA={photoA} photoB={photoB} />
            <p className="text-center text-[10px] text-muted-foreground">Drag the handle to compare Photo A (left) and Photo B (right)</p>

            {/* Run analysis */}
            {!result && (
              <div className="flex flex-col items-center gap-3 py-2">
                {error && (
                  <div className="flex items-center gap-2 p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs w-full">
                    <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
                  </div>
                )}
                <Button
                  onClick={runAnalysis}
                  disabled={analysing}
                  className="bg-primary text-primary-foreground font-bold px-8 shadow-lg shadow-primary/20"
                >
                  {analysing ? (
                    <div className="flex items-center gap-2">
                      <div className="w-4 h-4 border-2 border-primary-foreground border-t-transparent rounded-full animate-spin" />
                      <span>Agents Analysing…</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4" />
                      <span>Run Intelligence Analysis</span>
                    </div>
                  )}
                </Button>
                {analysing && (
                  <div className="flex items-center gap-4">
                    {["SecuritySentinel", "AiOracle", "DataWizard", "ComplianceChief"].map((name, i) => (
                      <span key={name} className={`text-[10px] font-mono animate-pulse ${
                        i === 0 ? "text-orange-400" : i === 1 ? "text-blue-400" : i === 2 ? "text-teal-400" : "text-violet-400"
                      }`}>{name}</span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Results */}
            {result && (
              <div className="space-y-5">

                {/* Consensus header */}
                <div className="bg-card border border-border rounded-xl p-4">
                  <div className="flex items-start justify-between gap-4 mb-3">
                    <div>
                      <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-1">Location</p>
                      <p className="text-sm font-bold text-foreground">{result.locationLabel}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {result.daysDiff} day interval · {result.sameLocation ? "Same location pair" : "Cross-location comparison"}
                      </p>
                    </div>
                    <div className="text-right space-y-1">
                      <Badge className={`text-xs border ${result.consensus.agreementLevel === "UNANIMOUS" ? "bg-primary/10 text-primary border-primary/20" : "bg-yellow-500/10 text-yellow-400 border-yellow-500/20"}`}>
                        {result.consensus.agreementLevel}
                      </Badge>
                      <p className="text-2xl font-mono font-bold text-primary">{result.consensus.meanConfidence}%</p>
                      <p className="text-[9px] font-mono text-muted-foreground">Mean Confidence</p>
                    </div>
                  </div>

                  {/* Sovereign hash */}
                  <div className="p-2.5 rounded-lg bg-background/50 border border-primary/10">
                    <p className="text-[9px] font-mono text-muted-foreground uppercase tracking-wider">Sovereign 144 Comparison Hash</p>
                    <p className="text-xs font-mono text-primary mt-0.5 break-all">{result.consensus.sovereign144Hash}</p>
                  </div>
                </div>

                {/* Change summary cards */}
                <div className="grid grid-cols-3 gap-3">
                  <div className="bg-card border border-border rounded-xl p-4 text-center">
                    <p className="text-2xl font-mono font-bold text-primary">+{result.progressEstimate}%</p>
                    <p className="text-[10px] text-muted-foreground mt-1">Progress Delta</p>
                  </div>
                  <div className="bg-card border border-border rounded-xl p-4 text-center">
                    <p className="text-2xl font-mono font-bold text-cyan-400">~{result.newItems}</p>
                    <p className="text-[10px] text-muted-foreground mt-1">New Elements</p>
                  </div>
                  <div className={`bg-card border rounded-xl p-4 text-center ${result.flagged > 0 ? "border-orange-500/30" : "border-border"}`}>
                    <p className={`text-2xl font-mono font-bold ${result.flagged > 0 ? "text-orange-400" : "text-primary"}`}>{result.flagged}</p>
                    <p className="text-[10px] text-muted-foreground mt-1">{result.flagged > 0 ? "Flagged Items" : "No Flags"}</p>
                  </div>
                </div>

                {/* Change categories */}
                <div className="bg-card border border-border rounded-xl p-4">
                  <div className="flex items-center gap-2 mb-3">
                    <BarChart3 className="w-4 h-4 text-primary" />
                    <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Change Categories</p>
                  </div>
                  <div className="space-y-2">
                    {(result.changeCategories ?? []).map((cat: any) => (
                      <div key={cat.category} className="flex items-center justify-between">
                        <span className="text-xs text-foreground">{cat.category}</span>
                        <Badge className={`text-[9px] border ${SENTIMENT_STYLE[cat.sentiment] ?? SENTIMENT_STYLE.neutral}`}>
                          {cat.delta}
                        </Badge>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 4-Agent findings */}
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <Zap className="w-4 h-4 text-primary" />
                    <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider">4-Agent Intelligence Findings</p>
                  </div>
                  <div className="space-y-3">
                    {(result.agents ?? []).map((agent: any) => (
                      <div key={agent.agentName} className={`rounded-xl border p-3.5 ${AGENT_COLORS[agent.color] ?? "bg-card border-border"}`}>
                        <div className="flex items-center justify-between mb-2.5">
                          <div className="flex items-center gap-2">
                            {AGENT_ICONS[agent.agentName]}
                            <span className="text-xs font-bold">{agent.agentName}</span>
                            <span className="text-[10px] opacity-60 font-mono">{agent.model}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] opacity-60">{agent.role}</span>
                            <Badge className="text-[9px] border bg-background/20 border-current">{agent.confidence}%</Badge>
                          </div>
                        </div>
                        <div className="space-y-1.5">
                          {(agent.findings ?? []).map((finding: string, i: number) => (
                            <p key={i} className="text-[10px] leading-relaxed opacity-85">{finding}</p>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Re-run */}
                <div className="flex justify-end gap-3 pt-1">
                  <Button
                    variant="outline"
                    onClick={runAnalysis}
                    disabled={analysing}
                    className="text-foreground border-border"
                  >
                    <Sparkles className="w-4 h-4 mr-2" /> Re-run Analysis
                  </Button>
                  <Button onClick={handleClose} className="bg-primary text-primary-foreground">
                    <CheckCircle2 className="w-4 h-4 mr-2" /> Done
                  </Button>
                </div>
              </div>
            )}
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
