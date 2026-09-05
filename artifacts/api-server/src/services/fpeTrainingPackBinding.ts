/**
 * One canonical representation of an FPE training pack.  This is intentionally
 * shared by the FPE catalogue and the dogfood gate: a count or display metadata
 * must never be substituted for the corpus that a model is approved to use.
 */
import { createHash } from "node:crypto";
import { pool } from "@workspace/db";
import { canonicalJson } from "./sovereignDogfoodingGate.js";

export type TrainingPackBinding = {
  packId: string;
  packVersion: string;
  contentSha256: string;
  canonicalContent: string;
};

export function canonicalTrainingPackContent(pack: {
  packId: string; domain: string; name: string; description?: string | null;
  version: string; modelRecommended?: string | null;
}, rows: Array<{ framework: string; section: string; title: string; content: string; domain: string; keywords: unknown }>) {
  return canonicalJson({
    schema: "gp.fpe.training-pack-content.v1",
    pack: {
      packId: pack.packId, domain: pack.domain, name: pack.name,
      description: pack.description ?? null, version: pack.version,
      modelRecommended: pack.modelRecommended ?? null,
    },
    corpus: rows.map(row => ({
      framework: row.framework, section: row.section, title: row.title,
      content: row.content, domain: row.domain,
      keywords: Array.isArray(row.keywords) ? [...row.keywords].sort() : row.keywords,
    })).sort((a, b) => canonicalJson(a).localeCompare(canonicalJson(b))),
  });
}

export async function resolveTrainingPackBinding(packId: string): Promise<TrainingPackBinding> {
  return resolveTrainingPackBindingWithQuery(packId, pool);
}

/** The optional transaction client keeps gate revalidation and export atomic. */
export async function resolveTrainingPackBindingWithQuery(packId: string, queryable: { query: Function }): Promise<TrainingPackBinding> {
  if (typeof packId !== "string" || !/^[A-Za-z0-9._:-]{1,160}$/.test(packId)) {
    throw new Error("A valid training pack id is required");
  }
  const pack = (await queryable.query(
    `SELECT pack_id, domain, name, description, version, model_recommended
       FROM fpe_regulation_packs WHERE pack_id=$1`, [packId],
  )).rows[0];
  if (!pack) throw new Error(`Training pack '${packId}' not found`);
  const rows = (await queryable.query(
    `SELECT framework, section, title, content, domain, keywords
       FROM fpe_regulation_corpus WHERE pack_id=$1
       ORDER BY framework, section, title, content`, [packId],
  )).rows;
  // Include every persisted, model-visible field, sorted deterministically.
  // Do not include mutable installation state/timestamps: neither changes the
  // bytes supplied to the governed training corpus.
  const canonicalContent = canonicalTrainingPackContent({
    packId: pack.pack_id, domain: pack.domain, name: pack.name,
    description: pack.description, version: pack.version,
    modelRecommended: pack.model_recommended,
  }, rows);
  return {
    packId: pack.pack_id,
    packVersion: pack.version,
    canonicalContent,
    contentSha256: createHash("sha256").update(canonicalContent).digest("hex"),
  };
}