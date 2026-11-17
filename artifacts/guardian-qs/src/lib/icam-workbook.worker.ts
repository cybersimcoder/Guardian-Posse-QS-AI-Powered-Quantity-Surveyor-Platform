import readXlsxFile, { readSheetNames } from "read-excel-file/web-worker";
import { parseIcamRows, preflightIcamXlsx } from "./icam-workbook";

// Large instrument exports are parsed off the UI thread. Terminating this worker
// cancels an in-flight import and releases its raw workbook/configuration bytes.
self.onmessage = async (event: MessageEvent<{ bytes: ArrayBuffer; reviewInvalidChannels?: boolean }>) => {
  try {
    const bytes = event.data.bytes;
    preflightIcamXlsx(bytes);
    const sheets = await readSheetNames(bytes);
    if (sheets.length !== 1) throw new Error("This adapter expects one iCAM export worksheet; split multi-sheet files explicitly.");
    const rows = await readXlsxFile(bytes, { sheet: 1 });
    const workbook = parseIcamRows(rows, sheets[0], { reviewInvalidChannels: event.data.reviewInvalidChannels });
    self.postMessage({ ok: true, workbook });
  } catch (error) {
    self.postMessage({ ok: false, error: error instanceof Error ? error.message : "Workbook could not be parsed." });
  }
};
