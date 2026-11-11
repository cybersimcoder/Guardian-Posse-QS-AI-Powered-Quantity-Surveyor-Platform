import { Router } from "express";
import { createHash } from "node:crypto";
import { db, crmContacts } from "@workspace/db";
import { sql } from "drizzle-orm";
import { getUserEmail, requireAuth } from "../middleware/security.js";
import { appendCrmAuditLogInTransaction } from "../services/crmAuditLog.js";
import { ContactImportError, parseContactCsv, planContactImport, summarizeImport } from "../services/crmContactImport.js";

export const crmContactImportRouter = Router();
crmContactImportRouter.use(requireAuth);
crmContactImportRouter.post("/contacts/import", async (req, res) => {
  try {
    const { csv, mode } = req.body ?? {};
    if (typeof csv !== "string" || !["preview", "import"].includes(mode)) {
      res.status(400).json({ error: "Supply csv text and mode preview or import." }); return;
    }
    const parsed = parseContactCsv(csv);
    const actor = getUserEmail(req);
    if (!actor) { res.status(401).json({ error: "Sign in before importing." }); return; }
    const run = async (tx: Pick<typeof db, "select" | "insert" | "execute">) => {
      // Serializes concurrent imports/retries before duplicate detection; no new schema.
      if (mode === "import") await tx.execute(sql`SELECT pg_advisory_xact_lock(1129467209)`);
      const existing = await tx.select({
        id: crmContacts.id, firstName: crmContacts.firstName, lastName: crmContacts.lastName,
        company: crmContacts.company, email: crmContacts.email,
      }).from(crmContacts);
      const plan = planContactImport(parsed, existing);
      if (mode === "import" && plan.some(r => r.report.status === "invalid"))
        throw new ContactImportError("Resolve invalid rows in Preview before importing. No contacts were added.");
      if (mode === "import") {
        const sourceDigest = createHash("sha256").update(csv).digest("hex");
        for (const item of plan) {
          if (item.report.status !== "ready" || !item.contact) continue;
          const [created] = await tx.insert(crmContacts).values(item.contact).returning({ id: crmContacts.id });
          await appendCrmAuditLogInTransaction(tx, "contact.imported", "contact", created.id,
            { sourceDigest, csvRow: item.report.row }, actor);
          item.report.status = "imported";
          item.report.contactId = created.id;
        }
      }
      const rows = plan.map(i => i.report);
      return { mode, rows, summary: summarizeImport(rows) };
    };
    const result = mode === "import" ? await db.transaction(tx => run(tx)) : await run(db);
    res.json(result);
  } catch (err) {
    if (err instanceof ContactImportError) {
      res.status(req.body?.mode === "import" ? 422 : 400).json({ error: err.message }); return;
    }
    // Do not log CSV contents, contact details or driver errors containing parameters.
    console.error("[CRM import] transaction failed");
    res.status(500).json({ error: "Import could not be completed. No partial batch was saved. Preview again before retrying." });
  }
});
