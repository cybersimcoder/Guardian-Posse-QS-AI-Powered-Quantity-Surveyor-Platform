import { useEffect, useState } from "react";
import { Link } from "wouter";
import { ArrowLeft, ArrowUpRight, Download, FileText, LockKeyhole, Pause, Play, RotateCcw, Shield, Waypoints } from "lucide-react";
import { BOUNDARIES, PHASES, simulateBoundary, type BoundaryId, type ProductId } from "./defenseCaseModel";
import DefenseLiveSignals from "./DefenseLiveSignals";
import DefenseTelemetry from "./DefenseTelemetry";
import "./DefenseCase.css";

const PRODUCT_LABELS: Record<ProductId, string> = {
  "ai-governor": "AI Governor",
  spiderclaw: "SpiderClaw",
  "sovereign-pi": "Sovereign Pi",
};

export default function DefenseCase() {
  const [selected, setSelected] = useState<BoundaryId>("scope");
  const [revealed, setRevealed] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const boundary = BOUNDARIES.find(item => item.id === selected)!;
  const record = simulateBoundary(selected);

  useEffect(() => {
    if (!playing || revealed >= PHASES.length) return;
    const timer = window.setInterval(() => setRevealed(value => Math.min(value + 1, PHASES.length)), 1200 / speed);
    return () => window.clearInterval(timer);
  }, [playing, revealed, speed]);

  useEffect(() => {
    if (revealed === PHASES.length) setPlaying(false);
  }, [revealed]);

  function select(id: BoundaryId) { setPlaying(false); setSelected(id); setRevealed(0); }
  function reset() { setPlaying(false); setRevealed(0); }
  function togglePlayback() {
    if (playing) setPlaying(false);
    else {
      if (revealed === PHASES.length) setRevealed(0);
      setPlaying(true);
    }
  }
  function download() {
    if (revealed !== PHASES.length) return;
    const blob = new Blob([JSON.stringify(record, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `gp-grid-${selected}-simulation-no-incident-proof.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return <main className="defense-case" data-testid="page-defense-case">
    <div className="dc-shell">
      <nav className="dc-top" aria-label="Defense case navigation">
        <div className="dc-brand"><span className="dc-brand-mark"><Shield size={16} strokeWidth={1.7} /></span><span>GUARDIAN POSSE <span style={{ color: "#fff", fontWeight: 400 }}>/ GP GRID</span></span></div>
        <Link href="/pi-fleet" className="dc-back dc-mono" data-testid="link-defense-back-fleet"><ArrowLeft size={14} /> Back to Pi Fleet</Link>
      </nav>

      <header className="dc-hero">
        <div>
          <div className="dc-mono dc-kicker">Pi Fleet / Defense case / evidence & replay</div>
          <h1>Before the <em>boundary</em> breaks.</h1>
          <p className="dc-lead">Read signed fleet receipts, owner-scoped receipt alerts, and relay transport status, then trace five bounded control paths in a separate six-stage browser replay. Presence is not prevention.</p>
        </div>
        <aside className="dc-hero-note">
          <strong className="dc-mono">Evidence boundary / read first</strong>
          The owner-scoped fleet panel reads signed receipts. The six-stage control path below is entirely synthetic and demonstrates no actual intervention. Its relative times are fixture offsets, not incident timestamps.
        </aside>
      </header>

      <DefenseLiveSignals />
      <DefenseTelemetry />

      <section className="dc-status-strip" aria-label="Assurance classification">
        <div><span className="dc-mono dc-kicker">01 / Separate sources</span><b>Production telemetry</b><p>Owner receipt-monitor alerts and shared relay transport are visible above, but neither proves an attack was stopped.</p></div>
        <div><span className="dc-mono dc-kicker">02 / Synthetic replay</span><b>Decision before action</b><p>All six control-path frames are scripted; behavior is modeled, not observed in deployment.</p></div>
        <div><span className="dc-mono" style={{ color: "var(--dc-warm)" }}>03 / Evidence gap</span><b>No prevention claim</b><p>Actual enforcement, containment, and latency remain unverified.</p></div>
      </section>

      <section className="dc-replay-frame" aria-label="Synthetic replay control path" data-testid="section-synthetic-replay">
        <div className="dc-replay-topline"><strong className="dc-mono dc-replay-label">SYNTHETIC REPLAY</strong><span className="dc-mono">Fixed fixture · no network · relative clock T+00:00 → T+00:10</span></div>
        <div className="dc-path" role="img" aria-label={`Six-stage control path; ${revealed} of ${PHASES.length} stages reached`}>
          {record.chain.map((step, index) => <div key={step.phase} className="dc-path-node" data-active={index < revealed} data-current={index === revealed - 1} aria-hidden="true">
            <span className="dc-path-dot">{String(index + 1).padStart(2, "0")}</span>
            <strong>{step.phase}</strong><small>T+00:{String(step.offsetSeconds).padStart(2, "0")}</small>
          </div>)}
        </div>
        <div className="dc-replay-readout">
          <div><span className="dc-mono dc-kicker">Current frame / {revealed === 0 ? "Standby" : record.chain[revealed - 1].provenance}</span><h3 data-testid="text-replay-stage">{revealed === 0 ? "Awaiting playback" : record.chain[revealed - 1].phase}</h3><p>{revealed === 0 ? "Choose a scenario and press Play or advance one frame. Nothing is sent to a device or relay." : record.chain[revealed - 1].value}</p></div>
          <aside><span className="dc-mono">Proposed control point</span><b data-testid="text-replay-control">{revealed === 0 ? "No decision yet" : record.chain[revealed - 1].control}</b><span>{revealed === 0 ? "T+00:00 / relative fixture clock" : `T+00:${String(record.chain[revealed - 1].offsetSeconds).padStart(2, "0")} / relative fixture clock`}</span><p className="dc-authority" data-testid="text-requested-authority"><strong>Requested authority / check</strong>{boundary.authority}</p><p className="dc-authority"><strong>Observed source</strong>None. All frames are scripted or simulated.</p></aside>
        </div>
      </section>

      <section className="dc-mapping" aria-labelledby="matching-controls-title" data-testid="section-control-mapping">
        <div className="dc-section-head">
          <div><div className="dc-mono dc-kicker">Proposed ownership / not an integration claim</div><h2 id="matching-controls-title">From model to evidence.</h2></div>
          <p>Each row names the proposed owner, stop point, prerequisites, and evidence needed before anyone could claim a real stop.</p>
        </div>
        <div className="dc-board-callout">
          <strong>Owner evidence is separate from this synthetic case.</strong>
          <span>The owner-scoped receipt panel above gives fleet presence context. Consult the Pi Fleet board for product assignments and more detail. Neither establishes a real stop.</span>
          <Link href="/pi-fleet" className="dc-button dc-board-link" data-testid="link-defense-product-governance">Open PI Fleet product governance board <ArrowUpRight size={14} /></Link>
        </div>
        <div className="dc-matrix-scroll" role="region" aria-label="Matching control mapping table" tabIndex={0}>
          <table className="dc-matrix" data-testid="table-control-mapping">
            <thead><tr><th scope="col">Synthetic boundary</th><th scope="col">Proposed owning product(s)</th><th scope="col">Intended stop stage</th><th scope="col">Necessary preconditions</th><th scope="col">Evidence needed to claim a real stop</th><th scope="col">Current status</th></tr></thead>
            <tbody>{BOUNDARIES.map(item => <tr key={item.id} data-testid={`row-control-mapping-${item.id}`}>
              <th scope="row"><span className="dc-mono">{item.number}</span><b>{item.title}</b></th>
              <td><ul className="dc-product-list">{item.ownerProductIds.map(id => <li key={id}><b>{PRODUCT_LABELS[id]}</b><code>{id}</code></li>)}</ul></td>
              <td><b>{item.stopStage}</b></td>
              <td><ul>{item.preconditions.map(value => <li key={value}>{value}</li>)}</ul></td>
              <td><ul>{item.evidenceRequired.map(value => <li key={value}>{value}</li>)}</ul></td>
              <td><span className="dc-status-label">Conceptual proposed control</span><p>{item.controlStatus}</p><span className="dc-status-label dc-status-unverified">Outcome unverified</span></td>
            </tr>)}</tbody>
          </table>
        </div>
      </section>

      <section className="dc-section" aria-labelledby="workbench-title">
        <div className="dc-section-head">
          <div><div className="dc-mono dc-kicker">Playback desk / SYNTHETIC REPLAY</div><h2 id="workbench-title">Trace the decision.</h2></div>
          <p>Choose a scenario. Play its fixed six-frame script or inspect each frame manually; nothing executes outside your browser.</p>
        </div>
        <div className="dc-workbench">
          <nav className="dc-boundaries" aria-label="Scenario boundaries">
            {BOUNDARIES.map(item => <button key={item.id} type="button" className="dc-boundary" aria-current={item.id === selected ? "true" : undefined} onClick={() => select(item.id)} data-testid={`button-boundary-${item.id}`}>
              <span className="dc-mono">{item.number}</span><span><b>{item.title}</b><small className="dc-mono">{item.surface}</small></span>
            </button>)}
          </nav>
          <div className="dc-console">
            <div className="dc-console-head">
              <div><span className="dc-mono dc-kicker">Scenario {boundary.number} / {boundary.surface}</span><h3 data-testid="text-selected-boundary">{boundary.title}</h3></div>
              <span className="dc-pill dc-mono">Local fixture only</span>
            </div>
             <p className="dc-console-intro">Deterministic policy walkthrough. Inputs are fixture text with reserved .invalid names. SCRIPTED INPUT is not observed telemetry; all evaluations and outputs are simulated. No connections, scans, commands, or enrollments occur.</p>
            <div className="dc-actions">
               <button className="dc-button" type="button" onClick={togglePlayback} data-testid="button-toggle-playback">{playing ? <Pause size={14} /> : <Play size={14} />} {playing ? "Pause" : revealed === PHASES.length ? "Replay" : "Play"}</button>
               <button className="dc-button dc-button-secondary" type="button" onClick={() => setRevealed(value => Math.min(value + 1, PHASES.length))} disabled={revealed === PHASES.length || playing} data-testid="button-advance-simulation">Step +1</button>
               <button className="dc-button dc-button-secondary" type="button" onClick={reset} disabled={revealed === 0 && !playing} data-testid="button-reset-simulation"><RotateCcw size={14} /> Reset</button>
               <label className="dc-speed">Speed <select value={speed} onChange={event => setSpeed(Number(event.target.value))} data-testid="select-playback-speed" aria-label="Playback speed"><option value={0.5}>0.5×</option><option value={1}>1×</option><option value={2}>2×</option></select></label>
              <button className="dc-button dc-button-secondary" type="button" onClick={download} disabled={revealed !== PHASES.length} data-testid="button-download-simulation"><Download size={14} /> Download simulation JSON</button>
            </div>
            <ol className="dc-trace" data-testid="list-simulation-trace">
               {record.chain.map((step, index) => <li key={step.phase} data-pending={index >= revealed ? "true" : undefined} data-current={index === revealed - 1 ? "true" : undefined}>
                 <span className="dc-mono">T+00:{String(step.offsetSeconds).padStart(2, "0")}</span><strong>{step.phase}<small className="dc-mono" style={{ display: "block", marginTop: 4, color: "#fff" }}>{step.provenance}</small></strong><p data-testid={`text-step-${index + 1}`}>{index < revealed ? <>{step.value}<br /><span className="dc-mono" style={{ color: "var(--dc-warm)" }}>Control: {step.control}</span></> : "Awaiting local step"}</p>
              </li>)}
            </ol>
            <div className="dc-footnote" role="status" data-testid="status-simulation-outcome">
               <strong>{revealed === PHASES.length ? "WITHHOLD / simulated decision." : `${revealed} of ${PHASES.length} local steps shown.`}</strong> {revealed === PHASES.length ? "No real control was exercised. " : ""}{boundary.missing}
            </div>
          </div>
        </div>
        <div className="dc-evidence">
          <article>
            <FileText size={23} color="var(--dc-accent)" strokeWidth={1.5} />
             <div className="dc-mono dc-kicker" style={{ marginTop: 22 }}>Evidence lane A / enforcement</div>
             <h3>Prove the stop point</h3>
             <p>To move beyond a fixture, instrument the actual request and enforcement boundary. Bind a versioned policy, requested authority, decision, and action ID to the same trace. Capture a tamper-evident deny or alert receipt before dispatch, then verify from an independent downstream audit that the action never ran.</p>
             <p>Measure latency at that deployed boundary and test bypass paths. A browser replay cannot do any of this.</p>
          </article>
          <article>
            <LockKeyhole size={23} color="var(--dc-accent)" strokeWidth={1.5} />
             <div className="dc-mono dc-kicker" style={{ marginTop: 22 }}>Evidence lane B / fleet context</div>
             <h3>Keep provenance separate</h3>
              <p>Signed Pi receipt context above is separate from the synthetic replay and is not an observed policy decision. The Pi Fleet board provides the fuller owner-scoped fleet view.</p>
             <p>A real prevention claim would also require correlated action receipts, independent non-execution evidence, complete coverage, and repeatable tests under a deployed configuration.</p>
            <Link href="/pi-fleet" className="dc-link dc-mono" data-testid="link-defense-governance">Review PI Fleet owner evidence <ArrowUpRight size={13} /></Link>
          </article>
        </div>
      </section>
      <footer className="dc-source">
          <p><Waypoints size={18} style={{ display: "inline-block", verticalAlign: "middle", marginRight: 10, color: "var(--dc-accent)" }} />Owner-scoped fleet and receipt-monitor reads are distinct from shared relay transport. The separate SYNTHETIC REPLAY is not live attack telemetry, a verified relay acknowledgement, or evidence of real prevention. Exported JSON is explicitly labeled <strong>no incident proof</strong>.</p>
         <span className="dc-mono">GP Grid / PCM × RTOS / bounded replay</span>
      </footer>
    </div>
  </main>;
}