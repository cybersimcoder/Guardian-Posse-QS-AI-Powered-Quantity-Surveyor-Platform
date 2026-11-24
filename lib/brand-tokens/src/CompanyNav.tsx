/// <reference types="vite/client" />
import { useId } from "react";
import "./company-nav.css";

export const COMPANY_SECTIONS = [
  { label: "About", path: "/about" },
  { label: "Services", path: "/services" },
  { label: "Nucleus", path: "/nucleus" },
  { label: "Regulations", path: "/regulations-library", href: "/kojie-tools/regulations-library" },
  { label: "Trust", path: "/trust" },
] as const;

export function CompanyNav({ base, current, compact = false }: { base: string; current?: string; compact?: boolean }) {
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

export function NucleusOverview({ detailHref, detailLabel = "Open the Nucleus workspace", integrityHref }: { detailHref: string; detailLabel?: string; integrityHref: string }) {
  return <div className="gp-company-page">
    <CompanyLead label="Nucleus · Governed compression" title="Compress. Verify. Measure the result."
      description="Reduce storage and transfer costs where your files allow it. Use GP’s Nucleus NC2 for byte-exact data restoration, or separately attributed video workflows for decoded-sample preservation and measured lossy quality. Savings are measured, never guaranteed." />
    <div className="gp-company-body">
      <div className="gp-company-actions"><a href={detailHref}>{detailLabel} →</a><a href="/guardianposse-grid/contact">Discuss licensing and deployment →</a></div>
      <article><h2>Data: original bytes restored</h2><p>Nucleus NC2-LZ77 v2 in an NC2F v1 file accepts any non-empty file up to 8 MiB. Download the compressed file, restored bytes, matching portable Node 20+ decoder and checksum receipt. No Codebook is required. Results count the delivered decoder overhead and show negative savings when delivery expands the input.</p></article>
      <article><h2>Video: choose the preservation scope</h2><p>FFmpeg FFV1 lossless preserves canonical decoded YUV420 frames and optional PCM audio, not original container bytes. FFmpeg/libx264 lossy reports PSNR and SSIM with a 30 dB PSNR floor; it never promises lossless restoration. These are third-party video encoders, not GP’s Nucleus codec or universal improvements over other encoders.</p><p>Accepted MP4, MOV or MKV: one progressive H.264/FFV1 8-bit yuv420p video, even dimensions up to 640×480, 30 fps, 15 seconds, optionally one mono/stereo audio track. Extra tracks, chapters and rotation side data are rejected. CRF 18–34 is available for lossy video.</p></article>
      <article><h2>Choose custody before selecting a file</h2><p>Hosted operation requires verified sign-in, active workspace membership, a separate Nucleus entitlement and current launch approval. Save the Nucleus Only profile in Composer, then open the launched workspace. Selected files go to the API host and private App Storage only after explicit consent.</p><p>Installed operation uses a named local Hub operator and local disk plus PostgreSQL. Open the installed Composer workspace with <code>?native=1&amp;product=nucleus</code> on that Hub. There is no silent hosted fallback. Stored copies expire within 24 hours or may be deleted sooner; checksum receipts remain.</p></article>
      <article><h2>Runtime availability is not release acceptance</h2><p>Data processing needs the Node runtime, database and writable custody. Video additionally needs Linux, FFmpeg/ffprobe with FFV1 or libx264 and PSNR/SSIM, and working unshare/prlimit isolation. Mac and Windows video are unavailable in this worker. Playback requires a compatible Matroska player already installed; its installation size is not included in per-file savings.</p><p>Check each target’s dependencies, real restoration or quality results, exact release signature and independent installed-target qualification before production use. Missing release or target evidence blocks that target’s production acceptance. Source tests do not qualify a physical Mac or Pi.</p></article>
      <article><h2>Nucleus compression; PCM governance</h2><p>Nucleus encodes and restores data. PCM records the policy disposition separately. Compression is not encryption, and successful checks are not an automatic compliance verdict. File-console receipts are server-retained SHA-256 checksums, not signatures or proof of independent approval.</p></article>
      <article><h2>Codebook evaluation stays separate</h2><p>NC2 file jobs do not activate a Codebook or route all network traffic. Full Codebook evaluation binds exact signed artifacts and receiver evidence; production promotion requires independent workload acceptance and explicit authorization. GP’s Nucleus is not AtomBeam’s NeurPac, and no third-party patents are claimed as GP’s.</p></article>
      <div className="gp-company-actions"><a href={integrityHref}>Read the integrity evaluation →</a><a href="/network-nucleus">Open authorized data-path tooling →</a><a href="/products">Compare catalogue offerings →</a></div>
      <p className="gp-company-note">Do not submit CUI through the public or hosted console. No automatic private-file upload, network cutover, Codebook promotion, hardware acceptance, compliance certification or guaranteed savings is included.</p>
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
