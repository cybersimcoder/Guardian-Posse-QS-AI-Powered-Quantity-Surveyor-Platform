import { Router, type IRouter } from "express";
import { createHash } from "node:crypto";
import { ObjectStorageService } from "../lib/objectStorage";
import downloads from "../data/fpeX326Downloads.json";

const router: IRouter = Router();
// Public access is confined to these three explicitly published case documents.
// Never expose the source backup, normalized tables, or generic object paths.
router.get("/fpe/samples/x326/downloads/:document", async (req, res) => {
  const item = downloads.find((entry) => entry.id === req.params.document);
  if (!item) return res.status(404).json({ error: "Sample document not found" });
  try {
    const file = await new ObjectStorageService().searchPublicObject(item.objectPath);
    if (!file) return res.status(503).json({ error: "Sample document is unavailable" });
    const [bytes] = await file.download();
    if (bytes.length !== item.bytes || createHash("sha256").update(bytes).digest("hex") !== item.sha256) {
      return res.status(503).json({ error: "Sample document integrity check failed" });
    }
    res.set({
      "Content-Type": item.contentType,
      "Content-Disposition": `attachment; filename="${item.filename}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=300",
      "Content-Security-Policy": "sandbox",
      "X-Document-SHA256": item.sha256,
    });
    return res.send(bytes);
  } catch {
    return res.status(503).json({ error: "Sample document is unavailable" });
  }
});
export default router;
