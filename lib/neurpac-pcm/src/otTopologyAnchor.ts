/**
 * PCM-OT-III: Control Network Topology Anchor (CNTA) — OT/ICS Bridge
 *
 * THE GAP: OT networks (ICS/SCADA) are divided into security zones and
 * conduits per IEC 62443-3-2, and perimeter devices (firewalls, switches,
 * PLCs, HMIs, historians) must be inventoried under NERC CIP-005 R1 for
 * the Electronic Security Perimeter (ESP). However, no existing standard
 * mandates a cryptographic commitment that:
 *   (a) commits the ENTIRE zone topology (all device identities, zones, IPs)
 *       to a Merkle root at a given version point, and
 *   (b) HMAC-seals that root with a topology key so that any device addition,
 *       removal, or re-address is detected on next integrity check.
 *
 * CNTA FIX (Merkle topology commitment + HMAC zone seal):
 *
 * Each device is reduced to a leaf hash:
 *   leafᵢ = SHA-256(deviceId ∥ ":" ∥ zone ∥ ":" ∥ ipAddress)
 *
 * A balanced binary Merkle tree is computed over the leaf array (ordered by
 * device index), yielding merkleRoot.
 *
 * The topology is sealed as:
 *   topoTag = HMAC(topoKey, "TOPO_SEAL" ∥ merkleRoot ∥ zoneVersion ∥ ts)
 *
 * ──────────────────────────────────────────────────────────────────────────
 * THREE FORMAL PROPERTIES (CNTA):
 *
 *   CNTA.1 (Addition detection): adding any new device appends a new leaf,
 *     changing the Merkle tree structure → merkleRoot changes → topoTag
 *     over the new root does not equal the committed topoTag.
 *
 *   CNTA.2 (Modification detection): changing any device attribute (e.g.
 *     IP reassignment) changes its leaf hash → changes at least one internal
 *     node on the Merkle path → merkleRoot changes → committed topoTag fails.
 *
 *   CNTA.3 (HMAC validity): topoTag is a 64-character HMAC-SHA256 hex string
 *     bound to topoKey + the exact merkleRoot + zoneVersion + timestamp.
 *
 * SCOPE (honest): topoKey is a surrogate key (not a real HSM-managed key).
 * CNTA does not perform NERC CIP-005 R1 assessment; it provides the
 * cryptographic commitment layer that makes topology drift detectable.
 * Leaf order is declaration order — an implementation that uses a sorted
 * canonical order is more resistant to reordering attacks. Maps to
 * NERC CIP-005 R1, IEC 62443-3-2 §5.3, IEC 62443-3-3 SR 7.8.
 */

// ---------------------------------------------------------------------------
// Helpers (browser-safe: Web Crypto crypto.subtle)
// ---------------------------------------------------------------------------

function bytesToHexCn(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function cnSha256(msg: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(msg));
  return bytesToHexCn(buf);
}

async function cnHmac(keyStr: string, msg: string): Promise<string> {
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey(
    "raw",
    enc.encode(keyStr),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", k, enc.encode(msg));
  return bytesToHexCn(sig);
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface OtDevice {
  id: string;
  zone: string;
  ip: string;
}

export interface TopologySeal {
  zoneVersion: string;
  deviceCount: number;
  merkleRoot: string;
  topoTag: string;
  sealedAtTs: string;
}

// ---------------------------------------------------------------------------
// TopologyAnchor — the PCM-OT-III implementation class
// ---------------------------------------------------------------------------

/**
 * TopologyAnchor seals an OT network topology as a Merkle commitment + HMAC.
 *
 * Typical call sequence:
 *   const anchor = new TopologyAnchor();
 *   const seal = await anchor.seal(devices, zoneVersion, ts, topoKey);
 *   // Later — integrity check:
 *   const ok = await anchor.verify(seal, devices, topoKey);
 */
export class TopologyAnchor {
  /**
   * Hash a single OT device to its Merkle leaf.
   * CNTA.1/2: any change to id, zone, or ip changes this hash.
   */
  async hashDevice(device: OtDevice): Promise<string> {
    return cnSha256(`${device.id}:${device.zone}:${device.ip}`);
  }

  /**
   * Build a balanced binary Merkle tree over a leaf array.
   *
   * An odd layer pads the lone last node with itself (standard Bitcoin/RFC
   * Merkle construction). The root is returned as a 64-char hex string.
   *
   * CNTA.1: appending a leaf changes the layer at every level up to root.
   * CNTA.2: changing any leaf changes its Merkle path → changes the root.
   */
  async buildMerkle(leaves: string[]): Promise<string> {
    if (leaves.length === 0) return cnSha256("empty");
    if (leaves.length === 1) return leaves[0]!;
    let layer = [...leaves];
    while (layer.length > 1) {
      const next: string[] = [];
      for (let i = 0; i < layer.length; i += 2) {
        const left = layer[i]!;
        const right = layer[i + 1] ?? left;
        next.push(await cnSha256(left + right));
      }
      layer = next;
    }
    return layer[0]!;
  }

  /**
   * Seal the complete OT network topology.
   *
   * CNTA.3: topoTag = HMAC(topoKey, "TOPO_SEAL" ∥ merkleRoot ∥ zoneVersion ∥ ts)
   * — a 64-char HMAC-SHA256 hex tag bound to the topology key.
   */
  async seal(
    devices: OtDevice[],
    zoneVersion: string,
    ts: string,
    topoKey: string,
  ): Promise<TopologySeal> {
    const leaves = await Promise.all(devices.map((d) => this.hashDevice(d)));
    const merkleRoot = await this.buildMerkle(leaves);
    const topoTag = await cnHmac(topoKey, `TOPO_SEAL:${merkleRoot}:${zoneVersion}:${ts}`);
    return { zoneVersion, deviceCount: devices.length, merkleRoot, topoTag, sealedAtTs: ts };
  }

  /**
   * Verify a committed seal against the current device list.
   *
   * Re-derives the Merkle root and HMAC from the current device list
   * and compares timing-safely to the committed topoTag.
   *
   * Returns false if any device has been added, removed, or modified.
   */
  async verify(seal: TopologySeal, devices: OtDevice[], topoKey: string): Promise<boolean> {
    const leaves = await Promise.all(devices.map((d) => this.hashDevice(d)));
    const recomputedRoot = await this.buildMerkle(leaves);
    const recomputedTag = await cnHmac(
      topoKey,
      `TOPO_SEAL:${recomputedRoot}:${seal.zoneVersion}:${seal.sealedAtTs}`,
    );
    return timingSafeEqualCn(recomputedTag, seal.topoTag);
  }
}

function timingSafeEqualCn(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
