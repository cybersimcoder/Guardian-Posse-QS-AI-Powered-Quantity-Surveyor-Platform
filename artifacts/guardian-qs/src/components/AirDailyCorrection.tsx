import { useState } from "react";
import { parseDailyNumber, type AirDailyAdjustment } from "@/lib/air-daily-adjustments";
import type { AirSummary } from "@/lib/air-monitoring";

export function AirDailyCorrection({ row, original, sourceSha256, onCommit, onClose }: {
  row: AirSummary; original: AirSummary; sourceSha256: string;
  onCommit: (edit: AirDailyAdjustment) => void; onClose: () => void;
}) {
  const [channel, setChannel] = useState<"alpha" | "beta">("alpha");
  const [text, setText] = useState(row.alpha === null ? "" : String(row.alpha));
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const commit = (restore = false) => {
    try {
      if (reason.trim().length < 3 || reason.trim().length > 500) throw Error("Enter a correction reason of 3–500 characters.");
      const value = restore ? original[channel] : parseDailyNumber(text);
      onCommit({ date: row.date, location: row.location, channel, previousValue: row[channel], value,
        reason: reason.trim(), recordedAt: new Date().toISOString(), sourceSha256 });
      onClose();
    } catch (e) { setError(e instanceof Error ? e.message : "Correction was not applied."); }
  };
  return <section className="mt-3 rounded-lg border border-cyan-500/50 bg-[#04101b] p-4" aria-label="Edit daily reporting value">
    <h3 className="font-semibold">Correct daily reporting value · {row.date} · {row.location}</h3>
    <p className="mt-1 text-xs text-slate-400">Imported samples remain unchanged. Corrections update the table, period means, charts and report, with a retained before/after trail. They do not change sample counts or coverage and are not independent approval.</p>
    <div className="mt-3 grid gap-3 sm:grid-cols-3">
      <label className="text-sm">Channel<select aria-label="Correction channel" className="mt-1 w-full rounded border bg-[#071827] p-2" value={channel}
        onChange={e => { const c = e.target.value as "alpha" | "beta"; setChannel(c); setText(row[c] === null ? "" : String(row[c])); }}>
        <option value="alpha">Alpha (DAC-h)</option><option value="beta">Beta (DAC-h)</option></select></label>
      <label className="text-sm">Daily reporting value<input aria-label="Corrected daily value" inputMode="decimal" className="mt-1 w-full rounded border bg-[#071827] p-2" value={text} onChange={e => setText(e.target.value)} /></label>
      <p className="self-center text-xs">Calculated original: {original[channel] ?? "Missing"}<br />Current reporting value: {row[channel] ?? "Missing"}</p>
    </div>
    <label className="mt-3 block text-sm">Reason for correction<textarea aria-label="Correction reason" maxLength={500} className="mt-1 w-full rounded border bg-[#071827] p-2" value={reason} onChange={e => setReason(e.target.value)} /></label>
    {error && <p role="alert" className="mt-2 text-sm text-amber-300">{error}</p>}
    <div className="mt-3 flex flex-wrap gap-3 text-sm">
      <button type="button" className="rounded bg-cyan-300 px-3 py-2 text-slate-950" onClick={() => commit()}>Apply daily correction</button>
      <button type="button" className="rounded border px-3 py-2" onClick={() => commit(true)}>Restore calculated value</button>
      <button type="button" className="rounded border px-3 py-2" onClick={onClose}>Cancel correction</button>
    </div>
  </section>;
}
