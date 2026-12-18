import { Link } from "wouter";
import { useJillReportingStatus, isRecentSignedObservation } from "@/lib/jill-reporting";
import { ReadinessGateSwitch, type ReadinessGateStep } from "@/components/ReadinessGateSwitch";
import "./JillPiReportingStatus.css";

const PI_SIGNING_GATES: readonly ReadinessGateStep[] = [
  {
    id: "authority-configured",
    label: "Governance authority configured",
    requirement: "Configure a governance signing authority on the current API origin.",
    evidenceSource: "GET /api/spiderclaw/jill/networking/reporting-status → audit.configured: true",
    fieldKey: "authorityConfigured",
    unmetValue: false,
    metValue: true,
  },
  {
    id: "device-key-enrolled",
    label: "Ed25519 Pi device key enrolled",
    requirement: "Register the physical Pi public key ID under the owner account scope.",
    evidenceSource: "GET /api/telemetry/signed-fleet/mine → nodes[].keyId",
    fieldKey: "enrolledKeyId",
    unmetValue: null,
    metValue: "ed25519-pi-enclave-01-k1",
  },
  {
    id: "fresh-signed-receipt",
    label: "Signed receipt within freshness window",
    requirement: "Receive a valid SHA-256 receipt signed by the enrolled key inside freshnessSeconds.",
    evidenceSource: "GET /api/telemetry/signed-fleet/mine → receiptHash + lastReceivedAt",
    fieldKey: "recentSignedReceipt",
    unmetValue: false,
    metValue: true,
  },
  {
    id: "receiver-qualification",
    label: "Explicit receiver admission & chain check",
    requirement: "Complete independent receiver admission and verify full hash-chain continuity without rewriting unsigned history.",
    evidenceSource: "VeriGate admission + historicalUnsignedRewritten: false",
    fieldKey: "signingQualification",
    unmetValue: "NOT_VERIFIED",
    metValue: "VERIFIED_SIMULATED",
  },
];

