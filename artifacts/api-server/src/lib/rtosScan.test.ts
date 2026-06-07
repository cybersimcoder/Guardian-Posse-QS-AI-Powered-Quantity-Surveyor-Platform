import { describe, it, expect } from "vitest";
import {
  scanRtosPortability,
  blankCommentsAndStrings,
  type RtosScanFile,
} from "./rtosScan.js";

describe("blankCommentsAndStrings", () => {
  it("blanks line comments but preserves line count", () => {
    const src = "int x = 1; // malloc(10) in a comment\nint y = 2;";
    const out = blankCommentsAndStrings(src);
    expect(out.split("\n")).toHaveLength(2);
    expect(out).not.toContain("malloc");
    expect(out).toContain("int x = 1;");
  });

  it("blanks block comments across lines while keeping newlines", () => {
    const src = "a();\n/* malloc(1)\n free(p) */\nb();";
    const out = blankCommentsAndStrings(src);
    expect(out.split("\n")).toHaveLength(4);
    expect(out).not.toContain("malloc");
    expect(out).not.toContain("free");
  });

  it("blanks string literals", () => {
    const src = 'const char* s = "please pthread_create here";';
    const out = blankCommentsAndStrings(src);
    expect(out).not.toContain("pthread_create");
  });
});

describe("scanRtosPortability", () => {
  it("flags heap allocation as a concern", () => {
    const files: RtosScanFile[] = [
      { path: "core.c", content: "void f(){ char* p = malloc(16); free(p); }" },
    ];
    const r = scanRtosPortability(files);
    const cats = r.findings.map((f) => f.category);
    expect(cats).toContain("dynamic-memory");
    expect(r.bySeverity.concern).toBeGreaterThan(0);
  });

  it("flags filesystem and threading as blockers", () => {
    const files: RtosScanFile[] = [
      {
        path: "io.cpp",
        content: "FILE* fp = fopen(\"x\",\"r\");\npthread_create(&t, 0, run, 0);",
      },
    ];
    const r = scanRtosPortability(files);
    expect(r.byCategory["filesystem"]).toBeGreaterThan(0);
    expect(r.byCategory["posix-threads"]).toBeGreaterThan(0);
    expect(r.bySeverity.blocker).toBeGreaterThanOrEqual(2);
  });

  it("does NOT flag patterns that appear only in comments or strings", () => {
    const files: RtosScanFile[] = [
      {
        path: "clean.c",
        content:
          "// uses malloc and fopen historically\nconst char* note = \"no pthread_create here\";\nint add(int a,int b){ return a+b; }",
      },
    ];
    const r = scanRtosPortability(files);
    expect(r.findings).toHaveLength(0);
  });

  it("is deterministic — identical input yields identical output", () => {
    const files: RtosScanFile[] = [
      { path: "a.c", content: "void g(){ printf(\"x\"); double d = 1.0; }" },
    ];
    const a = scanRtosPortability(files);
    const b = scanRtosPortability(files);
    expect(JSON.stringify(a)).toEqual(JSON.stringify(b));
  });

  it("reports float once per file as a note", () => {
    const files: RtosScanFile[] = [
      { path: "m.c", content: "float a;\nfloat b;\ndouble c;" },
    ];
    const r = scanRtosPortability(files);
    const fp = r.findings.filter((f) => f.category === "floating-point");
    expect(fp).toHaveLength(1);
    expect(fp[0].severity).toBe("note");
  });

  it("counts files and lines scanned", () => {
    const files: RtosScanFile[] = [
      { path: "one.c", content: "int x;\nint y;" },
      { path: "two.c", content: "int z;" },
    ];
    const r = scanRtosPortability(files);
    expect(r.filesScanned).toBe(2);
    expect(r.linesScanned).toBe(3);
  });
});
