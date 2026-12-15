import { ArrowUpRight, Download } from "lucide-react";
import { LandingJacob } from "./LandingJacob";
import "./CmmcEspPanel.css";

interface CmmcEspPanelProps {
  contactHref: string;
}

export function CmmcEspPanel({ contactHref }: CmmcEspPanelProps) {
  return (
    <aside className="qs-esp" aria-labelledby="qs-esp-title" data-testid="panel-cmmc-esp">
      <p className="qs-esp-kicker">Start with Jacob Desktop</p>
      <h2 id="qs-esp-title" className="qs-esp-title" data-testid="text-esp-title">
        Install Jacob Desktop
      </h2>
      <p className="qs-esp-copy">
        Local AI on your desktop. Connect your Hub, then review approved Pi 1 governance and Pi 2 security evidence.
      </p>

      <figure className="qs-esp-figure">
        <div className="qs-esp-stage">
          <svg viewBox="0 0 372 156" className="qs-esp-svg" aria-hidden="true" focusable="false">
            <defs>
              <linearGradient id="qs-esp-gold" x1="0" x2="1">
                <stop offset="0" stopColor="#f5d16c" stopOpacity=".35" />
                <stop offset="1" stopColor="#f5d16c" stopOpacity=".95" />
              </linearGradient>
              <linearGradient id="qs-esp-teal" x1="0" x2="1">
                <stop offset="0" stopColor="#5eead4" stopOpacity=".45" />
                <stop offset="1" stopColor="#5eead4" stopOpacity=".95" />
              </linearGradient>
            </defs>

            {/* Jacob Desktop node (left) */}
            <rect x="10" y="42" width="76" height="62" rx="10" className="qs-esp-node qs-esp-node-gold" />
            <rect x="25" y="54" width="46" height="28" rx="4" className="qs-esp-screen" />
            <path d="M19 88h58" className="qs-esp-check" />
            <text x="48" y="72" textAnchor="middle" className="qs-esp-svg-badge">JACOB</text>

            {/* Bidirectional link: Jacob <-> Hub */}
            <path d="M88 73 H124" stroke="url(#qs-esp-gold)" strokeWidth="2.2" fill="none" />
            <path d="M120 68 l6 5 -6 5" className="qs-esp-arrowhead" />
            <path d="M92 68 l-6 5 6 5" className="qs-esp-arrowhead" />

            {/* Guardian Hub node (center) */}
            <rect x="128" y="34" width="84" height="78" rx="10" className="qs-esp-shared" />
            <rect x="142" y="47" width="56" height="10" rx="3" className="qs-esp-goldfill" />
            <rect x="142" y="63" width="44" height="6" rx="2" className="qs-esp-ink" />
            <rect x="142" y="74" width="52" height="6" rx="2" className="qs-esp-ink" />
            <text x="170" y="99" textAnchor="middle" className="qs-esp-svg-sub">HUB · PCM</text>

            {/* Independent, bidirectional Hub connections; not live status. */}
            <path d="M212 62 C226 62 226 42 242 42" className="qs-esp-link" />
            <path d="M212 84 C226 84 226 106 242 106" className="qs-esp-link-teal" />
            <path d="M238 38 l5 4 -5 4" className="qs-esp-arrowhead" />
            <path d="M238 102 l5 4 -5 4" className="qs-esp-arrowhead-teal" />
            <path d="M218 58 l-5 4 5 4" className="qs-esp-arrowhead" />
            <path d="M218 80 l-5 4 5 4" className="qs-esp-arrowhead-teal" />

            {/* Pi 1: Governance (top right) */}
            <rect x="245" y="18" width="66" height="48" rx="8" className="qs-esp-node qs-esp-node-gold" />
            <text x="278" y="39" textAnchor="middle" className="qs-esp-svg-badge">PI 1</text>
            <text x="278" y="54" textAnchor="middle" className="qs-esp-svg-sub">GOV · NC2</text>

            {/* Pi 2: Security (bottom right) */}
            <rect x="245" y="82" width="66" height="48" rx="8" className="qs-esp-review" />
            <text x="278" y="103" textAnchor="middle" className="qs-esp-svg-badge-teal">PI 2</text>
            <text x="278" y="118" textAnchor="middle" className="qs-esp-svg-sub">SECURITY</text>

            {/* Sightlines from Jacob mascot */}
            <path d="M338 66 L312 46" className="qs-esp-sight" />
            <path d="M338 66 L312 102" className="qs-esp-sight" />
          </svg>
          <div className="qs-esp-jacob">
            <LandingJacob
              size={64}
              alt="Jacob, the Guardian Posse desktop agent, in yellow-and-navy workwear alongside the Hub, Pi 1, and Pi 2 governance diagram"
              data-testid="img-esp-jacob"
            />
          </div>
        </div>
        <figcaption className="qs-esp-steps">
          <span>Jacob Desktop</span>
          <span>Guardian Hub</span>
          <span>Pi 1 &amp; Pi 2</span>
        </figcaption>
        <p className="qs-esp-jacob-note" data-testid="text-esp-jacob">
          <span className="qs-esp-jacob-label">Your model · Your Hub · Your approval</span>
          <span>Illustrated connections, not live device status.</span>
        </p>
      </figure>

      <a
        href="/lsoa-desktop-agent/#install"
        className="qs-esp-cta"
        data-testid="link-jacob-install-guide"
      >
        Set up Jacob Desktop
        <ArrowUpRight aria-hidden="true" className="qs-esp-cta-icon" />
      </a>

      <p className="qs-esp-download-note">
        Native app: use your administrator’s approved release. Public downloads below prepare prerequisites only; they do not install Jacob.
      </p>
      <div className="qs-esp-subactions">
        <a
          href="/api/lsoa/install.sh"
          download="lsoa-install.sh"
          className="qs-esp-subcta"
          data-testid="link-jacob-install-unix"
        >
          <Download aria-hidden="true" className="qs-esp-subicon" />
          macOS / Linux prep (.sh)
        </a>
        <a
          href="/api/lsoa/install.ps1"
          download="lsoa-install.ps1"
          className="qs-esp-subcta"
          data-testid="link-jacob-install-win"
        >
          <Download aria-hidden="true" className="qs-esp-subicon" />
          Windows prep (.ps1)
        </a>
      </div>

      <p className="qs-esp-scope" data-testid="text-esp-scope">
        Connect in Jacob’s Hub Connection panel with explicit approval. Pi enrollment and assessment authorization are separate.{" "}
        <a
          href={contactHref}
          target="_blank"
          rel="noopener noreferrer"
          className="qs-esp-scope-link"
          data-testid="link-esp-contact"
        >
          Discuss CMMC scope
        </a>
      </p>
    </aside>
  );
}
