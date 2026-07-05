import { Router, type IRouter } from "express";
import { resolveOpenAICompatEndpoint } from "../lib/localAiConfig.js";

/**
 * Ollama reachability pre-flight probe.
 *
 * The browser cannot call http://localhost:11434 directly (CORS + mixed
 * content in HTTPS contexts), so the frontend instead pings this endpoint
 * and lets the backend perform the connectivity check on the server side.
 *
 * Response shape:
 *   { isLocalMode: boolean; reachable: boolean }
 *
 * When `isLocalMode` is false the frontend should treat `reachable` as
 * irrelevant — no local model is in use, so Ollama is not required and
 * no banner should be shown.
 *
 * Deliberately exposes nothing beyond the boolean reachability — not the
 * base URL, API key, or model name. Short timeout (3 s) so a cold path
 * doesn't hold the browser's connection open.
 */
const router: IRouter = Router();

const PROBE_TIMEOUT_MS = 3_000;

router.get("/ollama-health", async (_req, res) => {
  const endpoint = resolveOpenAICompatEndpoint();

  if (!endpoint.isLocal) {
    res.json({ isLocalMode: false, reachable: true });
    return;
  }

  // Derive the Ollama root from the base URL (strip trailing /v1 or /v1/).
  // Ollama's root endpoint (GET /) returns "Ollama is running" with 200.
  const baseUrl = endpoint.baseUrl.replace(/\/v1\/?$/, "");
  const probeUrl = `${baseUrl}/`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
  try {
    const r = await fetch(probeUrl, { signal: controller.signal });
    // Require a genuine 2xx response — Ollama's root returns 200 "Ollama is
    // running". A 4xx from a different service occupying the port should not
    // count as "Ollama is ready".
    res.json({ isLocalMode: true, reachable: r.ok });
  } catch {
    res.json({ isLocalMode: true, reachable: false });
  } finally {
    clearTimeout(timer);
  }
});

export default router;
