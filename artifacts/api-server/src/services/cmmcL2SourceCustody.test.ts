import { describe, expect, it } from "vitest";
import { CMMC_L2_REV2_CANONICAL_IDENTIFIERS, CMMC_L2_REV2_CSV_HEADER, CMMC_L2_REV2_SOURCES, assertAllowedCmmcSourceUrl, fetchCmmcL2Source, parseOfficialCmmcRev2Csv } from "./cmmcL2SourceCustody.js";

const response = (body: ReadableStream<Uint8Array>, headers: Record<string, string> = {}) =>
  new Response(body, { status: 200, headers: { "content-type": "text/csv", ...headers } });
const stream = (chunks: string[]) => new ReadableStream<Uint8Array>({
  start(controller) { for (const chunk of chunks) controller.enqueue(new TextEncoder().encode(chunk)); controller.close(); },
});

describe("CMMC L2 source custody ingress", () => {
  it("retains exactly the authoritative NIST PDF and final CSV; DoD guide is not a retained source", () => {
    expect(CMMC_L2_REV2_SOURCES).toHaveLength(2);
    expect(CMMC_L2_REV2_SOURCES.map(source => source.uri)).toEqual([
      "https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-171r2.pdf",
      "https://csrc.nist.gov/files/pubs/sp/800/171/r2/upd1/final/docs/sp800-171r2-security-reqs.csv",
    ]);
  });
  it("allows only exact configured publication URLs, not arbitrary host paths", () => {
    expect(() => assertAllowedCmmcSourceUrl("https://csrc.nist.gov/other.csv")).toThrow();
    expect(() => assertAllowedCmmcSourceUrl("https://example.test/x")).toThrow();
  });
  it("rejects an oversized streamed body even with omitted Content-Length", async () => {
    const source = { ...CMMC_L2_REV2_SOURCES[1], maxBytes: 20 } as any;
    await expect(fetchCmmcL2Source(source, async () => response(stream(["Family,Basic/Derived Security Requirement,Identifier,", "x".repeat(100)])) as any))
      .rejects.toThrow("cmmc_source_oversize");
  });
  it("rejects HTML bytes and does not accept a content-type alone", async () => {
    await expect(fetchCmmcL2Source(CMMC_L2_REV2_SOURCES[1], async () => response(stream(["<html>blocked</html>"])) as any))
      .rejects.toThrow("cmmc_source_invalid_body");
  });
  it("accepts the official CSV header when NIST serves it as application/octet-stream", async () => {
    const header = `${CMMC_L2_REV2_CSV_HEADER}\n`;
    await expect(fetchCmmcL2Source(CMMC_L2_REV2_SOURCES[1], async () =>
      response(stream([header]), { "content-type": "application/octet-stream" }) as any,
    )).resolves.toMatchObject({ key: "nist-sp-800-171r2-security-reqs" });
  });
  it("accepts a UTF-8 BOM with the exact official CRLF header and rejects a near-match", async () => {
    await expect(fetchCmmcL2Source(CMMC_L2_REV2_SOURCES[1], async () =>
      response(stream([`\uFEFF${CMMC_L2_REV2_CSV_HEADER}\r\n`]), { "content-type": "application/octet-stream" }) as any,
    )).resolves.toMatchObject({ key: "nist-sp-800-171r2-security-reqs" });
    await expect(fetchCmmcL2Source(CMMC_L2_REV2_SOURCES[1], async () =>
      response(stream([`${CMMC_L2_REV2_CSV_HEADER},Unexpected\r\n`]), { "content-type": "application/octet-stream" }) as any,
    )).rejects.toThrow("cmmc_source_csv_magic_invalid");
  });
  it("rejects binary and HTML payloads even when labeled application/octet-stream", async () => {
    await expect(fetchCmmcL2Source(CMMC_L2_REV2_SOURCES[1], async () =>
      response(new ReadableStream({ start(c) { c.enqueue(new Uint8Array([0, 1, 2, 3])); c.close(); } }), { "content-type": "application/octet-stream" }) as any,
    )).rejects.toThrow(/csv_binary_invalid|csv_magic_invalid/);
    await expect(fetchCmmcL2Source(CMMC_L2_REV2_SOURCES[1], async () =>
      response(stream(["<html>blocked</html>"]), { "content-type": "application/octet-stream" }) as any,
    )).rejects.toThrow("cmmc_source_invalid_body");
  });
  it("requires all 110 valid, unique official identifier rows", () => {
    const header = "Family,Basic/Derived Security Requirement,Identifier,Sort-As, Security Requirement,Discussion\n";
    const rows = Array.from({ length: 110 }, (_, i) => `Access Control,Basic,3.1.${i + 1},x,Requirement ${i + 1},Discussion ${i + 1}`).join("\n");
    expect(() => parseOfficialCmmcRev2Csv(Buffer.from(header + rows))).toThrow("cmmc_csv_requires_exactly_110_unique_rev2_identifiers");
  });
  it("accepts exactly the canonical 110 identifier fixture with nonempty family and requirement text", () => {
    const header = "Family,Basic/Derived Security Requirement,Identifier,Sort-As, Security Requirement,Discussion\n";
    const rows = [...CMMC_L2_REV2_CANONICAL_IDENTIFIERS].map((identifier, index) =>
      `Access Control,Basic,${identifier},${index},Official requirement ${index},Official discussion ${index}`).join("\n");
    const parsed = parseOfficialCmmcRev2Csv(Buffer.from(header + rows));
    expect(parsed).toHaveLength(110);
    expect(new Set(parsed.map(row => row.controlKey))).toEqual(CMMC_L2_REV2_CANONICAL_IDENTIFIERS);
  });
  it("rejects a fixture with one canonical identifier missing and one arbitrary identifier added", () => {
    const header = "Family,Basic/Derived Security Requirement,Identifier,Sort-As, Security Requirement,Discussion\n";
    const ids = [...CMMC_L2_REV2_CANONICAL_IDENTIFIERS];
    ids[ids.length - 1] = "3.14.99";
    const rows = ids.map((identifier, index) => `Family,Basic,${identifier},${index},Official requirement,Discussion`).join("\n");
    expect(() => parseOfficialCmmcRev2Csv(Buffer.from(header + rows))).toThrow("cmmc_csv_requires_exactly_110_unique_rev2_identifiers");
  });
});