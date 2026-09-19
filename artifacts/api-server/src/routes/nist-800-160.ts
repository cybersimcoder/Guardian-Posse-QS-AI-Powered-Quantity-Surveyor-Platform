import { Router, type IRouter } from "express";
import { requireAuth } from "../middleware/security.js";
import { getNist800160Catalog } from "../services/nist800160Catalog.js";

const router: IRouter = Router();

// Read-only, authenticated catalog. The catalog contains engineering guidance,
// not a claim that any 800-53 control has been satisfied.
router.get("/nist/800-160", requireAuth, (_req, res) => {
  res.json(getNist800160Catalog());
});

router.get("/nist/800-160/:volume", requireAuth, (req, res) => {
  const catalog = getNist800160Catalog();
  if (req.params.volume === "v1") return res.json({ ...catalog, v2: undefined });
  if (req.params.volume === "v2") return res.json({ ...catalog, v1: undefined });
  return res.status(404).json({ error: "Unknown volume. Expected v1 or v2." });
});

export default router;