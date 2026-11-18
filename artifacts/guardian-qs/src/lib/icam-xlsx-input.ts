import readXlsxFile, { readSheetNames } from "read-excel-file/web-worker";
import { parseIcamRows, preflightIcamXlsx } from "./icam-workbook";

/** Shared by the actual import worker and binary-workbook integration tests. */
export async function parseIcamXlsx(bytes: ArrayBuffer, reviewInvalidChannels = false) {
  preflightIcamXlsx(bytes);
  const sheets = await readSheetNames(bytes);
  if (sheets.length !== 1) throw new Error("This adapter expects one iCAM export worksheet; split multi-sheet files explicitly.");
  const rows = await readXlsxFile(bytes, { sheet: 1 });
  return parseIcamRows(rows, sheets[0], { reviewInvalidChannels });
}
