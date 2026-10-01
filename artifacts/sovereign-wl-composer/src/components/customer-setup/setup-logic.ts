/** Pure setup-page logic (no React) so it can be tested under node. */

export type Form = {
  port: string; modelRef: string; networkInterface: string; networkSubnet: string; advertiseHost: string;
  workspaceHost: string;
  targets: { cloud: boolean; macHub: boolean; sovereignPi1: boolean; pentestPi2: boolean; spiderclawPi: boolean };
};
export const EMPTY: Form = {
  port: '', modelRef: '', networkInterface: '', networkSubnet: '', advertiseHost: '', workspaceHost: '',
  // Nothing is pre-selected: defaults must not imply anything is released.
  targets: { cloud: false, macHub: false, sovereignPi1: false, pentestPi2: false, spiderclawPi: false },
};
const STR_KEYS = ['port', 'modelRef', 'networkInterface', 'networkSubnet', 'advertiseHost', 'workspaceHost'] as const;

/** Strict parse: unknown or legacy keys (e.g. an old self-confirmation flag) are dropped. */
export function parseForm(raw: string | null): Form {
  try {
    const v = raw ? JSON.parse(raw) : null;
    if (!v || typeof v !== 'object') return { ...EMPTY, targets: { ...EMPTY.targets } };
    const out: Form = { ...EMPTY, targets: { ...EMPTY.targets } };
    for (const k of STR_KEYS) if (typeof v[k] === 'string' && v[k].length <= 200) out[k] = v[k];
    const t = v.targets;
    if (t && typeof t === 'object') for (const k of ['cloud', 'macHub', 'sovereignPi1', 'pentestPi2', 'spiderclawPi'] as const) if (typeof t[k] === 'boolean') out.targets[k] = t[k];
    if (!out.targets.sovereignPi1) out.targets.pentestPi2 = false;
    return out;
  } catch { return { ...EMPTY, targets: { ...EMPTY.targets } }; }
}

/** Owner + workspace scoped keys; account or workspace change yields different storage. */
export const progressKey = (userId: string | null, slug: string) => `gp-setup:v1:${userId ?? 'anon'}:${slug}`;
export const formKey = (userId: string | null, slug: string) => `gp-setup-form:v1:${userId ?? 'anon'}:${slug}`;

/** Catalog pricing/license/evidence may be a string, string[] or [{label,value}]. */
export function formatTerms(value: unknown): string[] {
  if (typeof value === 'string') return value.trim() ? [value.trim()] : [];
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    if (typeof item === 'string' && item.trim()) out.push(item.trim());
    else if (item && typeof item === 'object') {
      const { label, value: val } = item as { label?: unknown; value?: unknown };
      const l = typeof label === 'string' ? label.trim() : '';
      const v = typeof val === 'string' || typeof val === 'number' ? String(val).trim() : '';
      if (l && v) out.push(`${l}: ${v}`); else if (l || v) out.push(l || v);
    }
  }
  return out;
}

/**
 * Native install commands are withheld. They may only appear when a release is
 * accepted AND signed media is independently verified AND the operator supplied
 * the command. This page has no such evidence source, so callers pass false.
 * Self-attestation can never unlock this.
 */
export function nativeInstallCommand(input: { releaseAccepted: boolean; signedMediaVerified: boolean; operatorCommand?: string }): string | null {
  if (input.releaseAccepted !== true || input.signedMediaVerified !== true) return null;
  return input.operatorCommand?.trim() || null;
}

