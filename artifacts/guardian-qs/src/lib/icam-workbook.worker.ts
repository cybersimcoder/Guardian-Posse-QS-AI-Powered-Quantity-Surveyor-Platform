import { parseIcamXlsx } from "./icam-xlsx-input";

// Large instrument exports are parsed off the UI thread. Terminating this worker
// cancels an in-flight import and releases its raw workbook/configuration bytes.
self.onmessage = async (event: MessageEvent<{ bytes: ArrayBuffer; reviewInvalidChannels?: boolean }>) => {
  try {
    const bytes = event.data.bytes;
    const workbook = await parseIcamXlsx(bytes, event.data.reviewInvalidChannels);
    self.postMessage({ ok: true, workbook });
  } catch (error) {
    self.postMessage({ ok: false, error: error instanceof Error ? error.message : "Workbook could not be parsed." });
  }
};
