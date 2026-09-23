import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const source = fs.readFileSync(path.resolve(here, "../recruiting-daily-brief.ts"), "utf8");

describe("recruiting daily brief security and bounds", () => {
  it("uses verified bearer auth and returns 401 when no verified owner exists", () => {
    expect(source).toMatch(/router\.get\([^)]*requireAuth/);
    expect(source).toMatch(/if \(!owner\) return res\.status\(401\)/);
    expect(source).not.toMatch(/X-Recruiting-Session|ownerOf\(/);
  });

  it("keeps both pipeline and contact tenant predicates and bounded sentinels", () => {
    expect(source).toMatch(/p\.owner_email = \$\{owner\}/);
    expect(source).toMatch(/c\.owner_email = \$\{owner\}/);
    expect(source).toMatch(/s\.created_by = \$\{owner\}/);
    expect(source).toMatch(/canReviewAgentDrafts/);
    expect(source).toMatch(/LIMIT 501/);
    expect(source).toMatch(/LIMIT 201/);
    expect(source).toMatch(/m\.status = 'draft'/);
    expect(source).toMatch(/recruiter_messages m/);
  });

  it("does not select private message content or contact email", () => {
    expect(source).not.toMatch(/m\.body_md|m\.body_html|c\.email/);
  });
});