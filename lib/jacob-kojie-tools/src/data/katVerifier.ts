// FIPS 203 / 204 / 205 Known-Answer-Test (KAT) Structural Verifier.
//
// Parses a NIST CAVP-style ".rsp" KAT response file produced by a PQC
// implementation under test and verifies STRUCTURAL conformance against
// the published FIPS standard:
//
//   - All mandatory fields present for the algorithm family
//   - Hex strings are well-formed (even length, [0-9a-fA-F])
//   - Byte lengths match the EXACT spec value for the parameter set
//     (FIPS 203 §8 / FIPS 204 §4 / FIPS 205 §11)
//   - count is sequential starting at 0 (CAVP convention)
//   - random seeds within a set are unique (basic determinism check)
//   - For ML-KEM: ek (public key) must appear inside dk (secret key)
//     per FIPS 203 §7.1, ByteEncode_12(ek) is the suffix of dk_PKE
//     embedded inside dk
//
// HONESTY scope: this verifier does NOT run the algorithms. It cannot
// detect a bug that produces structurally-valid but mathematically
// wrong outputs. For algorithmic correctness, run NIST ACVP against
// the reference implementation (NIST PQC reference C, pq-crystals, or
// the Open Quantum Safe liboqs test vectors). This tool catches the
// large class of "wrong byte length", "missing field", "swapped
// fields", "non-deterministic seed" bugs that show up first in real
// integrations.
//
// Sources:
//   - FIPS 203 (ML-KEM), Aug 13 2024, §8 "Parameter sets"
//   - FIPS 204 (ML-DSA), Aug 13 2024, §4 "ML-DSA parameter sets"
//   - FIPS 205 (SLH-DSA), Aug 13 2024, §11 "Parameter sets"
//   - NIST CAVP KAT response file format (Round 3 / FIPS 203 IG)

// ── Spec byte sizes ────────────────────────────────────────────────────────

export interface KemSpec {
  family: "ML-KEM";
  paramSet: "ML-KEM-512" | "ML-KEM-768" | "ML-KEM-1024";
  ekBytes: number;   // public key (encapsulation key)
  dkBytes: number;   // secret key (decapsulation key)
  ctBytes: number;   // ciphertext
  ssBytes: number;   // shared secret
  zBytes: number;    // implicit-rejection seed
  dBytes: number;    // K-PKE seed
  cite: string;
}
export interface SigSpec {
  family: "ML-DSA" | "SLH-DSA";
  paramSet: string;
  pkBytes: number;
  skBytes: number;
  sigBytes: number;
  msgMinBytes: number;  // CAVP convention: usually 33 bytes for AAA
  cite: string;
}

export const KEM_SPECS: KemSpec[] = [
  { family: "ML-KEM", paramSet: "ML-KEM-512",  ekBytes:  800, dkBytes: 1632, ctBytes:  768, ssBytes: 32, zBytes: 32, dBytes: 32, cite: "FIPS 203 Table 3" },
  { family: "ML-KEM", paramSet: "ML-KEM-768",  ekBytes: 1184, dkBytes: 2400, ctBytes: 1088, ssBytes: 32, zBytes: 32, dBytes: 32, cite: "FIPS 203 Table 3" },
  { family: "ML-KEM", paramSet: "ML-KEM-1024", ekBytes: 1568, dkBytes: 3168, ctBytes: 1568, ssBytes: 32, zBytes: 32, dBytes: 32, cite: "FIPS 203 Table 3" },
];

