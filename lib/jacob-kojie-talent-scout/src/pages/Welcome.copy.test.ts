import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const read = (f: string) => readFileSync(resolve(__dirname, f), "utf8");

describe("welcoming copy and metadata", () => {
  for (const f of ["Home.tsx", "Jobs.tsx", "Auth.tsx"]) {
    it(`${f} welcomes career changers and veterans without guarantees`, () => {
      const s = read(f);
      expect(s).toMatch(/[Cc]areer changers/);
      expect(s).toMatch(/veterans/i);
      expect(s).toContain("SiteMeta");
      expect(s).not.toMatch(/guarantee(d)? (traffic|jobs?|ranking)/i);
    });
  }
});