const SAFE_HOST = /^(?=.{1,253}$)[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;

export type Guide = {
  native?: boolean;
  preconditions?: string[];
  diagnostic?: (f: Form) => { label: string; command: string | null; missing: string[] };
  target: string; expected: string; blocker: string; recovery: string;
};

export const GUIDES: Record<string, Guide> = {
  'mac-hub': {
    native: true,
    preconditions: [
      'First-core media has these files: manifest.json, manifest.sig, mac-hub-arm64.pkg, pi-fleet-agent-linux-arm64.tar.gz.',
      'The release gate currently reads NOT_RELEASE_READY. No customer Mac issuance is approved.',
      'The signature in manifest.sig must be verified by your operator with their tooling before anything is installed.',
    ],
    diagnostic: () => ({ label: 'Read-only: confirm this is an Apple Silicon Mac. Not proof of a signed release.', command: 'system_profiler SPHardwareDataType', missing: [] }),
    target: 'Apple Silicon Mac.', expected: 'Hardware overview lists an Apple chip.',
    blocker: 'Release gate is not accepted, or signed media is not verified.', recovery: 'Wait for your operator to confirm a qualified release.',
  },
  'sovereign-pi1': {
    native: true,
    preconditions: [
      'Mac Hub step is complete and its release is qualified.',
      'Pi 1 standalone bundles carry MANIFEST.sha256. That file is a checksum list only, not a signature.',
      'Signed-media verification is your operator\'s responsibility.',
    ],
    diagnostic: () => ({ label: 'Read-only: run on the Pi itself to confirm a 64-bit ARM kernel. Not proof of a signed release.', command: 'uname -m', missing: [] }),
    target: 'Sovereign Pi 1.', expected: 'aarch64.',
    blocker: 'Release gate is not accepted, or signed media is not verified.', recovery: 'Do not install unsigned or unverified bundles.',
  },
  'pentest-pi2': {
    native: true,
    preconditions: [
      'Pi 1 is complete. Pi 2 is a separate device with its own written authorization.',
      'No customer Pi 2 issuance is approved at this time.',
      'A hostname is not an identity or an authorization; enrollment must come from your operator.',
    ],
    diagnostic: () => ({ label: 'Read-only: run on Pi 2 itself. Not an authorization or identity check.', command: 'uname -m', missing: [] }),
    target: 'Pentesting Pi 2.', expected: 'aarch64.',
    blocker: 'No approved issuance or authorization.', recovery: 'Pause and ask your operator.',
  },
  'spiderclaw-pi': {
    native: true,
    preconditions: [
      'This is an additional, dedicated ARM64 SpiderClaw collector device, separate from Sovereign Pi 1, Pen Testing Pi 2, Mac Hub + Nucleus, and Mac mini C2 Edge.',
      'Its collector agent needs its own owner-scoped enrollment and target-bound receipt; integrated Hub field status is not that receipt.',
      'No accepted signed ARM64 SpiderClaw Pi release is supplied by this Composer.',
    ],
    diagnostic: () => ({ label: 'Read-only: run on the dedicated Pi itself. This only reports the kernel architecture.', command: 'uname -m', missing: [] }),
    target: 'Additional dedicated SpiderClaw Pi (Linux ARM64).',
    expected: 'aarch64 and a separately enrolled dedicated collector agent.',
    blocker: 'A signed, accepted ARM64 release and live target evidence are unavailable.',
    recovery: 'Keep the device plan separate and wait for an accepted signed release and target qualification.',
  },
  'spiderclaw-baseline': {
    target: 'Supported Sovereign WL installation profile.',
    expected: 'SpiderClaw remains required and enabled by default with always-on supervision and a required health check.',
    blocker: 'Profile configuration is not evidence of installed supervision, health, or effective enforcement.',
    recovery: 'Verify target-bound signed release and live health evidence before any readiness claim.',
  },
  'mac-hub-spiderclaw-status': {
    target: 'Integrated Mac Hub SpiderClaw field-status surface.',
    expected: 'Field status is reviewed separately and not represented as a dedicated agent identity, mapping, or receipt.',
    blocker: 'A status response alone does not prove an enrolled agent or end-to-end receipt coverage.',
    recovery: 'Use an independently enrolled target-bound agent receipt for dedicated-agent evidence.',
  },
  'sovereign-pi1-connections': {
    target: 'Sovereign Pi 1 local role agent.',
    expected: 'A separately evidenced local agent connection to SpiderClaw, Governance, and Compliance Intelligence.',
    blocker: 'Connection configuration, end-to-end receipt coverage, and enforcement are not proven by this checklist.',
    recovery: 'Require target-bound connection and receipt evidence from the authorized backend workflow.',
  },
  'pentest-pi2-connections': {
    target: 'Pen Testing Pi 2 local role agent.',
    expected: 'A separately evidenced local agent connection to SpiderClaw, Governance, and Compliance Intelligence.',
    blocker: 'Connection configuration, end-to-end receipt coverage, and enforcement are not proven by this checklist.',
    recovery: 'Require target-bound connection and receipt evidence while retaining Pi 2 scoped authorization.',
  },
  cloud: {
    diagnostic: f => {
      const ok = SAFE_HOST.test(f.workspaceHost);
      return { label: 'Read-only: header check of your cloud address.', command: ok ? `curl -fsSI 'https://${f.workspaceHost}/'` : null, missing: ok ? [] : ['Cloud workspace host name'] };
    },
    target: 'Your cloud workspace URL.', expected: 'An HTTP 200 or 3xx status line.',
    blocker: 'DNS or account not yet provisioned.', recovery: 'Confirm DNS and provisioning with your operator.',
  },
  readiness: {
    diagnostic: () => ({ label: 'Read-only: hash exported receipts for your own records. Not a verification.', command: 'shasum -a 256 evidence/*', missing: [] }),
    target: 'Folder holding exported receipts.', expected: 'One hash per file.',
    blocker: 'No receipts exist yet.', recovery: 'Request receipts from your operator; a ticked box is not evidence.',
  },
};