function dateLabel(value: string | null | undefined): string {
  if (!value) return "Not reported";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Invalid timestamp"
    : date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function ageLabel(value: string | null | undefined, capturedAt: string): string {
  if (!value) return "No receipt time reported";
  const ageMs = Date.parse(capturedAt) - Date.parse(value);
  if (!Number.isFinite(ageMs) || ageMs < 0) return "Age unavailable";
  const seconds = Math.floor(ageMs / 1000);
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

function StateTag({ children, tone = "neutral" }: { children: string; tone?: "neutral" | "warning" | "good" }) {
  return <span className={`jpr-tag jpr-tag--${tone}`}>{children}</span>;
}

function LoadingLines({ count = 2 }: { count?: number }) {
  return (
    <div className="jpr-skeleton" aria-busy="true">
      {Array.from({ length: count }, (_, index) => <span key={index} />)}
    </div>
  );
}

export default function JillPiReportingStatus() {
  const {
    ready, origin, configuration, configurationError, signed, signedError,
    legacy, legacyError, loading, refresh,
  } = useJillReportingStatus();
  const legacyRows = legacy?.fleet.filter((item) => !item.neverSeen && item.nodeId !== null) ?? [];
  const configuredOrigin = configuration?.jacobProductionOrigin || "Not reported";
  const audit = configuration?.audit;

  return (
    <section className="jpr" aria-labelledby="jpr-title" data-testid="jill-pi-reporting-status">
      <header className="jpr-head">
        <div className="jpr-heading">
          <span className="jpr-mark" aria-hidden="true">J</span>
          <div>
            <p className="jpr-kicker">Jill · source status</p>
            <h2 id="jpr-title">Pi reporting, as observed</h2>
          </div>
        </div>
        <button type="button" className="jpr-refresh" onClick={refresh} disabled={!ready || loading} data-testid="button-refresh-pi-reporting">
          {loading ? "Refreshing…" : "Refresh sources"}
        </button>
      </header>

      <p className="jpr-intro">
        A read-only view of this signed-in account on one current API origin. Reporting configuration is not proof of receipt, verified device identity, or physical location.
      </p>

      {!ready && (
        <div className="jpr-callout jpr-callout--notice" role="status" data-testid="status-reporting-auth">
          <strong>Authenticated account required</strong>
          <p>Source data is unavailable until the current account and API session are ready. No device state is inferred.</p>
        </div>
      )}

      <div className="jpr-scope-line" data-testid="text-reporting-origin">
        <span>Current API scope</span>
        <strong>{origin || "Current origin unavailable"}</strong>
      </div>

      <div className="jpr-panels">
        <section className="jpr-card jpr-config" aria-labelledby="jpr-config-title">
          <div className="jpr-card-head">
            <div><p className="jpr-index">SOURCE 01</p><h3 id="jpr-config-title">Reporting policy</h3></div>
            <StateTag tone={configurationError ? "warning" : configuration ? "neutral" : "neutral"}>
              {configurationError ? "READ FAILED" : configuration ? "CONFIGURATION" : "NO SNAPSHOT"}
            </StateTag>
          </div>
          {configurationError ? (
            <div className="jpr-error" role="alert" data-testid="error-reporting-configuration">
              <strong>Configuration could not be read</strong>
              <p>{configurationError} This source is unavailable; other source sections remain independent.</p>
            </div>
          ) : configuration && audit ? (
            <>
              <dl className="jpr-facts">
                <div><dt>Approved reporting origins</dt><dd>{configuration.approvedOrigins.length ? configuration.approvedOrigins.join(", ") : "None reported"}</dd></div>
                <div><dt>Jacob production origin</dt><dd>{configuredOrigin}</dd></div>
                <div><dt>Configuration captured</dt><dd>{dateLabel(configuration.capturedAt)}</dd></div>
              </dl>
              <div className="jpr-governance">
                <div className="jpr-governance-title">
                  <strong>Governance authentication</strong>
                  <StateTag tone="warning">NOT VERIFIED</StateTag>
                </div>
                <dl className="jpr-facts jpr-facts--compact">
                  <div><dt>Authority</dt><dd>{audit.authority || "Not configured"}</dd></div>
                  <div><dt>Configured</dt><dd>{audit.configured ? "Yes — configuration only" : "No — authentication gap"}</dd></div>
                  <div><dt>Qualification</dt><dd>{audit.qualification}</dd></div>
                  <div><dt>Historical unsigned records</dt><dd>{audit.historicalUnsignedRewritten ? "Reported rewritten" : "Not rewritten"}</dd></div>
                </dl>
                {!audit.authority || !audit.configured ? (
                  <p className="jpr-gap" data-testid="notice-authentication-gap">
                    Authentication gap: no configured governance authentication authority is reported. No signing success is inferred.
                  </p>
                ) : (
                  <p className="jpr-caveat">Configuration exists, but signing qualification is NOT_VERIFIED. A configured key or authority is not proof of verified signing. Older unsigned history remains unchanged.</p>
                )}
                <ReadinessGateSwitch
                  id="jill-pi-signing"
                  kind="NOT_VERIFIED"
                  subject="Pi signing qualification"
                  gates={PI_SIGNING_GATES}
                  className="mt-3"
                />
              </div>
            </>
          ) : ready && loading ? <LoadingLines count={3} /> : (
            <div className="jpr-empty" data-testid="text-configuration-unavailable">No configuration snapshot is available from this API.</div>
          )}
          <p className="jpr-smallprint">Approved origins describe destination policy only. They are not connectivity checks, shared credentials, firewall rules, or permission to fan out signed-chain requests.</p>
        </section>

        <section className="jpr-card jpr-signed" aria-labelledby="jpr-signed-title">
          <div className="jpr-card-head">
            <div><p className="jpr-index">SOURCE 02</p><h3 id="jpr-signed-title">Signed receipt readback</h3></div>
            <StateTag tone={signedError ? "warning" : "neutral"}>
              {signedError ? "READ FAILED" : signed ? "CURRENT API READ" : "NO SNAPSHOT"}
            </StateTag>
          </div>
          {signedError ? (
            <div className="jpr-error" role="alert" data-testid="error-signed-reporting">
              <strong>Signed receipt readback failed</strong>
              <p>{signedError} A failed owner-scope read is not an empty or offline fleet.</p>
            </div>
          ) : signed ? (
            <>
              <div className="jpr-snapshot-meta">
                <span>Snapshot captured</span><strong>{dateLabel(signed.capturedAt)}</strong>
                <span>Freshness policy</span><strong>{signed.freshnessSeconds.toLocaleString()} seconds</strong>
              </div>
              {signed.nodes.length === 0 ? (
                <div className="jpr-empty" data-testid="text-signed-no-receipts">
                  <strong>No signed receipts visible here</strong>
                  <p>This readback contains no registered signed node records for this account on the current API. It says nothing about devices reporting to another receiver.</p>
                </div>
              ) : (
                <ul className="jpr-node-list" data-testid="list-signed-nodes">
                  {signed.nodes.map((node) => {
                    const received = node.lastReceivedAt;
                    const recent = isRecentSignedObservation(node, signed);
                    return (
                      <li className="jpr-node" key={`${node.nodeId}-${node.keyId}`}>
                        <div className="jpr-node-head">
                          <div><span className="jpr-node-label">Reported node identity</span><strong>{node.nodeId}</strong></div>
                          <StateTag tone={recent ? "good" : "warning"}>{recent ? "RECENT AT SNAPSHOT" : "NO RECENT RECEIPT"}</StateTag>
                        </div>
                        <dl className="jpr-facts jpr-facts--compact">
                          <div><dt>Reported status</dt><dd>{node.status}</dd></div>
                          <div><dt>Reported role</dt><dd>{node.role || "Not reported"}</dd></div>
                          <div><dt>Key ID</dt><dd>{node.keyId}</dd></div>
                          <div><dt>Last received</dt><dd>{received ? `${dateLabel(received)} · ${ageLabel(received, signed.capturedAt)}` : "No receipt time reported"}</dd></div>
                          <div><dt>Last issued</dt><dd>{dateLabel(node.lastIssuedAt)}</dd></div>
                          <div><dt>Receipt hash</dt><dd className="jpr-hash">{node.receiptHash || "Not reported"}</dd></div>
                        </dl>
                        {!recent && <p className="jpr-caveat">A registered identity without a receipt inside this freshness window is not heartbeat presence.</p>}
                        {node.role?.toLowerCase().includes("pentest") && (
                          <p className="jpr-caveat">The reported role is source metadata; it does not bind this node to an operator or identify a physical Pi2.</p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          ) : ready && loading ? <LoadingLines count={2} /> : (
            <div className="jpr-empty" data-testid="text-signed-unavailable">No signed receipt snapshot is available from this API.</div>
          )}
        </section>

        <section className="jpr-card jpr-legacy" aria-labelledby="jpr-legacy-title">
          <div className="jpr-card-head">
            <div><p className="jpr-index">SOURCE 03</p><h3 id="jpr-legacy-title">Legacy/shared-bearer reports</h3></div>
            <StateTag tone={legacyError ? "warning" : "neutral"}>
              {legacyError ? "READ FAILED" : legacy ? "LEGACY OBSERVATIONS" : "NO SNAPSHOT"}
            </StateTag>
          </div>
          <p className="jpr-legacy-description">Operational reports from the legacy/shared-bearer source. These observations are not verified device identities.</p>
          {legacyError ? (
            <div className="jpr-error" role="alert" data-testid="error-legacy-reporting">
              <strong>Legacy report readback failed</strong>
              <p>{legacyError} No healthy or empty state is inferred from a failed read.</p>
            </div>
          ) : legacy ? (
            <>
              <p className="jpr-generated">Fleet observation generated {dateLabel(legacy.generatedAt)}</p>
              {legacyRows.length === 0 ? (
                <div className="jpr-empty" data-testid="text-legacy-no-observations">
                  <strong>No legacy reports visible here</strong>
                  <p>No previously seen observations with a node identifier were returned for this account on the current API. This does not establish that Pis are offline.</p>
                </div>
              ) : (
                <ul className="jpr-legacy-list" data-testid="list-legacy-reports">
                  {legacyRows.map((item, index) => (
                    <li key={`${item.nodeId}-${item.receiptType}-${index}`}>
                      <div className="jpr-node-head">
                        <div><span className="jpr-node-label">{item.label || item.receiptType}</span><strong>{item.nodeId}</strong></div>
                        <StateTag tone={item.stale ? "warning" : "neutral"}>{item.stale ? "REPORTED STALE" : "REPORTED NOT STALE"}</StateTag>
                      </div>
                      <dl className="jpr-facts jpr-facts--compact">
                        <div><dt>Receipt type</dt><dd>{item.receiptType}</dd></div>
                        <div><dt>Last seen</dt><dd>{dateLabel(item.lastSeen)}</dd></div>
                      </dl>
                      <p className="jpr-caveat">Legacy/shared-bearer operational report; not verified device identity or proof of physical location.</p>
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : ready && loading ? <LoadingLines count={2} /> : (
            <div className="jpr-empty" data-testid="text-legacy-unavailable">No legacy observation snapshot is available from this API.</div>
          )}
        </section>
      </div>

      <footer className="jpr-footer">
        <div className="jpr-footer-copy">
          <strong>Reporting is scoped, not federated</strong>
          <p>A Pi reporting to another approved receiver, such as guardianposse.com, will not automatically appear in this app’s source scope. Explicit admission and owner readback are required. This view does not change an installed Pi’s reporting destination or local Hub behavior.</p>
        </div>
        <Link href="/pi-telemetry" className="jpr-detail-link" data-testid="link-pi-telemetry-detail">Open detailed Pi telemetry <span aria-hidden="true">↗</span></Link>
      </footer>
    </section>
  );
}
