import { useState, type FormEvent } from "react";
import { Link } from "wouter";
import SiteMeta from "@/components/SiteMeta";
import "./DesktopConnect.css";

export const DEFAULT_DESKTOP_HUB_URL = "http://127.0.0.1:8080/api";

export type DesktopHubUrlResult =
  | { ok: true; url: string }
  | { ok: false; error: string };

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);
const UI_PORTS = new Set(["5173", "5176"]);

/** Validate and normalize a Hub API address. Pure; performs no network access. */
export function normalizeDesktopHubUrl(input: string): DesktopHubUrlResult {
  const raw = input.trim();
  if (!raw) return { ok: false, error: "Enter a Hub API address." };
  if (raw.length > 1000) return { ok: false, error: "Use a shorter Hub API address." };
  let u: URL;
  try { u = new URL(raw); } catch { return { ok: false, error: "Enter a full address, including http:// or https://." }; }
  if (u.username || u.password) return { ok: false, error: "Remove credentials from the address." };
  if (u.search || raw.includes("?")) return { ok: false, error: "Remove the query string from the address." };
  if (u.hash || raw.includes("#")) return { ok: false, error: "Remove the fragment (#) from the address." };
  const host = u.hostname.toLowerCase();
  const loopback = LOOPBACK.has(host);
  if (u.protocol === "http:") {
    if (!loopback) return { ok: false, error: "HTTP is only allowed for localhost, 127.0.0.1 or [::1]. Use HTTPS for a VPN Hub." };
  } else if (u.protocol !== "https:") {
    return { ok: false, error: "Use http:// (this computer) or https:// (VPN Hub)." };
  }
  if (loopback && UI_PORTS.has(u.port)) {
    return { ok: false, error: `Port ${u.port} is a browser UI port, not the Hub API. Use the Hub API port.` };
  }
  let path = u.pathname.replace(/\/+$/, "");
  if (path === "") path = "/api";
  if (/\/api\/api$/i.test(path) || /\/api\/api\//i.test(path + "/")) {
    return { ok: false, error: "The address repeats /api. Use a single /api ending." };
  }
  if (!path.endsWith("/api")) return { ok: false, error: "The address must end with /api (or be the Hub root)." };
  const url = `${u.protocol}//${u.host}${path}`;
  if (`jacob-agent://connect-hub?hub=${encodeURIComponent(url)}`.length > 2048) {
    return { ok: false, error: "Use a shorter Hub API address." };
  }
  return { ok: true, url };
}

type CopyState = "idle" | "copied" | "failed";

