export const MAX_IMPORT_BYTES = 1024 * 1024;
export const MAX_IMPORT_ROWS = 500;
export const CONTACT_CSV_TEMPLATE = "firstName,lastName,email,phone,company,title,stage,tags,notes\r\n";

export function checkImportText(text: string): string {
  if (new Blob([text]).size > MAX_IMPORT_BYTES) {
    throw new Error("Converted contact data exceeds 1 MiB. Use a smaller worksheet.");
  }
  return text;
}

/** Quote every value so commas, quotes, multiline notes and literal strings survive conversion. */
export function worksheetToCsv(rows: readonly (readonly unknown[])[]): string {
  const nonempty = rows.filter(row => row.some(value => value !== null && value !== undefined && String(value).trim() !== ""));
  if (nonempty.length > MAX_IMPORT_ROWS + 1) throw new Error("Import at most 500 contacts at a time.");
  if (nonempty.length === 0) throw new Error("This worksheet is empty. Select a worksheet with contact headers and rows.");
  const columns = nonempty[0].length;
  return checkImportText(nonempty.map(row => Array.from({ length: Math.max(columns, row.length) }, (_, index) => {
    const value = row[index];
    const text = value instanceof Date ? value.toISOString() : String(value ?? "");
    return `"${text.replace(/"/g, '""')}"`;
  }).join(",")).join("\r\n"));
}

function readBuffer(file: File): Promise<ArrayBuffer> {
  if (typeof file.arrayBuffer === "function") return file.arrayBuffer();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(file);
  });
}

export async function excelSheetNames(file: File): Promise<string[]> {
  try {
    const { readSheetNames } = await import("read-excel-file");
    const names = await readSheetNames(await readBuffer(file));
    if (!names.length) throw new Error("No worksheets");
    return names;
  } catch {
    throw new Error("Could not read this Excel workbook. Use a valid, unencrypted .xlsx file.");
  }
}

export async function excelSheetCsv(file: File, sheet: string): Promise<string> {
  let rows;
  try {
    const { default: readXlsxFile } = await import("read-excel-file");
    rows = await readXlsxFile(await readBuffer(file), { sheet });
  } catch {
    throw new Error("Could not read this worksheet. Use a valid, unencrypted .xlsx file.");
  }
  return worksheetToCsv(rows);
}

export function downloadContactTemplate() {
  const url = URL.createObjectURL(new Blob(["\uFEFF", CONTACT_CSV_TEMPLATE], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "guardian-crm-contacts-template.csv";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
