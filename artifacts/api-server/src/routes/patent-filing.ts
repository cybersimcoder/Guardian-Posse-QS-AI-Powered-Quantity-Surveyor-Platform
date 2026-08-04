/**
 * Patent Filing Asset Server
 *
 * Serves USPTO filing packets (drawing PDFs and PART A specs) from
 * patent-filing/applications/ so auditors and partners can download them
 * directly from the GP Codec Sovereignty Stack pages.
 *
 * GET /patent-filing/applications/:filename
 *   — serves PDFs and markdown specs for applications #56, #57, #58
 */
import { Router } from "express";
import { fileURLToPath } from "url";
import path from "path";
import fs from "fs";

const router = Router();

// Resolve patent-filing/applications/ relative to this source file at runtime.
// Route file lives at: artifacts/api-server/src/routes/patent-filing.ts
// Workspace root is 4 directories up.
const FILING_DIR = path.resolve(
  fileURLToPath(new URL(".", import.meta.url)),
  "../../../../patent-filing/applications"
);

// Explicit allowlist — no directory traversal possible.
const ALLOWED_FILES: Record<string, string> = {
  "56-sovereign-codebook-sifting-chain-drawings.pdf":     "application/pdf",
  "56-sovereign-codebook-sifting-chain.md":               "text/markdown; charset=utf-8",
  "57-codeword-encryption-session-suite-drawings.pdf":    "application/pdf",
  "57-codeword-encryption-session-suite.md":              "text/markdown; charset=utf-8",
  "58-nucleus-codec-attestation-drawings.pdf":            "application/pdf",
  "58-nucleus-codec-attestation.md":                      "text/markdown; charset=utf-8",
  "88-pcmrtos-governance-bundle-drawings.pdf":            "application/pdf",
  "88-pcmrtos-governance-bundle.md":                      "text/markdown; charset=utf-8",
};

router.get("/patent-filing/applications/:filename", (req, res) => {
  const { filename } = req.params;
  const contentType = ALLOWED_FILES[filename];
  if (!contentType) {
    return res.status(404).json({ error: "Not found" });
  }
  const filepath = path.join(FILING_DIR, filename);
  if (!fs.existsSync(filepath)) {
    return res.status(404).json({ error: "File not found on server" });
  }
  res.setHeader("Content-Type", contentType);
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="${filename}"`
  );
  res.sendFile(filepath, (err) => {
    if (err && !res.headersSent) {
      res.status(500).json({ error: "Failed to send file" });
    }
  });
});

export default router;
