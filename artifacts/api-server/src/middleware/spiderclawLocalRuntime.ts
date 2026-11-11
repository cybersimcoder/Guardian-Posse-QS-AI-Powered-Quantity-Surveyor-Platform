import type { RequestHandler } from "express";

/** Deployment configuration, not a browser hostname, selects the execution host. */
export const requireSpiderclawLocalRuntime: RequestHandler = (_req, res, next) => {
  if (process.env.SPIDERCLAW_LOCAL_COMMANDS !== "1") {
    res.status(503).json({ error: "spiderclaw_installed_hub_required" });
    return;
  }
  next();
};
