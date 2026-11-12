import { useVerigateEvidence } from "./useVerigateOperationalEvidence";
import { parseNativeEvidence, nativeEvidenceDeadline, nativeEvidenceFresh } from "./verigateNativeEvidenceModel";

const messages = {
  anonymous: "Sign in to inspect your enrolled native sources. No anonymous or legacy receipts are promoted.",
  loading: "Re-verifying retained native receipts…",
  forbidden: "Your session cannot read this owner-bound evidence.",
  unavailable: "Native evidence is unavailable. No previous positive result is retained.",
  invalid: "The native evidence response failed validation.",
  stale: "This snapshot expired. Refresh to re-verify the retained evidence.",
  ready: "",
};

export default function VerigateNativeEvidenceCard() {
  const { data, status, refresh } = useVerigateEvidence(
    "verigate/native-evidence", parseNativeEvidence, nativeEvidenceFresh, nativeEvidenceDeadline);
  return <section aria-live="polite" data-testid="section-verigate-native-evidence"
    className="my-8 rounded border border-border bg-card/40 p-6">
    <h2 className="font-serif text-2xl text-foreground">Hub and Pi receipt provenance</h2>
    <p className="my-3 text-sm text-muted-foreground">
      Owner-scoped native readback · Ed25519 re-verification · 30-second refresh.
      Uses existing Pi telemetry and Nucleus Field enrollment; no new device keys are created.
    </p>
    {!data ? <p role={["forbidden", "unavailable", "invalid"].includes(status) ? "alert" : "status"}
      data-testid={`status-verigate-native-${status}`}>{messages[status]}</p> :
      <div className="space-y-4">
        {data.sources.map(source => <div key={source.source} data-testid={`native-source-${source.source}`}>
          <h3 className="font-semibold">{source.source === "pi_telemetry" ? "Enrolled Pi telemetry" : "Nucleus Field (Hub or enrolled node)"}</h3>
          {source.state === "unavailable" ? <p role="alert">Source unavailable; the other source is evaluated independently.</p> :
            source.receipts.length === 0 ? <p>No owner-bound retained receipts were found.</p> :
              <ul className="space-y-2 text-sm">{source.receipts.map(r => <li key={r.receiptId} className="break-words">
                <strong>{r.nodeId}</strong> · receipt {r.receiptId} · sequence {r.sequence}<br />
                Signature / provenance: <strong>{r.signature}</strong> ·
                chain binding: {r.chainBinding.replaceAll("_", " ")} · credential: {r.credentialState} ·
                timestamps: {r.recent ? "recent" : "historical / not currently observed"}<br />
                <span className="text-muted-foreground">Issued {r.issuedAt ?? "unknown"}; retained {r.retainedAt ?? "unknown"}.</span>
              </li>)}</ul>}
        </div>)}
        <p className="text-xs text-muted-foreground" data-testid="text-verigate-native-boundary">{data.boundary}</p>
        <p className="text-xs text-muted-foreground">Snapshot {data.capturedAt}; expires {data.expiresAt}.</p>
      </div>}
    {status !== "anonymous" && <button type="button" onClick={refresh}
      className="mt-4 rounded border border-border px-3 py-2 text-sm hover:bg-muted"
      data-testid="button-refresh-verigate-native">Re-verify native receipts</button>}
    <p className="mt-4 text-xs text-muted-foreground">
      This adapter verifies existing native source evidence, not the legacy evaluation receipt format.
      A matching immediate predecessor is not verification of the complete chain.
      Device enrollment is not physical-host attestation or production acceptance.
    </p>
  </section>;
}
