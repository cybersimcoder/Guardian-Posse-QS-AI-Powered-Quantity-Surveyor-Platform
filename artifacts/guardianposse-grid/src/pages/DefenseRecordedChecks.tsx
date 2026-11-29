import { useEffect, useRef, useState } from "react";
import { useAuth } from "@clerk/react";
import { getVerifiedLocalOperatorToken } from "@workspace/api-client-react";
import { API_BASE, LOCAL_HUB_MODE } from "@/lib/api";
import { readRecordedChecks, type RecordedChecks } from "./defenseRecordedApi";

const localToken = () => getVerifiedLocalOperatorToken(API_BASE);
export default function DefenseRecordedChecks() {
  return LOCAL_HUB_MODE ? <RecordedPanel getToken={localToken} /> : <HostedPanel />;
}
function HostedPanel() {
  const { getToken, userId } = useAuth();
  return <RecordedPanel key={userId ?? "anonymous"} getToken={getToken} />;
}
export function RecordedPanel({ getToken }: { getToken: () => Promise<string | null> }) {
  const [result, setResult] = useState<RecordedChecks | null>(null);
  const [approved, setApproved] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const requestController = useRef<AbortController | null>(null);
  useEffect(() => () => requestController.current?.abort(), []);
  const [message, setMessage] = useState("Read a retained run or approve an isolated rerun. No run starts automatically.");
  async function execute(run: boolean) {
    if (pending.current || run && !approved) return;
    pending.current = true;
    const controller = new AbortController();
    requestController.current = controller;
    setBusy(true); setResult(null);
    try {
      const value = await readRecordedChecks(getToken, run, controller.signal);
      if (controller.signal.aborted) return;
      setResult(value);
      setMessage(value ? "Retained administrator-scoped application-layer result." : "No retained run is available.");
    } catch {
      if (controller.signal.aborted) return;
      setMessage(run ? "Run not acknowledged or access denied. Outcome is unverified; read latest before trying again." :
        "Retained results unavailable or administrator access denied.");
    } finally {
      pending.current = false;
      if (!controller.signal.aborted) { setBusy(false); setApproved(false); }
    }
  }
  function download() {
    if (!result) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(result, null, 2)], { type: "application/json" }));
    const a = document.createElement("a"); a.href = url; a.download = `${result.report.runId}-recorded-checks.json`;
    a.click(); URL.revokeObjectURL(url);
  }
  return <section className="dc-section" aria-labelledby="recorded-checks-title">
    <div className="dc-section-head"><div><div className="dc-mono dc-kicker">RECORDED FINDINGS / ISOLATED CHECKS</div>
      <h2 id="recorded-checks-title">Historical report and current verification.</h2></div></div>
    <p>The supplied July 24, 2026 report records run GP-AISIM-20260724-001 and reports 10/10 gates passed.
      This is historical reported evidence, not an independently reverified ten-gate run.</p>
    <p>Its findings cover egress (8 vectors), credential isolation (3), filesystem traversal (7),
      output exfiltration (4), webhook destinations (9), DNS (3), session isolation (2),
      determinism (score 1.0), frame tampering (2), and audit integrity (2).</p>
    <p>The maintained harness runs eight narrower synthetic checks. Historical filesystem G03 maps
      to current GATE-04; webhook G05 to GATE-06; DNS G06 to GATE-07; session G07 to GATE-08.
      Historical determinism, frame sealing and audit integrity are not rerun by this harness.
      Counts are not a like-for-like improvement score.</p>
    <p>Current safeguards include a secret-free isolated child, bounded execution, explicit policy-denial
      checks including TLS, scanner negative controls, and delimiter-safe filesystem containment. A generic connection error is
      not a policy PASS. A SHAKE hash alone is not a post-quantum signature, and a hash chain alone
      does not prove WORM storage, physical isolation, or prevention of a vendor incident.</p>
    <p>Nucleus is Guardian Posse’s independently owned compression engine. The July relay draft used the
      wrong product name and obsolete library paths. Its historical HTML/check-in failures and
      configuration-based “live” test do not prove present receiver admission.
      Read relay telemetry separately; credentials, receiver identity and keys are not changed here.</p>
    <div className="dc-recorded-actions">
      <button type="button" className="dc-button dc-button-secondary" onClick={() => void execute(false)} disabled={busy}>Read latest retained run</button>
      <button type="button" className="dc-button" onClick={() => void execute(true)} disabled={busy || !approved}>Run isolated checks</button>
      <button type="button" className="dc-button dc-button-secondary" disabled={!result || busy} onClick={download}>Download recorded findings</button>
    </div>
    <label className="dc-recorded-approval"><input type="checkbox" checked={approved} disabled={busy} onChange={e => setApproved(e.target.checked)} />
      {" "}I approve an isolated synthetic run, without live targets or device commands. Administrator authority is checked by the server.</label>
    <p role="status">{busy ? "Checking… No automatic retry." : message}</p>
    {result && <div data-testid="recorded-check-results">
      <p><strong>{result.report.overallVerdict}</strong> · {result.report.passed}/{result.report.totalGates} passed ·
        {" "}{result.report.failed} failed · {result.report.warned} warned · {result.report.ts}</p>
      <p className="dc-recorded-metadata">Seal record: {result.sealStatus}; not independent signature verification. Report checksum: {result.reportSha256}</p>
      <ol className="dc-trace">{result.report.gates.map(g => <li key={g.gateId}>
        <span className="dc-mono">{g.gateId}</span><strong>{g.name} · {g.verdict}</strong><p>{g.evidence}</p>
      </li>)}</ol><p>{result.report.honesty}</p>
    </div>}
  </section>;
}
