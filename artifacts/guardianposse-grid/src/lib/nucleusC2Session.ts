/**
 * nucleusC2Session.ts — Nucleus C2 Deployment Governance
 * FAM-C2: GP-#641–#644 · PCM-DXXVIII–DXXXI
 *
 * Three governance layers that sit between the NC2-LZ77 codec and the
 * on-prem deployment stack:
 *
 *   C2LC-CR (GP-#641) — C2 Link Compression
 *     NC2-framed packet receipt on every field→cloud transmission.
 *     SeqNum monotonic chain + prevLinkTag binding → gap detection +
 *     anti-replay without a live clock.
 *
 *   C2SE-CR (GP-#642) — C2 Session Epoch
 *     Epoch-bounded codec chain for audit-period evidence slicing.
 *     An epoch seal commits {firstTag, lastTag, encodeCount, epochNum}
 *     under HMAC so auditors verify a 90-day window via one seal per
 *     epoch, not the full deployment chain.
 *
 *   C2EV-CR (GP-#643) — C2 Evidence Vault
 *     NC2-compressed POAM/OSCAL/receipt bundle with Merkle root +
 *     CRTA vault receipt. Receiver verifies chain integrity before
 *     decompressing — tampered bundle breaks chain pre-decompressor.
 *
 *   C2SD-CR (GP-#644) — C2 Sovereignty Declaration
 *     Annual C2 governance seal: chains C2LC + C2SE + C2EV +
 *     NLSD-CR + GRSD-CR into one archival artifact.
 *
 * No external deps. Pure TypeScript + WebCrypto.
 */

import {
  nucleusLz77Encode,
  nucleusLz77Decode,
  type NucleusLz77Receipt,
} from '@/lib/nucleusLz77';

// ── WebCrypto helpers ─────────────────────────────────────────────────────────

const DEMO_KEY = new Uint8Array(32); // zero demo key — same as nucleusLz77.ts

async function sha256hex(data: Uint8Array): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', data as BufferSource);
  return Array.from(new Uint8Array(buf))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

async function hmac32(payload: string, key = DEMO_KEY): Promise<string> {
  const k = await crypto.subtle.importKey(
    'raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
  );
  const sig = await crypto.subtle.sign(
    'HMAC', k, new TextEncoder().encode(payload),
  );
  return Array.from(new Uint8Array(sig))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 32);
}

// ── C2LC-CR: C2 Link Compression ─────────────────────────────────────────────

export interface C2Packet {
  seqNum: number;
  payload: Uint8Array;            // NC2-LZ77 compressed
  encodeReceipt: NucleusLz77Receipt;
  linkTag: string;                // HMAC(seqNum | encodeReceipt.tag | prevLinkTag)
  prevLinkTag: string;
  transmitTs: number;
  originalSize: number;
  compressedSize: number;
  savePct: number;
}

export interface C2LinkSession {
  sessionId: string;
  prevLinkTag: string;
  seqNum: number;
  packets: C2Packet[];
}

export function initC2LinkSession(): C2LinkSession {
  return {
    sessionId: `c2-${Date.now().toString(36)}`,
    prevLinkTag: 'genesis',
    seqNum: 0,
    packets: [],
  };
}

/**
 * C2LC-CR: encode a payload as an NC2-LZ77 packet and issue a link receipt.
 * The linkTag chains seqNum + encodeReceipt.tag + prevLinkTag — any reorder,
 * replay, or drop breaks the monotonic chain.
 */
export async function c2SendPacket(
  session: C2LinkSession,
  rawPayload: string,
  key = DEMO_KEY,
): Promise<{ session: C2LinkSession; packet: C2Packet }> {
  const bytes = new TextEncoder().encode(rawPayload);
  const { compressed, receipt } = await nucleusLz77Encode(
    bytes, session.prevLinkTag, key,
  );

  const linkMaterial = `seq=${session.seqNum}|tag=${receipt.tag}|prev=${session.prevLinkTag}`;
  const linkTag = await hmac32(linkMaterial, key);

  const packet: C2Packet = {
    seqNum: session.seqNum,
    payload: compressed,
    encodeReceipt: receipt,
    linkTag,
    prevLinkTag: session.prevLinkTag,
    transmitTs: Date.now(),
    originalSize: bytes.length,
    compressedSize: compressed.length,
    savePct: bytes.length > 0 ? (1 - compressed.length / bytes.length) * 100 : 0,
  };

  const next: C2LinkSession = {
    ...session,
    prevLinkTag: linkTag,
    seqNum: session.seqNum + 1,
    packets: [...session.packets, packet],
  };

  return { session: next, packet };
}

/**
 * C2LC-CR receive: verify the link chain and decompress.
 * Returns { valid: false } if any seqNum gap or tag mismatch is detected.
 */
