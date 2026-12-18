import { useMemo } from "react";
import { InferenceExecutionDetails } from "./InferenceExecutionDetails";
import { Link } from "wouter";
import { useAuth } from "@/lib/authContext";
import {
  useJillSpiderclawChannel,
  type JillNetworkActivity,
} from "@/lib/jill-networking";
import "./JillSpiderclawChannel.css";
import JillPiReportingStatus from "@/components/JillPiReportingStatus";
import JillCloudTelemetry from "@/components/JillCloudTelemetry";
import JillLocalNetworkInventory from "@/components/JillLocalNetworkInventory";

type ChannelHook = ReturnType<typeof useJillSpiderclawChannel>;

function destinationHref(destination: string): string {
  // Wouter's Router owns the artifact base; adding it here duplicates prefixes.
  return destination.startsWith("/") ? destination : `/${destination}`;
}

function timeLabel(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function HashLine({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null;
  return (
    <div className="jsc-hashline">
      <span>{label}</span>
      <code title={value}>{value}</code>
    </div>
  );
}

function ActivityRow({ row }: { row: JillNetworkActivity }) {
  return (
    <li className="jsc-activity-row" data-testid={`activity-row-${row.id}`}>
      <div className="jsc-activity-top">
        <span className={`jsc-outcome ${row.outcome === "illustrated" ? "is-sandbox" : ""}`}>
          {row.outcome || "recorded"}
        </span>
        <time>{timeLabel(row.created_at)}</time>
      </div>
      <div className="jsc-activity-meta">
        <span>{row.source_kind || "Source not reported"}</span>
        <span>{row.model || "Model not reported"}</span>
      </div>
      {row.id > 0 && <p className="jsc-record-id">Record #{row.id}</p>}
      <HashLine label="Event" value={row.event_id} />
      <HashLine label="Receipt hash" value={row.receipt_hash} />
      <HashLine label="Request hash" value={row.prompt_hash} />
      <HashLine label="Response hash" value={row.response_hash} />
    </li>
  );
}

function SessionChannel({ runningOnHub }: { runningOnHub: boolean }) {
  const auth = useAuth();
  const channel: ChannelHook = useJillSpiderclawChannel(runningOnHub);
  const {
    ready, plans, plan, topic, setTopic, mode, setMode, question, setQuestion,
    consent, setConsent, canSend, busy, send, result, sendError, catalogLoading,
    catalogError, retryCatalog, history, historyLoading, historyError,
    refreshHistory,
  } = channel;
  const destinations = useMemo(() => {
    if (!plan?.destination) return [];
    return [{ label: plan.destination, href: destinationHref(plan.destination) }];
  }, [plan]);
  const isSandbox = !runningOnHub;
  const showQuestion = isSandbox || mode === "local-model";

  return (
    <section className="jsc" aria-labelledby="jsc-title" data-testid="jill-spiderclaw-channel">
      <header className="jsc-hero">
        <div className="jsc-hero-mark" aria-hidden="true"><span>J</span><i /></div>
        <div className="jsc-hero-copy">
          <p className="jsc-kicker">Jill · Networking &amp; security</p>
          <h2 id="jsc-title">A clear channel to SpiderClaw</h2>
          <p>Ask for source-aware field guidance. Review what was requested, what came back, and what evidence was actually recorded.</p>
        </div>
        <div className={`jsc-mode-stamp ${isSandbox ? "is-cloud" : "is-hub"}`} data-testid="status-channel-mode">
          <span className="jsc-stamp-dot" />
          {isSandbox ? "Cloud AI · Networking sandbox" : "Installed Hub"}
        </div>
      </header>

      {isSandbox && <JillCloudTelemetry />}
      {runningOnHub && <JillLocalNetworkInventory />}
      <JillPiReportingStatus />

      {!ready && (
        <div className="jsc-notice jsc-notice--quiet" role="status" data-testid="status-session">
          <span className="jsc-notice-mark">01</span>
          <div><strong>Waiting for an authenticated session</strong><p>Channel access becomes available when the signed-in session is ready.</p></div>
        </div>
      )}

      {isSandbox ? (
        <div className="jsc-notice jsc-notice--sandbox" data-testid="notice-sandbox">
          <span className="jsc-notice-mark">LAB</span>
          <div>
            <strong>Ask Jill · GPT-6 Luna networking guidance</strong>
            <p>Ask approved non-CUI questions about VLANs, routes, subnets, VPNs, firewalls and evidence collection. Jill uses OpenAI through Replit AI Integrations; usage is billed to Replit credits. Each completed exchange records the model and account-scoped audit hashes. Local device observations and operational actions stay on your installed Hub.</p>
            <a className="jsc-text-link" href="http://127.0.0.1:5173/spiderclaw-agent-hub" data-testid="link-open-installed-hub">
              Open installed SpiderClaw Hub
            </a>
            <p className="jsc-note-small">This opens the local Hub address. Its separate local account and access requirements still apply; this cloud page does not connect to it.</p>
          </div>
        </div>
      ) : (
        <div className="jsc-notice jsc-notice--hub" data-testid="notice-installed-hub">
          <span className="jsc-notice-mark">HUB</span>
          <div><strong>Installed Hub requests are explicit</strong><p>Reference guidance does not call a model. A local-model request requires your approved non-CUI confirmation. No commands or scans are run.</p></div>
        </div>
      )}

      <div className="jsc-layout">
        <div className="jsc-main-column">
          <section className="jsc-panel jsc-request" aria-labelledby="jsc-request-title">
            <div className="jsc-panel-heading">
              <div><p className="jsc-section-index">01 / REQUEST</p><h3 id="jsc-request-title">Choose the field topic</h3></div>
              <span className="jsc-channel-label">YOU → SPIDERCLAW</span>
            </div>

            {catalogLoading && (
              <div className="jsc-skeleton-list" aria-busy="true" aria-label="Loading networking guidance">
                <span /><span /><span />
              </div>
            )}
            {catalogError && (
              <div className="jsc-error" role="alert" data-testid="error-catalog">
                <div><strong>Guidance catalog unavailable</strong><p>{catalogError}</p></div>
                <button type="button" onClick={() => void retryCatalog()} data-testid="button-retry-catalog">Retry catalog</button>
              </div>
            )}

            {!catalogLoading && !catalogError && plans.length > 0 && (
              <div className="jsc-topic-grid" role="group" aria-label="Networking guidance topics">
                {plans.map((item, index) => (
                  <button
                    className="jsc-topic"
                    type="button"
                    key={item.id}
                    aria-pressed={topic === item.id}
                    onClick={() => setTopic(item.id)}
                    data-testid={`button-topic-${item.id}`}
                  >
                    <span className="jsc-topic-num">{String(index + 1).padStart(2, "0")}</span>
                    <span><strong>{item.title}</strong><small>{item.focus}</small></span>
                    <span className="jsc-topic-arrow" aria-hidden="true">↗</span>
                  </button>
                ))}
              </div>
            )}
            {!ready && (
              <div className="jsc-empty" data-testid="text-catalog-auth-required">
                <strong>
                  {!auth.isLoaded || (auth.isSignedIn && auth.apiSessionStatus === "loading")
                    ? "Connecting your authenticated session…"
                    : !auth.isSignedIn
                      ? "Sign in to load networking topics and ask Jill"
                      : "API session unavailable — reconnect to load networking topics"}
                </strong>
                <p>
                  {!auth.isSignedIn
                    ? "Sign in first so Jill can load the guidance catalog and record your account-scoped audit receipt."
                    : auth.apiSessionStatus === "error"
                      ? "Your API session could not be verified. Reconnect below to enable Ask Jill."
                      : "Waiting for your verified API session before loading the guidance catalog."}
                </p>
                {!auth.isSignedIn && auth.requestSignIn && (
                  <button type="button" className="jsc-refresh" onClick={() => auth.requestSignIn?.()} data-testid="button-jill-signin">
                    Sign in
                  </button>
                )}
                {auth.isSignedIn && auth.apiSessionStatus === "error" && auth.reconnectApiSession && (
                  <button type="button" className="jsc-refresh" onClick={() => auth.reconnectApiSession?.()} data-testid="button-jill-reconnect">
                    Reconnect session
                  </button>
                )}
              </div>
            )}
            {ready && !catalogLoading && !catalogError && plans.length === 0 && (
              <div className="jsc-empty" data-testid="text-catalog-empty"><strong>No guidance plans are available</strong><p>Nothing can be sent until a real catalog plan is supplied.</p></div>
            )}

            <div className="jsc-mode-row">
              <div><strong>Request source</strong><p>Make the source of any response explicit.</p></div>
              {runningOnHub ? (
                <div className="jsc-segment" role="group" aria-label="Response source">
                  <button type="button" aria-pressed={mode === "reference"} onClick={() => setMode("reference")} data-testid="button-mode-reference">Reference guide</button>
                  <button type="button" aria-pressed={mode === "local-model"} onClick={() => setMode("local-model")} data-testid="button-mode-local-model">Local model</button>
                </div>
              ) : (
                <span className="jsc-fixed-source">Cloud AI · GPT-6 Luna</span>
              )}
            </div>

            {showQuestion && (
              <div className="jsc-question-block">
                <label htmlFor="jsc-question">Question for {isSandbox ? "Jill’s cloud model" : "the local model"} <span>Approved non-CUI details only</span></label>
                <textarea
                  id="jsc-question"
                  value={question}
                  maxLength={2000}
                  onChange={(event) => setQuestion(event.target.value)}
                  placeholder="Describe the networking question. Do not include CUI, credentials, secrets, or sensitive configuration."
                  data-testid="input-question"
                />
                <div className="jsc-field-foot"><span>{isSandbox ? "Cloud advice · local actions remain on the Hub" : "Local model only · no commands or scans execute"}</span><span>{question.length} / 2,000</span></div>
                <label className="jsc-consent">
                  <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} data-testid="checkbox-approved-non-cui" />
                  <span>I confirm this question contains no CUI, secrets, or credentials and is approved for {isSandbox ? "cloud AI" : "local-model"} processing.</span>
                </label>
              </div>
            )}

            <div className="jsc-send-row">
              <p>Channel history retains hashes and metadata, not raw questions or replies. {isSandbox ? "Your approved question is sent to the cloud provider; provider processing policies apply." : "Local-model service logging is configured separately."} Do not enter CUI or secrets.</p>
              <button className="jsc-send" type="button" onClick={() => void send()} disabled={!canSend || busy} aria-busy={busy} data-testid="button-send-request">
                <span>{busy ? "Waiting for Jill…" : isSandbox ? "Ask Jill" : mode === "reference" ? "Request reference guidance" : "Request local guidance"}</span>
                <span aria-hidden="true">→</span>
              </button>
            </div>
            {sendError && (
              <div className="jsc-error jsc-send-error" role="alert" data-testid="error-send">
                <div><strong>Request failed</strong><p>{sendError} No successful response is shown.</p></div>
              </div>
            )}
          </section>

          <section className="jsc-panel jsc-response" aria-labelledby="jsc-response-title" aria-live="polite">
            <div className="jsc-panel-heading">
              <div><p className="jsc-section-index">02 / RESPONSE</p><h3 id="jsc-response-title">SpiderClaw’s reply</h3></div>
              <span className={`jsc-channel-label ${result ? "jsc-channel-label--active" : ""}`}>SPIDERCLAW → YOU</span>
            </div>
            {busy ? (
              <div className="jsc-response-loading" aria-busy="true" data-testid="status-response-loading"><span /><span /><span /></div>
            ) : result ? (
              <div className="jsc-result" data-testid="result-guidance">
                <div className="jsc-result-topline">
                  <span className={`jsc-source-badge jsc-source-badge--${result.source}`}>
                    {result.source === "reference-guide" ? "Reference guide" : result.source === "local-model" ? "Local model" : result.source === "cloud-model" ? "Cloud AI" : "Synthetic sandbox"}
                  </span>
                  <time>{timeLabel(result.generatedAt)}</time>
                </div>
                <h4 className="jsc-result-topic">{result.plan.title}</h4>
                <div className="jsc-answer">{result.answer}</div>
                {result.execution && <InferenceExecutionDetails trace={result.execution} />}
                <div className="jsc-integrity-grid">
                  <div><span>Model</span><strong>{result.model || "None — reference/sandbox"}</strong></div>
                  <div><span>Device observed</span><strong>No</strong></div>
                  <div><span>Changes executed</span><strong>No</strong></div>
                  <div><span>Raw content in audit</span><strong>No</strong></div>
                </div>
                {result.evidence && (
                  <div className="jsc-evidence" data-testid="result-evidence">
                    <div className="jsc-evidence-title"><strong>Evidence record</strong><span className={`jsc-evidence-state ${result.evidence.status === "RECORDED" ? "is-recorded" : ""}`}>{result.evidence.status}</span></div>
                    {result.evidence.id !== undefined && <p>Record #{result.evidence.id}</p>}
                    {result.evidence.eventId && <HashLine label="Event ID" value={result.evidence.eventId} />}
                    {result.evidence.receiptHash && <HashLine label="Receipt hash" value={result.evidence.receiptHash} />}
                    <p className="jsc-evidence-caveat">
                      Governance linkage: {result.evidence.governance}. LINKED indicates linkage only, not signature authentication or receiver admission. Receiver admission: {result.evidence.receiverAdmission}.
                    </p>
                    {result.evidence.id !== undefined && <div className="space-y-2">
                      <button type="button" className="jsc-refresh" disabled={channel.verifying}
                        onClick={() => void channel.verifyGovernance()} data-testid="button-verify-governance">
                        {channel.verifying ? "Verifying retained link…" : "Verify governance link"}
                      </button>
                      {channel.governanceReadback?.error && <p role="alert">{channel.governanceReadback.error}</p>}
                      {channel.governanceReadback?.data && <p role="status" data-testid="governance-readback">
                        Receipt binding: {channel.governanceReadback.data.bindingValid ? "MATCHED" : "MISMATCH"}.
                        Governance record: {channel.governanceReadback.data.governance}.
                        {" "}Receiver admission remains NOT_VERIFIED. Full-chain continuity is not checked here. This is not device or CUI qualification.
                      </p>}
                    </div>}
                  </div>
                )}
              </div>
            ) : (
              <div className="jsc-response-empty" data-testid="text-response-empty">
                <span className="jsc-empty-line" />
                <div><strong>Waiting for a request</strong><p>Choose a real catalog plan and send it to start a reviewable exchange.</p></div>
              </div>
            )}
          </section>

          {plan && (
            <section className="jsc-panel jsc-plan" aria-labelledby="jsc-plan-title" data-testid="section-selected-plan">
              <div className="jsc-panel-heading">
                <div><p className="jsc-section-index">03 / FIELD PLAN</p><h3 id="jsc-plan-title">{plan.title}</h3></div>
                <span className="jsc-plan-focus">{plan.focus}</span>
              </div>
              <div className="jsc-plan-columns">
                <div><h4>Suggested steps</h4><ol>{plan.steps.map((step, index) => <li key={`${plan.id}-step-${index}`}><span>{String(index + 1).padStart(2, "0")}</span>{step}</li>)}</ol></div>
                <div className="jsc-plan-aside">
                  {plan.collect.length > 0 && <div><h4>Collect for review</h4><ul>{plan.collect.map((item, index) => <li key={`${plan.id}-collect-${index}`}>{item}</li>)}</ul></div>}
                  {plan.cautions.length > 0 && <div className="jsc-cautions"><h4>Cautions</h4><ul>{plan.cautions.map((item, index) => <li key={`${plan.id}-caution-${index}`}>{item}</li>)}</ul></div>}
                  {destinations.length > 0 && <div className="jsc-destination"><h4>Related destination</h4>{destinations.map((destination) => <Link key={destination.href} href={destination.href} data-testid="link-plan-destination">{destination.label}<span aria-hidden="true"> ↗</span></Link>)}</div>}
                </div>
              </div>
            </section>
          )}
        </div>

        <aside className="jsc-panel jsc-activity" aria-labelledby="jsc-activity-title">
          <div className="jsc-panel-heading">
            <div><p className="jsc-section-index">04 / ACTIVITY</p><h3 id="jsc-activity-title">Exchange record</h3></div>
            <button type="button" className="jsc-refresh" onClick={() => void refreshHistory()} disabled={historyLoading} data-testid="button-refresh-activity">{historyLoading ? "Reading…" : "Refresh"}</button>
          </div>
          <p className="jsc-activity-intro">Your retained exchange history includes model details, metadata and hashes—not prior questions or replies.</p>
          {runningOnHub && <Link className="jsc-audit-link" href={destinationHref("/spiderclaw-agent-hub?tab=audit")} data-testid="link-full-audit">Open full SpiderClaw audit <span aria-hidden="true">↗</span></Link>}
          {historyLoading && history.length === 0 && (
            <div className="jsc-history-skeleton" aria-busy="true" aria-label="Loading exchange activity"><span /><span /><span /></div>
          )}
          {historyError && <div className="jsc-error jsc-history-error" role="alert" data-testid="error-activity"><div><strong>Activity readback failed</strong><p>{historyError}</p></div><button type="button" onClick={() => void refreshHistory()} data-testid="button-retry-activity">Retry</button></div>}
          {!historyLoading && !historyError && history.length === 0 && (
            <div className="jsc-activity-empty" data-testid="text-activity-empty"><span>—</span><strong>No exchange activity yet</strong><p>A completed request will appear here as metadata and hashes.</p></div>
          )}
          {history.length > 0 && (
            <ol className="jsc-activity-list" data-testid="list-activity">
              {history.map((row) => <ActivityRow key={`${row.id}-${row.created_at}`} row={row} />)}
            </ol>
          )}
          <div className="jsc-retention-note">
            <span className="jsc-retention-mark">i</span>
            <p>Hashes and metadata do not prove the guidance is correct. Evidence linkage is not a signature check or admission decision.</p>
          </div>
        </aside>
      </div>
    </section>
  );
}

export default function JillSpiderclawChannel({ runningOnHub }: { runningOnHub: boolean }) {
  const auth = useAuth();
  const sessionKey = JSON.stringify([
    auth.authSource ?? "unknown",
    auth.userId ?? "signed-out",
    auth.apiSessionIdentity ?? "no-api-session",
    auth.apiSessionEpoch ?? 0,
    runningOnHub,
  ]);
  return <SessionChannel key={sessionKey} runningOnHub={runningOnHub} />;
}
