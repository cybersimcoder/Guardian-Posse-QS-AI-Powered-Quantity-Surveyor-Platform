import { useMemo, useState } from "react";
import { readableNativeLogs, type ReadableNativeLog } from "@/lib/nativeLogReadability";

const LEVEL_STYLE: Record<ReadableNativeLog["level"], { label: string; cls: string }> = {
  error: { label: "Error", cls: "border-red-500/60 text-red-200 bg-red-950/40" },
  warning: { label: "Warning", cls: "border-amber-500/60 text-amber-200 bg-amber-950/30" },
  information: { label: "Information", cls: "border-sky-600/60 text-sky-200 bg-sky-950/30" },
  unclassified: { label: "Unclassified", cls: "border-slate-600 text-slate-300 bg-slate-900" },
};

/** Local-only presentation of an already-read excerpt. Nothing here leaves the browser. */
export function NativeReadableLogs({ content }: { content: string }) {
  const entries = useMemo(() => readableNativeLogs(content), [content]);
  const [level, setLevel] = useState<"all" | ReadableNativeLog["level"]>("all");
  const shown = level === "all" ? entries : entries.filter(entry => entry.level === level);
  if (!entries.length) return <p className="mt-3 text-sm text-slate-400">The selected file exists but has no retained entries yet.</p>;
  return <div className="mt-3 space-y-3">
    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
      <label>Show
        <select aria-label="Filter readable entries by level" data-testid="select-native-level" value={level}
          onChange={event => setLevel(event.target.value as typeof level)}
          className="ml-2 rounded border border-slate-600 bg-slate-950 p-1.5 text-slate-200">
          <option value="all">All levels ({entries.length})</option>
          {(["error", "warning", "information", "unclassified"] as const).map(key =>
            <option key={key} value={key}>{LEVEL_STYLE[key].label} ({entries.filter(e => e.level === key).length})</option>)}
        </select>
      </label>
      <span>Newest excerpt line first. Line numbers refer to this bounded excerpt only, not the whole file.</span>
    </div>
    {!shown.length && <p className="text-sm text-slate-400">No entries in this excerpt match the selected level.</p>}
    <ol aria-label="Readable native log entries" className="max-h-[60vh] space-y-2 overflow-auto pr-1">
      {shown.map(entry => <li key={entry.line} data-testid={`row-native-${entry.line}`} className="rounded-lg border border-slate-700 bg-slate-950/70 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded border px-1.5 py-0.5 text-[11px] font-semibold ${LEVEL_STYLE[entry.level].cls}`}>{LEVEL_STYLE[entry.level].label}</span>
          <h3 className="font-sans text-sm font-semibold tracking-normal">{entry.title}</h3>
          <span className="ml-auto font-mono text-[11px] text-slate-500">Excerpt line {entry.line}</span>
        </div>
        <p className="mt-1 text-sm text-slate-300">{entry.summary}</p>
        <p className="mt-1 text-xs text-slate-400">Source time: {entry.sourceTime ?? "not stated in the entry (no time is inferred)"}</p>
        <details className="mt-2">
          <summary className="cursor-pointer text-xs text-sky-300">Original entry</summary>
          <pre className="mt-1 overflow-auto whitespace-pre-wrap break-words rounded bg-slate-900 p-2 font-mono text-[11px]">{entry.raw}</pre>
        </details>
      </li>)}
    </ol>
  </div>;
}
