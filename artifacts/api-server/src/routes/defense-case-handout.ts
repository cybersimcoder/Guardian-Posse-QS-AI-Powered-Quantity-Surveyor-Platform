import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Router, type Request, type Response } from "express";
import { getAuth } from "@clerk/express";
import { verifyPlatformToken, verifyToken } from "../middleware/security.js";

const router = Router();
const HANDOUT_FILENAME = "handout.pdf";
const HANDOUT_SHA256 = "e0224e23841b445ee35393850ce9d438b83c2b50940ed8e430269b274efca51b";
const moduleDir = path.dirname(fileURLToPath(import.meta.url));
const handoutPath = process.env.NODE_ENV === "production"
  ? path.join(moduleDir, "defense-case", HANDOUT_FILENAME)
  : path.resolve(moduleDir, "../../../../attached_assets/HF_Incident_Handout_v2_1790617692994.pdf");

function loadHandout(): Buffer {
  // Keep a missing optional document from taking the shared API offline.
  // The build also checks the source digest before staging production bytes.
  const bytes = readFileSync(handoutPath);
  if (createHash("sha256").update(bytes).digest("hex") !== HANDOUT_SHA256) {
    throw new Error("Defense Case handout integrity check failed");
  }
  return bytes;
}

function requireDefenseCaseSession(req: Request, res: Response, next: (error?: unknown) => void): void {
  const bearer = req.header("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  if (bearer && (verifyPlatformToken(bearer) || verifyToken(bearer))) {
    next();
    return;
  }
  try {
    if (getAuth(req).userId) {
      next();
      return;
    }
  } catch {
    // Clerk middleware is not present in a local-only Hub deployment.
  }
  res.status(401).json({ error: "Authentication required to access the Defense Case handout." });
}

router.get("/pi-fleet/defense-case/handout", requireDefenseCaseSession, (req: Request, res: Response) => {
  let handoutBytes: Buffer;
  try {
    handoutBytes = loadHandout();
  } catch (error) {
    console.error("Defense Case handout is unavailable or failed integrity verification", error);
    res.setHeader("Cache-Control", "no-store");
    res.status(503).json({ error: "Defense Case handout unavailable" });
    return;
  }
  const disposition = req.query.download === "1" ? "attachment" : "inline";
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Disposition", `${disposition}; filename="HF_Incident_Handout_v2.pdf"`);
  res.send(handoutBytes);
});

export default router;