export const SIG_SPECS: SigSpec[] = [
  // FIPS 204 Table 1
  { family: "ML-DSA", paramSet: "ML-DSA-44", pkBytes: 1312, skBytes: 2560, sigBytes: 2420,  msgMinBytes: 1, cite: "FIPS 204 Table 1" },
  { family: "ML-DSA", paramSet: "ML-DSA-65", pkBytes: 1952, skBytes: 4032, sigBytes: 3309,  msgMinBytes: 1, cite: "FIPS 204 Table 1" },
  { family: "ML-DSA", paramSet: "ML-DSA-87", pkBytes: 2592, skBytes: 4896, sigBytes: 4627,  msgMinBytes: 1, cite: "FIPS 204 Table 1" },
  // FIPS 205 Table 1 — pure (non-pre-hash) variants
  { family: "SLH-DSA", paramSet: "SLH-DSA-SHA2-128s", pkBytes:  32, skBytes:  64, sigBytes:  7856, msgMinBytes: 1, cite: "FIPS 205 Table 1" },
  { family: "SLH-DSA", paramSet: "SLH-DSA-SHA2-128f", pkBytes:  32, skBytes:  64, sigBytes: 17088, msgMinBytes: 1, cite: "FIPS 205 Table 1" },
  { family: "SLH-DSA", paramSet: "SLH-DSA-SHA2-192s", pkBytes:  48, skBytes:  96, sigBytes: 16224, msgMinBytes: 1, cite: "FIPS 205 Table 1" },
  { family: "SLH-DSA", paramSet: "SLH-DSA-SHA2-192f", pkBytes:  48, skBytes:  96, sigBytes: 35664, msgMinBytes: 1, cite: "FIPS 205 Table 1" },
  { family: "SLH-DSA", paramSet: "SLH-DSA-SHA2-256s", pkBytes:  64, skBytes: 128, sigBytes: 29792, msgMinBytes: 1, cite: "FIPS 205 Table 1" },
  { family: "SLH-DSA", paramSet: "SLH-DSA-SHA2-256f", pkBytes:  64, skBytes: 128, sigBytes: 49856, msgMinBytes: 1, cite: "FIPS 205 Table 1" },
];

export type AnySpec = KemSpec | SigSpec;
export const ALL_SPECS: AnySpec[] = [...KEM_SPECS, ...SIG_SPECS];

// ── Parser ────────────────────────────────────────────────────────────────
//
// CAVP .rsp format (one record per blank-line-separated block):
//   count = 0
//   z = <hex>
//   d = <hex>
//   ek = <hex>
//   dk = <hex>
//   m = <hex>          (KEM only — encapsulation random)
//   ct = <hex>
//   ss = <hex>
//
// Sig (ML-DSA / SLH-DSA) blocks:
//   count = 0
//   seed = <hex>       (per CAVP convention; impl-dep)
//   mlen = 33
//   msg = <hex>
//   pk = <hex>
//   sk = <hex>
//   smlen = 2453       (sig + msg length)
//   sm = <hex>         (signed-message: signature || message)
//   sig = <hex>        (some impls split sig out explicitly)
//
// We accept either `sm`+`mlen` (compute sig = sm minus trailing msg) or
// an explicit `sig` field. Field aliases handled in NORMALIZE_KEYS.

const NORMALIZE_KEYS: Record<string, string> = {
  // KEM aliases
  "pk": "ek", "PK": "ek", "EK": "ek",
  "sk": "dk", "SK": "dk", "DK": "dk",
  "c":  "ct", "C":  "ct", "CT": "ct",
  "k":  "ss", "K":  "ss", "SS": "ss",
  "z":  "z",
  "d":  "d",
  "m":  "m",
  // Sig aliases
  "msg": "msg", "MSG": "msg",
  "mlen": "mlen", "MLEN": "mlen",
  "smlen": "smlen", "SMLEN": "smlen",
  "sm": "sm", "SM": "sm",
  "sig": "sig", "SIG": "sig",
  "seed": "seed", "SEED": "seed",
  "count": "count", "COUNT": "count",
};

function normKey(k: string): string {
  return NORMALIZE_KEYS[k] ?? NORMALIZE_KEYS[k.toLowerCase()] ?? k.toLowerCase();
}

export interface KatRecord {
  raw: Record<string, string>;
  count: number | null;
}

export function parseKatFile(text: string): KatRecord[] {
  const records: KatRecord[] = [];
  let cur: Record<string, string> = {};
  const flush = () => {
    if (Object.keys(cur).length === 0) return;
    const cnt = cur["count"];
    records.push({
      raw: cur,
      count: cnt !== undefined && /^\d+$/.test(cnt) ? Number(cnt) : null,
    });
    cur = {};
  };
  for (const lineRaw of text.split(/\r?\n/)) {
    const line = lineRaw.trim();
    if (!line) { flush(); continue; }
    if (line.startsWith("#") || line.startsWith("[")) continue; // comments / sections
    const eq = line.indexOf("=");
    if (eq < 0) continue;
    const key = normKey(line.slice(0, eq).trim());
    const val = line.slice(eq + 1).trim();
    cur[key] = val;
  }
  flush();
  return records;
}

