import { describe, it, expect } from "vitest";
import { scanRtosPortability, type RtosScanFile } from "./rtosScan.js";
import {
  buildRequirementsReport,
  SOW_DELIVERABLES,
  REGULATIONS,
  REG_FAMILIES,
  PATH_FORWARD,
  COVERAGE_META,
  type Coverage,
} from "./rtosRequirements.js";

const emptyScan = () => scanRtosPortability([]);

const scanWith = (content: string, path = "x.c") =>
  scanRtosPortability([{ path, content } satisfies RtosScanFile]);

// Source that trips one rule per scanner category, so byCategory enumerates the
// scanner's full category universe without us hardcoding it here.
const ALL_CATEGORIES_SRC = [
  "#include <vector>",
  "void f(){",
  "  char* p = malloc(16);",
  '  FILE* fp = fopen("x", "r");',
  '  printf("%d", 1);',
  "  pthread_create(&t, 0, run, 0);",
  "  fork();",
  "  socket(1, 2, 3);",
  "  try { run(); } catch (...) {}",
  "  dynamic_cast<int*>(q);",
  "  usleep(10);",
  '  strtok(s, ",");',
  "  float d = 1.0;",
  "  frame_index++;",             // → frame-counter-race
  "  srand(time(NULL));",          // → codebook-nondeterminism
  "  att.pts_us = gettimeofday(&tv, NULL);", // → verigate-pts-source (timing also fires)
  "}",
].join("\n");

const scannerCategoryUniverse = (): Set<string> =>
  new Set(Object.keys(scanWith(ALL_CATEGORIES_SRC, "all.cpp").byCategory ?? {}));

describe("SOW_DELIVERABLES (static data integrity)", () => {
  it("has a stable, non-empty set with unique ids", () => {
    expect(SOW_DELIVERABLES.length).toBeGreaterThan(0);
    const ids = SOW_DELIVERABLES.map((d) => d.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("gives every deliverable a formal title, a plain title, and a meaning", () => {
    for (const d of SOW_DELIVERABLES) {
      expect(d.title.trim().length).toBeGreaterThan(0);
      expect(d.plainTitle.trim().length).toBeGreaterThan(0);
      expect(d.meaning.trim().length).toBeGreaterThan(0);
      expect(d.sowBasis.trim().length).toBeGreaterThan(0);
    }
  });

  it("uses only known coverage levels and only REAL scanner categories", () => {
    const valid: Coverage[] = ["none", "signal", "partial"];
    const universe = scannerCategoryUniverse();
    // sanity: our trigger source must actually exercise every scanner category
    expect(universe.size).toBeGreaterThanOrEqual(12);
    for (const d of SOW_DELIVERABLES) {
      expect(valid).toContain(d.coverage);
      for (const c of d.relatedCategories) {
        expect(
          universe.has(c),
          `deliverable ${d.id} references unknown scan category "${c}"`,
        ).toBe(true);
      }
    }
  });

  it("HONESTY: at least one heavy deliverable stays 'none' (signal scan is not proof)", () => {
    const none = SOW_DELIVERABLES.filter((d) => d.coverage === "none");
    expect(none.length).toBeGreaterThan(0);
  });
});

describe("REGULATIONS (governance map integrity)", () => {
  it("has unique ids and every item points at a declared family", () => {
    const famIds = new Set(REG_FAMILIES.map((f) => f.id));
    const ids = REGULATIONS.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const r of REGULATIONS) {
      expect(famIds.has(r.family)).toBe(true);
      expect(r.short.trim().length).toBeGreaterThan(0);
      expect(r.full.trim().length).toBeGreaterThan(0);
      expect(r.appliesTo.trim().length).toBeGreaterThan(0);
    }
  });

  it("every declared family is actually used by at least one regulation", () => {
    for (const fam of REG_FAMILIES) {
      const used = REGULATIONS.some((r) => r.family === fam.id);
      expect(used, `family ${fam.id} has no regulations`).toBe(true);
    }
  });

  it("only references REAL scanner categories in coversCategories", () => {
    const universe = scannerCategoryUniverse();
    for (const r of REGULATIONS) {
      for (const c of r.coversCategories) {
        expect(
          universe.has(c),
          `regulation ${r.id} references unknown scan category "${c}"`,
        ).toBe(true);
      }
    }
  });
});

describe("PATH_FORWARD (plain-language ladder)", () => {
  it("is an ordered, contiguous ladder starting at 1", () => {
    const ns = PATH_FORWARD.steps.map((s) => s.n);
    expect(ns).toEqual(ns.map((_, i) => i + 1));
    expect(PATH_FORWARD.steps.length).toBeGreaterThan(0);
  });

  it("has plain text for each severity bucket", () => {
    const sevs = PATH_FORWARD.bySeverity.map((b) => b.severity).sort();
    expect(sevs).toEqual(["blocker", "concern", "note"]);
    for (const b of PATH_FORWARD.bySeverity) {
      expect(b.plain.trim().length).toBeGreaterThan(0);
    }
  });
});

describe("COVERAGE_META", () => {
  it("describes every coverage level", () => {
    for (const k of ["none", "signal", "partial"] as Coverage[]) {
      expect(COVERAGE_META[k].label.trim().length).toBeGreaterThan(0);
    }
  });
});

describe("buildRequirementsReport (pure join over scan counts)", () => {
  it("returns zero flags for an empty scan", () => {
    const report = buildRequirementsReport(emptyScan());
    expect(report.deliverables.length).toBe(SOW_DELIVERABLES.length);
    expect(report.regulations.length).toBe(REGULATIONS.length);
    for (const d of report.deliverables) expect(d.flagged).toBe(0);
    for (const r of report.regulations) expect(r.flagged).toBe(0);
  });

  it("propagates per-category counts into deliverables and regulations", () => {
    // fopen → filesystem (blocker); pthread_create → posix-threads (blocker)
    const scan = scanWith('FILE*fp=fopen("x","r");\npthread_create(&t,0,run,0);');
    expect(scan.byCategory["filesystem"]).toBeGreaterThan(0);
    const report = buildRequirementsReport(scan);

    // every deliverable whose relatedCategories include a flagged category
    // must report flagged > 0; the count equals the sum over its categories.
    for (const d of report.deliverables) {
      const expected = d.relatedCategories.reduce(
        (acc, c) => acc + (scan.byCategory[c] ?? 0),
        0,
      );
      expect(d.flagged).toBe(expected);
    }
    for (const r of report.regulations) {
      const expected = r.coversCategories.reduce(
        (acc, c) => acc + (scan.byCategory[c] ?? 0),
        0,
      );
      expect(r.flagged).toBe(expected);
    }

    // at least one deliverable and one regulation actually lit up
    expect(report.deliverables.some((d) => d.flagged > 0)).toBe(true);
    expect(report.regulations.some((r) => r.flagged > 0)).toBe(true);
  });

  it("is deterministic — same scan in, same report out", () => {
    const scan = scanWith("char*p=malloc(16);free(p);");
    const a = buildRequirementsReport(scan);
    const b = buildRequirementsReport(scan);
    expect(JSON.stringify(a)).toEqual(JSON.stringify(b));
  });

  it("preserves the static coverage level and does not promote it from findings", () => {
    const scan = scanWith('FILE*fp=fopen("x","r");');
    const report = buildRequirementsReport(scan);
    for (const d of report.deliverables) {
      const src = SOW_DELIVERABLES.find((s) => s.id === d.id)!;
      // flags never change the honesty posture (coverage enum)
      expect(d.coverage).toBe(src.coverage);
    }
  });
});