export default function DesktopConnect() {
  const [value, setValue] = useState(DEFAULT_DESKTOP_HUB_URL);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [copy, setCopy] = useState<CopyState>("idle");

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const r = normalizeDesktopHubUrl(value);
    setCopy("idle");
    if (r.ok) { setPending(r.url); setError(null); }
    else { setPending(null); setError(r.error); }
  }

  async function onCopy() {
    if (!pending) return;
    try {
      if (!navigator.clipboard?.writeText) throw new Error("unavailable");
      await navigator.clipboard.writeText(pending);
      setCopy("copied");
    } catch { setCopy("failed"); }
  }

  const handoff = pending ? `jacob-agent://connect-hub?hub=${encodeURIComponent(pending)}` : null;

  return (
    <main className="dc gp-forest-stage evidence-brand" data-testid="page-desktop-connect">
      <SiteMeta title="Connect your desktop | Jacob" description="Hand off a Hub API address to the installed Jacob desktop. Local Hub first; optional existing VPN." path="/desktop-connect" />
      <div className="dc-wrap">
        <header className="dc-head">
          <p className="dc-eyebrow">Jacob desktop · LSOA Hub</p>
          <h1 className="dc-title gp-forest-display">Connect your desktop</h1>
          <p className="dc-lede">Three steps into the native Hub Connection panel you already have. This form does not contact your Hub or save its address.</p>
        </header>

        <ol className="dc-steps">
          <li className="dc-step">
            <span className="dc-num" aria-hidden="true">1</span>
            <div className="dc-body">
              <h2>Choose the Hub API address</h2>
              <p>The default is an example same-computer configuration. Edit it to match the port your Hub actually uses; this page does not discover it.</p>
              <form onSubmit={onSubmit} noValidate className="dc-form">
                <label htmlFor="dc-hub">Hub API address</label>
                <div className="dc-row">
                  <input id="dc-hub" data-testid="input-hub-url" type="url" inputMode="url" spellCheck={false} autoComplete="off"
                    value={value} onChange={e => { setValue(e.target.value); setPending(null); setCopy("idle"); setError(null); }}
                    aria-invalid={!!error} aria-describedby="dc-hub-help dc-hub-err" />
                  <button type="submit" className="dc-btn dc-btn--gold" data-testid="button-prepare-handoff">Prepare address</button>
                </div>
                <p id="dc-hub-help" className="dc-help">This computer: <code>http://127.0.0.1:PORT/api</code>. Existing VPN: <code>https://hub.example/api</code>. A root address gets <code>/api</code> added.</p>
                <p id="dc-hub-err" role="alert" className="dc-err" data-testid="text-hub-error">{error}</p>
              </form>
              {pending && (
                <div className="dc-result" data-testid="panel-pending-address">
                  <span className="dc-tag">Pending, not connected</span>
                  <code className="dc-addr" data-testid="text-normalized-address">{pending}</code>
                  <div className="dc-actions">
                    <button type="button" className="dc-btn" onClick={onCopy} data-testid="button-copy-address">Copy Hub address</button>
                    <span role="status" className="dc-copy">
                      {copy === "copied" && "Copied to clipboard."}
                      {copy === "failed" && "Copy was blocked. Select the address above and copy it manually."}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </li>

          <li className="dc-step">
            <span className="dc-num" aria-hidden="true">2</span>
            <div className="dc-body">
              <h2>Open installed Jacob and press Connect</h2>
              <p>The handoff only prefills the native Hub Connection panel. Review the address there and press <strong>Connect</strong> yourself. No credentials travel through this link.</p>
              {handoff
                ? <a className="dc-btn dc-btn--gold" href={handoff} data-testid="link-open-installed-jacob">Open installed Jacob</a>
                : <span className="dc-btn dc-btn--off" aria-disabled="true">Open installed Jacob</span>}
              <p className="dc-note">Requires a forthcoming compatible native build. On older installations, paste the copied address into the native Hub Connection panel.</p>
            </div>
          </li>

          <li className="dc-step">
            <span className="dc-num" aria-hidden="true">3</span>
            <div className="dc-body">
              <h2>Click Connect SpiderClaw in the native app</h2>
              <p>After activation on the installed Hub, <strong>Connect SpiderClaw</strong> issues a read-only credential on the <strong>same computer</strong> (loopback). For an approved remote Hub, use the separate <strong>Approve remote reader</strong> action in a compatible native build.</p>
            </div>
          </li>
        </ol>

        <section className="dc-aside" aria-labelledby="dc-vpn">
          <div>
            <h2 id="dc-vpn">Using an existing VPN</h2>
            <p>A VPN Hub connection uses that Hub's existing HTTPS endpoint. Remote SpiderClaw reading is optional and disabled by default: its operator must approve the exact Hub address and owner first. In Jacob, use <strong>Your Pis → Sign in to Hub</strong> with that owner account, then <strong>Approve remote reader</strong> and review the native confirmation. A two-minute single-use challenge creates a separate one-hour reader credential. Disconnect revokes that reader; <strong>Revoke all my remote readers</strong> also clears pending challenges using your owner session.</p>
            <p>This does not enroll devices, authorize commands or pentesting, or admit CUI. No VPN software is installed or reconfigured. HTTPS certificates must validate; unsupported gateways fail closed. Synthetic checks are not acceptance of a real VPN/Hub connection: live readback requires separate approval.</p>
          </div>
          <div>
            <h2>Staying in the browser</h2>
            <p>This page cannot detect an installed app or inspect your LAN or VPN, so it never shows a connected status. You can keep working in the cloud workspace without the desktop.</p>
          </div>
        </section>

        <footer className="dc-foot">
          <nav aria-label="Related setup">
            <Link href="/lsoa-desktop-agent/" data-testid="link-desktop-setup">Desktop agent setup</Link>
            <Link href="/spiderclaw-agent-hub" data-testid="link-agent-hub">SpiderClaw Agent Hub</Link>
            <Link href="/audit-evidence" data-testid="link-audit-evidence">Audit evidence</Link>
            <Link href="/connection-fabric" data-testid="link-connection-fabric">Connection fabric (advanced, separate)</Link>
          </nav>
        </footer>
      </div>
    </main>
  );
}
