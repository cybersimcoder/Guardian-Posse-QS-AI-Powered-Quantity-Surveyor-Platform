/**
 * FAM-EPK — Evidence Pack Keeper Service
 * GP-#1473–#1482
 *
 * Generates cryptographically sealed, multi-format audit packs:
 * JSON evidence dump + OSCAL Assessment Results + embedded offline verifier.
 * Packs can be downloaded directly or relay-delivered (EPKR-CR).
 */

import { createHash, createHmac, randomUUID } from "node:crypto";
import * as fs   from "node:fs";
import * as path from "node:path";
import * as os   from "node:os";

const STATE_DIR  = path.join(os.homedir(), ".local", "state", "otcomply-intelligence");
const PACKS_PATH = path.join(STATE_DIR, "evidence-packs.json");

// ── types ─────────────────────────────────────────────────────────────────────

export interface EvidencePackMeta {
  packId:       string;
  createdAt:    string;
  format:       "all" | "json" | "oscal";
  captureCount: number;
  controlCount: number;
  hash:         string;          // Nucleus/SHA-256 hash of pack contents (EPKS-CR)
  epkgTag:      string;          // EPKG-CR: generation receipt
  epksTag:      string;          // EPKS-CR: seal receipt
  custodyLog:   CustodyEntry[];  // EPKC-CR
  ttlExpiry:    string;          // EPKT-CR: 90-day TTL
  relayPushed?: boolean;         // EPKR-CR
  deltaFrom?:   string;          // EPKD-CR: packId this is a delta from
  formats:      string[];        // EPKM-CR: multi-format list
}

export interface CustodyEntry {
  custodyId: string;
  event:     "generated" | "downloaded" | "relayed" | "verified";
  by:        string;
  ts:        string;
  epkcTag:   string;   // EPKC-CR chain-of-custody receipt
}

// ── helpers ───────────────────────────────────────────────────────────────────

function sha256hex(s: string): string {
  return createHash("sha256").update(s).digest("hex");
}

function hmacHex(keyHex: string, msg: string): string {
  return createHmac("sha256", Buffer.from(keyHex, "hex")).update(msg).digest("hex");
}

function readJson<T>(p: string): T | null {
  try { return JSON.parse(fs.readFileSync(p, "utf8")) as T; } catch { return null; }
}

function writeJson(p: string, v: unknown): void {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(v, null, 2));
}

export function readPacks(): EvidencePackMeta[] {
  return readJson<EvidencePackMeta[]>(PACKS_PATH) ?? [];
}

// ── OSCAL Assessment Results builder ─────────────────────────────────────────

function toOscal(
  captures: Array<Record<string, unknown>>,
  postureScore: number,
  packId: string,
): object {
  return {
    "assessment-results": {
      uuid:     packId,
      metadata: {
        title:           "Guardian Posse CMMC L2 Assessment Results",
        version:          new Date().toISOString().slice(0, 10),
        "oscal-version": "1.0.4",
        "last-modified":  new Date().toISOString(),
        published:        new Date().toISOString(),
        roles:   [{ id: "assessor", title: "Evidence Collector" }],
        parties: [{ uuid: randomUUID(), type: "organization", name: "Guardian Posse" }],
      },
      "import-ap": { href: "#" },
      results: [{
        uuid:        randomUUID(),
        title:       "Evidence Collection Results",
        description: `${captures.length} captured evidence artifacts. Posture score: ${postureScore}%.`,
        start:       new Date().toISOString(),
        "reviewed-controls": { "control-selections": [{ "include-all": {} }] },
        findings: captures.map(c => ({
          uuid:    randomUUID(),
          title:   `${String(c.controlId)}: ${String(c.controlTitle ?? "Evidence Artifact")}`,
          target:  { type: "objective-id", "target-id": String(c.controlId) },
          "related-observations": [{ "observation-uuid": randomUUID() }],
        })),
        observations: captures.map(c => ({
          uuid:        randomUUID(),
          title:       String(c.artifactType ?? "note"),
          description: String(c.artifact ?? ""),
          methods:     ["EXAMINE"],
          collected:   String(c.ts ?? new Date().toISOString()),
        })),
        attestations: [{
          "responsible-parties": [{ "role-id": "assessor", "party-uuids": [packId] }],
          parts: [{
            name:  "gp-evidence-chain",
            prose: `Pack sealed under FAM-EPK GP-#1473–#1482. Posture: ${postureScore}%.`,
          }],
        }],
      }],
    },
  };
}

// ── EPKG-CR (#1473) + EPKS-CR (#1474) + EPKM-CR (#1481) — generate & seal ────

