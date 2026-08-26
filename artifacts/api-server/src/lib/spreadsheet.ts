import ExcelJS from "exceljs";
import * as LegacyXlsx from "@e965/xlsx";

function plainCellValue(value: ExcelJS.CellValue): unknown {
  if (value == null) return "";
  if (value instanceof Date || typeof value !== "object") return value;
  if ("result" in value && value.result != null) return value.result;
  if ("richText" in value) return value.richText.map((part) => part.text).join("");
  if ("text" in value) return value.text;
  if ("hyperlink" in value && "text" in value) return value.text;
  return String(value);
}

export async function loadSpreadsheet(buffer: Buffer): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer as unknown as ExcelJS.Buffer);
  } catch (error) {
    const legacy = LegacyXlsx.read(buffer, { type: "buffer", cellDates: true });
    if (!legacy.SheetNames.length) throw error;
    workbook.title = legacy.Props?.Title ?? "";
    for (const sheetName of legacy.SheetNames) {
      const source = legacy.Sheets[sheetName];
      const rows = LegacyXlsx.utils.sheet_to_json<unknown[]>(source, {
        defval: "",
        header: 1,
      });
      const worksheet = workbook.addWorksheet(sheetName);
      rows.forEach((row) => worksheet.addRow(row));
    }
  }
  return workbook;
}

export function worksheetToRows(worksheet: ExcelJS.Worksheet): unknown[][] {
  const rows: unknown[][] = [];
  worksheet.eachRow({ includeEmpty: true }, (row) => {
    const values = Array.isArray(row.values) ? row.values.slice(1) : [];
    rows.push(values.map((value) => plainCellValue(value as ExcelJS.CellValue)));
  });
  return rows;
}

export function worksheetToObjects(worksheet: ExcelJS.Worksheet): Record<string, unknown>[] {
  const rows = worksheetToRows(worksheet);
  const headers = (rows.shift() ?? []).map((value, index) => String(value || `Column ${index + 1}`));
  return rows.map((values) =>
    Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""])),
  );
}

export function worksheetToDelimited(worksheet: ExcelJS.Worksheet): string {
  return worksheetToRows(worksheet)
    .map((row) => row.map((value) => String(value ?? "").replace(/\t/g, " ")).join("\t"))
    .join("\n");
}