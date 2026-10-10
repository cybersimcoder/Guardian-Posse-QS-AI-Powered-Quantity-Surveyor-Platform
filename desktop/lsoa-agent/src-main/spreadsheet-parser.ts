import ExcelJS from "exceljs";
import { Readable } from "node:stream";
import { parentPort, workerData } from "node:worker_threads";
import { inflateRawSync } from "node:zlib";

export type SheetCell = { address: string; value: string; numeric?: number; formula?: string };
export type SheetData = { name: string; rowCount: number; columnCount: number; cells: SheetCell[] };
const MAX_CELLS = 20_000;

/** Reject oversized expansion, encrypted/ZIP64 archives and macro payloads before ExcelJS inflates anything. */
export function checkXlsxArchive(bytes: Buffer) {
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65_557); i--) {
    if (bytes.readUInt32LE(i) === 0x06054b50 && i + 22 + bytes.readUInt16LE(i + 20) === bytes.length) { end = i; break; }
  }
  if (end < 0 || bytes.readUInt16LE(end + 4) || bytes.readUInt16LE(end + 6) ||
      bytes.readUInt16LE(end + 8) !== bytes.readUInt16LE(end + 10)) throw new Error("Unsupported Excel archive.");
  const entries = bytes.readUInt16LE(end + 10), size = bytes.readUInt32LE(end + 12);
  let offset = bytes.readUInt32LE(end + 16), expanded = 0;
  const ranges: { start: number; end: number }[] = [];
  if (entries > 2_000 || entries === 0xffff || offset + size !== end) throw new Error("Excel archive exceeds bounds.");
  for (let i = 0; i < entries; i++) {
    if (offset + 46 > end || bytes.readUInt32LE(offset) !== 0x02014b50) throw new Error("Malformed Excel archive.");
    const flags = bytes.readUInt16LE(offset + 8), method = bytes.readUInt16LE(offset + 10);
    const length = bytes.readUInt16LE(offset + 28), extra = bytes.readUInt16LE(offset + 30), comment = bytes.readUInt16LE(offset + 32);
    const next = offset + 46 + length + extra + comment;
    const compressed = bytes.readUInt32LE(offset + 20), uncompressed = bytes.readUInt32LE(offset + 24);
    const local = bytes.readUInt32LE(offset + 42);
    if (next > end || (flags & 1) || ![0, 8].includes(method) || uncompressed === 0xffffffff ||
        local + 30 > offset || bytes.readUInt32LE(local) !== 0x04034b50) throw new Error("Unsupported Excel entry.");
    const localNameLength = bytes.readUInt16LE(local + 26), localExtraLength = bytes.readUInt16LE(local + 28);
    const dataStart = local + 30 + localNameLength + localExtraLength;
    if (dataStart + compressed > offset || bytes.readUInt16LE(local + 6) !== flags || bytes.readUInt16LE(local + 8) !== method ||
        !bytes.subarray(local + 30, local + 30 + localNameLength).equals(bytes.subarray(offset + 46, offset + 46 + length)))
      throw new Error("Excel entry metadata mismatch.");
    let dataEnd = dataStart + compressed;
    if (flags & 8) {
      const descriptor = dataEnd + 4 <= offset && bytes.readUInt32LE(dataEnd) === 0x08074b50 ? dataEnd + 4 : dataEnd;
      if (descriptor + 12 > offset || bytes.readUInt32LE(descriptor + 4) !== compressed ||
          bytes.readUInt32LE(descriptor + 8) !== uncompressed) throw new Error("Excel data descriptor mismatch.");
      dataEnd = descriptor + 12;
    } else if (bytes.readUInt32LE(local + 18) !== compressed || bytes.readUInt32LE(local + 22) !== uncompressed)
      throw new Error("Excel local expansion metadata mismatch.");
    ranges.push({ start: local, end: dataEnd });
    expanded += uncompressed;
    const name = bytes.subarray(offset + 46, offset + 46 + length).toString("utf8");
    if (/vbaProject|(^|\/)\.\.(\/|$)|^[/\\]/i.test(name) || expanded > 24 * 1024 * 1024)
      throw new Error("Macro payload or oversized workbook rejected.");
    // Check the actual inflated size, not merely attacker-controlled ZIP declarations.
    const data = bytes.subarray(dataStart, dataStart + compressed);
    const inflated = method === 8 ? inflateRawSync(data, { maxOutputLength: Math.max(1, uncompressed) }) : data;
    if (inflated.length !== uncompressed) throw new Error("Excel entry expansion mismatch.");
    offset = next;
  }
  if (offset !== end) throw new Error("Excel archive directory mismatch.");
  let cursor = 0;
  for (const range of ranges.sort((a, b) => a.start - b.start)) {
    if (range.start !== cursor) throw new Error("Unindexed or overlapping Excel archive entries.");
    cursor = range.end;
  }
  if (cursor !== bytes.readUInt32LE(end + 16)) throw new Error("Unindexed Excel archive content.");
}

export async function parseSpreadsheet(bytes: Buffer, extension: string): Promise<SheetData[]> {
  const workbook = new ExcelJS.Workbook();
  if (extension === ".xlsx") {
    checkXlsxArchive(bytes);
    await workbook.xlsx.load(bytes as any);
  } else if (extension === ".csv") {
    await workbook.csv.read(Readable.from([bytes]), { sheetName: "CSV" });
  } else throw new Error("Only .xlsx and .csv files are supported.");
  if (!workbook.worksheets.length || workbook.worksheets.length > 10) throw new Error("Choose a workbook with 1–10 sheets.");
  let count = 0, textBytes = 0;
  return workbook.worksheets.map(sheet => {
    if (sheet.rowCount > 5_000 || sheet.columnCount > 100) throw new Error("Workbook exceeds 5,000 rows or 100 columns per sheet.");
    const cells: SheetCell[] = [];
    sheet.eachRow(row => row.eachCell(cell => {
      if (++count > MAX_CELLS) throw new Error("Workbook exceeds 20,000 populated cells.");
      const raw = cell.value;
      let result: unknown = raw;
      let formula: string | undefined;
      if (raw && typeof raw === "object" && ("formula" in raw || "sharedFormula" in raw)) {
        formula = String(("formula" in raw ? raw.formula : raw.sharedFormula) ?? "");
        result = "result" in raw ? raw.result : undefined;
      } else if (raw && typeof raw === "object" && "richText" in raw) result = raw.richText.map(part => part.text).join("");
      else if (raw && typeof raw === "object" && "text" in raw) result = raw.text;
      else if (raw && typeof raw === "object" && "error" in raw) result = raw.error;
      const value = result instanceof Date ? result.toISOString() : result == null ? "" : String(result);
      textBytes += Buffer.byteLength(value) + Buffer.byteLength(formula ?? "");
      if (value.length > 2_000 || (formula?.length ?? 0) > 2_000 || textBytes > 1024 * 1024) throw new Error("Workbook cell text exceeds local bounds.");
      cells.push({ address: cell.address, value,
        ...(typeof result === "number" && Number.isFinite(result) ? { numeric: result } : {}),
        ...(formula !== undefined ? { formula } : {}) });
    }));
    return { name: sheet.name, rowCount: sheet.rowCount, columnCount: sheet.columnCount, cells };
  });
}

if (parentPort && workerData?.spreadsheet === true) {
  parseSpreadsheet(Buffer.from(workerData.bytes), workerData.extension).then(
    sheets => parentPort!.postMessage({ sheets }),
    error => parentPort!.postMessage({ error: error instanceof Error ? error.message : "Workbook parsing failed." }),
  );
}
