/**
 * Verification Enclave — HTTP surface.
 *
 * Mounts ONLY the offline-safe verification routers. The routers that exist
 * solely to reach external services (LLM, ATS/data lookups, web search, Clerk
 * JWKS, Stripe, Gmail, Twilio/ElevenLabs) are intentionally NOT mounted, so the
 * enclave's attack and egress surface is the boundary we accredit — not the
 * whole product.
 *
 *   • healthRouter   — liveness (/healthz)
 *   • verigateRouter — edge receipt ingest + deferred deep-check + ledger reads
 *   • auditRouter    — keyed-integrity audit log (AU evidence)
 *
 * NOTE: verigateRouter still imports the Guardian Posse relay, which has an
 * outbound code path. That path is NOT relied on here — in offline mode the
 * egress guard denies + records any relay attempt, so it is neutralized at
 * runtime rather than removed from the bundle.
 *
 * auditMiddleware runs first so every enclave request is captured in the audit
 * ledger (AU.L2-3.3.1).
 */
import { Router, type IRouter } from "express";
import { auditMiddleware } from "../middleware/security.js";
import healthRouter from "../routes/health.js";
import verigateRouter from "../routes/verigate.js";
import auditRouter from "../routes/audit.js";
import cuiExchangeRouter from "../routes/cui-exchange.js";

export function buildEnclaveRouter(): IRouter {
  const r: IRouter = Router();
  r.use(auditMiddleware);
  r.use(healthRouter);
  r.use(verigateRouter);
  r.use(auditRouter);
  // CUI exchange exists ONLY on this guarded enclave process. The general API
  // must never expose a look-alike route that cannot satisfy this boundary.
  r.use(cuiExchangeRouter);
  return r;
}
