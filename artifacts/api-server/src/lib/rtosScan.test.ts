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

describe("scanRtosPortability — general RTOS rules", () => {
  it("flags heap allocation as a blocker", () => {
    const files: RtosScanFile[] = [
      { path: "core.c", content: "void f(){ char* p = malloc(16); free(p); }" },
    ];
    const r = scanRtosPortability(files);
    const cats = r.findings.map((f) => f.category);
    expect(cats).toContain("dynamic-memory");
    expect(r.bySeverity.blocker).toBeGreaterThan(0);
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
    const presenceFindings = r.findings.filter((f) => !f.isAbsence);
    expect(presenceFindings).toHaveLength(0);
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

// ── Patent-specific presence rules ───────────────────────────────────────────

describe("frame-counter-race (US11232076B2)", () => {
  it("flags bare frame_index++ as a race concern", () => {
    const files: RtosScanFile[] = [
      {
        path: "encoder.c",
        content: [
          "static uint32_t frame_index = 0;",
          "void encode_frame(void) {",
          "  frame_index++;",
          "  abcodec_compress(raw, len, out, &out_len);",
          "}",
        ].join("\n"),
      },
    ];
    const r = scanRtosPortability(files);
    const f = r.findings.find((x) => x.category === "frame-counter-race");
    expect(f).toBeDefined();
    expect(f?.severity).toBe("concern");
    expect(f?.file).toBe("encoder.c");
    expect(f?.isAbsence).toBeFalsy();
  });

  it("flags frames_processed++ variant", () => {
    const src = "void done(){ frames_processed++; }";
    const r = scanRtosPortability([{ path: "x.c", content: src }]);
    expect(r.byCategory["frame-counter-race"]).toBeGreaterThan(0);
  });

  it("does NOT flag frame_index in a comment", () => {
    const src = "// frame_index++ happens here\nvoid f(){}";
    const r = scanRtosPortability([{ path: "x.c", content: src }]);
    expect(r.byCategory["frame-counter-race"]).toBeUndefined();
  });

  it("reports the patent reference US11232076B2", () => {
    const src = "void f(){ frame_count++; }";
    const r = scanRtosPortability([{ path: "x.c", content: src }]);
    const f = r.findings.find((x) => x.category === "frame-counter-race");
    expect(f?.patents).toContain("US11232076B2");
  });
});

describe("codebook-nondeterminism (US20250291485A1)", () => {
  it("flags srand(time()) as a concern", () => {
    const src = "void init_codebook(float* probs, int n) { srand(time(NULL)); }";
    const r = scanRtosPortability([{ path: "cb.c", content: src }]);
    expect(r.byCategory["codebook-nondeterminism"]).toBeGreaterThan(0);
    const f = r.findings.find((x) => x.category === "codebook-nondeterminism");
    expect(f?.severity).toBe("concern");
    expect(f?.patents).toContain("US20250291485A1");
  });

  it("flags srand(clock()) as well", () => {
    const src = "void init() { srand(clock(NULL)); }";
    const r = scanRtosPortability([{ path: "x.c", content: src }]);
    expect(r.byCategory["codebook-nondeterminism"]).toBeGreaterThan(0);
  });

  it("does NOT flag rand() used outside seeding context", () => {
    // plain rand() is caught by non-reentrant, not codebook-nondeterminism
    const src = "int v = rand();";
    const r = scanRtosPortability([{ path: "x.c", content: src }]);
    expect(r.byCategory["codebook-nondeterminism"]).toBeUndefined();
    // but non-reentrant still catches it
    expect(r.byCategory["non-reentrant"]).toBeGreaterThan(0);
  });
});

describe("verigate-pts-source", () => {
  it("flags pts_us assigned from gettimeofday", () => {
    const src = "att.pts_us = gettimeofday(&tv, NULL);";
    const r = scanRtosPortability([{ path: "attest.c", content: src }]);
    expect(r.byCategory["verigate-pts-source"]).toBeGreaterThan(0);
    expect(r.findings.find((x) => x.category === "verigate-pts-source")?.severity).toBe("concern");
  });

  it("does NOT flag gettimeofday when not assigned to a pts field", () => {
    // gettimeofday alone is caught by the timing rule, not verigate-pts-source
    const src = "struct timeval tv; gettimeofday(&tv, NULL);";
    const r = scanRtosPortability([{ path: "x.c", content: src }]);
    expect(r.byCategory["verigate-pts-source"]).toBeUndefined();
    expect(r.byCategory["timing"]).toBeGreaterThan(0); // timing still fires
  });
});

// ── Absence rules (patent requirements) ──────────────────────────────────────

/** A minimal codec-like SDK that triggers the codec detector. */
function codecSdk(extra: string): RtosScanFile[] {
  return [
    {
      path: "abcodec.c",
      content: [
        "#include <stdint.h>",
        "void abcodec_compress(const uint8_t* in, uint32_t len, uint8_t* out, uint32_t* out_len) {",
        "  (void)in; (void)len; (void)out; (void)out_len;",
        "}",
        "int codebook_init(float* probs, int n) { return 0; }",
        extra,
      ].join("\n"),
    },
  ];
}

/** Non-codec source — should suppress all absence rules. */
function nonCodecSdk(content: string): RtosScanFile[] {
  return [{ path: "util.c", content }];
}

describe("isCodecSdk detection", () => {
  it("detects a codec SDK (abcodec + compress + codebook)", () => {
    const r = scanRtosPortability(codecSdk(""));
    expect(r.isCodecSdk).toBe(true);
  });

  it("does NOT flag non-codec source as a codec SDK", () => {
    const r = scanRtosPortability(nonCodecSdk("void helper(int x){ return x+1; }"));
    expect(r.isCodecSdk).toBe(false);
  });

  it("requires 2+ codec signals before flagging as codec SDK", () => {
    // single 'codec' mention should not be enough on its own for a miscellaneous file
    const r = scanRtosPortability([{ path: "readme.c", content: "// codec placeholder\nvoid f(){}" }]);
    expect(r.isCodecSdk).toBe(false);
  });
});

describe("absence rules — fire on codec SDK", () => {
  it("fires patent-req-sha256 (blocker) when no sha256 present", () => {
    const r = scanRtosPortability(codecSdk(""));
    const f = r.findings.find((x) => x.category === "patent-req-sha256");
    expect(f).toBeDefined();
    expect(f?.severity).toBe("blocker");
    expect(f?.isAbsence).toBe(true);
    expect(f?.line).toBe(0);
    expect(f?.file).toBe("(all files)");
    expect(f?.patents).toContain("US11700013B2");
  });

  it("suppresses patent-req-sha256 when sha256 IS present", () => {
    const r = scanRtosPortability(codecSdk("extern void SHA256_Final(void* d, void* s);"));
    const f = r.findings.find((x) => x.category === "patent-req-sha256");
    expect(f).toBeUndefined();
  });

  it("fires patent-req-sequence when no frame_index found", () => {
    const r = scanRtosPortability(codecSdk(""));
    const f = r.findings.find((x) => x.category === "patent-req-sequence");
    expect(f).toBeDefined();
    expect(f?.isAbsence).toBe(true);
  });

  it("suppresses patent-req-sequence when frame_index IS present", () => {
    const r = scanRtosPortability(codecSdk("static uint32_t frame_index = 0;"));
    expect(r.findings.find((x) => x.category === "patent-req-sequence")).toBeUndefined();
  });

  it("fires patent-req-codebook-version when no codebook_version found", () => {
    const r = scanRtosPortability(codecSdk(""));
    expect(r.findings.find((x) => x.category === "patent-req-codebook-version")).toBeDefined();
  });

  it("suppresses patent-req-codebook-version when codebook_version IS present", () => {
    const r = scanRtosPortability(codecSdk("char codebook_version[65];"));
    expect(r.findings.find((x) => x.category === "patent-req-codebook-version")).toBeUndefined();
  });

  it("fires patent-req-roundtrip when no decompress or memcmp found", () => {
    const r = scanRtosPortability(codecSdk(""));
    expect(r.findings.find((x) => x.category === "patent-req-roundtrip")).toBeDefined();
  });

  it("suppresses patent-req-roundtrip when memcmp IS present", () => {
    const r = scanRtosPortability(codecSdk("int ok = memcmp(a, b, len);"));
    expect(r.findings.find((x) => x.category === "patent-req-roundtrip")).toBeUndefined();
  });

  it("fires patent-req-mismatch when no mismatch found", () => {
    const r = scanRtosPortability(codecSdk(""));
    expect(r.findings.find((x) => x.category === "patent-req-mismatch")).toBeDefined();
  });

  it("fires patent-req-stream-id when no stream_id found", () => {
    const r = scanRtosPortability(codecSdk(""));
    expect(r.findings.find((x) => x.category === "patent-req-stream-id")).toBeDefined();
  });

  it("fires patent-req-phash when no phash found", () => {
    const r = scanRtosPortability(codecSdk(""));
    expect(r.findings.find((x) => x.category === "patent-req-phash")).toBeDefined();
  });

  it("fires patent-req-attestation (blocker) when no attestation struct found", () => {
    const r = scanRtosPortability(codecSdk(""));
    const f = r.findings.find((x) => x.category === "patent-req-attestation");
    expect(f).toBeDefined();
    expect(f?.severity).toBe("blocker");
  });

  it("fires patent-req-mutex when no xSemaphoreCreateMutex found", () => {
    const r = scanRtosPortability(codecSdk(""));
    expect(r.findings.find((x) => x.category === "patent-req-mutex")).toBeDefined();
  });

  it("suppresses patent-req-mutex when xSemaphoreTake IS present", () => {
    const r = scanRtosPortability(codecSdk("xSemaphoreTake(g_frame_mutex, portMAX_DELAY);"));
    expect(r.findings.find((x) => x.category === "patent-req-mutex")).toBeUndefined();
  });
});

describe("absence rules — silent on non-codec source", () => {
  it("does NOT fire any patent-req-* findings on non-codec source", () => {
    const r = scanRtosPortability(nonCodecSdk("int main(){ return 0; }"));
    const patentFindings = r.findings.filter((f) => f.category.startsWith("patent-req-"));
    expect(patentFindings).toHaveLength(0);
  });

  it("does NOT fire absence rules when only one codec signal present", () => {
    // only 'codec' in a comment — not 2+ signals
    const r = scanRtosPortability([
      { path: "x.c", content: "// codec library placeholder\nvoid f(){ int x = 1; }" },
    ]);
    expect(r.isCodecSdk).toBe(false);
    expect(r.findings.filter((f) => f.isAbsence)).toHaveLength(0);
  });
});

describe("absence findings shape", () => {
  it("absence findings have line=0 and file='(all files)'", () => {
    const r = scanRtosPortability(codecSdk(""));
    const absenceFindings = r.findings.filter((f) => f.isAbsence);
    expect(absenceFindings.length).toBeGreaterThan(0);
    for (const f of absenceFindings) {
      expect(f.line).toBe(0);
      expect(f.file).toBe("(all files)");
      expect(f.isAbsence).toBe(true);
    }
  });

  it("absence findings appear in byCategory and bySeverity", () => {
    const r = scanRtosPortability(codecSdk(""));
    expect(r.byCategory["patent-req-sha256"]).toBeGreaterThan(0);
    expect(r.bySeverity.blocker).toBeGreaterThan(0);
  });

  it("isCodecSdk is false for empty file set", () => {
    const r = scanRtosPortability([]);
    expect(r.isCodecSdk).toBe(false);
  });
});

describe("well-annotated codec SDK — all absence findings suppressed", () => {
  it("no patent-req-* findings when all requirements met", () => {
    const wellAnnotated: RtosScanFile[] = [
      {
        path: "ab_rtos.c",
        content: [
          "#include <stdint.h>",
          "#include <string.h>",
          "#include <mbedtls/sha256.h>",
          "typedef struct { char stream_id[37]; char raw_sha256[65]; char codebook_version[65];",
          "  uint64_t phash; uint64_t phash_prev; uint32_t frame_index;",
          "  uint32_t mismatch_count; uint32_t total_symbols; int roundtrip; } AbRtosAttestation;",
          "static SemaphoreHandle_t g_frame_mutex;",
          "void init(){ g_frame_mutex = xSemaphoreCreateMutex(); }",
          "void encode_frame(const uint8_t* raw, uint32_t len) {",
          "  AbRtosAttestation att = {0};",
          "  SHA256_Final((uint8_t*)att.raw_sha256, NULL);",
          "  uint8_t out[4096]; uint32_t out_len;",
          "  abcodec_compress(raw, len, out, &out_len);",
          "  abcodec_decompress(out, out_len, NULL, NULL);",
          "  att.roundtrip = memcmp(raw, NULL, len) == 0;",
          "  att.phash = phash_compute(raw, len);",
          "  att.phash_prev = g_prev_phash;",
          "  xSemaphoreTake(g_frame_mutex, portMAX_DELAY);",
          "  att.frame_index = g_frame_index++;",
          "  att.mismatch_count = g_mismatch;",
          "  sha256_hex(weights, n, att.codebook_version);",
          "  stream_id_copy(att.stream_id, g_stream_id);",
          "  xSemaphoreGive(g_frame_mutex);",
          "}",
          "int codebook_init(float* probs, int n){ return 0; }",
        ].join("\n"),
      },
    ];
    const r = scanRtosPortability(wellAnnotated);
    expect(r.isCodecSdk).toBe(true);
    const patentFindings = r.findings.filter((f) => f.category.startsWith("patent-req-"));
    // should have zero absence findings since all patterns are present
    expect(patentFindings.filter((f) => f.isAbsence)).toHaveLength(0);
  });
});
