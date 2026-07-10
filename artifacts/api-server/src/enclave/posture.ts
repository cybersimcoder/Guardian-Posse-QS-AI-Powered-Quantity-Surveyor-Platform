/**
 * OPERATOR POSTURE DASHBOARD (read-only, honest tiles)
 * ─────────────────────────────────────────────────────────────────────────────
 * Renders a single self-contained HTML page that shows the LIVE security posture
 * of the enclave: the egress guard counters, the crypto/FIPS attestation, and
 * every continuous-monitor check (pass / fail / skip) with its honest detail.
 *
 * HONESTY BOUNDARY:
 *   * Every tile reflects the SAME state the JSON endpoints report — a `skip` is
 *     shown as a distinct, neutral state, never coloured as a pass. A `fail` is
 *     red. We never invent a green tile for a check that did not actually run.
 *   * `renderPostureHtml` is pure (input → HTML string) and escapes all dynamic
 *     values, so it is unit-testable and safe to render attacker-influenced
 *     fields (e.g. a denied egress hostname).
 */

import type { MonitorReport, CheckResult } from "./monitor.js";

export interface PostureView {
  generatedAt: string;
  enclave: {
    offline: boolean;
    node: string;
    allowlist: string[];
    crypto: {
      keyedAlgorithm: string;
      fipsModeRequested: boolean;
      fipsModeActive: boolean;
      cmvpValidated: boolean;
      opensslVersion: string;
    };
  };
  egress: {
    installed: boolean;
    blocked: number;
    allowed: number;
    allowlist: string[];
  };
  monitor: MonitorReport;
}