// ── Verifier ───────────────────────────────────────────────────────────────

export type Severity = "ok" | "warn" | "fail";

export interface CheckResult {
  recordIndex: number;
  count: number | null;
  field: string;
  severity: Severity;
  message: string;
}

export interface VerifyReport {
  spec: AnySpec;
  recordCount: number;
  passed: number;
  warned: number;
  failed: number;
  results: CheckResult[];
  /** True only if EVERY record passes every mandatory check. */
  conformant: boolean;
  /** Honest disclosures the user must read before claiming conformance. */
  flags: string[];
}

const HEX_RE = /^[0-9a-fA-F]*$/;
function hexBytes(h: string): number { return Math.floor(h.length / 2); }
function hexValid(h: string): boolean { return h.length % 2 === 0 && HEX_RE.test(h); }

function checkHex(idx: number, count: number | null, field: string, val: string | undefined, expectedBytes: number, results: CheckResult[]): boolean {
  if (val === undefined) {
    results.push({ recordIndex: idx, count, field, severity: "fail", message: `Missing mandatory field "${field}"` });
    return false;
  }
  if (!hexValid(val)) {
    results.push({ recordIndex: idx, count, field, severity: "fail", message: `Field "${field}" is not valid even-length hex (got length ${val.length})` });
    return false;
  }
  const got = hexBytes(val);
  if (got !== expectedBytes) {
    results.push({ recordIndex: idx, count, field, severity: "fail", message: `Field "${field}" length is ${got} B, FIPS spec requires ${expectedBytes} B` });
    return false;
  }
  results.push({ recordIndex: idx, count, field, severity: "ok", message: `${field}: ${got} B (matches spec)` });
  return true;
}

export function verifyKem(spec: KemSpec, records: KatRecord[]): VerifyReport {
  const results: CheckResult[] = [];
  const flags: string[] = [];
  const seenSeeds = new Set<string>();
  let expectedCount = 0;
  for (let i = 0; i < records.length; i++) {
    const r = records[i];
    const c = r.count;
    if (c !== expectedCount) {
      results.push({ recordIndex: i, count: c, field: "count", severity: "fail", message: `count is ${c}, expected sequential ${expectedCount} (CAVP convention)` });
    } else {
      results.push({ recordIndex: i, count: c, field: "count", severity: "ok", message: `count = ${c}` });
    }
    expectedCount++;

    const z = r.raw["z"];
    const d = r.raw["d"];
    const ek = r.raw["ek"];
    const dk = r.raw["dk"];
    const ct = r.raw["ct"];
    const ss = r.raw["ss"];

    checkHex(i, c, "z",  z,  spec.zBytes,  results);
    checkHex(i, c, "d",  d,  spec.dBytes,  results);
    const ekOk = checkHex(i, c, "ek", ek, spec.ekBytes, results);
    const dkOk = checkHex(i, c, "dk", dk, spec.dkBytes, results);
    checkHex(i, c, "ct", ct, spec.ctBytes, results);
    checkHex(i, c, "ss", ss, spec.ssBytes, results);

    // FIPS 203 §7.1 / §7.3: dk = (dk_PKE || ek || H(ek) || z), so ek
    // appears literally inside dk at offset 384*k. We don't compute k
    // here but we DO require that the substring `ek` appears in `dk`.
    if (ekOk && dkOk && ek && dk) {
      if (dk.toLowerCase().includes(ek.toLowerCase())) {
        results.push({ recordIndex: i, count: c, field: "dk⊇ek", severity: "ok", message: "dk contains ek as substring (FIPS 203 §7.1)" });
      } else {
        results.push({ recordIndex: i, count: c, field: "dk⊇ek", severity: "fail", message: "FIPS 203 §7.1 violation: dk does NOT contain ek as a substring; the dk format is dk = (dk_PKE || ek || H(ek) || z)" });
      }
    }

    // Determinism: (z, d) tuple uniqueness
    if (z && d) {
      const seedKey = `${z}|${d}`;
      if (seenSeeds.has(seedKey)) {
        results.push({ recordIndex: i, count: c, field: "(z,d)", severity: "warn", message: "Duplicate (z, d) seed pair across records — may indicate non-deterministic test harness or copy-paste error" });
      } else {
        seenSeeds.add(seedKey);
      }
    }
  }

  flags.push("STRUCTURAL conformance only — this verifier does NOT run ML-KEM.KeyGen/Encaps/Decaps. Algorithmic correctness requires NIST ACVP or a reference implementation cross-check.");
  flags.push(`Spec source: ${spec.cite} (${spec.paramSet}: ek=${spec.ekBytes} B, dk=${spec.dkBytes} B, ct=${spec.ctBytes} B, ss=${spec.ssBytes} B).`);
  flags.push("dk⊇ek check enforces the FIPS 203 §7.1 layout but does NOT verify that the embedded ek matches a re-derivation from the K-PKE secret key — that requires running the algorithm.");

  return summarise(spec, records.length, results, flags);
}

