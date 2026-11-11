import { useEffect, useState } from "react";
import { Link } from "wouter";
import { ArrowLeft, ArrowUpRight, Download, Pause, Play, RotateCcw, Shield } from "lucide-react";
import { BOUNDARIES, PHASES, simulateBoundary, type BoundaryId } from "./defenseCaseModel";
import DefenseTelemetryModals from "./DefenseTelemetryModals";
import DefenseRecordedChecks from "./DefenseRecordedChecks";
import DefenseTestProcedure from "./DefenseTestProcedure";
import VerigateOperationalEvidenceCard from "./VerigateOperationalEvidenceCard";
import "./DefenseCase.css";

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
          <div className="dc-mono dc-kicker">Pi Fleet / Defense case</div>
          <h1>Inspect. <em>Replay.</em></h1>
          <p className="dc-lead">Open telemetry or select a scenario and run the replay.</p>
        </div>
        <aside className="dc-hero-note">
          <strong className="dc-mono">Synthetic replay</strong>
          No live enforcement · no incident proof.
        </aside>
      </header>

      <DefenseTelemetryModals />
      <DefenseRecordedChecks />
      <DefenseTestProcedure />
      <VerigateOperationalEvidenceCard />
      <Link href="/pi-fleet" className="dc-link dc-mono" data-testid="link-defense-product-governance">Open Pi Fleet governance <ArrowUpRight size={14} /></Link>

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

      <section className="dc-section" aria-labelledby="workbench-title">
        <div className="dc-section-head">
          <div><div className="dc-mono dc-kicker">SYNTHETIC REPLAY</div><h2 id="workbench-title">Run a scenario.</h2></div>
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
             <p className="dc-console-intro">Browser-only fixture · no device commands.</p>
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
      </section>
      <footer className="dc-source">
          <p>Actual enforcement, containment, and latency remain unverified.</p>
          <Link href="/pi-fleet" className="dc-link dc-mono" data-testid="link-defense-governance">Inspect owner evidence <ArrowUpRight size={13} /></Link>
      </footer>
    </div>
  </main>;
}