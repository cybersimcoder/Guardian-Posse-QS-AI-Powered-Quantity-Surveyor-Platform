import { useState } from "react";
import { Link } from "wouter";
import { ArrowLeft, ArrowUpRight, Download, FileText, LockKeyhole, Play, RotateCcw, Shield, Waypoints } from "lucide-react";
import { BOUNDARIES, PHASES, simulateBoundary, type BoundaryId } from "./defenseCaseModel";
import "./DefenseCase.css";

const DEVICES = [
  { name: "Bash Bunny", status: "Synthetic local-copy tests only" },
  { name: "Packet Squirrel", status: "Gated offline staging path" },
  { name: "SharkJack", status: "Legacy SCP / unverified host" },
  { name: "WiFi Pineapple", status: "Legacy SCP / unverified host" },
  { name: "LAN Turtle", status: "Legacy SCP / unverified host" },
];

export default function DefenseCase() {
  const [selected, setSelected] = useState<BoundaryId>("scope");
  const [revealed, setRevealed] = useState(0);
  const boundary = BOUNDARIES.find(item => item.id === selected)!;
  const record = simulateBoundary(selected);

  function select(id: BoundaryId) { setSelected(id); setRevealed(0); }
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
        <div className="dc-brand"><span className="dc-brand-mark"><Shield size={16} strokeWidth={1.7} /></span><span>GUARDIAN POSSE <span style={{ color: "#a0b6b8", fontWeight: 400 }}>/ GP GRID</span></span></div>
        <Link href="/pi-fleet" className="dc-back dc-mono" data-testid="link-defense-back-fleet"><ArrowLeft size={14} /> Back to Pi Fleet</Link>
      </nav>

      <header className="dc-hero">
        <div>
          <div className="dc-mono dc-kicker">Pi Fleet / Defense case / 2026.07</div>
          <h1>Where the <em>boundary</em> breaks.</h1>
          <p className="dc-lead">A five-point decision study of agent scope, shared tools, outbound relays, file execution, and device enrollment. Follow each proposed control from intent to a clearly limited deliverable.</p>
        </div>
        <aside className="dc-hero-note">
          <strong className="dc-mono">Evidence notice / read first</strong>
          Based on a user-provided July 2026 OpenAI / Hugging Face case-study account. Its external facts and timeline have not been independently validated here. GP did not demonstrably stop this incident.
        </aside>
      </header>

      <section className="dc-status-strip" aria-label="Assurance classification">
        <div><span className="dc-mono dc-kicker">01 / Conceptual target</span><b>Decision before action</b><p>These five gates describe how a GP control could be designed.</p></div>
        <div><span className="dc-mono dc-kicker">02 / Existing software</span><b>Separate evidence surfaces</b><p>Pi Fleet governance and signed Pi2 evidence views exist, but are not linked to this case.</p></div>
        <div><span className="dc-mono" style={{ color: "var(--dc-warm)" }}>03 / Not established</span><b>No incident prevention claim</b><p>No end-to-end integration, deployed containment, or response time is measured here.</p></div>
      </section>

      <section className="dc-section" aria-labelledby="workbench-title">
        <div className="dc-section-head">
          <div><div className="dc-mono dc-kicker">The boundary workbench / synthetic only</div><h2 id="workbench-title">Trace the decision.</h2></div>
          <p>Choose a failure point. Advance the fixed fixture step by step; nothing executes outside your browser.</p>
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
            <p className="dc-console-intro">Deterministic policy walkthrough. The fixture contains invented identifiers and reserved .invalid names; it does not attempt a connection, upload, scan, command, or enrollment.</p>
            <div className="dc-actions">
              <button className="dc-button" type="button" onClick={() => setRevealed(value => Math.min(value + 1, PHASES.length))} disabled={revealed === PHASES.length} data-testid="button-advance-simulation"><Play size={14} /> {revealed === 0 ? "Start local trace" : revealed === PHASES.length ? "Trace complete" : "Advance one step"}</button>
              <button className="dc-button dc-button-secondary" type="button" onClick={() => setRevealed(0)} disabled={revealed === 0} data-testid="button-reset-simulation"><RotateCcw size={14} /> Reset</button>
              <button className="dc-button dc-button-secondary" type="button" onClick={download} disabled={revealed !== PHASES.length} data-testid="button-download-simulation"><Download size={14} /> Download simulation JSON</button>
            </div>
            <ol className="dc-trace" data-testid="list-simulation-trace">
              {record.chain.map((step, index) => <li key={step.phase} data-pending={index >= revealed ? "true" : undefined} style={index < revealed ? { animationDelay: `${index * 45}ms` } : undefined}>
                <span className="dc-mono">{String(index + 1).padStart(2, "0")}</span><strong>{step.phase}</strong><p data-testid={`text-step-${index + 1}`}>{index < revealed ? step.value : "Awaiting local step"}</p>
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
            <div className="dc-mono dc-kicker" style={{ marginTop: 22 }}>Evidence lane A / local loot</div>
            <h3>HaK5 device artifacts</h3>
            <p>The offline loot-sync script lists these device paths, but listing is not verified collection. Bash Bunny has synthetic local-copy tests; Packet Squirrel has a gated offline staging path. SharkJack, WiFi Pineapple, and LAN Turtle use legacy SCP paths with host verification disabled and are inventory/legacy unverified only. None establishes a connected device or a successful capture.</p>
            <div className="dc-device-list">{DEVICES.map(device => <span className="dc-device" key={device.name}><b>{device.name}</b><small>{device.status}</small></span>)}</div>
            <p>The browser cannot read Pi-local <code>/var/gp/loot/</code>. Those files are separate from owner-bound signed Pi2 evidence; this page does not read either source.</p>
            <p className="dc-mono" style={{ marginTop: 22 }}>Source: scripts/offline/loot-sync.sh</p>
          </article>
          <article>
            <LockKeyhole size={23} color="var(--dc-accent)" strokeWidth={1.5} />
            <div className="dc-mono dc-kicker" style={{ marginTop: 22 }}>Evidence lane B / signed Pi2</div>
            <h3>A receipt is not a whole chain</h3>
            <p>Signed Pi2 source evidence, if available in the owner-scoped fleet view, is distinct from locally staged HaK5 loot and from this browser fixture. Neither proves the intent, approval, policy mapping, action, and physical outcome of this case.</p>
            <p>No live Pi2 read occurs on this page. Consult the fleet baseline for provenance, freshness, and explicit gaps.</p>
            <Link href="/pi-fleet" className="dc-link dc-mono" data-testid="link-defense-governance">Review fleet evidence <ArrowUpRight size={13} /></Link>
          </article>
        </div>
      </section>
      <footer className="dc-source">
        <p><Waypoints size={18} style={{ display: "inline-block", verticalAlign: "middle", marginRight: 10, color: "var(--dc-accent)" }} />The case study is a user-provided account, not independently validated incident reporting. Its cited external sources are not verified by this demo. The downloaded JSON is a synthetic browser-generated decision trace, explicitly labeled <strong>no incident proof</strong>.</p>
        <span className="dc-mono">GP Grid / PCM × RTOS / bounded case study</span>
      </footer>
    </div>
  </main>;
}