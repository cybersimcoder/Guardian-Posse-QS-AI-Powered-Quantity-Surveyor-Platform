import { Router, type IRouter } from "express";
import { resolveOpenAICompatEndpoint } from "../lib/localAiConfig.js";

/**
 * Public, non-secret AI-mode indicator.
 *
 * Frontends need to know ahead of a draft request whether the backend is
 * currently pointed at a local model (Ollama / LM Studio / mlx_lm.server —
 * see `localAiConfig.ts`) so a loading state can set the "this may take up
 * to 2 minutes" expectation immediately, rather than only after the request
 * has already been running a while.
 *
 * Deliberately exposes ONLY the boolean — never the resolved base URL, key,
 * or model name, none of which are needed by the UI and all of which would
 * otherwise leak internal network/config details to any anonymous caller.
 */
const router: IRouter = Router();

router.get("/ai-config", (_req, res) => {
  const { isLocal } = resolveOpenAICompatEndpoint();
  res.json({ isLocal });
});

export default router;
