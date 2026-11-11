import { describe, expect, it } from "vitest";
import { markScoutDuplicates, parseScoutCsv, SCOUT_CSV_BYTES } from "./scoutCsvImport.js";

const header = "name,roleTitle,brief";
const csv = `${header}\nNuclear team,Engineer,Find radiation protection engineers`;
describe("Scout CSV validation", () => {
  it("accepts a minimal file and defaults to paused/nuclear", () => {
    expect(parseScoutCsv(csv)[0]).toMatchObject({ row: 2, vertical: "nuclear", status: "paused", errors: [], duplicate: false });
  });
  it("handles BOM, CRLF, escaped quotes, commas, blank lines and multiline briefs", () => {
    const rows = parseScoutCsv('\uFEFFname,roleTitle,brief,requirements,status\r\n\r\n"Team, one","Engineer","Find ""qualified""\r\nengineers","PE, PMP",active\r\n');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ row: 3, name: "Team, one", brief: 'Find "qualified"\r\nengineers', requirements: "PE, PMP", status: "active", errors: [] });
  });
  it.each([
    "name,brief\nTeam,Find engineers",
    "name,name,roleTitle,brief\nA,A,B,Find engineers",
    `${header},password\nA,B,Find engineers,no`,
    `${header}\nA,B,"Unclosed field`,
    `${header}\nA,B,"Find engineers"x`,
    `${header}\nA,B,Find eng"ineers`,
    `${header}\nA,B,Find\0engineers`,
    header,
  ])("rejects malformed headers/CSV before any import: %s", (value) => expect(() => parseScoutCsv(value)).toThrow());
  it("retains row validation errors rather than coercing invalid data", () => {
    const rows = parseScoutCsv(`${header},status,vertical\nTeam,Engineer,tiny,unknown,bad slug`);
    expect(rows[0].errors).toHaveLength(3);
  });
  it("rejects wrong column counts", () => {
    expect(parseScoutCsv(`${header}\nA,B,Find engineers,extra`)[0].errors).toEqual(["Expected 3 columns; got 4."]);
  });
  it("enforces a UTF-8 byte limit, not just a character limit", () => {
    expect(() => parseScoutCsv(`${header}\nA,B,${"é".repeat(SCOUT_CSV_BYTES / 2)}`)).toThrow(/1 MiB/);
  });
  it("accepts 200 rows and rejects 201", () => {
    const rows = Array.from({ length: 200 }, (_, i) => `Team ${i},Engineer,Find qualified engineers`).join("\n");
    expect(parseScoutCsv(`${header}\n${rows}`)).toHaveLength(200);
    expect(() => parseScoutCsv(`${header}\n${rows}\nExtra,Engineer,Find qualified engineers`)).toThrow(/200/);
  });
  it("skips existing and intra-file duplicates without collapsing distinct roles", () => {
    const rows = parseScoutCsv(`${header}\n Team ,Engineer,Find qualified engineers\nTEAM,engineer,Find other engineers\nTeam,Technician,Find qualified technicians`);
    const checked = markScoutDuplicates(rows, [{ name: "team", roleTitle: "ENGINEER" }]);
    expect(checked.map((row) => row.duplicate)).toEqual([true, true, false]);
    expect(markScoutDuplicates(rows, []).map((row) => row.duplicate)).toEqual([false, true, false]);
  });
});
