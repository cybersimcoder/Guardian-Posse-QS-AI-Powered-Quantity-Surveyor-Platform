// Grid operator navigation. Internal routes are artifact-relative (wouter base).
// `sibling: true` marks Guardian QS paths that must use a full-navigation anchor.
// `external: true` marks another artifact's absolute path (plain anchor, its own auth).
export type GridNavItem = { label: string; href: string; desc: string; sibling?: boolean; external?: boolean };
export type GridNavGroup = { id: string; label: string; summary: string; items: GridNavItem[] };

export const GRID_NAV: GridNavGroup[] = [
  {
    id: 'command',
    label: 'Command center',
    summary: 'Jacob’s home for SpiderClaw, compliance and evidence actions, with a plain-English activity log.',
    items: [
      { label: 'Jacob home & activity log', href: '/', desc: 'Every action in one place and what has happened, in plain English' },
      { label: 'SpiderClaw platforms', href: '/spiderclaw-compliance', desc: 'Platforms reporting to SpiderClaw and their receipts' },
      { label: 'SpiderClaw field checks', href: '/zeroclaw', desc: 'Findings from enrolled Pi nodes; sending a check needs the bridge key' },
      { label: 'Compliance console', href: '/compliance', desc: 'Your OTComply posture as the server reports it' },
      { label: 'Ask Jacob about evidence', href: '/ai-governance-evidence/jacob', desc: 'General CMMC / FedRAMP evidence questions; a person reviews answers', external: true },
      { label: 'Your audit trail', href: '/audit-evidence', desc: 'The full records behind the activity log', sibling: true },
    ],
  },
  {
    id: 'install',
    label: 'Install',
    summary: 'Review packages and Hub setup. Navigation never installs or enrolls a device.',
    items: [
      { label: 'Pi packages & setup', href: '/installer-pi', desc: 'Review package delivery targets; the included walkthrough cannot install media or enroll devices' },
      { label: 'Full Hub Install & Verify', href: '/full-hub-install', desc: 'Read-only check first, then approved install or update, verification and recovery', sibling: true },
      { label: 'Desktop Agent Setup', href: '/sovereign-desktop-agent', desc: 'Point the agent at the Hub API listener (/api), not the UI port', sibling: true },
    ],
  },
  {
    id: 'fleet',
    label: 'Fleet',
    summary: 'Enrolled nodes and the telemetry they have signed and reported.',
    items: [
      { label: 'Pi Fleet', href: '/pi-fleet', desc: 'Enrolled nodes, last reported heartbeat, and Add a Pi' },
      { label: 'Receipt Ledger', href: '/receipts', desc: 'Inspect receipt records returned by this deployment’s ledger' },
      { label: 'Fleet Verification', href: '/pi-fleet/defense-case', desc: 'Recorded fleet checks, test procedure and evidence card' },
      { label: 'Chain Evidence', href: '/chain-evidence', desc: 'Inspect receipt chains and their linkage' },
    ],
  },
  {
    id: 'verify',
    label: 'Verify',
    summary: 'Check properties and evidence yourself. Results reflect what you run.',
    items: [
      { label: 'PCM Property Validator', href: '/pcm-testbed', desc: 'Run browser property checks and read each result; not a hardware qualification' },
      { label: 'Edge / Core Bridge Validator', href: '/bridge', desc: 'Validate a record in the browser edge and the server core independently' },
      { label: 'Codec Pipeline Validator', href: '/pipeline', desc: 'Round-trip or upload data through the codec and check the result (not production traffic)' },
      { label: 'RTOS SDK Check', href: '/rtos-sdk', desc: 'Validate an SDK integration against the published contract' },
      { label: 'LWQP Checkpoint Verifier', href: '/lwqp-checkpoint', desc: 'Check an uploaded safetensors checkpoint; review the verifier’s stated limits' },
    ],
  },
  {
    id: 'build',
    label: 'Build',
    summary: 'SDKs and runtimes for integrating governance into your own systems.',
    items: [
      { label: 'Nucleus RTOS SDK', href: '/nucleus-rtos-sdk', desc: 'SDK documentation and integration guide' },
      { label: 'GP_RTOS POSIX Proof Runtime', href: '/gp-rtos', desc: 'Linux x86_64 / aarch64 host runtime with receipts, manifest, SBOM and stated target-RTOS exclusions' },
    ],
  },
  {
    id: 'comms',
    label: 'Secure Comms',
    summary: 'Post-quantum messaging and session tools (ML-KEM-768, ML-DSA-65).',
    items: [
      { label: 'Secure Comms Hub', href: '/secure-comms', desc: 'Entry point for the secure messaging and meeting tools' },
      { label: 'PQ Messenger', href: '/pq-messenger', desc: 'ML-KEM-768 key encapsulation with ML-DSA-65 message signing' },
      { label: 'Sovereign Messenger', href: '/sovereign-messenger-service', desc: 'Store-and-forward relay for disconnected links' },
      { label: 'SecureMeet Rooms', href: '/secure-meet', desc: 'Meeting-room entry, pre-join checks and authorized sessions' },
      { label: 'PQC Video Stream', href: '/pqc-video-stream', desc: 'Video segments with per-segment integrity records' },
      { label: 'PQC Manifest', href: '/pqc-manifest', desc: 'Inventory of post-quantum primitives in this build' },
    ],
  },
];
