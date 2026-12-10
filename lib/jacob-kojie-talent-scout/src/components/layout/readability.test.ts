import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { muted, text } from "@/lib/jobsShared";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
describe("readability floor", () => {
  it("sidebar text has no dim white opacity", () => {
    expect(read("./AppLayout.tsx")).not.toMatch(/text-white\/(2|3|4|5|6|7)\d/);
  });
  it("shared inline tokens are bright", () => {
    expect(muted).toBe("rgba(255,255,255,0.98)");
    expect(text).toBe("rgba(255,255,255,1)");
    expect(read("../RecruitingNav.tsx")).not.toMatch(/255,255,255,0\.[23]/);
  });
  it("css floor covers legacy neutral utilities", () => {
    const css = read("../../index.css");
    for (const c of ["text-muted-foreground/40", "text-foreground/70", "text-white/25"]) expect(css).toContain(`[class~="${c}"]`);
    expect(css).toContain("--muted-foreground: 210 8% 97%");
  });
  it("Clerk muted color is bright", () => {
    expect(read("../../App.tsx")).not.toContain("210 30% 88%");
  });
});
