import { Router } from "express";
import { db, leadsTable, insertLeadSchema } from "@workspace/db";
import { desc } from "drizzle-orm";

const router = Router();

router.post("/leads", async (req, res) => {
  try {
    const parsed = insertLeadSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid lead data", details: parsed.error.flatten() });
    }
    const [lead] = await db.insert(leadsTable).values(parsed.data).returning();
    return res.status(201).json(lead);
  } catch (err) {
    console.error("Lead capture error:", err);
    return res.status(500).json({ error: "Failed to save lead" });
  }
});

router.get("/leads", async (_req, res) => {
  try {
    const leads = await db.select().from(leadsTable).orderBy(desc(leadsTable.createdAt));
    return res.json(leads);
  } catch (err) {
    console.error("Leads fetch error:", err);
    return res.status(500).json({ error: "Failed to fetch leads" });
  }
});

export default router;
