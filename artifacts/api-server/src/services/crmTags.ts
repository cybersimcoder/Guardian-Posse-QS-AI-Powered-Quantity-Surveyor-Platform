import { z } from "zod/v4";

/** Labels remain operator data, not inferred qualifications or compliance. */
export function normalizeCrmTags(tags: string[]) {
  const seen = new Set<string>();
  return tags.map(tag => tag.trim()).filter(tag => {
    const key = tag.toLocaleLowerCase("en-US");
    if (!tag || seen.has(key)) return false;
    seen.add(key); return true;
  });
}
export const crmTagsInput = z.array(z.string().trim().min(1).max(200)).max(50)
  .transform(normalizeCrmTags);