function esc(v: unknown): string {
  return String(v)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function statusColor(s: CheckResult["status"]): string {
  if (s === "pass") return "#1f9d55";
  if (s === "fail") return "#e3342f";
  return "#8795a1"; // skip — neutral grey, never green
}

function checkRow(c: CheckResult): string {
  return `<tr>
    <td><code>${esc(c.name)}</code></td>
    <td><span class="badge" style="background:${statusColor(c.status)}">${esc(
    c.status.toUpperCase(),
  )}</span></td>
    <td class="detail">${esc(c.detail)}</td>
  </tr>`;
}

function boolBadge(v: boolean, trueText = "YES", falseText = "NO"): string {
  return `<span class="badge" style="background:${v ? "#1f9d55" : "#8795a1"}">${esc(
    v ? trueText : falseText,
  )}</span>`;
}

/** Pure render of the operator posture page. */
export function renderPostureHtml(v: PostureView): string {
  const c = v.enclave.crypto;
  // Tri-state rollup — a green badge means EVERY check actually passed. If any
  // check failed it is red; if nothing failed but some checks were skipped
  // (could not run) the top-line is neutral, never green. Skipped coverage must
  // not masquerade as a healthy posture.
  const anyFail = v.monitor.checks.some((x) => x.status === "fail");
  const anySkip = v.monitor.checks.some((x) => x.status === "skip");
  const overall = anyFail
    ? `<span class="badge" style="background:#e3342f">ATTENTION — A CHECK FAILED</span>`
    : anySkip
      ? `<span class="badge" style="background:#8795a1">PARTIAL — SOME CHECKS SKIPPED (NOT VERIFIED)</span>`
      : `<span class="badge" style="background:#1f9d55">ALL CHECKS PASSED</span>`;

  const activeAlg = (process.env.AUDIT_HMAC_ALG ?? "sha256").trim().toLowerCase();
  const activeAlgLabel = activeAlg === "sha384" ? "HMAC-SHA384" : activeAlg === "sha512" ? "HMAC-SHA512" : "HMAC-SHA256";
  const fipsLine = c.fipsModeActive
    ? "FIPS mode ACTIVE (OpenSSL) — this is a runtime state, NOT a CMVP-validation claim."
    : c.fipsModeRequested
      ? "FIPS mode REQUESTED but INACTIVE — fail-closed policy should have refused boot."
      : `FIPS mode OFF — ${activeAlgLabel} keyed integrity is in use (older records may carry a different algorithm — verification auto-detects each record's own tag) and is NOT FIPS 140-validated.`;

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Enclave Posture — Operator View</title>
<style>
  :root { color-scheme: dark; }
  body { margin:0; font:15px/1.5 ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;
         background:#12161c; color:#e6edf3; }
  .wrap { max-width:920px; margin:0 auto; padding:32px 20px 64px; }
  h1 { font-size:22px; margin:0 0 4px; }
  .sub { color:#8795a1; margin:0 0 24px; font-size:13px; }
  .card { background:#1a212b; border:1px solid #283142; border-radius:12px; padding:18px 20px; margin:0 0 18px; }
  .card h2 { font-size:14px; text-transform:uppercase; letter-spacing:.06em; color:#9fb0c3; margin:0 0 12px; }
  table { width:100%; border-collapse:collapse; }
  td { padding:8px 6px; border-top:1px solid #232c3a; vertical-align:top; }
  tr:first-child td { border-top:none; }
  td.detail { color:#aebfd0; font-size:13px; }
  code { background:#0f1319; padding:1px 6px; border-radius:5px; font-size:12.5px; }
  .badge { display:inline-block; padding:2px 9px; border-radius:999px; color:#fff; font-size:11.5px; font-weight:600; }
  .kv { display:grid; grid-template-columns:180px 1fr; gap:6px 14px; font-size:13.5px; }
  .kv div:nth-child(odd) { color:#8795a1; }
  .note { color:#8795a1; font-size:12.5px; margin-top:10px; }
  .pill-row { display:flex; gap:8px; flex-wrap:wrap; }
</style></head>
<body><div class="wrap">
  <h1>Verification Enclave — Posture (Operator View)</h1>
  <p class="sub">Read-only. Generated ${esc(v.generatedAt)} · ${overall}</p>

  <div class="card">
    <h2>Continuous-monitor checks</h2>
    <table>${v.monitor.checks.map(checkRow).join("")}</table>
    <p class="note">A <b>SKIP</b> is a check that could not run (e.g. no SBOM yet, no chained
      records, no external anchor) — it is shown grey and is never counted as a pass.</p>
  </div>

  <div class="card">
    <h2>Crypto / FIPS attestation</h2>
    <div class="kv">
      <div>Keyed algorithm</div><div><code>${esc(c.keyedAlgorithm)}</code></div>
      <div>FIPS mode requested</div><div>${boolBadge(c.fipsModeRequested)}</div>
      <div>FIPS mode active</div><div>${boolBadge(c.fipsModeActive)}</div>
      <div>CMVP validated</div><div>${boolBadge(c.cmvpValidated)}</div>
      <div>OpenSSL</div><div><code>${esc(c.opensslVersion)}</code></div>
      <div>Node</div><div><code>${esc(v.enclave.node)}</code></div>
    </div>
    <p class="note">${esc(fipsLine)}</p>
  </div>

  <div class="card">
    <h2>Egress guard</h2>
    <div class="kv">
      <div>Guard installed</div><div>${boolBadge(v.egress.installed)}</div>
      <div>Offline mode</div><div>${boolBadge(v.enclave.offline)}</div>
      <div>Attempts blocked</div><div><code>${esc(v.egress.blocked)}</code></div>
      <div>Connections allowed</div><div><code>${esc(v.egress.allowed)}</code></div>
    </div>
    <p class="note">Allowlist:</p>
    <div class="pill-row">${
      (v.egress.allowlist.length ? v.egress.allowlist : ["(none)"])
        .map((h) => `<span class="badge" style="background:#283142">${esc(h)}</span>`)
        .join("")
    }</div>
    <p class="note">Blocked attempts are evidence the default-deny boundary is enforcing,
      not merely declared.</p>
  </div>
</div></body></html>`;
}
