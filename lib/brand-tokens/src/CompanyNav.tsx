/// <reference types="vite/client" />
import { useId } from "react";
import "./company-nav.css";
import "./nucleus-dc.css";
import { NucleusBusinessCase } from "./NucleusBusinessCase.tsx";

export const COMPANY_SECTIONS = [
  { label: "About", path: "/about" },
  { label: "Services", path: "/services" },
  { label: "Regulations", path: "/regulations-library", href: "/kojie-tools/regulations-library" },
  { label: "Trust", path: "/trust" },
] as const;

export function CompanyNav({ base, current, compact = false, hubLoginHref }: {
  base: string; current?: string; compact?: boolean; hubLoginHref?: string;
}) {
  const prefix = base.replace(/\/$/, "");
  return <nav className={`gp-company-nav${compact ? " gp-company-nav--compact" : ""}`} aria-label="Guardian Posse company">
    {!compact && <a className="gp-company-brand" href={`${prefix}/`} aria-label="Guardian Posse — back to start">
      <img src={`${prefix}/guardian-posse-logo.png`} width="36" height="36" alt="" />
      <span>Guardian Posse <small>Software</small></span>
    </a>}
    <div className="gp-company-links">
      {COMPANY_SECTIONS.map(section => <a key={section.path}
        href={"href" in section ? section.href : `${prefix}${section.path}`}
        data-testid={`link-${section.path.slice(1)}`}
        aria-current={current === section.path ? "page" : undefined}>
        {section.label}
      </a>)}
      <details className="gp-company-products">
        <summary data-testid="menu-products">Products</summary>
        <div><a href={`${prefix}/white-label`} data-testid="link-white-label"
          aria-current={current === "/white-label" ? "page" : undefined}>CMMC White Label</a></div>
      </details>
      {hubLoginHref && <a href={hubLoginHref} className="gp-company-login" data-testid="link-hub-login">
        Log in to Hub
      </a>}
    </div>
  </nav>;
}

export function CompanyLead({ label, title, description }: { label: string; title: string; description: string }) {
  const heading = useId();
  return <section className="gp-company-lead" aria-labelledby={heading}>
    <div><p className="gp-company-label">{label}</p><h1 id={heading}>{title}</h1><p>{description}</p></div>
    <div className="gp-company-signal" aria-hidden="true">{[0, 1, 2, 3, 4, 5, 6, 7].map(i => <i key={i} style={{ animationDelay: `${i * 85}ms` }} />)}</div>
  </section>;
}

export const NUCLEUS_EVALUATION_MAILTO = `mailto:kojie@guardianposse.com?subject=${encodeURIComponent("Nucleus for Data Centers workload evaluation")}&body=${encodeURIComponent("Nucleus for Data Centers workload evaluation\n\nOrganization:\nWorkload type (storage, transfer, both):\nApproximate monthly stored GB-month and transferred GB/month:\nPreferred custody (hosted or installed Hub):\nData sensitivity (do not include CUI or sample data in this email):\nCurrent billing model (variable, committed, fixed):\n")}`;

const DC_METRICS: [string, string][] = [
  ["Original bytes", "Exact byte count of the customer-selected input, per file and in total."],
  ["Delivered bytes", "Compressed bytes plus every byte required to restore: container, decoder and any separately approved Codebook artifact."],
  ["Net reduction", "1 − delivered ÷ original, as a percent. Negative values are reported as expansion, never hidden."],
  ["Processing duration", "Wall-clock time for the stated profile on the stated host, from job start to verified output."],
  ["Effective rate", "Original input bytes ÷ processing duration. Includes I/O, verification and job overhead; it is not codec-only throughput."],
  ["Restoration verdict", "Pass or fail for the exact profile and workload: SHA-256 equality for NC2 data; decoded-sample or PSNR/SSIM scope for video."],
];

const DC_PATH: [string, string][] = [
  ["Scope", "Agree the workload, custody (hosted or installed Hub) and the data that stays out."],
  ["Baseline", "Measure original and delivered bytes, duration and restoration on your representative files."],
  ["Review", "Inspect receipts, expansions and failures together. Weak results end the evaluation honestly."],
  ["Proposal", "A scoped commercial proposal with acceptance criteria you set, not ones we assume."],
];

