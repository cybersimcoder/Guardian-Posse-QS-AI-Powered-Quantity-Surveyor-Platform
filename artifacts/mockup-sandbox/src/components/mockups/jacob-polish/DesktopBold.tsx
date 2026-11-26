import { useState } from "react";
import { Activity, ChevronDown, FileCheck2, Info, LockKeyhole, MessageSquareText, Network, RefreshCw, ScanLine, Send, Shield, X } from "lucide-react";
import "./_group.css";
import "./_DesktopBold.css";

type Notice = { title: string; body: string } | null;
const jacobNuclear = "/__mockup/native-baseline/jacob-nuclear.webp";
const observations = [
  { title: "Process list", summary: "Read-only host observation", detail: "In the native app, this fixed observation can request a local process list through its read-only executor. This preview does not inspect your host." },
  { title: "Listening ports", summary: "Read-only host observation", detail: "In the native app, this fixed observation can list local listening ports. It does not establish host safety or identify a complete security picture." },
  { title: "Shared catalog", summary: "Reference knowledge only", detail: "Catalog entries are reference information, not executable permission. Defense skills are knowledge entries; their executors are unavailable." },
];

export function DesktopBold() {
  const [selectedTool, setSelectedTool] = useState<number | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [prompt, setPrompt] = useState("");
  const [hubExpanded, setHubExpanded] = useState(false);
  const explain = (title: string, body = "Disconnected design preview only: no device, local model, Hub, or native app is connected. Nothing will be executed or sent.") => setNotice({ title, body });
  const previewOperation = (title: string) => explain(title);

  return (
    <main className="jp-direction jp-desktop jp-desktop-bold">
      <div className="desktop-shell">
        <header className="jp-desktop-topbar">
          <div className="jp-desktop-brand">
            <img src={jacobNuclear} alt="Jacob in gold nuclear workwear, the Guardian Posse desktop companion." width="396" height="700" loading="eager" fetchPriority="high" />
            <div><p>GUARDIAN POSSE · LOCAL OPERATOR WORKSPACE</p><h1>Jacob Desktop</h1><span className="jp-bold-revision">Bigger &amp; bolder revision · disconnected design preview</span></div>
          </div>
          <div className="jp-desktop-header-actions"><span className="jp-preview-label">Disconnected preview</span><button type="button" className="jp-button jp-button-quiet" onClick={() => previewOperation("Refresh local status")}><RefreshCw size={16} aria-hidden="true" /> Explain refresh</button></div>
        </header>
        <section className="jp-desktop-intro">
          <div><p className="jp-eyebrow">Your machine · your model · your decision</p><h2 className="jp-display">Jacob, at your side.<br /><em>You stay in command.</em></h2><p>Ask for explanations and prepare supported work. Review advice and approve actions yourself. Jacob does not make compliance determinations or act with your authority.</p></div>
          <div className="jp-desktop-intro-note"><strong>Preview boundary</strong><br />No live device connected. Local state, model details, observations, and receipts are unavailable.</div>
        </section>
        <section className="jp-desktop-status" aria-label="Connection and evidence states">
          <article className="jp-desktop-status-card"><div className="jp-desktop-status-icon"><Activity size={21} aria-hidden="true" /></div><div><strong>Local model</strong><p>Unknown in this preview. No model selected or approved.</p></div></article>
          <article className="jp-desktop-status-card"><div className="jp-desktop-status-icon"><FileCheck2 size={21} aria-hidden="true" /></div><div><strong>Evidence receipts</strong><p>Absent. Nothing to verify or export.</p></div></article>
          <article className="jp-desktop-status-card"><div className="jp-desktop-status-icon"><Network size={21} aria-hidden="true" /></div><div><strong>Guardian Hub</strong><p>Disconnected. Connection is optional and user-initiated.</p></div></article>
        </section>
        <div className="jp-desktop-workspace">
          <section className="jp-desktop-panel jp-desktop-chat" aria-labelledby="chat-heading-bold">
            <header className="jp-desktop-panel-heading"><div><p className="jp-eyebrow">LOCAL OPERATOR CONSOLE</p><h3 id="chat-heading-bold">Ask Jacob for local advice</h3></div><span className="jp-desktop-chip"><LockKeyhole size={14} aria-hidden="true" /> Model unknown · unselected</span></header>
            <div className="jp-desktop-chat-body">
              <div className="jp-desktop-chat-figure"><img src={jacobNuclear} alt="Jacob, wearing gold nuclear workwear and a Guardian Posse vest." width="396" height="700" loading="eager" /></div>
              <div className="jp-desktop-welcome"><h4>Start with a question.<br /><em>Stay the reviewer.</em></h4><p>In the native workspace, confirm an installed Ollama model before asking. Responses may use bounded local regulation excerpts and are advisory only; they cannot approve or execute another action.</p>
                <div className="jp-desktop-suggestions"><button type="button" onClick={() => setPrompt("Explain what this local installation can do.")}>Explain this installation</button><button type="button" onClick={() => setPrompt("Create a concise checklist for reviewing a new project locally.")}>Create a project review checklist</button></div>
              </div>
            </div>
            <form className="jp-desktop-composer" onSubmit={(event) => { event.preventDefault(); previewOperation("Send local prompt"); }}>
              <label className="jp-desktop-field jp-bold-prompt"><span>Prompt for Jacob</span><textarea value={prompt} onChange={(event) => setPrompt(event.target.value)} placeholder="Draft a prompt for this preview…" /></label>
              <div className="jp-desktop-composer-footer"><small>Would use an approved local Ollama model only. No automatic cloud fallback. This preview sends nothing.</small><button className="jp-button jp-button-primary" type="submit"><Send size={16} aria-hidden="true" /> Explain prompt</button></div>
            </form>
          </section>
          <aside className="jp-desktop-side">
            <section className="jp-desktop-panel" aria-labelledby="model-heading-bold"><header className="jp-desktop-panel-heading"><div><p className="jp-eyebrow">BRING YOUR OWN MODEL</p><h3 id="model-heading-bold">Local Ollama model</h3></div><LockKeyhole size={19} aria-hidden="true" /></header>
              <div className="jp-desktop-panel-content"><dl className="jp-desktop-model-summary"><div><dt>Selection</dt><dd>Unknown · none selected</dd></div><div><dt>Endpoint</dt><dd>Not checked</dd></div><div><dt>Fingerprint</dt><dd>Not loaded</dd></div></dl><div className="jp-desktop-field"><label htmlFor="model-select-bold">Installed model</label><select id="model-select-bold" value="" disabled><option value="">No model list in preview</option></select></div>
                <p className="jp-desktop-help">A model must be installed, fingerprinted, reviewed, and explicitly approved in the native app before chat. This preview cannot check or approve it.</p><div className="jp-desktop-actions"><button className="jp-button jp-button-quiet" type="button" onClick={() => previewOperation("Review and approve model")}>Explain model approval</button></div><p className="jp-desktop-local">Native inference stays on loopback with cloud features disabled. Curated excerpts are local context—not complete or authoritative source text.</p>
              </div>
            </section>
            <section className="jp-desktop-panel" aria-labelledby="hub-connect-heading-bold"><header className="jp-desktop-panel-heading"><div><p className="jp-eyebrow">OPTIONAL CONNECTION</p><h3 id="hub-connect-heading-bold">Guardian Hub</h3></div><Network size={19} aria-hidden="true" /></header>
              <div className="jp-desktop-panel-content"><p className="jp-desktop-local" style={{ marginTop: 0 }}>Register a local session and sync completed chat receipts to a Hub you control. Initiated by you only.</p><div className="jp-desktop-field"><label htmlFor="hub-address-bold">Hub API address</label><input id="hub-address-bold" type="url" placeholder="https://your-guardian-hub.example/api" /></div>
                <div className="jp-desktop-actions"><button className="jp-button jp-button-primary" type="button" onClick={() => previewOperation("Connect to Guardian Hub")}>Explain connection</button><button className="jp-button jp-button-quiet" type="button" onClick={() => setHubExpanded(!hubExpanded)} aria-expanded={hubExpanded}>Connection guidance <ChevronDown size={16} aria-hidden="true" /></button></div>
                {hubExpanded && <div className="jp-desktop-tool-detail">Use the configured Hub API listener, ending in <code>/api</code>—not a UI port or the Ollama endpoint. Remote Hubs require HTTPS. This preview saves nothing and performs no network request.</div>}
                <p className="jp-desktop-local">Hub is disconnected. No URL is saved; this screen cannot connect or sync.</p>
              </div>
            </section>
          </aside>
        </div>
        <section className="jp-desktop-panel jp-desktop-section" aria-labelledby="observe-heading-bold"><header className="jp-desktop-panel-heading"><div><p className="jp-eyebrow">LOCAL READ-ONLY OBSERVATIONS</p><h3 id="observe-heading-bold">Cyber Overwatch</h3></div><span className="jp-desktop-chip"><ScanLine size={14} aria-hidden="true" /> Not running</span></header>
          <div className="jp-desktop-observe-grid"><div><p className="jp-desktop-local" style={{ marginTop: 0 }}>Fixed read-only host observations are explicit in the native app. Monitoring is opt-in and memory-only. Differences are not attack classifications or permissions.</p><div className="jp-desktop-tool-list">{observations.map((tool, index) => <button type="button" className="jp-desktop-tool" key={tool.title} aria-expanded={selectedTool === index} onClick={() => setSelectedTool(selectedTool === index ? null : index)}><strong>{tool.title}</strong><span>{tool.summary}</span></button>)}</div>{selectedTool !== null && <div className="jp-desktop-tool-detail" role="status">{observations[selectedTool].detail}</div>}</div>
            <div className="jp-desktop-empty"><Shield size={20} aria-hidden="true" /><strong>No host observation requested</strong><p>This preview has not inspected a host. Native observations stay local and do not establish identity, safety, or complete security coverage.</p></div>
          </div>
        </section>
        <section className="jp-desktop-panel jp-desktop-section" aria-labelledby="evidence-heading-bold"><header className="jp-desktop-panel-heading"><div><p className="jp-eyebrow">LOCAL PROOF · HUMAN REVIEW</p><h3 id="evidence-heading-bold">Evidence history</h3></div><div className="jp-desktop-actions"><button className="jp-button jp-button-quiet" type="button" onClick={() => previewOperation("Verify receipts")}>Explain verification</button><button className="jp-button jp-button-quiet" type="button" onClick={() => previewOperation("Export receipts")}>Explain export</button></div></header>
          <div className="jp-desktop-evidence"><div className="jp-desktop-empty"><FileCheck2 size={20} aria-hidden="true" /><strong>No receipts present</strong><p>Nothing is fabricated for this screen. No chain has been verified.</p></div><div className="jp-desktop-empty"><MessageSquareText size={20} aria-hidden="true" /><strong>Review remains yours</strong><p>Jacob can assist with explanations. A human reviews findings and approves supported actions.</p></div></div>
        </section>
        <details className="jp-desktop-disclosure"><summary>Limits, privacy, and review boundaries <Info size={15} aria-hidden="true" /></summary><p>Jacob is advisory, not an authority or compliance determination. Local receipts and observations are not proof of host safety. Model and Hub status are unknown until checked in the native application. This preview makes no API calls, executes no native actions, and has no live device connection.</p></details>
      </div>
      {notice && <div className="jp-desktop-toast" role="status"><strong>{notice.title}</strong><br />{notice.body}<button aria-label="Dismiss message" type="button" onClick={() => setNotice(null)}><X size={15} aria-hidden="true" /></button></div>}
    </main>
  );
}

export default DesktopBold;
