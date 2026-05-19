import type { MpsTimeEntry } from "./api";
import { decimalHours, formatLocalDateTime } from "./format";

function escapeCsv(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  const s = String(value);
  if (s.includes(",") || s.includes("\"") || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function entriesToCsv(entries: MpsTimeEntry[]): string {
  const header = [
    "Date", "Employee", "Project", "Start Time", "End Time",
    "Break (min)", "Duration (hh:mm:ss)", "Hours (decimal)", "Notes",
  ];
  const rows = entries.map(e => {
    const sec = e.durationSeconds ?? 0;
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    const hms = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
    return [
      e.date,
      e.employee?.name ?? e.employeeId,
      e.project?.name ?? `#${e.projectId}`,
      formatLocalDateTime(e.startTime),
      formatLocalDateTime(e.endTime),
      Math.round((e.breakSeconds / 60) * 100) / 100,
      hms,
      decimalHours(sec),
      e.notes ?? "",
    ].map(escapeCsv).join(",");
  });
  return [header.join(","), ...rows].join("\n");
}

export function downloadCsv(filename: string, csv: string): void {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
