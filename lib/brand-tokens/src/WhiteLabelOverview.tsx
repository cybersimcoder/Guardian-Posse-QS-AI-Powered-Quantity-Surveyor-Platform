import './white-label-overview.css';
import { documentDestination } from './document-destination';

const points = [
  { k: 'Per-file access', v: 'Owners grant each original to named members. Readers see only the files they were granted.' },
  { k: 'Verified originals', v: 'Files are hashed in the browser and checked by the server before anyone can open them. Mismatches are quarantined.' },
  { k: 'Recorded changes', v: 'Uploads, grants, invitations and deletions are listed from the server record, nothing else.' },
  { k: 'Protected notices', v: 'On a configured release, owners can request minimal email notices. Recipients must sign in; an email never grants document access.' },
];

/** Public CMMC White Label overview; the current pilot remains non-CUI. The destination must identify the reviewed dedicated repository, never the shared Governance WhiteLabel console. */
export default function WhiteLabelOverview({ documentsHref }: { documentsHref?: string }) {
  const destination = documentDestination(documentsHref);
  return (
    <div className="gpwl" data-testid="page-white-label">
      <main className="gpwl-main">
        <p className="gpwl-eyebrow">Guardian Posse · approved-tester pilot</p>
        <h1>CMMC White Label</h1>
        <p className="gpwl-lede">Colleagues know exactly who can open each original file. Plain text, CSV and PDF up to 10 MiB, for non-CUI material only.</p>
        <div className="gpwl-cta">
          {destination
            ? <a className="gpwl-btn" href={destination} target="_top" data-testid="link-open-documents">Open the document room</a>
            : <p role="status" data-testid="documents-destination-unavailable">The dedicated document repository address has not been configured and reviewed for this site. Contact the operator. Shared-platform sign-in does not open this repository.</p>}
          <span>Approved testers only. Sign-in and owner invitation required on a configured dedicated deployment.</span>
        </div>
        <ol className="gpwl-points">
          {points.map((p, i) => (
            <li key={p.k}>
              <span className="gpwl-k">{String(i + 1).padStart(2, '0')} · {p.k}</span>
              <span>{p.v}</span>
            </li>
          ))}
        </ol>
        <p className="gpwl-note">Separate from Governance WhiteLabel, the workspace console. CUI storage, processing and transmission are the intended cloud deployment goal, not an enabled or qualified capability. Current pilot: non-CUI material only; live Google deployment acceptance is pending. Do not upload Controlled Unclassified Information. No uploaded logos in this release.</p>
      </main>
    </div>
  );
}
