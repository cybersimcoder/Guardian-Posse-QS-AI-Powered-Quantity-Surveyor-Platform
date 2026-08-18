/**
 * HipaaEvidence.tsx — HIPAA Security Rule evidence page
 * Uses FrameworkEvidencePage with hubId='hipaa-hub' so POAM + Evidence xlsx downloads are live.
 */
import { FrameworkEvidencePage, FrameworkMeta } from '@/components/FrameworkEvidencePage';

export const FW: FrameworkMeta = {
  id: 'hipaa',
  name: 'HIPAA Security Rule Evidence',
  version: '45 CFR Part 164 Subpart C',
  badgeLabel: 'HIPAA Security',
  accentColor: '#8B5CF6',
  asOfDate: 'August 18, 2026',
  hubId: 'hipaa-hub',
  description:
    'Per-specification artifact mapping for the HIPAA Security Rule (45 CFR Part 164, Subpart C). ' +
    'Covers all Administrative, Physical, and Technical Safeguard required and addressable implementation ' +
    'specifications, with the Guardian Posse receipt primitive that closes the evidence chain for each. ' +
    'Use the download buttons above to export a live POA&M register and evidence collection workbook.',
  families: [
    {
      abbrev: 'ADM',
      name: 'Administrative Safeguards (§164.308)',
      controls: [
        { id: '§164.308(a)(1)(i)',   title: 'Risk Analysis',                    status: 'MET',       mechanism: 'Annual risk assessment via FAM-ATO framework. CRTA-CR seals each risk assessment package.', gpReceipt: 'CRTA-CR', artifact: 'Risk assessment report + CRTA-CR seal' },
        { id: '§164.308(a)(1)(ii)',  title: 'Risk Management',                  status: 'MET',       mechanism: 'Risk register with tracked mitigations. OTComply continuous monitoring. OICDB-CR receipts.', gpReceipt: 'OICDB-CR', artifact: 'Risk register + mitigation log + OICDB-CR' },
        { id: '§164.308(a)(1)(iii)', title: 'Sanction Policy',                  status: 'MET',       mechanism: 'AUP includes sanction provisions. HR procedure documented. CRTA-CR seals policy version.', gpReceipt: 'CRTA-CR', artifact: 'Sanction policy + CRTA-CR seal' },
        { id: '§164.308(a)(1)(iv)',  title: 'Information System Activity Review',status: 'MET',       mechanism: 'Structured audit log reviewed via OTComply weekly. OICDB-CR documents each review cycle.', gpReceipt: 'OICDB-CR', artifact: 'OTComply review report + OICDB-CR' },
        { id: '§164.308(a)(2)',      title: 'Assigned Security Responsibility',  status: 'MET',       mechanism: 'HIPAA Security Officer designated. CRTA-CR seals the designation record.', gpReceipt: 'CRTA-CR', artifact: 'Security Officer designation + CRTA-CR' },
        { id: '§164.308(a)(3)(i)',   title: 'Authorization and Supervision',     status: 'MET',       mechanism: 'Clerk RBAC controls ePHI access. Role assignments require manager approval. ACL-CR.', gpReceipt: 'ACL-CR',  artifact: 'Clerk role assignment log + ACL-CR' },
        { id: '§164.308(a)(3)(ii)',  title: 'Clearance Procedure',               status: 'MET',       mechanism: 'Background check and role-appropriateness review prior to access grant. ACL-CR.', gpReceipt: 'ACL-CR',  artifact: 'Access clearance procedure + ACL-CR' },
        { id: '§164.308(a)(3)(iii)', title: 'Termination Procedures',            status: 'MET',       mechanism: 'Automated Clerk account deactivation on HR termination signal. Within 24h. ACL-CR.', gpReceipt: 'ACL-CR',  artifact: 'Termination workflow + ACL-CR' },
        { id: '§164.308(a)(4)(ii)',  title: 'Access Authorization',              status: 'MET',       mechanism: 'Clerk RBAC with role-based ePHI access policies. Least-privilege basis. ACL-CR.', gpReceipt: 'ACL-CR',  artifact: 'ePHI access policy + Clerk role config + ACL-CR' },
        { id: '§164.308(a)(5)(i)',   title: 'Security Awareness Program',        status: 'MET',       mechanism: 'Annual HIPAA security training via SpiderClaw. MIA-CR seals training content.', gpReceipt: 'MIA-CR',  artifact: 'Annual training completion + MIA-CR' },
        { id: '§164.308(a)(5)(ii)',  title: 'Malicious Software Protection',     status: 'MET',       mechanism: 'SAST + dependency audit on every CI build. OICDB-CR receipts.', gpReceipt: 'OICDB-CR', artifact: 'SAST report + OICDB-CR' },
        { id: '§164.308(a)(6)(i)',   title: 'Security Incident Response',        status: 'MET',       mechanism: 'IR runbook covers ePHI breach scenarios. HIPAA breach notification procedure. CRTA-CR.', gpReceipt: 'CRTA-CR', artifact: 'IR runbook + breach notification procedure + CRTA-CR' },
        { id: '§164.308(a)(7)(i)',   title: 'Data Backup Plan',                  status: 'MET',       mechanism: 'PostgreSQL automated daily backups. Object storage versioning. CRTA-CR on completion.', gpReceipt: 'CRTA-CR', artifact: 'Backup schedule config + CRTA-CR' },
        { id: '§164.308(a)(7)(ii)',  title: 'Disaster Recovery Plan',            status: 'PARTIAL',   mechanism: 'Recovery runbook documented (RTO 4h / RPO 1h). DR failover test not yet conducted.', gpReceipt: 'CRTA-CR', artifact: 'DR runbook + RTO/RPO targets — DR test POAM open' },
        { id: '§164.308(a)(7)(iii)', title: 'Emergency Mode Operation',          status: 'PARTIAL',   mechanism: 'Emergency mode procedure in runbook. Multi-region deployment not yet implemented.', gpReceipt: 'CRTA-CR', artifact: 'Emergency mode procedure — multi-region POAM open' },
        { id: '§164.308(a)(8)',      title: 'Evaluation',                        status: 'PARTIAL',   mechanism: 'Initial evaluation complete. Annual re-evaluation cadence not yet formalized.', gpReceipt: 'CRTA-CR', artifact: 'Initial evaluation report — annual cadence POAM open' },
        { id: '§164.308(b)',         title: 'Business Associate Contracts',      status: 'MET',       mechanism: 'BAA templates executed before any ePHI sharing. CRTA-CR seals each BAA.', gpReceipt: 'CRTA-CR', artifact: 'Executed BAA documents + BAA registry + CRTA-CR' },
      ],
    },
    {
      abbrev: 'PHY',
      name: 'Physical Safeguards (§164.310)',
      controls: [
        { id: '§164.310(a)(1)',  title: 'Facility Access Controls',  status: 'MET',  mechanism: 'Cloud-hosted; physical access controls inherited from Replit/cloud datacenter operator.',    gpReceipt: 'CRTA-CR', artifact: 'Cloud operator facility access documentation (inherited)' },
        { id: '§164.310(b)',     title: 'Workstation Use',           status: 'MET',  mechanism: 'Workstation policy documented. Endpoint DLP configured. Remote wipe via MDM. CRTA-CR.', gpReceipt: 'CRTA-CR', artifact: 'Workstation use policy + MDM config + CRTA-CR' },
        { id: '§164.310(c)',     title: 'Workstation Security',      status: 'MET',  mechanism: 'Clear desk policy. Screen lock on 5-min idle. Policy acknowledged by all workforce.',    gpReceipt: 'CRTA-CR', artifact: 'Clear desk policy + screen lock config + acknowledgement log' },
        { id: '§164.310(d)(1)', title: 'Device and Media Controls', status: 'MET',  mechanism: 'Digital shredding procedure for decommissioned storage. Certificate of destruction. CRTA-CR.', gpReceipt: 'CRTA-CR', artifact: 'Disposal procedure + certificate of destruction log + CRTA-CR' },
      ],
    },
    {
      abbrev: 'TECH',
      name: 'Technical Safeguards (§164.312)',
      controls: [
        { id: '§164.312(a)(1)', title: 'Unique User Identification',      status: 'MET', mechanism: 'Clerk UUID-based user IDs are globally unique and non-reusable. Never reassigned.', gpReceipt: 'CRTA-CR', artifact: 'Clerk UUID policy + identifier audit log' },
        { id: '§164.312(a)(2)', title: 'Emergency Access Procedure',      status: 'MET', mechanism: 'Break-glass admin account with audit trail. CRTA-CR on each emergency access event.', gpReceipt: 'CRTA-CR', artifact: 'Emergency access procedure + break-glass audit log + CRTA-CR' },
        { id: '§164.312(a)(3)', title: 'Automatic Logoff',                status: 'MET', mechanism: 'Clerk JWT expiry enforces 30-min idle session termination.', gpReceipt: 'CRTA-CR', artifact: 'Clerk session config + idle-timeout policy' },
        { id: '§164.312(a)(4)', title: 'Encryption and Decryption',       status: 'MET', mechanism: 'AES-256-GCM at rest, TLS 1.3 in transit. ML-KEM-768 PQC key encapsulation.', gpReceipt: 'CRTA-CR', artifact: 'Encryption config + TLS enforcement + ML-KEM-768 receipt' },
        { id: '§164.312(b)',    title: 'Audit Controls',                   status: 'MET', mechanism: 'HMAC-keyed structured audit log on all ePHI-adjacent endpoints. EVCC-CR per event.', gpReceipt: 'EVCC-CR', artifact: 'HMAC audit log schema + EVCC-CR event receipt' },
        { id: '§164.312(c)(1)', title: 'Integrity — Authentication',      status: 'MET', mechanism: 'CRTA Merkle chain seals ePHI records. SHA-256 hash bound to each record.', gpReceipt: 'CRTA-CR', artifact: 'CRTA Merkle chain receipt + SHA-256 record hash' },
        { id: '§164.312(d)',    title: 'Person or Entity Authentication', status: 'MET', mechanism: 'Clerk MFA (TOTP). JWT bearer token + session validation. CRTA-CR on each auth.', gpReceipt: 'CRTA-CR', artifact: 'Clerk MFA config + JWT validation + CRTA-CR' },
        { id: '§164.312(e)(1)', title: 'Transmission Integrity Controls', status: 'MET', mechanism: 'TLS 1.3 message integrity + HMAC on API payloads. CRTA chain anchors transmission.', gpReceipt: 'CRTA-CR', artifact: 'TLS integrity config + HMAC payload audit + CRTA-CR' },
        { id: '§164.312(e)(2)', title: 'Transmission Encryption',         status: 'MET', mechanism: 'TLS 1.3 enforced on all API endpoints via Replit proxy. No plaintext ePHI.', gpReceipt: 'CRTA-CR', artifact: 'TLS enforcement config + Replit proxy TLS documentation' },
      ],
    },
    {
      abbrev: 'ORG',
      name: 'Organizational Requirements (§164.314)',
      controls: [
        { id: '§164.314(a)', title: 'Business Associate Contracts — Compliance', status: 'MET', mechanism: 'BAA execution required before any ePHI sharing. BAA compliance tracker maintained. CRTA-CR.', gpReceipt: 'CRTA-CR', artifact: 'BAA tracker + executed BAA documents + CRTA-CR seals' },
      ],
    },
    {
      abbrev: 'POL',
      name: 'Policies and Procedures (§164.316)',
      controls: [
        { id: '§164.316(a)', title: 'Policies and Procedures',  status: 'MET', mechanism: 'HIPAA Security policies CM-Vault managed. CRTA-CR seals each policy version. Annual review.', gpReceipt: 'CRTA-CR', artifact: 'HIPAA Security policy set + CM-Vault version history + CRTA-CR' },
        { id: '§164.316(b)', title: 'Documentation — Retention', status: 'MET', mechanism: 'Document retention policy enforced: 6-year minimum for all HIPAA security documentation.', gpReceipt: 'CRTA-CR', artifact: 'Document retention policy + retention schedule + CRTA-CR' },
      ],
    },
  ],
};

export default function HipaaEvidence() {
  return <FrameworkEvidencePage fw={FW} />;
}
