import type { RequestHandler } from "express";

/** No organizational CUI qualification is retained for this product yet.
 * This is intentionally not enabled by a config flag or an installation label.
 * Install before JSON parsing as well as at the custody router boundary. */
export const requireQualifiedCuiAdmission: RequestHandler = (req, res, next) => {
  if (process.env.NODE_ENV === "test" && process.env.CUI_TEST_ENCLAVE === "true") { next(); return; }
  if (req.method === "GET" && req.path.endsWith("/status")) { next(); return; }
  res.status(423).json({ error: "cui_organizational_boundary_qualification_not_established", cuiTransferAllowed: false });
};
