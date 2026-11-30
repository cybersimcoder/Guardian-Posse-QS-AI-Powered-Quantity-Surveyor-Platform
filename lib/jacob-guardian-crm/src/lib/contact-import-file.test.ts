import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { CONTACT_CSV_TEMPLATE, excelSheetCsv, excelSheetNames, worksheetToCsv } from "./contact-import-file";

describe("Contact spreadsheet conversion", () => {
  it("uses the supported CRM headers without creating example contacts", () => {
    expect(CONTACT_CSV_TEMPLATE).toBe("firstName,lastName,email,phone,company,title,stage,tags,notes\r\n");
    expect(CONTACT_CSV_TEMPLATE.trim().split("\n")).toHaveLength(1);
  });

  it("quotes values, pads optional cells and preserves text phone numbers", () => {
    expect(worksheetToCsv([["firstName", "lastName", "phone", "notes"], ["Ana", "Tester", "00123", 'Hello,\n"team"'], ["Bo", "Tester"]]))
      .toBe('"firstName","lastName","phone","notes"\r\n"Ana","Tester","00123","Hello,\n""team"""\r\n"Bo","Tester","",""');
  });

  it("rejects empty sheets and limits converted row count and bytes", () => {
    expect(() => worksheetToCsv([[null], [""]])).toThrow(/empty/);
    expect(() => worksheetToCsv([["firstName"], ...Array.from({ length: 501 }, () => ["Test"])])).toThrow(/500/);
    expect(() => worksheetToCsv([["notes"], ["x".repeat(1024 * 1024)]])).toThrow(/1 MiB/);
  });

  it("parses a real .xlsx including multiple sheets, JSON tags and multiline notes", async () => {
    const bytes = readFileSync("src/lib/__fixtures__/contacts.xlsx");
    const file = new File([bytes], "contacts.xlsx");
    expect(await excelSheetNames(file)).toEqual(["Contacts", "Other"]);
    const csv = await excelSheetCsv(file, "Contacts");
    expect(csv).toContain('"00123"');
    expect(csv).toContain('"[""Conference""]"');
    expect(csv).toContain('"Needs ""review"",\ncall later"');
    const second = await excelSheetCsv(file, "Other");
    expect(second).toContain('"Second","Person"');
    expect(second).not.toContain('"00123"');
  });
});