export async function c2ReceivePacket(
  packet: C2Packet,
  expectedSeqNum: number,
  expectedPrevLinkTag: string,
  key = DEMO_KEY,
): Promise<{ decompressed: Uint8Array | null; valid: boolean; gapDetected: boolean }> {
  const gapDetected = packet.seqNum !== expectedSeqNum;
  const linkMaterial = `seq=${packet.seqNum}|tag=${packet.encodeReceipt.tag}|prev=${packet.prevLinkTag}`;
  const expectedLinkTag = await hmac32(linkMaterial, key);
  const tagValid = expectedLinkTag === packet.linkTag
    && packet.prevLinkTag === expectedPrevLinkTag;

  if (!tagValid || gapDetected) {
    return { decompressed: null, valid: false, gapDetected };
  }

  try {
    const { decompressed, valid } = await nucleusLz77Decode(
      packet.payload, packet.encodeReceipt, key,
    );
    return { decompressed: valid ? decompressed : null, valid, gapDetected: false };
  } catch {
    return { decompressed: null, valid: false, gapDetected: false };
  }
}

// ── C2SE-CR: C2 Session Epoch ─────────────────────────────────────────────────

export interface C2EpochSeal {
  epochNum: number;
  sessionId: string;
  encodeCount: number;
  firstTag: string;
  lastTag: string;
  prevEpochTag: string;
  epochTag: string;           // HMAC-SHA-256 of all epoch fields
  sealedTs: number;
  keyRotationCommit: string;  // SHA-256 of (epochTag | epochNum) — next epoch key root
}

export interface C2EpochManager {
  sessionId: string;
  epochNum: number;
  prevEpochTag: string;
  encodeCount: number;
  firstTag: string | null;
  lastTag: string | null;
  seals: C2EpochSeal[];
}

export function initEpochManager(sessionId: string): C2EpochManager {
  return {
    sessionId,
    epochNum: 0,
    prevEpochTag: 'genesis',
    encodeCount: 0,
    firstTag: null,
    lastTag: null,
    seals: [],
  };
}

/** Record a codec operation in the epoch manager. */
export function epochTrack(
  mgr: C2EpochManager,
  receiptTag: string,
): C2EpochManager {
  return {
    ...mgr,
    encodeCount: mgr.encodeCount + 1,
    firstTag: mgr.firstTag ?? receiptTag,
    lastTag: receiptTag,
  };
}

/**
 * C2SE-CR: seal the current epoch and start a new one.
 * The seal commits first/last CRTA tags + encode count so auditors verify
 * a 90-day window via epoch seals, not the full deployment chain.
 */
export async function sealEpoch(
  mgr: C2EpochManager,
  key = DEMO_KEY,
): Promise<{ mgr: C2EpochManager; seal: C2EpochSeal }> {
  const first = mgr.firstTag ?? 'genesis';
  const last  = mgr.lastTag  ?? 'genesis';

  const material = JSON.stringify({
    epochNum:    mgr.epochNum,
    sessionId:   mgr.sessionId,
    encodeCount: mgr.encodeCount,
    firstTag:    first,
    lastTag:     last,
    prevEpochTag: mgr.prevEpochTag,
  });

  const epochTag = await hmac32(material, key);

  // Derive next-epoch key root (auditors can verify rotation without the key)
  const keyRotBytes = new TextEncoder().encode(`${epochTag}|${mgr.epochNum}`);
  const keyRotationCommit = await sha256hex(keyRotBytes);

  const seal: C2EpochSeal = {
    epochNum: mgr.epochNum,
    sessionId: mgr.sessionId,
    encodeCount: mgr.encodeCount,
    firstTag: first,
    lastTag: last,
    prevEpochTag: mgr.prevEpochTag,
    epochTag,
    sealedTs: Date.now(),
    keyRotationCommit,
  };

  const next: C2EpochManager = {
    ...mgr,
    epochNum: mgr.epochNum + 1,
    prevEpochTag: epochTag,
    encodeCount: 0,
    firstTag: null,
    lastTag: null,
    seals: [...mgr.seals, seal],
  };

  return { mgr: next, seal };
}

// ── C2EV-CR: C2 Evidence Vault ───────────────────────────────────────────────

export interface C2EvidenceItem {
  id: string;
  type: 'POAM' | 'OSCAL' | 'RECEIPT' | 'CMMC' | 'AUDIT';
  content: string;
  hash: string;   // SHA-256 of content
}

export interface C2EvidenceVault {
  vaultId: string;
  itemCount: number;
  items: C2EvidenceItem[];
  rootHash: string;           // SHA-256(concat of all item hashes)
  compressed: Uint8Array;
  encodeReceipt: NucleusLz77Receipt;
  vaultTag: string;           // HMAC(rootHash | encodeReceipt.tag)
  originalSize: number;
  compressedSize: number;
  savePct: number;
  createdTs: number;
}

/**
 * C2EV-CR: pack governance artifacts into an NC2-compressed vault.
 * Receiver verifies vaultTag before decompressing — tampered bundle
 * breaks the CRTA chain before the decompressor executes.
 */
