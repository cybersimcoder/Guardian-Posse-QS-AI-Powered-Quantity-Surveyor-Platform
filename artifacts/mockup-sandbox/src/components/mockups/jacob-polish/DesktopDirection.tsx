import { useState } from "react";
import { Activity, ChevronDown, FileCheck2, Info, LockKeyhole, MessageSquareText, Network, RefreshCw, ScanLine, Send, Shield, X } from "lucide-react";
import "./_group.css";
import "./_DesktopDirection.css";

type Notice = { title: string; body: string } | null;
const jacobNuclear = "/__mockup/native-baseline/jacob-nuclear.webp";

const observations = [
  { title: "Process list", summary: "Read-only host observation", detail: "In the native app, this fixed observation can request a local process list through its read-only executor. This preview does not inspect your host." },
  { title: "Listening ports", summary: "Read-only host observation", detail: "In the native app, this fixed observation can list local listening ports. It does not establish host safety or identify a complete security picture." },
  { title: "Shared catalog", summary: "Reference knowledge only", detail: "Catalog entries are reference information, not executable permission. Defense skills are knowledge entries; their executors are unavailable." },
];

export function DesktopDirection() {
  const [selectedTool, setSelectedTool] = useState<number | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [prompt, setPrompt] = useState("");
  const [hubExpanded, setHubExpanded] = useState(false);

  const explain = (title: string, body: string) => setNotice({ title, body });
  const previewOperation = (title: string) => explain(title, "This is a disconnected design preview: no device, local model, Hub, or native app is connected. Nothing will be executed or sent.");

  return (
    <main className="jp-direction jp-desktop">
      <div className="desktop-shell">
        <header className="jp-desktop-topbar">
          <div className="jp-desktop-brand">
            <img src={jacobNuclear} alt="Jacob in gold nuclear workwear, the Guardian Posse desktop companion." />
            <div><p>GUARDIAN POSSE · LOCAL OPERATOR WORKSPACE</p><h1>Jacob Desktop</h1></div>
          </div>
          <div className="jp-desktop-header-actions">
            <span className="jp-preview-label">Design preview · disconnected</span>
            <button type="button" className="jp-button jp-button-quiet" onClick={() => previewOperation("Refresh local status")}><RefreshCw size={16} /> Explain refresh</button>
          </div>
        </header>
        <section className="jp-desktop-intro">
          <div><p className="jp-eyebrow">Your machine · your model · your decision</p><h2 className="jp-display">A local workspace, with you in control.</h2><p>Jacob can help explain local information and prepare supported work. Review his advice and approve supported actions yourself; he does not make compliance determinations or act with your authority.</p></div>
          <div className="jp-desktop-intro-note"><strong>Preview boundary</strong><br />No live device connected. Local state, model details, observations, and receipts are not available here.</div>
        </section>
        <section className="jp-desktop-status" aria-label="Connection and evidence states">
          <article className="jp-desktop-status-card"><div className="jp-desktop-status-icon"><Activity size={20} /></div><div><strong>Local model</strong><p>Not checked in this preview. No model selected or approved.</p></div></article>
          <article className="jp-desktop-status-card"><div className="jp-desktop-status-icon"><FileCheck2 size={20} /></div><div><strong>Evidence receipts</strong><p>No local receipts loaded. Nothing to verify or export.</p></div></article>
          <article className="jp-desktop-status-card"><div className="jp-desktop-status-icon"><Network size={20} /></div><div><strong>Guardian Hub</strong><p>Not connected. Hub connection is optional and user-initiated.</p></div></article>
        </section>
        <div className="jp-desktop-workspace">
          <section className="jp-desktop-panel jp-desktop-chat" aria-labelledby="chat-heading">
            <header className="jp-desktop-panel-heading">
              <div><p className="jp-eyebrow">LOCAL OPERATOR CONSOLE</p><h3 id="chat-heading">Ask Jacob for local advice</h3></div>
              <span className="jp-desktop-chip"><LockKeyhole size={14} /> Local model · unselected</span>
            </header>
            <div className="jp-desktop-chat-body">
              <div className="jp-desktop-chat-figure"><img src={jacobNuclear} alt="Jacob, wearing gold nuclear workwear and a Guardian Posse vest." /></div>
              <div className="jp-desktop-welcome">
                <h4>Start with a question. Stay the reviewer.</h4>
                <p>In the native workspace, confirm an installed Ollama model before asking. Responses may use bounded local regulation excerpts and are advisory only; they cannot approve or execute another action.</p>
                <div className="jp-desktop-suggestions">
                  <button type="button" onClick={() => setPrompt("Explain what this local installation can do.")}>Explain this installation</button>
                  <button type="button" onClick={() => setPrompt("Create a concise checklist for reviewing a new project locally.")}>Create a project review checklist</button>
                </div>
              </div>
            </div>
            <form className="jp-desktop-composer" onSubmit={(event) => { event.preventDefault(); previewOperation("Send local prompt"); }}>
              <label className="jp-desktop-field"><span className="sr-only">Prompt for Jacob</span><textarea value={prompt} onChange={(event) => setPrompt(event.target.value)} placeholder="Ask your selected local model…" /></label>
              <div className="jp-desktop-composer-footer"><small>Would use the approved local Ollama model only. No automatic cloud fallback.</small><button className="jp-button jp-button-primary" type="submit"><Send size={16} /> Send preview prompt</button></div>
            </form>
          </section>
          <aside className="jp-desktop-side">
            <section className="jp-desktop-panel" aria-labelledby="model-heading">
              <header className="jp-desktop-panel-heading"><div><p className="jp-eyebrow">BRING YOUR OWN MODEL</p><h3 id="model-heading">Local Ollama model</h3></div><LockKeyhole size={19} color="#a9d7c9" /></header>
              <div className="jp-desktop-panel-content">
                <dl className="jp-desktop-model-summary"><div><dt>Selection</dt><dd>Not available</dd></div><div><dt>Endpoint</dt><dd>Not checked</dd></div><div><dt>Fingerprint</dt><dd>Not loaded</dd></div></dl>
                <div className="jp-desktop-field"><label htmlFor="model-select">Installed model</label><select id="model-select" value="" disabled><option value="">Preview — no model list</option></select></div>
                <p className="jp-desktop-help">A model must be installed, fingerprinted, reviewed, and explicitly approved in the native app before chat. This preview cannot check or approve it.</p>
                <div className="jp-desktop-actions"><button className="jp-button jp-button-quiet" type="button" onClick={() => previewOperation("Review and approve model")}>Explain model approval</button></div>
                <p className="jp-desktop-local">Inference stays on loopback in the native app, with cloud features disabled and no provider fallback. Curated excerpts are local context—not complete or authoritative source text.</p>
              </div>
            </section>
            <section className="jp-desktop-panel" aria-labelledby="hub-connect-heading">
              <header className="jp-desktop-panel-heading"><div><p className="jp-eyebrow">OPTIONAL CONNECTION</p><h3 id="hub-connect-heading">Guardian Hub</h3></div><Network size={19} color="#a9d7c9" /></header>
              <div className="jp-desktop-panel-content">
                <p className="jp-desktop-local" style={{ marginTop: 0 }}>Register this local session and sync completed chat receipts to a Hub you control. Connection is optional and initiated by you.</p>
                <div className="jp-desktop-field"><label htmlFor="hub-address">Hub API address</label><input id="hub-address" type="url" placeholder="https://your-guardian-hub.example/api" /></div>
                <div className="jp-desktop-actions"><button className="jp-button jp-button-primary" type="button" onClick={() => previewOperation("Connect to Guardian Hub")}>Explain connection</button><button className="jp-button jp-button-quiet" type="button" onClick={() => setHubExpanded(!hubExpanded)} aria-expanded={hubExpanded}>Connection guidance <ChevronDown size={16} /></button></div>
                {hubExpanded && <div className="jp-desktop-tool-detail">Use the configured Hub API listener, ending in <code>/api</code>—not a UI port or the Ollama endpoint. Remote Hubs require HTTPS. This preview saves nothing and performs no network request.</div>}
                <p className="jp-desktop-local">No Hub URL is saved. This screen cannot connect, disconnect, or synchronize receipts.</p>
              </div>
            </section>
          </aside>
        </div>
        <section className="jp-desktop-panel jp-desktop-section" aria-labelledby="observe-heading">
          <header className="jp-desktop-panel-heading"><div><p className="jp-eyebrow">LOCAL READ-ONLY OBSERVATIONS</p><h3 id="observe-heading">Cyber Overwatch</h3></div><span className="jp-desktop-chip"><ScanLine size={14} /> Not running</span></header>
          <div className="jp-desktop-observe-grid">
            <div><p className="jp-desktop-local" style={{ marginTop: 0 }}>Fixed read-only host observations are explicit in the native app. Monitoring is opt-in and memory-only. Observed differences are not attack classifications or grants of permission.</p>
              <div className="jp-desktop-tool-list">{observations.map((tool, index) => <button type="button" className="jp-desktop-tool" key={tool.title} aria-expanded={selectedTool === index} onClick={() => setSelectedTool(selectedTool === index ? null : index)}><strong>{tool.title}</strong><span>{tool.summary}</span></button>)}</div>
              {selectedTool !== null && <div className="jp-desktop-tool-detail" role="status">{observations[selectedTool].detail}</div>}
            </div>
            <div className="jp-desktop-empty"><Shield size={20} color="#a9d7c9" /><strong>No host observation requested</strong><p>This preview has not inspected a host. Observations in the native app stay local and do not establish identity, safety, or complete security coverage.</p></div>
          </div>
        </section>
        <section className="jp-desktop-panel jp-desktop-section" aria-labelledby="evidence-heading">
          <header className="jp-desktop-panel-heading"><div><p className="jp-eyebrow">LOCAL PROOF · HUMAN REVIEW</p><h3 id="evidence-heading">Evidence history</h3></div><div className="jp-desktop-actions" style={{ marginTop: 0 }}><button className="jp-button jp-button-quiet" type="button" onClick={() => previewOperation("Verify receipt chain")}>Explain verification</button><button className="jp-button jp-button-quiet" type="button" onClick={() => previewOperation("Export receipts")}>Explain export</button></div></header>
          <div className="jp-desktop-evidence">
            <div className="jp-desktop-empty"><FileCheck2 size={20} color="#a9d7c9" /><strong>No receipts loaded in this preview</strong><p>Receipts stay on this machine until you explicitly connect a Hub. Nothing is fabricated for this screen.</p></div>
            <div className="jp-desktop-empty"><MessageSquareText size={20} color="#a9d7c9" /><strong>Review remains yours</strong><p>Jacob can assist with explanations. A human reviews findings and approves supported actions.</p></div>
          </div>
        </section>
        <details className="jp-desktop-disclosure"><summary>Limits, privacy, and review boundaries <Info size={15} style={{ verticalAlign: "middle", marginLeft: 5 }} /></summary><p>Jacob is advisory, not an authority or compliance determination. Local receipts and observations are not proof of host safety. Model and Hub status are unknown until checked in the native application. This browser prototype makes no API calls, executes no native actions, installs nothing, and has no live device connection.</p></details>
      </div>
      {notice && <div className="jp-desktop-toast" role="status"><strong>{notice.title}</strong><br />{notice.body}<button aria-label="Dismiss message" type="button" onClick={() => setNotice(null)}><X size={15} /></button></div>}
    </main>
  );
}

export default DesktopDirection;
