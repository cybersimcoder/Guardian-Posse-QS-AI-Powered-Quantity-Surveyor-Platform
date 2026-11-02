import { describe, expect, it } from "vitest";
import { csvRows, parseContactCsv, planContactImport, summarizeImport } from "./crmContactImport.js";

const csv = "firstName,lastName,email,company,notes\r\nAlex,Tester,alex@example.test,Example,\"Hello,\r\n\"\"world\"\"\"";
describe("contact CSV intake", () => {
  it("preserves BOM, quoted commas/newlines and escaped quotes", () => {
    expect(parseContactCsv("\uFEFF" + csv)[0].contact?.notes).toBe('Hello,\r\n"world"');
  });
  it.each(['a,b\n"unfinished,b', 'a,b\nbad"quote,b', 'a,b\n"closed"x,b'])("rejects malformed CSV %s", text => {
    expect(() => csvRows(text)).toThrow();
  });
  it("rejects excessive bytes and contact counts", () => {
    expect(() => csvRows("x".repeat(1024 * 1024 + 1))).toThrow("1 MiB");
    expect(() => parseContactCsv("firstName,lastName\n" + "Alex,Tester\n".repeat(501))).toThrow("500");
  });
  it("rejects missing or repeated normalized headers", () => {
    expect(() => parseContactCsv("email\nalex@example.test")).toThrow("Name");
    expect(() => parseContactCsv("firstName,first_name,lastName\nA,A,B")).toThrow("unique");
  });
  it("preserves original tracker fields and does not infer outreach", () => {
    const item = parseContactCsv("Name,Company,Priority,Verification,Status,Photo,Next Follow-up\nAlex Tester,Example,High,REVIEW NOTES,Not contacted,IMG_1.jpeg,")[0];
    expect(item.contact).toMatchObject({ firstName: "Alex", lastName: "Tester", stage: "prospect" });
    expect(item.contact?.tags).toEqual(["Priority: High", "Needs review", "Not contacted"]);
    expect(item.contact?.notes).toContain("Photo: IMG_1.jpeg");
    expect(item.contact?.notes).toContain("Verification: REVIEW NOTES");
  });
  it("preserves supplied tags without adding compliance assertions", () => {
    const item = parseContactCsv('firstName,lastName,tags\nAlex,Tester,"[""ETEBA 2026"",""Needs review""]"')[0];
    expect(item.contact?.tags).toEqual(["ETEBA 2026", "Needs review"]);
    expect(item.contact).not.toHaveProperty("cmmcPosture");
  });
  it.each([
    ["firstName,lastName,email\nAlex,Tester,bad", "Email"],
    ["firstName,lastName\nAlex,", "name"],
    ["firstName,lastName,stage\nAlex,Tester,contacted", "Stage"],
    ["firstName,lastName,tags\nAlex,Tester,bad", "Tags"],
    ["firstName,lastName\nAlex,Tester,extra", "Column"],
  ])("marks invalid fields without accepting a contact", (text, reason) => {
    const item = parseContactCsv(text)[0];
    expect(item.contact).toBeUndefined();
    expect(item.report).toMatchObject({ status: "invalid", reason: expect.stringContaining(reason) });
  });
  it("skips normalized name/company duplicates but retains different employees", () => {
    const plan = planContactImport(parseContactCsv("Name,Company,Email\nAlex Tester,Example,alex@example.test\nBea Tester,Example,bea@example.test\nBea Tester,Example,bea@example.test"), [
      { id: 7, firstName: " ALEX ", lastName: "TESTER", company: " example ", email: null },
    ]);
    expect(plan.map(i => i.report.status)).toEqual(["duplicate", "ready", "duplicate"]);
    expect(plan[0].report.contactId).toBe(7);
    expect(summarizeImport(plan.map(i => i.report))).toEqual({ total: 3, ready: 1, duplicates: 2, invalid: 0, imported: 0 });
  });
  it("does not silently merge conflicting email identities", () => {
    const plan = planContactImport(parseContactCsv(csv), [
      { id: 9, firstName: "Other", lastName: "Person", company: "Other", email: "ALEX@example.test" },
    ]);
    expect(plan[0].report.status).toBe("invalid");
  });
});
