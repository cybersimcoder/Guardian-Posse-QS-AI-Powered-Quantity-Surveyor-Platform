// @vitest-environment node
import { describe, expect, it } from "vitest";
import { inflateRawSync } from "node:zlib";
import { buildFrameworkBinderDoc, buildFrameworkChecklistDoc, buildFrameworkEvidenceDoc } from "../evidenceWordDoc";
import { FW } from "@/pages/FedRampEvidence";

/** Read this test's own generated ZIP central directory; never accepts customer archives. */
async function documentXml(blob: Blob) {
  const bytes = Buffer.from(await blob.arrayBuffer());
  for (let offset = 0; offset < bytes.length - 46; offset++) {
    if (bytes.readUInt32LE(offset) !== 0x02014b50) continue;
    const size = bytes.readUInt32LE(offset + 20), nameLength = bytes.readUInt16LE(offset + 28);
    if (bytes.subarray(offset + 46, offset + 46 + nameLength).toString() !== "word/document.xml") continue;
    const local = bytes.readUInt32LE(offset + 42);
    const start = local + 30 + bytes.readUInt16LE(local + 26) + bytes.readUInt16LE(local + 28);
    const data = bytes.subarray(start, start + size);
    return bytes.readUInt16LE(offset + 10) === 8 ? inflateRawSync(data).toString() : data.toString();
  }
  throw new Error("No generated document XML");
}
describe("retained FedRAMP Word exports", () => {
  it("preserves mapping text and notes without an implementation attestation", async () => {
    const family = FW.families[0]!, control = family.controls[0]!;
    const outputs = [
      await buildFrameworkEvidenceDoc({ kind: "framework", framework: FW, family, control, poamNotes: ["Synthetic retained note"] }),
      await buildFrameworkBinderDoc(FW, { [control.id]: ["Synthetic retained note"] }),
      await buildFrameworkChecklistDoc(FW),
    ];
    for (const blob of outputs) {
      const xml = await documentXml(blob);
      expect(xml).toContain("RETAINED REFERENCE ONLY");
      expect(xml).toContain("not a customer finding");
      expect(xml).toContain(control.id);
      expect(xml).toContain(control.mechanism.replaceAll("&", "&amp;"));
      expect(xml).not.toContain("platform satisfies");
      expect(xml).not.toContain("Attestation of Compliance");
    }
    expect(await documentXml(outputs[1]!)).toContain("Synthetic retained note");
    expect(control.status).toBe("MET");
  });
});
