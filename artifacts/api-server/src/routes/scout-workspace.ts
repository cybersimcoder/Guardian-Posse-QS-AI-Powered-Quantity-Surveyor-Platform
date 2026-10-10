import { Router, type Request, type Response, type IRouter } from "express";
import { db, recruiterSequencesTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { parseScoutCsv, markScoutDuplicates, SCOUT_CSV_BYTES } from "../services/scoutCsvImport.js";
import { extractTags } from "../services/scoutScoring.js";
import { classifyTags, DEFAULT_BEM_CELL_WEIGHTS } from "../services/bem.js";
import { getScoutCandidateTracking, getScoutVaultCandidates } from "../services/scoutVaultIntelligence.js";

// Mounted inside recruiter-agent AFTER its verified auth/admin wall.
const router: IRouter = Router();
const requestSchema = z.object({ csv: z.string().max(SCOUT_CSV_BYTES), commit: z.boolean() }).strict();
function owner(req: Request): string | null {
  const email = (req as Request & { verifiedEmail?: string }).verifiedEmail;
  return typeof email === "string" && email.includes("@") ? email.toLowerCase() : null;
}
const handle = (work: (req: Request, res: Response, email: string) => Promise<unknown>) =>
  async (req: Request, res: Response) => {
    const email = owner(req);
    if (!email) { res.status(401).json({ error: "A verified operator email is required." }); return; }
    try { await work(req, res, email); }
    catch { if (!res.headersSent) res.status(500).json({ error: "Scout workspace request failed. No successful result is available." }); }
  };

router.post("/recruiter/scout-import", handle(async (req, res, email) => {
  const request = requestSchema.safeParse(req.body);
  if (!request.success) return res.status(400).json({ error: "Send a CSV string (maximum 1 MiB) and a boolean commit field." });
  let rows: ReturnType<typeof parseScoutCsv>;
  try { rows = parseScoutCsv(request.data.csv); }
  catch (error) { return res.status(400).json({ error: error instanceof Error ? error.message : "Invalid CSV." }); }
  const result = await db.transaction(async (tx) => {
    if (request.data.commit) {
      // Same owner is serialized across concurrent imports; retrying the exact CSV skips existing pairs.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${"scout-csv:" + email}, 0))`);
    }
    const existing = await tx.select({ name: recruiterSequencesTable.name, roleTitle: recruiterSequencesTable.roleTitle })
      .from(recruiterSequencesTable).where(eq(recruiterSequencesTable.createdBy, email));
    const checked = markScoutDuplicates(rows, existing);
    const invalid = checked.filter((row) => row.errors.length > 0).length;
    const validRows = checked.filter((row) => !row.errors.length && !row.duplicate);
    let sequences: Array<{ id: number; name: string }> = [];
    if (request.data.commit && invalid === 0 && validRows.length > 0) {
      sequences = await tx.insert(recruiterSequencesTable).values(validRows.map((row) => {
        const tags = extractTags([row.name, row.roleTitle, row.brief].join("\n"), row.requirements || null);
        return {
          name: row.name, roleTitle: row.roleTitle, brief: row.brief, requirements: row.requirements || null,
          vertical: row.vertical, status: row.status, tagsJson: tags, weightsJson: {},
          bemClassificationJson: classifyTags(tags).tagToCell, bemCellWeightsJson: DEFAULT_BEM_CELL_WEIGHTS,
          createdBy: email,
        };
      })).returning({ id: recruiterSequencesTable.id, name: recruiterSequencesTable.name });
    }
    return {
      rows: checked, valid: validRows.length, duplicates: checked.filter((row) => row.duplicate).length,
      invalid, imported: sequences.length, committed: request.data.commit && invalid === 0, sequences,
    };
  });
  // Validation failures return the same useful preview envelope and never make a partial write.
  return res.status(request.data.commit && result.invalid ? 400 : 200).json({
    ...result,
    ...(request.data.commit && result.invalid ? { error: `Import blocked by ${result.invalid} invalid CSV row(s). No Scouts were created.` } : {}),
  });
}));

router.get("/recruiter/scout-tracking", handle(async (_req, res, email) =>
  res.json(await getScoutCandidateTracking(email))));
router.get("/recruiter/scouts/:id/vault-matches", handle(async (req, res, email) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: "Invalid Scout id." });
  if (req.query.includeClosed !== undefined && !["true", "false"].includes(String(req.query.includeClosed))) {
    return res.status(400).json({ error: "includeClosed must be true or false." });
  }
  const result = await getScoutVaultCandidates(email, id, req.query.includeClosed === "true");
  return result ? res.json(result) : res.status(404).json({ error: "Scout not found in your workspace." });
}));
export default router;
