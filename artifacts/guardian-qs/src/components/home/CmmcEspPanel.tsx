import { ArrowUpRight } from "lucide-react";
import { JacobCharacter } from "@workspace/brand-tokens/JacobCharacter";
import "./CmmcEspPanel.css";

interface CmmcEspPanelProps {
  contactHref: string;
}

export function CmmcEspPanel({ contactHref }: CmmcEspPanelProps) {
  return (
    <aside className="qs-esp" aria-labelledby="qs-esp-title" data-testid="panel-cmmc-esp">
      <p className="qs-esp-kicker">CMMC service partner</p>
      <h2 id="qs-esp-title" className="qs-esp-title" data-testid="text-esp-title">
        Your external service provider for CMMC
      </h2>
      <p className="qs-esp-copy">Clear responsibilities. Organized evidence. Human-led readiness.</p>

      <figure className="qs-esp-figure">
        <div className="qs-esp-stage">
        <svg viewBox="0 0 372 150" className="qs-esp-svg" aria-hidden="true" focusable="false">
          <defs>
            <linearGradient id="qs-esp-gold" x1="0" x2="1">
              <stop offset="0" stopColor="#f5d16c" stopOpacity=".25" />
              <stop offset="1" stopColor="#f5d16c" stopOpacity=".9" />
            </linearGradient>
          </defs>
          {/* Your team */}
          <circle cx="48" cy="48" r="30" className="qs-esp-node" />
          <circle cx="40" cy="42" r="6" className="qs-esp-ink" />
          <circle cx="56" cy="42" r="6" className="qs-esp-ink" />
          <path d="M29 62c3-8 19-8 19 0M48 62c3-8 19-8 19 0" className="qs-esp-stroke" />
          {/* Guardian Posse */}
          <circle cx="48" cy="112" r="30" className="qs-esp-node qs-esp-node-gold" />
          <path d="M48 96l12 5v9c0 8-6 13-12 15-6-2-12-7-12-15v-9z" className="qs-esp-shield" />
          <path d="M43 111l4 4 7-8" className="qs-esp-check" />
          {/* converge */}
          <path d="M78 52 C110 56 112 78 140 80 M78 108 C110 104 112 82 140 80" className="qs-esp-link" />
          {/* shared responsibility */}
          <rect x="140" y="58" width="76" height="44" rx="8" className="qs-esp-shared" />
          <line x1="178" y1="64" x2="178" y2="96" className="qs-esp-divider" />
          <rect x="150" y="70" width="20" height="4" rx="2" className="qs-esp-ink" />
          <rect x="150" y="80" width="14" height="4" rx="2" className="qs-esp-ink" />
          <rect x="186" y="70" width="20" height="4" rx="2" className="qs-esp-goldfill" />
          <rect x="186" y="80" width="14" height="4" rx="2" className="qs-esp-goldfill" />
          {/* arrow */}
          <path d="M218 80 H246" stroke="url(#qs-esp-gold)" strokeWidth="2.5" fill="none" />
          <path d="M242 74 l7 6 -7 6" className="qs-esp-arrowhead" />
          {/* prep folder */}
          <path d="M256 60h18l6 6h22v40h-46z" className="qs-esp-folder" />
          <rect x="264" y="76" width="30" height="3" rx="1.5" className="qs-esp-ink" />
          <rect x="264" y="84" width="24" height="3" rx="1.5" className="qs-esp-ink" />
          <rect x="264" y="92" width="18" height="3" rx="1.5" className="qs-esp-ink" />
          {/* Jacob reviewing the prepared evidence */}
          <rect x="250" y="54" width="58" height="58" rx="6" className="qs-esp-review" />
          <path d="M340 50 L306 72" className="qs-esp-sight" />
          <path d="M340 50 L306 98" className="qs-esp-sight" />
        </svg>
        <div className="qs-esp-jacob">
          <JacobCharacter pose="introduce" size={64} shadow={false} alt="Jacob, the Guardian Posse evidence-review assistant, gesturing toward the prepared evidence folder" data-testid="img-esp-jacob" />
        </div>
        </div>
        <figcaption className="qs-esp-steps">
          <span>Your team + Guardian Posse</span>
          <span>Shared responsibility</span>
          <span>Assessment preparation</span>
        </figcaption>
        <p className="qs-esp-jacob-note" data-testid="text-esp-jacob">
          <span className="qs-esp-jacob-label">Jacob · Evidence-review assistance</span>
          <span>Approved inputs. Human-reviewed findings.</span>
        </p>
      </figure>

      <a
        href={contactHref}
        target="_blank"
        rel="noopener noreferrer"
        className="qs-esp-cta"
        data-testid="link-esp-contact"
      >
        Discuss your CMMC scope <ArrowUpRight aria-hidden="true" className="qs-esp-cta-icon" />
      </a>
      <p className="qs-esp-scope" data-testid="text-esp-scope">
        Your scope and responsibilities are agreed in writing. Assessment and certification remain independent.
      </p>
    </aside>
  );
}
