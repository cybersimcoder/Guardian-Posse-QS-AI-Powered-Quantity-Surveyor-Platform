/**
 * Prepare the user-approved review in DEVELOPMENT only.
 * No contacts are created, merged, updated, deleted or marked contacted.
 * Usage: tsx scripts/stage-eteba-strategy.ts /tmp/eteba-review.json source.docx
 */
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { db, pool, crmStrategySources } from "@workspace/db";
import { sql, eq } from "drizzle-orm";
import { z } from "zod/v4";
import { crmStrategySourceEntryInput } from "../src/services/crmLeadStrategy.js";

try {
  if (process.env.NODE_ENV === "production") throw new Error("Use the approved development environment, not production.");
  const [jsonPath, docPath] = process.argv.slice(2);
  if (!jsonPath || !docPath) throw new Error("Supply the extracted proposal and original DOCX paths.");
  const input = z.object({
    sourceName: z.string().min(1).max(500),
    sourceSha256: z.string().regex(/^[a-f0-9]{64}$/),
    entries: z.array(crmStrategySourceEntryInput).length(64),
  }).strict().parse(JSON.parse(await readFile(jsonPath, "utf8")));
  const digest = createHash("sha256").update(await readFile(docPath)).digest("hex");
  if (digest !== input.sourceSha256) throw new Error("Original document checksum does not match.");
  const tiers = ["A", "B", "C", "unrated"].map(t => input.entries.filter(e => e.proposedStrategy.priority === t).length);
  if (JSON.stringify(tiers) !== "[6,22,19,17]" ||
      new Set(input.entries.map(e => e.id)).size !== 64 ||
      input.entries.filter(e => e.disposition === "excluded").length !== 17) throw new Error("Unexpected source inventory.");
  await db.transaction(async tx => {
    // Additive, narrowly scoped development schema preparation.
    await tx.execute(sql`ALTER TABLE crm_contacts ADD COLUMN IF NOT EXISTS lead_strategy jsonb`);
    await tx.execute(sql`CREATE TABLE IF NOT EXISTS crm_strategy_sources (
      id text PRIMARY KEY, source_name text NOT NULL, source_sha256 text NOT NULL,
      entries jsonb NOT NULL, prepared_at timestamp NOT NULL DEFAULT now()
    )`);
    await tx.insert(crmStrategySources).values({ id: "eteba-2026", ...input }).onConflictDoNothing();
    const [stored] = await tx.select().from(crmStrategySources).where(eq(crmStrategySources.id, "eteba-2026"));
    if (!stored || stored.sourceSha256 !== digest) throw new Error("A different source revision already exists; refusing to replace it.");
  });
  console.log(JSON.stringify({ prepared: true, mode: "review_only", entries: 64, A: 6, B: 22, C: 19, excluded: 17, contactsChanged: 0 }));
} catch (error) {
  console.error(error instanceof Error ? error.message : "Strategy staging failed.");
  process.exitCode = 1;
} finally {
  await pool.end();
}