export function verifySig(spec: SigSpec, records: KatRecord[]): VerifyReport {
  const results: CheckResult[] = [];
  const flags: string[] = [];
  let expectedCount = 0;
  for (let i = 0; i < records.length; i++) {
    const r = records[i];
    const c = r.count;
    if (c !== expectedCount) {
      results.push({ recordIndex: i, count: c, field: "count", severity: "fail", message: `count is ${c}, expected sequential ${expectedCount}` });
    } else {
      results.push({ recordIndex: i, count: c, field: "count", severity: "ok", message: `count = ${c}` });
    }
    expectedCount++;

    const pk = r.raw["ek"] ?? r.raw["pk"]; // tolerate either
    const sk = r.raw["dk"] ?? r.raw["sk"];
    const msg = r.raw["msg"];
    const mlenStr = r.raw["mlen"];
    const sm = r.raw["sm"];
    const sigField = r.raw["sig"];
    const smlenStr = r.raw["smlen"];

    checkHex(i, c, "pk", pk, spec.pkBytes, results);
    checkHex(i, c, "sk", sk, spec.skBytes, results);

    // msg length: must match mlen if mlen given; else just present
    if (msg === undefined) {
      results.push({ recordIndex: i, count: c, field: "msg", severity: "fail", message: `Missing "msg"` });
    } else if (!hexValid(msg)) {
      results.push({ recordIndex: i, count: c, field: "msg", severity: "fail", message: `"msg" is not valid hex` });
    } else {
      const got = hexBytes(msg);
      if (got < spec.msgMinBytes) {
        results.push({ recordIndex: i, count: c, field: "msg", severity: "fail", message: `"msg" length ${got} B < minimum ${spec.msgMinBytes} B` });
      } else if (mlenStr !== undefined && /^\d+$/.test(mlenStr) && Number(mlenStr) !== got) {
        results.push({ recordIndex: i, count: c, field: "mlen", severity: "fail", message: `mlen=${mlenStr} disagrees with hex length of msg (${got} B)` });
      } else {
        results.push({ recordIndex: i, count: c, field: "msg", severity: "ok", message: `msg: ${got} B${mlenStr !== undefined ? ` (mlen=${mlenStr} agrees)` : ""}` });
      }
    }

    // signature: either explicit sig field, or derive from sm by stripping trailing msg
    let sigHex: string | undefined = sigField;
    if (sigHex === undefined && sm !== undefined && msg !== undefined && hexValid(sm) && hexValid(msg)) {
      if (sm.toLowerCase().endsWith(msg.toLowerCase())) {
        sigHex = sm.slice(0, sm.length - msg.length);
        results.push({ recordIndex: i, count: c, field: "sm⊇msg", severity: "ok", message: "sm ends with msg (signed-message convention)" });
      } else {
        results.push({ recordIndex: i, count: c, field: "sm⊇msg", severity: "fail", message: "sm does NOT end with msg — signed-message format expects sm = sig || msg" });
      }
    }
    if (sigHex === undefined) {
      results.push({ recordIndex: i, count: c, field: "sig", severity: "fail", message: `No "sig" field and could not derive signature from "sm"+"msg"` });
    } else {
      checkHex(i, c, "sig", sigHex, spec.sigBytes, results);
      if (smlenStr !== undefined && msg !== undefined && hexValid(msg) && /^\d+$/.test(smlenStr)) {
        const expected = spec.sigBytes + hexBytes(msg);
        if (Number(smlenStr) !== expected) {
          results.push({ recordIndex: i, count: c, field: "smlen", severity: "fail", message: `smlen=${smlenStr} disagrees with sig (${spec.sigBytes} B) + msg (${hexBytes(msg)} B) = ${expected} B` });
        }
      }
    }
  }

  flags.push("STRUCTURAL conformance only — this verifier does NOT run ML-DSA / SLH-DSA KeyGen/Sign/Verify. Algorithmic correctness requires NIST ACVP or a reference implementation cross-check.");
  flags.push(`Spec source: ${spec.cite} (${spec.paramSet}: pk=${spec.pkBytes} B, sk=${spec.skBytes} B, sig=${spec.sigBytes} B).`);

  return summarise(spec, records.length, results, flags);
}