export function NucleusOverview({ detailHref, detailLabel = "Open the Nucleus workspace", integrityHref }: { detailHref: string; detailLabel?: string; integrityHref: string }) {
  return <div className="gp-company-page gp-dc" data-testid="nucleus-overview">
    <section className="gp-company-lead" aria-labelledby="nucleus-heading">
      <div><span className="gp-company-label">Nucleus for Data Centers</span>
        <h1 id="nucleus-heading">Move less data. Keep every byte.</h1>
        <ul className="gp-dc-highlights">
          <li>Guardian Posse’s NC2 lossless data codec</li>
          <li>Byte-exact restoration, checked with SHA-256</li>
          <li>Storage and transfer workload evaluation</li>
        </ul>
      </div>
    </section>
    <div className="gp-dc-body">
      <section className="gp-dc-demo" aria-labelledby="nucleus-demo-heading" data-testid="nucleus-testbed-feature">
        <span className="gp-dc-kicker">Interactive demonstration · Guardian Posse Grid</span>
        <h2 id="nucleus-demo-heading">See the PCM Testbed</h2>
        <ul className="gp-dc-list">
          <li>Run browser-executed PCM checks</li>
          <li>Inspect per-check results, timing and raw output where available</li>
          <li>Test fixtures and simulated state—not a live customer-data feed or an NC2 file benchmark</li>
        </ul>
        <a className="gp-dc-primary" href="/guardianposse-grid/pcm-testbed" data-testid="link-pcm-testbed">Open the interactive testbed →</a>
      </section>
      <div className="gp-dc-fit-grid">
        <section aria-labelledby="nucleus-codec-heading">
          <h2 id="nucleus-codec-heading">Use the Nucleus codec</h2>
          <ul className="gp-dc-list">
            <li>NC2-LZ77 v2 · NC2F v1 · non-empty files up to 8 MiB</li>
            <li>Compressed file, restored bytes, portable Node 20+ decoder and checksum receipt</li>
            <li>Delivered-byte accounting, including decoder overhead</li>
            <li>Expansion reported—not hidden as savings</li>
            <li>Authorized hosted workspace or installed Hub; no silent cloud fallback</li>
          </ul>
          <a href={detailHref} data-testid="link-nucleus-workspace">{detailLabel} →</a>
        </section>
        <section aria-labelledby="nucleus-scope-heading">
          <h2 id="nucleus-scope-heading">Know the scope</h2>
          <ul className="gp-dc-list">
            <li>Compression is not encryption and does not certify a system</li>
            <li>Checksum receipts are not signatures or independent approval</li>
            <li>No guaranteed savings or public customer-workload measurements</li>
            <li>Signed Codebook evaluation stays separate from NC2 file jobs</li>
            <li>Third-party FFmpeg video workflows are not GP’s Nucleus codec</li>
            <li>No CUI in public or hosted tools</li>
          </ul>
          <a href={integrityHref}>Read the integrity evaluation →</a>
        </section>
      </div>
      <details className="gp-dc-more">
        <summary>Technical details &amp; optional cost estimator</summary>
        <NucleusDetailedOverview />
      </details>
      <div className="gp-company-actions">
        <a className="gp-dc-primary" href={NUCLEUS_EVALUATION_MAILTO} data-testid="link-request-evaluation">Request a workload evaluation</a>
        <a href="/guardianposse-grid/contact">Discuss licensing and deployment →</a>
      </div>
    </div>
  </div>;
}

