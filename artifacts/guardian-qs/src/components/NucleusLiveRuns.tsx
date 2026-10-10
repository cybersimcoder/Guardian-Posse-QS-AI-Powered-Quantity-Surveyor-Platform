import type { NucleusLiveRun } from "@/lib/nucleusLiveMeasurements";

const value = (number: number | null, unit: string) => number === null
  ? "UNMEASURED" : `${number.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${unit}`;

export function NucleusLiveRuns({ runs }: { runs: NucleusLiveRun[] }) {
  return (
    <section aria-label="Live Mac throughput and governance" className="space-y-2 border-t border-slate-800 pt-4">
      <h3 className="text-sm font-semibold text-cyan-300">Live Mac throughput and governance</h3>
      <p className="text-[11px] text-slate-400">
        Latest 10 verified results or failed requests, held in this page only—not a retained audit ledger.
        Duration covers the API request through response and roundtrip checks, excluding session acquisition.
        Effective input rate is verified input bytes divided by that duration, not network capacity or codec-only throughput.
        Full application payload includes retained raw bytes; expansion is reported as negative savings.
      </p>
      {!runs.length ? <p role="status" className="text-xs text-slate-400">
        No live Mac measurements yet. Manual examples and API health are not live throughput evidence.
      </p> : (
        <div className="overflow-x-auto">
          <table className="min-w-[920px] w-full text-left text-[10px] text-slate-300">
            <caption className="sr-only">Browser-observed live Mac capture attempts, newest first</caption>
            <thead className="text-slate-400">
              <tr>{["Observed (browser UTC)", "Roundtrip", "Input / full payload", "API duration",
                "Effective input rate", "Net payload savings", "Source receipt references", "PCM acceptance"].map(label =>
                <th key={label} scope="col" className="p-2 align-top">{label}</th>)}</tr>
            </thead>
            <tbody>{runs.map((run, index) => (
              <tr key={`${run.receivedAt}:${index}`} className="border-t border-slate-800">
                <td className="p-2 align-top">{run.receivedAt}</td>
                <td className="p-2 align-top">{run.outcome === "VERIFIED_ROUNDTRIP" ? "Verified" : "Failed / unverified"}</td>
                <td className="p-2 align-top">{value(run.inputBytes, "B")} / {value(run.applicationBytes, "B")}</td>
                <td className="p-2 align-top">{value(run.elapsedMs, "ms")}</td>
                <td className="p-2 align-top">{value(run.effectiveInputBytesPerSecond, "B/s")}</td>
                <td className="p-2 align-top">{value(run.netPayloadSavingsPercent, "%")}</td>
                <td className="p-2 align-top max-w-48 break-all">
                  Encoder: {run.encoderReference ?? "not verified"}<br />
                  Decoder: {run.decoderReference ?? "not verified"}
                </td>
                <td className="p-2 align-top text-amber-300">{run.pcmAcceptance}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      <p className="text-[11px] text-slate-500">
        Receipt references do not prove receiver retention or PCM approval.
        Browser receipt time does not prove sensor freshness. Account changes and page exit clear this history.
        Cancelled browser work is not a server execution receipt.
      </p>
    </section>
  );
}
