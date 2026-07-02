import { useState, useEffect, useCallback } from "react";
import { useRoute } from "wouter";
import {
  Send, Bot, ShieldCheck, Zap, Image, X, CheckCircle2,
  AlertTriangle, Clock, ChevronDown, ChevronUp, Radiation,
  Eye, Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConsensusPanel } from "@/components/ConsensusPanel";

import { getApiBase, apiHeaders } from "@/lib/api";
import { useIsLocalAiMode } from "@/lib/aiConfig";
const API_BASE = getApiBase();

interface Photo {
  id: number;
  filename?: string;
  url?: string;
  thumbnailUrl?: string;
  storageUrl?: string;
  caption?: string;
  isPanorama?: boolean;
}

interface AskResult {
  question: string;
  intent: {
    target_item: string;
    category: string;
    location?: string;
    summary: string;
  };
  answer: {
    value: number;
    unit: string;
    text: string;
    confidence: number;
    agreement_level: string;
    sovereign_144: string;
    photo_count: number;
    flags: string[];
    per_photo: Array<{
      photo_url: string;
      value: number;
      unit: string;
      confidence: number;
      agreement: string;
      mean: number;
      median: number;
      std_dev: number;
      flags: string[];
      agents: Array<{
        name: string;
        model: string;
        value: number;
        confidence: number;
        reasoning: string;
        flags: string[];
      }>;
    }>;
  };
  processing_time_ms: number;
}

const AGENT_LABELS = ["SecuritySentinel (Grok)", "AiOracle (GPT-4o)", "DataWizard (Gemini)", "ComplianceChief (Claude)"];

const AGENT_ANALYZING = [
  "Scanning for chain-of-custody markers…",
  "Identifying and counting target items…",
  "Running statistical inference…",
  "Validating MARSSIM conformance…",
];

