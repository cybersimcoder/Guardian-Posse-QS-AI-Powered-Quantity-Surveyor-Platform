/**
 * SpiderClaw Context Window Meter — Invention #6
 * Returns known context window sizes for local models so the UI can render
 * a live token budget gauge without guessing.
 */
import { Router } from "express";
import { resolveOpenAICompatEndpoint } from "../lib/localAiConfig.js";

const router = Router();

const CONTEXT_WINDOWS: Record<string, number> = {
  "llama3.1":         131072,
  "llama3.1:8b":      131072,
  "llama3.1:70b":     131072,
  "llama3.2":         131072,
  "llama3.2:1b":      131072,
  "llama3.2:3b":      131072,
  "llama3":            8192,
  "llama3:8b":         8192,
  "mistral":          32768,
  "mistral:7b":       32768,
  "mistral-nemo":     131072,
  "phi3":             131072,
  "phi3:mini":        131072,
  "phi3:medium":      131072,
  "phi4":             131072,
  "phi4:14b":         131072,
  "gemma2":            8192,
  "gemma2:2b":         8192,
  "gemma2:9b":         8192,
  "gemma2:27b":        8192,
  "codellama":        16384,
  "codellama:7b":     16384,
  "qwen2.5":          131072,
  "qwen2.5:7b":       131072,
  "qwen2.5:14b":      131072,
  "deepseek-r1":      131072,
  "deepseek-r1:7b":   131072,
  "nomic-embed-text":  8192,
};

const DEFAULT_CONTEXT = 4096;

function lookupContextWindow(model: string): number {
  if (CONTEXT_WINDOWS[model]) return CONTEXT_WINDOWS[model];
  const base = model.split(":")[0];
  return CONTEXT_WINDOWS[base] ?? DEFAULT_CONTEXT;
}

// GET /api/spiderclaw/context-meter/info
router.get("/context-meter/info", async (_req, res) => {
  try {
    const ep = resolveOpenAICompatEndpoint({ forceLocal: true });
    const contextWindow = lookupContextWindow(ep.model);
    res.json({
      model: ep.model,
      contextWindow,
      isLocal: ep.isLocal,
      knownModels: CONTEXT_WINDOWS,
    });
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
  }
});

// GET /api/spiderclaw/context-meter/info/:model
router.get("/context-meter/info/:model", (req, res) => {
  const model = decodeURIComponent(req.params.model);
  res.json({ model, contextWindow: lookupContextWindow(model) });
});

export default router;