function summarise(spec: AnySpec, recordCount: number, results: CheckResult[], flags: string[]): VerifyReport {
  const passed = results.filter(r => r.severity === "ok").length;
  const warned = results.filter(r => r.severity === "warn").length;
  const failed = results.filter(r => r.severity === "fail").length;
  return {
    spec,
    recordCount,
    passed, warned, failed,
    results,
    conformant: failed === 0 && recordCount > 0,
    flags,
  };
}

export function verify(spec: AnySpec, records: KatRecord[]): VerifyReport {
  const report = spec.family === "ML-KEM"
    ? verifyKem(spec as KemSpec, records)
    : verifySig(spec as SigSpec, records);
  // Surface the all-zero / trivial-fixture edge case explicitly. With
  // an all-zero ek, the FIPS 203 §7.1 dk⊇ek substring check passes
  // trivially because zero bytes appear everywhere — that is NOT
  // evidence of correct embedding. Honesty rule: flag it.
  if (allZeroFixture(records)) {
    report.flags.push("This input appears to be an ALL-ZERO fixture. The dk⊇ek substring check passes trivially against all-zero bytes and is NOT evidence of correct embedding. Replace with a real implementation .rsp file before claiming structural conformance.");
  }
  return report;
}

function allZeroFixture(records: KatRecord[]): boolean {
  if (records.length === 0) return false;
  for (const r of records) {
    for (const [k, v] of Object.entries(r.raw)) {
      if (k === "count" || k === "mlen" || k === "smlen") continue;
      if (!hexValid(v)) return false;
      if (v.length === 0) return false;
      if (!/^0+$/.test(v)) return false;
    }
  }
  return true;
}

// ── Demo fixtures (deterministic, structural — NOT real KAT vectors) ──────
// These are synthetic structural-only fixtures so a user can immediately
// see the verifier work end-to-end before pasting a real implementation
// .rsp file. The HEX is just zero-filled to the FIPS-mandated lengths.

export function demoFixture(spec: AnySpec): string {
  const zeros = (n: number) => "00".repeat(n);
  const lines: string[] = [];
  lines.push(`# Synthetic structural-only fixture for ${spec.paramSet}`);
  lines.push(`# NOT a real cryptographic KAT — all bytes zero. Use only to`);
  lines.push(`# verify the verifier itself; replace with a real .rsp file.`);
  lines.push(``);
  for (let i = 0; i < 2; i++) {
    lines.push(`count = ${i}`);
    if (spec.family === "ML-KEM") {
      const k = spec as KemSpec;
      lines.push(`z = ${zeros(k.zBytes)}`);
      lines.push(`d = ${zeros(k.dBytes)}`);
      const ek = zeros(k.ekBytes);
      lines.push(`ek = ${ek}`);
      // dk format: (dk_PKE(384*k) || ek || H(ek)(32) || z(32))
      // For structural fixture, just place ek as suffix-ish substring.
      const dkPkeBytes = k.dkBytes - k.ekBytes - 32 - 32;
      lines.push(`dk = ${zeros(dkPkeBytes)}${ek}${zeros(32)}${zeros(k.zBytes)}`);
      lines.push(`ct = ${zeros(k.ctBytes)}`);
      lines.push(`ss = ${zeros(k.ssBytes)}`);
    } else {
      const s = spec as SigSpec;
      lines.push(`mlen = 33`);
      lines.push(`msg = ${zeros(33)}`);
      lines.push(`pk = ${zeros(s.pkBytes)}`);
      lines.push(`sk = ${zeros(s.skBytes)}`);
      lines.push(`sig = ${zeros(s.sigBytes)}`);
      lines.push(`smlen = ${s.sigBytes + 33}`);
    }
    lines.push(``);
  }
  return lines.join("\n");
}