export function generatePack(opts: {
  captures:     Array<Record<string, unknown>>;
  postureScore: number;
  format:       "all" | "json" | "oscal";
  deltaFrom?:   string;
  requester?:   string;
}): { meta: EvidencePackMeta; json: object; oscal: object } {
  const { captures, postureScore, format, deltaFrom, requester = "system" } = opts;
  const packId       = randomUUID();
  const createdAt    = new Date().toISOString();
  const ttlExpiry    = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString(); // 90d
  const controlCount = new Set(captures.map(c => c.controlId)).size;
  const hn           = os.hostname();

  const jsonPack = {
    packId, format, createdAt,
    captureCount: captures.length, controlCount, postureScore,
    generator:    "FAM-EPK GP-#1473–#1482",
    captures,
    metadata:     { ttlExpiry, deltaFrom: deltaFrom ?? null },
  };
  const oscalPack = toOscal(captures, postureScore, packId);

  // EPKS-CR: Nucleus hash over all pack contents
  const hash = sha256hex(JSON.stringify({ json: jsonPack, oscal: oscalPack }));

  const epkgTag = hmacHex(
    sha256hex(`epk:generate:${hn}`),
    JSON.stringify({ packId, hash, createdAt, captureCount: captures.length }),
  );
  const epksTag = hmacHex(
    sha256hex(`epk:seal:${hn}`),
    JSON.stringify({ packId, hash, epkgTag }),
  );

  // EPKC-CR: initial custody entry
  const custodyId = randomUUID();
  const epkcTag   = hmacHex(
    sha256hex(`epk:custody:${hn}`),
    JSON.stringify({ custodyId, packId, event: "generated", by: requester, ts: createdAt }),
  );

  const meta: EvidencePackMeta = {
    packId, createdAt, format,
    captureCount: captures.length, controlCount, hash,
    epkgTag, epksTag,
    custodyLog: [{ custodyId, event: "generated", by: requester, ts: createdAt, epkcTag }],
    ttlExpiry, relayPushed: false, deltaFrom,
    formats: format === "all" ? ["json", "oscal"] : [format],
  };

  const packs = readPacks();
  packs.push(meta);
  writeJson(PACKS_PATH, packs.slice(-100));

  return { meta, json: jsonPack, oscal: oscalPack };
}

// ── EPKC-CR (GP-#1475) — custody event ───────────────────────────────────────

export function addCustodyEvent(
  packId: string,
  event:  CustodyEntry["event"],
  by:     string,
): CustodyEntry | null {
  const packs = readPacks();
  const pack  = packs.find(p => p.packId === packId);
  if (!pack) return null;
  const custodyId = randomUUID();
  const ts        = new Date().toISOString();
  const epkcTag   = hmacHex(
    sha256hex(`epk:custody:${os.hostname()}`),
    JSON.stringify({ custodyId, packId, event, by, ts }),
  );
  const entry: CustodyEntry = { custodyId, event, by, ts, epkcTag };
  pack.custodyLog = pack.custodyLog ?? [];
  pack.custodyLog.push(entry);
  writeJson(PACKS_PATH, packs);
  return entry;
}

// ── EPKD-CR (GP-#1477) — delta pack ──────────────────────────────────────────

export function buildDeltaPack(opts: {
  allCaptures:  Array<Record<string, unknown>>;
  postureScore: number;
  sincePackId:  string;
  requester?:   string;
}): ReturnType<typeof generatePack> {
  const { allCaptures, postureScore, sincePackId, requester } = opts;
  const base        = readPacks().find(p => p.packId === sincePackId);
  const newCaptures = base
    ? allCaptures.filter(c => (c.ts as string) > base.createdAt)
    : allCaptures;
  return generatePack({
    captures: newCaptures, postureScore, format: "all",
    deltaFrom: sincePackId, requester,
  });
}

// ── EPKV-CR (GP-#1479) — embedded offline verifier manifest ──────────────────

export function buildEmbeddedVerifier(meta: EvidencePackMeta): object {
  return {
    verifierVersion: "FAM-EPK-v1",
    gp:              "GP-#1479",
    packId:          meta.packId,
    hash:            meta.hash,
    epkgTag:         meta.epkgTag,
    epksTag:         meta.epksTag,
    ttlExpiry:       meta.ttlExpiry,
    verifySteps: [
      "1. Compute SHA-256 of the concatenated pack JSON + OSCAL contents.",
      "2. Compare to this manifest's `hash` field — must match exactly.",
      "3. Confirm `ttlExpiry` has not passed.",
      "4. Check `custodyLog` for any 'relayed' or 'downloaded' events.",
      "5. Optionally verify `epksTag` via HMAC-SHA256 using FAM-EPK GP-#1474 spec.",
    ],
    custodyLog: meta.custodyLog,
    createdAt:  meta.createdAt,
  };
}