export async function buildEvidenceVault(
  items: Array<{ type: C2EvidenceItem['type']; content: string }>,
  prevTag: string,
  key = DEMO_KEY,
): Promise<C2EvidenceVault> {
  // Hash each item
  const hashed: C2EvidenceItem[] = await Promise.all(
    items.map(async (item, i) => {
      const bytes = new TextEncoder().encode(item.content);
      const hash = await sha256hex(bytes);
      return { id: `item-${i}-${hash.slice(0, 6)}`, type: item.type, content: item.content, hash };
    }),
  );

  // Merkle-style root: SHA-256 of concatenated item hashes
  const concat = new TextEncoder().encode(hashed.map(h => h.hash).join(''));
  const rootHash = await sha256hex(concat);

  // Pack all content into one JSON bundle and NC2-compress it
  const bundle = JSON.stringify(hashed.map(({ id, type, hash, content }) => ({
    id, type, hash, content,
  })));
  const bundleBytes = new TextEncoder().encode(bundle);

  const { compressed, receipt } = await nucleusLz77Encode(bundleBytes, prevTag, key);

  const vaultTagMaterial = `rootHash=${rootHash}|encodeTag=${receipt.tag}`;
  const vaultTag = await hmac32(vaultTagMaterial, key);

  const vaultId = `vault-${rootHash.slice(0, 10)}-${Date.now().toString(36)}`;

  return {
    vaultId,
    itemCount: hashed.length,
    items: hashed,
    rootHash,
    compressed,
    encodeReceipt: receipt,
    vaultTag,
    originalSize: bundleBytes.length,
    compressedSize: compressed.length,
    savePct: bundleBytes.length > 0
      ? (1 - compressed.length / bundleBytes.length) * 100
      : 0,
    createdTs: Date.now(),
  };
}

/**
 * C2EV-CR verify: check vault integrity before decompressing.
 */
export async function verifyEvidenceVault(
  vault: C2EvidenceVault,
  key = DEMO_KEY,
): Promise<{ valid: boolean; rootHashMatch: boolean; tagMatch: boolean }> {
  const expectedTagMaterial = `rootHash=${vault.rootHash}|encodeTag=${vault.encodeReceipt.tag}`;
  const expectedTag = await hmac32(expectedTagMaterial, key);
  const tagMatch = expectedTag === vault.vaultTag;

  // Recompute root hash from items
  const concat = new TextEncoder().encode(vault.items.map(i => i.hash).join(''));
  const recomputedRoot = await sha256hex(concat);
  const rootHashMatch = recomputedRoot === vault.rootHash;

  return { valid: tagMatch && rootHashMatch, rootHashMatch, tagMatch };
}

// ── C2SD-CR: C2 Sovereignty Declaration ──────────────────────────────────────

export interface C2SovereigntyDeclaration {
  deploymentId: string;
  sessionId: string;
  periodLabel: string;        // e.g. '2026-Q3'
  epochCount: number;
  packetCount: number;
  vaultCount: number;
  c2lcHead: string;           // last linkTag
  c2seHead: string;           // last epochTag
  c2evRoot: string;           // last vaultTag
  nlsdTag: string;            // prevTag from NLSD-CR (GP-#640)
  grsdTag: string;            // prevTag from GRSD-CR (GP-#632)
  declarationTag: string;     // HMAC of all above — the annual C2 seal
  issuedTs: number;
}

/**
 * C2SD-CR: annual C2 governance seal.
 * Chains C2LC + C2SE + C2EV + NLSD-CR + GRSD-CR into one archival receipt.
 */
export async function issueC2SovereigntyDeclaration(opts: {
  deploymentId: string;
  sessionId: string;
  periodLabel: string;
  epochCount: number;
  packetCount: number;
  vaultCount: number;
  c2lcHead: string;
  c2seHead: string;
  c2evRoot: string;
  nlsdTag?: string;
  grsdTag?: string;
  key?: Uint8Array;
}): Promise<C2SovereigntyDeclaration> {
  const {
    deploymentId, sessionId, periodLabel, epochCount, packetCount, vaultCount,
    c2lcHead, c2seHead, c2evRoot,
    nlsdTag = 'not-yet-issued',
    grsdTag = 'not-yet-issued',
    key = DEMO_KEY,
  } = opts;

  const material = JSON.stringify({
    deploymentId, sessionId, periodLabel, epochCount, packetCount, vaultCount,
    c2lcHead, c2seHead, c2evRoot, nlsdTag, grsdTag,
    ts: Date.now(),
  });
  const declarationTag = await hmac32(material, key as Uint8Array<ArrayBuffer>);

  return {
    deploymentId, sessionId, periodLabel, epochCount, packetCount, vaultCount,
    c2lcHead, c2seHead, c2evRoot, nlsdTag, grsdTag, declarationTag,
    issuedTs: Date.now(),
  };
}