function NucleusDetailedOverview() {
  return <div className="gp-company-page gp-dc">
    <h2 className="gp-dc-detail-title">Workload evaluation &amp; technical disclosure</h2>
    <div className="gp-dc-cta" data-testid="section-dc-cta">
      <a href="#nucleus-spec" data-testid="link-technical-spec">Read the technical specification →</a>
      <p className="gp-dc-proof"><span>Byte-exact NC2 restoration</span><span>Delivered-byte accounting</span><span>Customer-set acceptance</span></p>
    </div>

    <div className="gp-dc-body">
      <section className="gp-dc-fit" aria-labelledby="dc-fit-h">
        <h2 id="dc-fit-h">Who this is for</h2>
        <div className="gp-dc-fit-grid">
          <div><h3>Good fit</h3><ul>
            <li>Infrastructure teams paying variable storage or transfer rates on repeatable data.</li>
            <li>Buyers who need original bytes back, verified, not “close enough”.</li>
            <li>Teams that will measure on their own files before committing budget.</li>
          </ul></div>
          <div><h3>Not a fit</h3><ul>
            <li>Already-compressed or encrypted payloads, which often expand.</li>
            <li>Fixed-price contracts with no near-term renegotiation.</li>
            <li>Anyone needing guaranteed savings, energy, water or PUE claims, or a compliance verdict.</li>
          </ul></div>
        </div>
      </section>

      <section className="gp-dc-metrics" aria-labelledby="dc-metrics-h" data-testid="section-dc-metrics">
        <h2 id="dc-metrics-h">What we measure <span className="gp-dc-seal gp-dc-seal--disclosure">Measurement plan</span></h2>
        <p className="gp-dc-sub">Public results: none authorized yet. Definitions are fixed before any number is shown.</p>
        <dl>{DC_METRICS.map(([k, d]) => <div key={k} data-testid={`metric-${k.toLowerCase().replace(/\s+/g, "-")}`}>
          <dt>{k}</dt><dd>{d}</dd><span className="gp-dc-unmeasured">Not yet measured</span>
        </div>)}</dl>
      </section>

      <NucleusBusinessCase />

      <section className="gp-dc-path" aria-labelledby="dc-path-h">
        <h2 id="dc-path-h">From inquiry to proposal</h2>
        <ol>{DC_PATH.map(([k, d], i) => <li key={k}><span className="gp-dc-step">{String(i + 1).padStart(2, "0")}</span><h3>{k}</h3><p>{d}</p></li>)}</ol>
        <p className="gp-dc-sub">Pilot assumptions may or may not require updates / revision as operational data arrives.</p>
      </section>

      <section id="nucleus-spec" className="gp-dc-spec" aria-labelledby="dc-spec-h" tabIndex={-1}>
        <header><p>Guardian Posse, LLC · Nucleus</p><h2 id="dc-spec-h">Technical Specification &amp; Disclosure of Capability</h2>
          <p className="gp-dc-meta">Status: Pre-fielded · Binding only as a statement of current capability, not of fielded performance.</p></header>
        <article><h3><span>§1</span> Data: original bytes restored <span className="gp-dc-seal gp-dc-seal--built">Built</span></h3><p>Nucleus NC2-LZ77 v2 in an NC2F v1 file accepts any non-empty file up to 8 MiB. Download the compressed file, restored bytes, matching portable Node 20+ decoder and checksum receipt. No Codebook is required. Results count the delivered decoder overhead and show negative savings when delivery expands the input.</p></article>
        <article><h3><span>§2</span> Video: choose the preservation scope <span className="gp-dc-seal gp-dc-seal--built">Built · third-party</span></h3><p>FFmpeg FFV1 lossless preserves canonical decoded YUV420 frames and optional PCM audio, not original container bytes. FFmpeg/libx264 lossy reports PSNR and SSIM with a 30 dB PSNR floor; it never promises lossless restoration. These are third-party video encoders, not GP’s Nucleus codec or universal improvements over other encoders.</p><p>Accepted MP4, MOV or MKV: one progressive H.264/FFV1 8-bit yuv420p video, even dimensions up to 640×480, 30 fps, 15 seconds, optionally one mono/stereo audio track. Extra tracks, chapters and rotation side data are rejected. CRF 18–34 is available for lossy video.</p></article>
        <article><h3><span>§3</span> Choose custody before selecting a file <span className="gp-dc-seal gp-dc-seal--built">Built</span></h3><p>Hosted operation requires verified sign-in, active workspace membership, a separate Nucleus entitlement and current launch approval. Save the Nucleus Only profile in Composer, then open the launched workspace. Selected files go to the API host and private App Storage only after explicit consent.</p><p>Installed operation uses a named local Hub operator and local disk plus PostgreSQL. Open the installed Composer workspace with <code>?native=1&amp;product=nucleus</code> on that Hub. There is no silent hosted fallback. Stored copies expire within 24 hours or may be deleted sooner; checksum receipts remain.</p></article>
        <article><h3><span>§4</span> Runtime availability is not release acceptance <span className="gp-dc-seal gp-dc-seal--disclosure">Disclosure</span></h3><p>Data processing needs the Node runtime, database and writable custody. Video additionally needs Linux, FFmpeg/ffprobe with FFV1 or libx264 and PSNR/SSIM, and working unshare/prlimit isolation. Mac and Windows video are unavailable in this worker. Playback requires a compatible Matroska player already installed; its installation size is not included in per-file savings.</p><p>Check each target’s dependencies, real restoration or quality results, exact release signature and independent installed-target qualification before production use. Missing release or target evidence blocks that target’s production acceptance. Source tests do not qualify a physical Mac or Pi.</p></article>
        <article><h3><span>§5</span> Nucleus compression; PCM governance <span className="gp-dc-seal gp-dc-seal--disclosure">Disclosure</span></h3><p>Nucleus encodes and restores data. PCM records the policy disposition separately. Compression is not encryption, and successful checks are not an automatic compliance verdict. File-console receipts are server-retained SHA-256 checksums, not signatures or proof of independent approval.</p></article>
        <article><h3><span>§6</span> Codebook evaluation stays separate <span className="gp-dc-seal gp-dc-seal--proposed">Proposed per workload</span></h3><p>NC2 file jobs do not activate a Codebook or route all network traffic. Full Codebook evaluation binds exact signed artifacts and receiver evidence; production promotion requires independent workload acceptance and explicit authorization. Nucleus is independently owned by GP; no third-party codec or patents are claimed as GP’s.</p></article>
        <article><h3><span>§7</span> Evidence status <span className="gp-dc-seal gp-dc-seal--disclosure">No public measurements</span></h3><p>No customer workload result or synthetic benchmark is published here. Customer-input projections are not measurements. Any future synthetic example must be labeled Synthetic and cannot establish performance on your data. Measured figures apply only to the stated profile, host and files, and may or may not require updates / revision as operational data arrives.</p></article>
        <div className="gp-company-actions"><a href="/network-nucleus">Open authorized data-path tooling →</a><a href="/products">Compare catalogue offerings →</a></div>
        <p className="gp-company-note">Do not submit CUI through the public or hosted console. No automatic private-file upload, network cutover, Codebook promotion, hardware acceptance, compliance certification or guaranteed savings is included.</p>
      </section>
    </div>
  </div>;
}

