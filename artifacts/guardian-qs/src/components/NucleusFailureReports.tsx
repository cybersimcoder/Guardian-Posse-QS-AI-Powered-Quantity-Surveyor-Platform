import type { FailureReport } from "@/lib/nucleusFailureReports";
import type { NucleusLiveRun } from "@/lib/nucleusLiveMeasurements";

const measured = (n: number | null, unit: string) => n === null ? "UNMEASURED" : `${n.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${unit}`;
export function NucleusFailureReports({ reports, loadError, lastLive }: {
  reports: FailureReport[]; loadError: string | null; lastLive?: NucleusLiveRun;
}) {
  return <section aria-label="Nucleus and PCM failure reports" className="space-y-3 border-t border-slate-800 pt-4 text-xs text-slate-300">
    <h3 className="font-semibold text-amber-300">Nucleus + PCM failure reports</h3>
    <p className="text-[11px] text-slate-400">
      Created automatically from actual codec failures. Authenticated API failures are retained server-side;
      browser transport and validation failures are submitted separately. No raw payloads or session tokens are stored.
      Failed operations do not establish throughput, exact restoration or PCM acceptance.
    </p>
    {loadError && <p role="status" className="text-amber-300">{loadError}</p>}
    {!reports.length && <p>No failure reports in this account’s current view.</p>}
    {reports.map(report => {
      const o = report.document.observation;
      return <details key={o.attemptId} className="rounded border border-slate-700 p-3">
        <summary className="cursor-pointer">{o.operation} · {o.source} · {o.errorCode} · {report.retention}</summary>
        <div className="mt-2 space-y-1 break-words">
          <p>Report: {o.attemptId} · Recorded: {report.recordedAt ?? "not confirmed"}</p>
          <p>Origin: {report.document.provenance} · Codec: {o.codec} · Stage: {o.stage} · HTTP: {o.httpStatus ?? "not observed"}</p>
          <p>Observed duration: {measured(o.durationMs, "ms")} · Input: {measured(o.inputBytes, "B")} · Payload: {measured(o.payloadBytes, "B")}</p>
          <p>Reported-size savings: {measured(report.document.netPayloadSavingsPercent, "%")} — not verified restoration or wire savings.</p>
          <p>Completed processing rate: UNMEASURED · Roundtrip: FAILED_OR_UNVERIFIED · PCM acceptance: UNVERIFIED</p>
          <p className="break-all">Input SHA-256: {o.inputSha256 ?? "UNMEASURED"}<br />Payload SHA-256: {o.payloadSha256 ?? "UNMEASURED"}</p>
          <p className="text-slate-400">Checksum: {report.document.checksumSha256 ?? "not generated"}. A checksum is not a signature or PCM approval. Unconfirmed reports may still have reached the server.</p>
          <a className="inline-block pt-2 text-cyan-300 underline" download={`nucleus-pcm-failure-${o.attemptId}.json`}
            href={`data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify(report, null, 2))}`}>Download failure report JSON</a>
        </div>
      </details>;
    })}
    {lastLive && <p className="text-[11px] text-slate-400">
      Last verified live result—separate from these failures: {lastLive.receivedAt};
      input {measured(lastLive.inputBytes, "B")}, full payload {measured(lastLive.applicationBytes, "B")},
      API-inclusive rate {measured(lastLive.effectiveInputBytesPerSecond, "B/s")},
      net payload savings {measured(lastLive.netPayloadSavingsPercent, "%")}.
      Encoder {lastLive.encoderReference}; decoder {lastLive.decoderReference}; PCM acceptance UNVERIFIED.
    </p>}
  </section>;
}
