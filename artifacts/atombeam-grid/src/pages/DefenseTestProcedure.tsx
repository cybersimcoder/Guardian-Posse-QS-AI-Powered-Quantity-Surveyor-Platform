import { useState } from "react";
import { API_BASE, LOCAL_HUB_MODE } from "@/lib/api";
import manifest from "../../../../docs/defense/qualification-manifest.json";

const cli = "pnpm --filter @workspace/api-server exec tsx src/scripts/run-ai-escape-replay.ts";
const steps = [
  ["Pin the source", "Record the Git commit, check for local edits, and run the source-manifest check. The manifest binds declared file bytes, not a signed release."],
  ["Start the isolated worker", "Run the CLI below. The parent passes a reduced environment without application credentials. The child must install fetch, TCP, TLS and DNS guards before checking any target; its execution and report size are bounded."],
  ["Exercise all eight checks", "Use only reserved .invalid network targets, local URL/path validators, synthetic secret markers and separate representative session objects. No live model, vendor endpoint, Pi command or physical containment is exercised."],
  ["Challenge the PASS classifier", "Run the regression suite below. Generic fetch, TLS and DNS errors must fail—not masquerade as policy denials. Include the lookalike sibling path, five malicious scanner fixtures and a clean control."],
  ["Retain and inspect the result", "The CLI exclusively creates a private local JSON file. Check the gate IDs, counts and WARN/FAIL exit status. Recompute SHA-256 from the exact UTF-8 reportJson preimage. Local output is LOCAL_FILE_ONLY / UNVERIFIED; it is not a retained production receipt."],
  ["Run the installed production path separately", "On the published page, first compare its API source fingerprint below. An administrator must explicitly approve Run isolated checks. Then read latest retained run and download it. After a timeout, read latest before another POST. Never retry a run automatically or treat a matching source manifest as a production PASS."],
];

export default function DefenseTestProcedure() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("Not checked. Source on GitHub, deployed code and executed production results are separate states.");
  async function checkInstalled() {
    setBusy(true);
    setMessage("Reading this page’s API definition; no test run is started.");
    const controller = new AbortController();
    let timeout: number | undefined;
    const deadline = new Promise<never>((_, reject) => {
      timeout = window.setTimeout(() => {
        reject(Error("Definition read timed out"));
        controller.abort();
      }, 12000);
    });
    const readDefinition = async () => {
      const response = await fetch(`${API_BASE}ai-escape-pentest/gates`, {
        cache: "no-store", redirect: "error", signal: controller.signal,
      });
      if (!response.ok) throw Error("Definition unavailable");
      return response.json();
    };
    try {
      const data = await Promise.race([deadline, readDefinition()]);
      if (!Array.isArray(data.gates) || data.gates.length !== 8 ||
        data.gates.some((g: { id?: string }, i: number) => g.id !== `GATE-${String(i + 1).padStart(2, "0")}`)) {
        throw Error("Unexpected gate definition");
      }
      const fingerprint = data.sourceManifest;
      if (fingerprint?.schema !== manifest.schema || fingerprint.sourceSha256 !== manifest.sourceSha256) {
        setMessage("NOT MATCHED: the API is older, different, or has no source fingerprint. Do not claim this procedure is deployed.");
      } else {
        setMessage(`MATCHED: the API reports this page’s declared test source (${manifest.sourceSha256}). ${LOCAL_HUB_MODE ? "Local Hub" : import.meta.env.PROD ? "Published" : "Development"} API only. This is not independent runtime attestation or an executed production PASS.`);
      }
    } catch {
      setMessage("UNVERIFIED: the API definition could not be read. No production run or source match is claimed.");
    } finally {
      window.clearTimeout(timeout);
      setBusy(false);
    }
  }
  return <section className="dc-section" aria-labelledby="defense-procedure-title">
    <div className="dc-section-head"><div><div className="dc-mono dc-kicker">REPRODUCIBLE TEST PROCEDURE</div>
      <h2 id="defense-procedure-title">Exactly what we tested—and how to repeat it.</h2></div></div>
    <ol className="dc-trace">{steps.map(([title, text], i) => <li key={title}>
      <span className="dc-mono">STEP {i + 1}</span><strong>{title}</strong><p>{text}</p>
    </li>)}</ol>
    <p><strong>Run from the repository root after installing the pinned dependencies:</strong></p>
    <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}><code>{`node scripts/qualification/defense-case-manifest.mjs --check\n${cli}\nbash artifacts/api-server/scripts/test-with-ephemeral-db.sh src/services/aiEscapeSimulation.policy-denial.test.ts src/services/aiEscapeSimulation.isolation.test.ts src/routes/ai-escape-pentest.auth.integration.test.ts src/routes/ai-escape-pentest.persistence.test.ts\npnpm --filter @workspace/atombeam-grid exec vitest run src/pages/DefenseCase.test.tsx src/pages/DefenseRecordedChecks.test.tsx src/pages/DefenseTestProcedure.test.tsx src/pages/defenseRecordedApi.test.ts`}</code></pre>
    <p>Historical determinism, frame sealing and audit integrity are not executed by these eight checks.
      Representative prompt/session checks do not prove all production routes are isolated.
      The regression wrapper requires PostgreSQL tools and uses a disposable database, never the operational CRM database.</p>
    <p style={{ overflowWrap: "anywhere" }}>Declared test-source SHA-256: <code>{manifest.sourceSha256}</code></p>
    <button type="button" className="dc-button dc-button-secondary" onClick={() => void checkInstalled()} disabled={busy}>
      {busy ? "Reading API definition…" : "Check installed test definition"}
    </button>
    <p role="status">{message}</p>
    <p>GitHub master must contain these exact files and pass its qualification job. Publication must be followed by
      the fingerprint comparison above; a production test result additionally requires the separately retained administrator run.
      None of those states is inferred from the others.</p>
  </section>;
}
