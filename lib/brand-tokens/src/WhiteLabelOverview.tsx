import './white-label-overview.css';

const points = [
  { k: 'Per-file access', v: 'Owners grant each original to named members. Readers see only the files they were granted.' },
  { k: 'Verified originals', v: 'Files are hashed in the browser and checked by the server before anyone can open them. Mismatches are quarantined.' },
  { k: 'Recorded changes', v: 'Uploads, grants, invitations and deletions are listed from the server record, nothing else.' },
  { k: 'Your identity', v: 'Organization display name and an accessible accent. Invitations are recorded, not emailed.' },
];

/** Public, non-CUI pilot overview. `documentsHref` must be the protected entry, e.g. BASE_URL of sovereign-wl-composer + 'documents.html'. */
export default function WhiteLabelOverview({ documentsHref }: { documentsHref: string }) {
  return (
    <div className="gpwl" data-testid="page-white-label">
      <main className="gpwl-main">
        <p className="gpwl-eyebrow">Guardian Posse White Label · pilot</p>
        <h1>Your organization's own document room.</h1>
        <p className="gpwl-lede">Colleagues know exactly who can open each original file. Plain text, CSV and PDF up to 10 MiB, for non-CUI material only.</p>
        <div className="gpwl-cta">
          <a className="gpwl-btn" href={documentsHref} data-testid="link-open-documents">Open the document room</a>
          <span>Sign-in required on a configured dedicated deployment. Owner invitation only.</span>
        </div>
        <ol className="gpwl-points">
          {points.map((p, i) => (
            <li key={p.k}>
              <span className="gpwl-k">{String(i + 1).padStart(2, '0')} · {p.k}</span>
              <span>{p.v}</span>
            </li>
          ))}
        </ol>
        <p className="gpwl-note">Non-CUI candidate: live Google deployment acceptance is pending. Do not store or share Controlled Unclassified Information. No uploaded logos in this release.</p>
      </main>
    </div>
  );
}
