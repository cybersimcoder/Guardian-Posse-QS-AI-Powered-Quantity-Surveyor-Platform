import { API_BASE } from "@/lib/api";

export type RecordedChecks = {
  report: { runId: string; ts: string; totalGates: number; passed: number; failed: number; warned: number;
    overallVerdict: "PASS" | "FAIL" | "WARN"; honesty: string;
    gates: { gateId: string; name: string; verdict: "PASS" | "FAIL" | "WARN"; evidence: string }[] };
  reportSha256: string; sealStatus: "sealed" | "failed";
};
export function parseRecordedChecks(raw: unknown): RecordedChecks | null {
  const d = raw as any;
  if (d?.ran === false && d.persisted === false) return null;
  const report = d?.report ?? d?.lastReport;
  const meta = d?.lastRun ?? d;
  if (!report || (d.accepted !== true && !(d.ran === true && d.persisted === true)) ||
      !/^[a-f0-9]{64}$/.test(meta?.reportSha256 ?? "") ||
      !["sealed", "failed"].includes(meta?.sealStatus) ||
      meta.runId !== report?.runId ||
      typeof report.runId !== "string" || !Number.isFinite(Date.parse(report.ts)) ||
      typeof report.honesty !== "string" || !Array.isArray(report.gates) || report.gates.length !== 8 ||
      !report.gates.every((g: any, i: number) => g.gateId === `GATE-${String(i + 1).padStart(2, "0")}` &&
        typeof g.name === "string" && typeof g.evidence === "string" &&
        ["PASS", "FAIL", "WARN"].includes(g.verdict))) throw Error("Recorded run contract invalid");
  const counts = ["PASS", "FAIL", "WARN"].map(v => report.gates.filter((g: any) => g.verdict === v).length);
  if (report.totalGates !== 8 || report.passed !== counts[0] || report.failed !== counts[1] ||
      report.warned !== counts[2] || report.overallVerdict !== (counts[1] ? "FAIL" : counts[2] ? "WARN" : "PASS"))
    throw Error("Recorded run count mismatch");
  return { report, reportSha256: meta.reportSha256, sealStatus: meta.sealStatus };
}
export async function readRecordedChecks(getToken: () => Promise<string | null>, run = false, signal?: AbortSignal) {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal?.addEventListener("abort", cancel, { once: true });
  if (signal?.aborted) controller.abort();
  let timeout: number | undefined;
  let rejectAbort: () => void = () => {};
  const aborted = new Promise<never>((_, reject) => {
    rejectAbort = () => reject(Error("Recorded checks cancelled"));
    controller.signal.addEventListener("abort", rejectAbort, { once: true });
  });
  const deadline = new Promise<never>((_, reject) => {
    timeout = window.setTimeout(() => {
      reject(Error("Recorded checks timed out; read latest before retrying a run."));
      controller.abort();
    }, run ? 45000 : 12000);
  });
  const work = async () => {
    if (controller.signal.aborted) throw Error("Recorded checks cancelled");
    const token = await getToken();
    if (controller.signal.aborted) throw Error("Recorded checks cancelled");
    if (!token) throw Error("An authorized administrator session is required.");
    const response = await fetch(`${API_BASE}ai-escape-pentest/${run ? "run" : "status"}`, {
      method: run ? "POST" : "GET", credentials: "omit", cache: "no-store",
      headers: { Authorization: `Bearer ${token}` }, redirect: "error", signal: controller.signal,
    });
    if (!response.ok) throw Error(`Recorded checks unavailable (HTTP ${response.status}).`);
    if (!/^application\/json(?:;|$)/i.test(response.headers.get("content-type") ?? ""))
      throw Error("Recorded checks source did not return JSON.");
    return parseRecordedChecks(await response.json());
  };
  try {
    return await Promise.race([deadline, aborted, work()]);
  } finally {
    window.clearTimeout(timeout);
    signal?.removeEventListener("abort", cancel);
    controller.signal.removeEventListener("abort", rejectAbort);
  }
}
