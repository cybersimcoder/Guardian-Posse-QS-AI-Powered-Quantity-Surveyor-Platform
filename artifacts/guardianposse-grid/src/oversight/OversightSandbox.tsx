import { useEffect, useRef, useState } from "react";
import { ShieldCheck, Inbox, ClipboardCheck, FileCode2, LockKeyhole, RotateCcw, Download, ArrowRight, CircleHelp } from "lucide-react";
import {
  approvalBlockers, digestRequest, recordDecision, rehearsalReport, requests, SCENARIO_START,
  type Choice, type Decision,
} from "./model";
import "./oversight.css";

export default function OversightSandbox() {
  const [selected, setSelected] = useState(requests[0].id);
  const [digests, setDigests] = useState<Record<string, string>>({});
  const [decisions, setDecisions] = useState<Decision[]>([]);
  const [scenarioAt, setScenarioAt] = useState(SCENARIO_START);
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState("");
  const [digestError, setDigestError] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const reviewGeneration = useRef(0);
  const request = requests.find(item => item.id === selected)!;
  const existing = decisions.find(item => item.requestId === selected);
  const blockers = approvalBlockers(request, scenarioAt);
  const digest = digests[selected];

  useEffect(() => {
    let active = true;
    Promise.all(requests.map(async item => [item.id, await digestRequest(item)] as const))
      .then(entries => { if (active) setDigests(Object.fromEntries(entries)); })
      .catch(() => { if (active) setDigestError(true); });
    return () => { active = false; };
  }, []);

  function choose(id: string) { reviewGeneration.current++; setSelected(id); setReason(""); setNotice(""); }
  async function decide(choice: Choice) {
    if (pending.current) return;
    pending.current = true; setBusy(true);
    const generation = reviewGeneration.current;
    try {
      const currentDigest = await digestRequest(request);
      if (generation !== reviewGeneration.current) throw Error("Review changed; inspect the request again before deciding");
      const decision = recordDecision({
        request, choice, reason, reviewedDigest: digest ?? "",
        currentDigest, scenarioAt, decisions,
      });
      setDecisions(current => current.some(item => item.requestId === decision.requestId)
        ? current : [...current, decision]);
      setNotice(choice === "approve" ? "Approval rehearsal recorded. No execution authorized."
        : choice === "reject" ? "Rejection rehearsal recorded. No execution authorized."
        : "More evidence requested in this rehearsal. No execution authorized.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Decision rehearsal could not be recorded");
    } finally { pending.current = false; setBusy(false); }
  }
  function reset() {
    reviewGeneration.current++;
    setDecisions([]); setReason(""); setScenarioAt(SCENARIO_START);
    setNotice("Rehearsal reset. No persistent record or real service was changed.");
  }
  function download() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(rehearsalReport(decisions, scenarioAt), null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url; link.download = "lsoa-rehearsal-NOT-AN-AUTHORIZATION.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice("Fixture-only rehearsal report downloaded. It is not an execution approval or proof receipt.");
  }
  return (
    <div className="lsoa-shell">
      <aside className="lsoa-sidebar" aria-label="Oversight navigation">
        <a className="lsoa-brand" href="#overview"><span className="lsoa-brand-mark"><ShieldCheck size={24} /></span><span>GUARDIAN POSSE<small>LOCAL SOVEREIGN OPERATOR</small></span></a>
        <div className="lsoa-workspace"><span className="lsoa-dot" /> Sandbox workspace<small>Fixture data · no live connection</small></div>
        <nav>
          <a href="#overview"><ShieldCheck size={18} /> Overview</a>
          <a href="#evidence"><Inbox size={18} /> Evidence inbox <span>{requests.length}</span></a>
          <a href="#review"><ClipboardCheck size={18} /> Human review</a>
          <a href="#isabelle"><FileCode2 size={18} /> Isabelle evidence</a>
          <a href="#gp-rtos"><ShieldCheck size={18} /> GP_RTOS evidence</a>
        </nav>
        <div className="lsoa-side-note"><LockKeyhole size={19} /><strong>Human authority stays explicit.</strong><p>This page cannot contact a Hub, run a proof or execute a repair.</p></div>
        <small className="lsoa-sidebar-footer">GuardianPosse · Nucleus<br />Development rehearsal / v1</small>
      </aside>
      <div className="lsoa-content">
        <header className="lsoa-topbar"><span>Governance / LSOA oversight</span><span className="lsoa-badge amber">FIXTURE REHEARSAL</span></header>
        <main id="overview">
          <section className="lsoa-heading"><div><p className="lsoa-eyebrow">LOCAL SOVEREIGN OPERATOR AGENT</p><h1>Evidence first. Human decision.</h1><p>A single review desk for proposed actions and their supporting evidence.</p></div><button className="lsoa-button secondary" onClick={reset}><RotateCcw size={15} /> Reset rehearsal</button></section>
          <div className="lsoa-boundary"><LockKeyhole size={19} /><div><strong>Sandbox only. Nothing here authorizes execution.</strong><p>Synthetic records, an unauthenticated fixture reviewer and memory-only decisions. No live Hub, security tool, proof runner or production API is connected. Reloading clears decisions.</p></div></div>
          <section className="lsoa-stats" aria-label="Rehearsal summary">
            <article><span>Fixture requests</span><strong>{requests.length.toString().padStart(2, "0")}</strong><small>Synthetic, not live incidents</small></article>
            <article><span>Rehearsal decisions</span><strong>{decisions.length.toString().padStart(2, "0")}</strong><small>No execution authority</small></article>
            <article><span>Live connections</span><strong>00</strong><small>Adapters unavailable</small></article>
            <article><span>Kernel results accepted</span><strong>00</strong><small>No validated receipt loaded</small></article>
          </section>
          <section className="lsoa-clock"><div><strong>Scenario clock</strong><code>{scenarioAt}</code><small>Fixed synthetic time; not evidence of current freshness.</small></div><button className="lsoa-button secondary" onClick={() => {
            reviewGeneration.current++;
            setScenarioAt(current => new Date(Date.parse(current) + 15 * 60_000).toISOString());
            setNotice("Scenario advanced 15 minutes. Expired requests cannot be approved.");
          }}>Advance scenario 15 min</button></section>
          <div className="lsoa-review-grid">
            <section className="lsoa-panel" id="evidence"><div className="lsoa-panel-heading"><div><p className="lsoa-eyebrow">01 / COLLECT</p><h2>Evidence inbox</h2></div><Inbox size={20} /></div>
              <p className="lsoa-panel-intro">Select a fixture to inspect the proposed action and its gaps.</p>
              <div className="lsoa-request-list">{requests.map(item => {
                const recorded = decisions.find(decision => decision.requestId === item.id);
                const blocked = approvalBlockers(item, scenarioAt).length > 0;
                return <button key={item.id} aria-pressed={selected === item.id} className={`lsoa-request ${selected === item.id ? "selected" : ""}`} onClick={() => choose(item.id)}>
                  <span className="lsoa-request-top"><code>{item.id}</code><span className={`lsoa-badge ${recorded ? "neutral" : blocked ? "amber" : "teal"}`}>{recorded ? "DECIDED · FIXTURE" : blocked ? "BLOCKED" : "READY · REHEARSAL"}</span></span>
                  <strong>{item.title}</strong><span>{item.target}</span><small>{item.evidence.filter(e => e.available).length}/{item.evidence.length} fixture references available <ArrowRight size={13} /></small>
                </button>;
              })}</div>
            </section>
            <section className="lsoa-panel" id="review"><div className="lsoa-panel-heading"><div><p className="lsoa-eyebrow">02 / REVIEW</p><h2>Human decision card</h2></div><span className="lsoa-badge neutral">{request.risk.toUpperCase()} RISK · FIXTURE</span></div>
              <h3>{request.title}</h3><dl className="lsoa-details">
                <dt>Proposed action</dt><dd>{request.action}</dd><dt>Exact target</dt><dd>{request.target}</dd>
                <dt>Impact</dt><dd>{request.impact}</dd><dt>Recovery / stop</dt><dd>{request.recovery}</dd>
                <dt>Policy / expiry</dt><dd><code>{request.policy}</code><br />{request.expiresAt} (scenario time)</dd>
              </dl>
              <h4>Supporting evidence</h4><ul className="lsoa-evidence">{request.evidence.map(item => <li key={item.id}><span className={`lsoa-status-dot ${item.available ? "" : "missing"}`} /><div><strong>{item.title}</strong><small>{item.id} · {item.scope}</small></div></li>)}</ul>
              <div className="lsoa-digest"><span>Request SHA-256 · computed locally</span><code>{digest ?? (digestError ? "UNAVAILABLE — review blocked" : "Computing…")}</code><small>Binds this fixture request, not artifact contents, a signature or authenticated approval.</small></div>
              {blockers.length > 0 && <div className="lsoa-blockers"><strong>Approval rehearsal blocked</strong><ul>{blockers.map(blocker => <li key={blocker}>{blocker}</li>)}</ul></div>}
              {existing ? <div className="lsoa-decision-summary"><strong>Recorded: {existing.choice === "approve" ? "APPROVED FOR REHEARSAL ONLY" : existing.choice === "reject" ? "REJECTED · REHEARSAL" : "MORE EVIDENCE REQUESTED"}</strong><p>{existing.reason}</p><small>Authority: none · execution authorized: false</small></div> : <>
                <label className="lsoa-label" htmlFor="review-reason">Rehearsal reason</label><textarea id="review-reason" value={reason} onChange={event => setReason(event.target.value)} maxLength={500} placeholder="Explain the decision using the fixture evidence (10–500 characters)." />
                <small className="lsoa-input-hint">Do not enter credentials or private evidence. Nothing is sent or persisted.</small>
                <div className="lsoa-actions"><button className="lsoa-button primary" disabled={busy || !digest || digestError || blockers.length > 0} onClick={() => void decide("approve")}>Approve rehearsal</button><button className="lsoa-button secondary" disabled={busy || !digest || digestError} onClick={() => void decide("reject")}>Reject rehearsal</button><button className="lsoa-button secondary" disabled={busy || !digest || digestError} onClick={() => void decide("request-evidence")}>Request more evidence</button></div>
              </>}
              <p role="status" aria-live="polite" className="lsoa-notice">{notice}</p>
            </section>
          </div>
          <section className="lsoa-panel lsoa-isabelle" id="isabelle"><div><p className="lsoa-eyebrow">03 / FORMAL EVIDENCE</p><h2>Isabelle status</h2><p>Read-only status. This page has not located or accessed an Isabelle installation.</p></div><span className="lsoa-badge amber">NOT CONNECTED</span>
            <dl><dt>Executable / version</dt><dd>Unavailable · no local adapter</dd><dt>Source checkout</dt><dd>Not established for a proof result</dd><dt>Completed sessions</dt><dd>No validated completion evidence loaded</dd><dt>Acceptance</dt><dd>BLOCKED · source-only and simulated records are not kernel results</dd></dl>
            <div className="lsoa-unavailable"><button disabled className="lsoa-button secondary">Run proofs — unavailable</button><button disabled className="lsoa-button secondary">Restart Hub — unavailable</button><button disabled className="lsoa-button secondary">Connect live Hub — unavailable</button></div>
          </section>
          <section className="lsoa-panel lsoa-isabelle" id="gp-rtos">
            <div><p className="lsoa-eyebrow">04 / RUNTIME EVIDENCE</p><h2>GP_RTOS runtime evidence</h2><p>Source inspected. No harness run or runtime receipt has been loaded or validated here.</p></div>
            <span className="lsoa-badge amber">SOURCE ONLY · NOT CONNECTED</span>
            <dl>
              <dt>GuardianPosse implementation</dt><dd>NC2-LZ77 codec and CRTA receipt-chain C code</dd>
              <dt>Scheduler dependency</dt><dd>MIT-licensed FreeRTOS · GCC/POSIX host simulator, not an independent GuardianPosse kernel</dd>
              <dt>Source references</dt><dd><code>native/gp-rtos-harness/src/gp_nc2.c</code><br /><code>native/gp-rtos-harness/src/gp_crta.c</code><br /><code>native/gp-rtos-harness/demo/gp_rtos_demo.c</code></dd>
              <dt>Runtime receipt boundary</dt><dd>The demo emits scheduler, codec, honesty scope and encode/decode chain records. A committed sample is not a fresh run or an independently verified attestation.</dd>
              <dt>Evidence still required</dt><dd>Exact source revision, build/toolchain manifest, declared host or target, artifact byte hashes, freshness and independently checked receipt-chain integrity.</dd>
              <dt>Acceptance</dt><dd>BLOCKED · runtime execution unverified; target-device qualification, WCET and certification not established</dd>
            </dl>
            <p>Isabelle checks formal proofs. GP_RTOS receipts describe runtime observations. Neither evidence layer substitutes for the other or establishes target-device qualification on its own.</p>
            <div className="lsoa-unavailable"><button disabled className="lsoa-button secondary">Run GP_RTOS harness — unavailable</button><button disabled className="lsoa-button secondary">Import runtime receipts — unavailable</button></div>
          </section>
          <section className="lsoa-footer-panel"><div><CircleHelp size={19} /><p><strong>A review record is not an approval token.</strong><br />Memory learning, threat replay, live evidence intake and service execution remain outside this first slice.</p></div><button className="lsoa-button secondary" onClick={download}><Download size={15} /> Download rehearsal JSON</button></section>
        </main>
        <footer className="lsoa-footer">FIXTURE DATA ONLY <span>·</span> NO EXECUTION AUTHORITY <span>·</span> NO PRODUCTION CONNECTION</footer>
      </div>
    </div>
  );
}