export default function AskQuestion() {
  const [, params] = useRoute("/projects/:id/ask");
  const projectId = params?.id ? parseInt(params.id) : null;

  const [query, setQuery] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [result, setResult] = useState<AskResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);

  const [photos, setPhotos] = useState<Photo[]>([]);
  const [selectedPhotos, setSelectedPhotos] = useState<Photo[]>([]);
  const [showPhotoPicker, setShowPhotoPicker] = useState(false);
  const [isPanorama, setIsPanorama] = useState(false);

  const [suggestedQuestions, setSuggestedQuestions] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(true);

  const isLocalAiMode = useIsLocalAiMode(`${API_BASE}/api`);

  // Load project photos
  useEffect(() => {
    if (!projectId) return;
    fetch(`${API_BASE}/api/projects/${projectId}/photos`, { headers: apiHeaders() })
      .then(r => r.json())
      .then((data: any) => {
        const list: Photo[] = Array.isArray(data) ? data : (data.photos ?? []);
        setPhotos(list);
      })
      .catch(() => {});
  }, [projectId]);

  // Load suggested questions
  useEffect(() => {
    fetch(`${API_BASE}/api/qs/suggested-questions`, { headers: apiHeaders() })
      .then(r => r.json())
      .then((data: any) => setSuggestedQuestions(data.questions ?? []))
      .catch(() => {});
  }, []);

  // Elapsed timer during analysis
  useEffect(() => {
    if (!isAnalyzing) { setElapsedSec(0); return; }
    const id = setInterval(() => setElapsedSec(s => s + 1), 1000);
    return () => clearInterval(id);
  }, [isAnalyzing]);

  const togglePhoto = (photo: Photo) => {
    setSelectedPhotos(prev =>
      prev.some(p => p.id === photo.id)
        ? prev.filter(p => p.id !== photo.id)
        : [...prev, photo],
    );
  };

  const handleAsk = useCallback(async () => {
    if (!query.trim()) return;
    setIsAnalyzing(true);
    setResult(null);
    setError(null);

    try {
      const photoUrl = selectedPhotos[0]?.storageUrl ?? selectedPhotos[0]?.url ?? null;
      const photoUrls = selectedPhotos.map(p => p.storageUrl ?? p.url ?? "").filter(Boolean);

      const body: Record<string, unknown> = {
        question: query.trim(),
        project_id: projectId,
        is_panorama: isPanorama || selectedPhotos.some(p => p.isPanorama),
      };
      if (photoUrls.length > 1) body.photo_urls = photoUrls;
      else if (photoUrl) body.photo_url = photoUrl;

      const res = await fetch(`${API_BASE}/api/qs/ask`, {
        method: "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? `Server error ${res.status}`);
      }

      const data = await res.json() as AskResult;
      setResult(data);
    } catch (err: any) {
      setError(err.message ?? "Vision analysis failed — please try again.");
    } finally {
      setIsAnalyzing(false);
    }
  }, [query, selectedPhotos, projectId, isPanorama]);

  // Map API response to ConsensusPanel shape
  const buildConsensusPanelProps = (r: AskResult) => {
    const firstPhoto = r.answer.per_photo?.[0];
    const agents = (firstPhoto?.agents ?? []).map(a => ({
      agentName:  a.name,
      model:      a.model,
      value:      a.value === -1 ? 0 : a.value,
      confidence: Math.round((a.value === -1 ? 0 : a.confidence) * 100),
      reasoning:  a.value === -1 ? "Agent offline — excluded from consensus." : (a.reasoning ?? ""),
      flags:      a.flags ?? [],
    }));
    const stats = {
      agreementLevel: (firstPhoto?.agreement ?? r.answer.agreement_level) as any,
      stdDev:         firstPhoto?.std_dev ?? 0,
      mean:           firstPhoto?.mean ?? r.answer.value,
      median:         firstPhoto?.median ?? r.answer.value,
    };
    return { agents, stats, sovereignHash: r.answer.sovereign_144 };
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-500 max-w-5xl mx-auto pb-16">

      {/* Header */}
      <div className="text-center space-y-4 mb-8 mt-8">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary to-cyan-500 flex items-center justify-center mx-auto shadow-lg shadow-primary/20">
          <Bot className="w-8 h-8 text-background" />
        </div>
        <div>
          <h1 className="text-4xl font-display font-bold text-foreground">Agent Focus Group</h1>
          <p className="text-xs font-mono text-primary uppercase tracking-widest mt-2 flex items-center justify-center gap-2">
            <Image className="w-3.5 h-3.5" /> Photo Vision Analysis · 4-Agent Consensus
          </p>
        </div>
        <p className="text-muted-foreground max-w-2xl mx-auto text-base">
          Upload site photos, then ask a question in plain English. Four independent vision AI models analyse your images and return a mathematically verified consensus answer.
        </p>
      </div>

      {/* Workflow steps */}
      <div className="max-w-3xl mx-auto grid grid-cols-3 gap-3 mb-2">
        {[
          { step: "1", icon: <Image className="w-4 h-4" />, label: "Select Photos", desc: "Choose site images to analyse" },
          { step: "2", icon: <Bot className="w-4 h-4" />,   label: "Ask a Question", desc: "Plain English — counts, compliance, items" },
          { step: "3", icon: <Sparkles className="w-4 h-4" />, label: "Get Consensus", desc: "4 AI models · verified result" },
        ].map(({ step, icon, label, desc }) => (
          <div key={step} className="bg-card border border-border rounded-xl p-3 text-center space-y-1">
            <div className="w-7 h-7 rounded-full bg-primary/10 text-primary flex items-center justify-center mx-auto text-xs font-mono font-bold">{step}</div>
            <div className="flex items-center justify-center gap-1.5 text-foreground font-semibold text-sm">{icon}{label}</div>
            <p className="text-[10px] text-muted-foreground">{desc}</p>
          </div>
        ))}
      </div>

      {/* Photo selection */}
      <div className="max-w-3xl mx-auto space-y-3">
        <div className={`rounded-xl border-2 p-4 transition-all ${selectedPhotos.length > 0 ? "border-primary/40 bg-primary/5" : "border-dashed border-border bg-card"}`}>
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-foreground flex items-center gap-2">
              <Image className="w-4 h-4 text-primary" />
              {selectedPhotos.length > 0
                ? <><span className="text-primary">{selectedPhotos.length} photo{selectedPhotos.length !== 1 ? "s" : ""} selected</span><span className="text-muted-foreground font-normal text-xs ml-1">— ready for vision analysis</span></>
                : <span>Step 1 — Select site photos <span className="text-secondary font-bold">(required for vision analysis)</span></span>
              }
            </p>
            <div className="flex items-center gap-3">
              {selectedPhotos.length > 0 && (
                <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
                  <input type="checkbox" className="w-3 h-3 accent-primary" checked={isPanorama} onChange={e => setIsPanorama(e.target.checked)} />
                  <Radiation className="w-3 h-3" /> Panoramic mode
                </label>
              )}
              <button
                onClick={() => setShowPhotoPicker(v => !v)}
                className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
              >
                {showPhotoPicker ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                {showPhotoPicker ? "Hide photos" : photos.length > 0 ? `Browse ${photos.length} project photos` : "No photos uploaded yet"}
              </button>
            </div>
          </div>
        </div>

        {/* Selected photo thumbnails */}
        {selectedPhotos.length > 0 && (
          <div className="flex gap-2 flex-wrap">
            {selectedPhotos.map(p => (
              <div key={p.id} className="relative group">
                <div className="w-16 h-16 rounded-lg overflow-hidden border-2 border-primary bg-card">
                  {(p.thumbnailUrl ?? p.url ?? p.storageUrl) ? (
                    <img src={p.thumbnailUrl ?? p.url ?? p.storageUrl} alt={p.filename ?? "photo"} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center"><Image className="w-5 h-5 text-muted-foreground" /></div>
                  )}
                </div>
                <button
                  onClick={() => togglePhoto(p)}
                  className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-destructive text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Photo picker grid */}
        {showPhotoPicker && photos.length > 0 && (
          <div className="bg-card border border-border rounded-xl p-4">
            <p className="text-xs text-muted-foreground mb-3">Click to select/deselect photos for analysis. Multi-photo counts are aggregated.</p>
            <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 max-h-48 overflow-y-auto">
              {photos.map(p => {
                const selected = selectedPhotos.some(s => s.id === p.id);
                const thumb = p.thumbnailUrl ?? p.url ?? p.storageUrl;
                return (
                  <button
                    key={p.id}
                    onClick={() => togglePhoto(p)}
                    className={`relative aspect-square rounded-lg overflow-hidden border-2 transition-all ${selected ? "border-primary" : "border-transparent hover:border-border"}`}
                  >
                    {thumb ? (
                      <img src={thumb} alt={p.filename ?? "photo"} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full bg-muted flex items-center justify-center"><Image className="w-4 h-4 text-muted-foreground" /></div>
                    )}
                    {selected && (
                      <div className="absolute inset-0 bg-primary/20 flex items-center justify-center">
                        <CheckCircle2 className="w-5 h-5 text-primary" />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {showPhotoPicker && photos.length === 0 && (
          <div className="bg-card border border-border rounded-xl p-6 text-center">
            <Eye className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
            <p className="text-sm text-muted-foreground">No photos uploaded to this project yet.</p>
            <p className="text-xs text-muted-foreground mt-1">Go to Photos to upload site photographs first.</p>
          </div>
        )}
      </div>

      {/* Question input */}
      <div className="relative max-w-3xl mx-auto">
        <div className="absolute -inset-1 bg-gradient-to-r from-primary via-cyan-500 to-secondary rounded-2xl blur opacity-20" />
        <div className="relative bg-card rounded-xl border border-border p-2 flex items-center shadow-2xl gap-2">
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={e => e.key === "Enter" && !isAnalyzing && handleAsk()}
            placeholder="e.g. How many radiation warning signs are missing in this corridor?"
            className="flex-1 bg-transparent text-base h-14 px-3 focus:outline-none placeholder:text-muted-foreground/50 text-foreground"
          />
          <Button
            onClick={handleAsk}
            disabled={isAnalyzing || !query.trim()}
            className="h-12 px-8 bg-primary hover:bg-primary/90 text-primary-foreground font-bold rounded-lg shrink-0"
          >
            {isAnalyzing ? "ANALYZING…" : "ASK AGENTS"}
            {!isAnalyzing && <Send className="w-4 h-4 ml-2" />}
          </Button>
        </div>
      </div>

      {/* Badges */}
      <div className="flex justify-center gap-3 text-sm text-muted-foreground flex-wrap">
        <span className="flex items-center gap-1.5"><ShieldCheck className="w-4 h-4 text-cyan-500" /> Sovereign 144 Verified</span>
        <span>•</span>
        <span className="flex items-center gap-1.5"><Zap className="w-4 h-4 text-secondary" /> 4 Real AI Models</span>
        {selectedPhotos.length === 0 && (
          <>
            <span>•</span>
            <span className="flex items-center gap-1.5 text-secondary"><AlertTriangle className="w-3.5 h-3.5" /> Select photos for vision analysis</span>
          </>
        )}
      </div>

      {/* Suggested questions */}
      {!result && !isAnalyzing && suggestedQuestions.length > 0 && (
        <div className="max-w-3xl mx-auto space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider flex items-center gap-2">
              <Sparkles className="w-3.5 h-3.5" /> Suggested questions
            </p>
            <button onClick={() => setShowSuggestions(v => !v)} className="text-xs text-muted-foreground hover:text-foreground transition-colors">
              {showSuggestions ? "Hide" : "Show"}
            </button>
          </div>
          {showSuggestions && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {suggestedQuestions.slice(0, 8).map(q => (
                <button
                  key={q}
                  onClick={() => { setQuery(q); setShowSuggestions(false); }}
                  className="text-left text-xs px-3 py-2.5 rounded-lg bg-card border border-border hover:border-primary/40 hover:text-foreground text-muted-foreground transition-all leading-relaxed"
                >
                  {q}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Analyzing state */}
      {isAnalyzing && (
        <div className="mt-8 space-y-6 max-w-3xl mx-auto">
          <div className="text-center space-y-1">
            <p className="text-primary font-mono text-sm tracking-widest animate-pulse">RUNNING 4-AGENT CONSENSUS…</p>
            <p className="text-xs text-muted-foreground flex items-center justify-center gap-1.5">
              <Clock className="w-3 h-3" />
              {isLocalAiMode
                ? `${elapsedSec}s — running on a local AI model, this can take up to 2 minutes`
                : `${elapsedSec}s — vision analysis typically takes 15–40 seconds`}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-4">
            {AGENT_LABELS.map((agent, i) => (
              <div key={agent} className="bg-card border border-border rounded-xl p-4 flex items-start gap-3">
                <div className="w-6 h-6 rounded-full border-2 border-primary border-t-transparent animate-spin shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-foreground truncate">{agent}</p>
                  <p className="text-[10px] text-muted-foreground mt-0.5 leading-relaxed">{AGENT_ANALYZING[i]}</p>
                  <div className="h-1 bg-muted rounded-full mt-2 w-full overflow-hidden">
                    <div
                      className="h-full bg-primary rounded-full animate-[progress_2.5s_ease-in-out_infinite]"
                      style={{ animationDelay: `${i * 0.3}s` }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Error state */}
      {error && !isAnalyzing && (
        <div className="max-w-3xl mx-auto bg-destructive/10 border border-destructive/30 rounded-xl p-5 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-destructive shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-bold text-destructive">Vision analysis failed</p>
            <p className="text-xs text-muted-foreground mt-1">{error}</p>
          </div>
        </div>
      )}

      {/* Results */}
      {result?.answer && !isAnalyzing && (
        <div className="mt-8 space-y-6 animate-in slide-in-from-bottom-8 duration-700">
          {/* Answer summary */}
          <div className="bg-card border border-primary/20 rounded-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div>
                <p className="text-xs font-mono text-primary uppercase tracking-wider mb-1">Consensus Answer</p>
                <p className="text-3xl font-display font-bold text-foreground">
                  {result.answer.value} <span className="text-xl text-muted-foreground font-normal">{result.answer.unit}</span>
                </p>
                <p className="text-sm text-muted-foreground mt-2 max-w-lg leading-relaxed">{result.answer.text}</p>
              </div>
              <div className="text-right shrink-0 space-y-1.5">
                <div className="flex items-center gap-2 justify-end">
                  <span className="text-xs text-muted-foreground">Confidence</span>
                  <span className="text-sm font-bold font-mono text-primary">{Math.round(result.answer.confidence * 100)}%</span>
                </div>
                <div className="flex items-center gap-2 justify-end">
                  <span className="text-xs text-muted-foreground">Agreement</span>
                  <span className={`text-xs font-bold font-mono px-2 py-0.5 rounded-full ${
                    result.answer.agreement_level === "UNANIMOUS" ? "bg-primary/10 text-primary"
                    : result.answer.agreement_level === "STRONG" ? "bg-green-500/10 text-green-400"
                    : result.answer.agreement_level === "MODERATE" ? "bg-secondary/10 text-secondary"
                    : "bg-destructive/10 text-destructive"
                  }`}>{result.answer.agreement_level}</span>
                </div>
                <div className="text-[10px] text-muted-foreground font-mono">
                  {Math.round(result.processing_time_ms / 100) / 10}s · {result.answer.photo_count} photo{result.answer.photo_count !== 1 ? "s" : ""}
                </div>
              </div>
            </div>

            {result.answer.flags.length > 0 && (
              <div className="border-t border-border/50 pt-3 flex flex-wrap gap-2">
                {result.answer.flags.map(f => (
                  <span key={f} className="text-[10px] px-2 py-1 rounded-full bg-secondary/10 border border-secondary/20 text-secondary flex items-center gap-1">
                    <AlertTriangle className="w-2.5 h-2.5" />{f}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Intent breakdown */}
          <div className="bg-card border border-border rounded-xl p-4 flex flex-wrap gap-4 text-xs font-mono">
            <div><span className="text-muted-foreground">Target item: </span><span className="text-foreground font-bold">{result.intent.target_item}</span></div>
            <div><span className="text-muted-foreground">Category: </span><span className="text-primary font-bold uppercase">{result.intent.category}</span></div>
            {result.intent.location && <div><span className="text-muted-foreground">Location: </span><span className="text-foreground">{result.intent.location}</span></div>}
          </div>

          {/* Agent consensus panel */}
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold font-display text-foreground">Agent Breakdown</h2>
              <div className="px-3 py-1 bg-background rounded border border-border text-[10px] font-mono text-muted-foreground">
                {Math.round(result.processing_time_ms / 100) / 10}s total
              </div>
            </div>
            <ConsensusPanel {...buildConsensusPanelProps(result)} />
          </div>
        </div>
      )}

      {/* No-photo intent-only response */}
      {result && !result.answer && !isAnalyzing && (
        <div className="max-w-3xl mx-auto bg-card border border-border rounded-xl p-6 space-y-3">
          <div className="flex items-start gap-3">
            <Bot className="w-5 h-5 text-primary shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-foreground">Question parsed — add a photo to run vision analysis</p>
              <p className="text-xs text-muted-foreground mt-1">
                Target item: <span className="text-foreground font-mono">{result.intent.target_item}</span> ·
                Category: <span className="text-primary font-mono uppercase">{result.intent.category}</span>
              </p>
              <p className="text-xs text-muted-foreground mt-2">Select one or more photos above and ask again to run the 4-agent consensus.</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