export function TrustOverview({ servicesHref, evidenceHref }: { servicesHref: string; evidenceHref: string }) {
  return <div className="gp-company-page">
    <CompanyLead label="Trust · Deployment & review" title="Know what your software can prove."
      description="Make an informed decision about where software runs, who can use it, and what records you can inspect. Confirm those answers for your specific workflow before you rely on it." />
    <div className="gp-company-body">
      <article><h2>Confirm where your data goes</h2><p>On-premises and air-gapped options depend on the installed package. Cloud-connected tools need connectivity. Confirm storage, retention, access and any external services before using sensitive material.</p></article>
      <article><h2>Keep people in charge</h2><p>Check calculations against approved inputs and applicable requirements. When AI assists, treat its output as advisory. An authorized reviewer makes the decision; a signed record alone cannot establish that the decision was correct.</p></article>
      <article><h2>Prepare for the assessment that applies</h2><p>Readiness work can help organize evidence and reduce rework. It is not an independent assessment, CMMC certification, regulatory approval or a FedRAMP authorization.</p></article>
      <article><h2>Verify the release you install</h2><p>Check the exact package and the applicable verification instructions for your target. Source tests and demonstrations are not proof that an installed system has been qualified.</p></article>
      <div className="gp-company-actions"><a href={servicesHref}>Explore readiness services →</a><a href={evidenceHref}>See how evidence helps →</a></div>
    </div>
  </div>;
}

export function EvidenceOverview({ evidenceHref, verificationHref }: { evidenceHref: string; verificationHref: string }) {
  return <div className="gp-company-page">
    <CompanyLead label="Evidence · Review and verification" title="Spend less time reconstructing the work."
      description="Keep the inputs, method, results and review decisions together. When a reviewer asks where a result came from, start with a record you can inspect instead of rebuilding the story from email and spreadsheets." />
    <div className="gp-company-body">
      <article><h2>Collect the records that matter</h2><p>For a radiological survey review, that could include the source measurements, the calculation method, the applicable criteria and the reviewer’s disposition. Evidence Collection helps organize the records for review.</p></article>
      <article><h2>Check integrity separately</h2><p>Where supported, VeriGate checks signed evidence against trusted verification material. It can help identify changed or untrusted records; it cannot confirm that field measurements, calculations or regulatory conclusions were correct.</p></article>
      <div className="gp-company-actions"><a href={evidenceHref}>Open Evidence Collection →</a><a href={verificationHref}>Read the integrity evaluation →</a></div>
      <p className="gp-company-note">Access may require sign-in. Do not upload controlled unclassified information to public tools.</p>
    </div>
  </div>;
}
