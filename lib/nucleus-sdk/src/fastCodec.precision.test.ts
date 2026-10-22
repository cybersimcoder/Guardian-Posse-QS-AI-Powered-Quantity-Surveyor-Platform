import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { hmacHex, type CodebookEntry } from "./codec.js";
import { buildLut, decodeFull, encodeFull, FULL_DEFAULT_MAX_OUTPUT_BYTES } from "./fastCodec.js";
import { verifyFullCodecPrecision } from "./precisionEvidence.js";

const codebook = (): CodebookEntry[] => Array.from({ length: 16 }, (_, idx) => ({
  idx, centroid: [idx * 16, idx * 16 + 8], uses: 0, worn: false,
}));
const sha = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
function seededBytes(length: number): Buffer {
  let state = 0x144;
  return Buffer.from(Array.from({ length }, () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state >>> 24;
  }));
}
function frame(length: number, tokens: number[], data = Buffer.alloc(length)): Uint8Array {
  const header = Buffer.alloc(8);
  header.write("NCF2");
  header.writeUInt32LE(length, 4);
  return Buffer.concat([header, createHash("sha256").update(data).digest(), Buffer.from(tokens)]);
}

test("CRTA HMAC primitive matches RFC 4231 case 1, independent of clock/model/network", () => {
  assert.equal(hmacHex("0b".repeat(20), Buffer.from("Hi There").toString("hex")),
    "b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7");
});

for (const [name, input] of [
  ["empty", Buffer.alloc(0)], ["one-byte", Buffer.from([255])],
  ["odd-unicode-and-nul", Buffer.from("π\u0000核x")],
  ["all-byte-values", Buffer.from(Array.from({ length: 256 }, (_, i) => i))],
  ["overlapping-LZ", Buffer.alloc(4097, 65)],
  ["GCQ-over-u16-size", seededBytes(150_001)],
] as const) {
  test(`offline actual codec is repeatable and byte exact: ${name}`, () => {
    const entries = codebook();
    const before = JSON.stringify(entries);
    const evidence = verifyFullCodecPrecision(entries, input);
    assert.equal(evidence.verified, true);
    assert.equal(evidence.encodedSha256, evidence.repeatedEncodedSha256);
    assert.equal(evidence.inputSha256, evidence.decodedSha256);
    assert.equal(evidence.evidenceScope, "local-codec-execution-not-model-or-rtos-attestation");
    assert.equal(JSON.stringify(entries), before);
    const cached = encodeFull(entries, input, { lutCache: buildLut(entries) });
    assert.equal(sha(cached.packed), evidence.encodedSha256);
  });
}

test("long GCQ-only runs split before wire fields overflow, without changing recovered bytes", () => {
  const data = seededBytes(150_001);
  const encoded = encodeFull(codebook(), data, { entropyThreshold: 8 });
  assert.ok(encoded.stats.gcqTokens > 1);
  assert.deepEqual(decodeFull(codebook(), encoded.packed), data);
});

test("frozen wire vectors catch coordinated encoder/decoder regressions", () => {
  for (const [input, expected] of [
    [Buffer.alloc(0), "bb001876d1f68c55eea1f3b553aa6a5dbbf625484825a6863f15dec3ebaf9594"],
    [Buffer.from([255]), "91e04458eed47c00515bb6e1ebd9652c51ff0e9411732b11330c00dc1634a140"],
    [Buffer.from("π\u0000核x"), "fa2ed5ffe1df63c127b6328525076339c3d2c466214dad5aed42082714a731c0"],
  ] as const) assert.equal(sha(encodeFull(codebook(), input).packed), expected);
});

test("fresh offline processes reproduce evidence with no inherited credentials or model configuration", () => {
  const source = new URL("./precisionEvidence.ts", import.meta.url).href;
  const program = `import { verifyFullCodecPrecision } from ${JSON.stringify(source)};
    const entries = ${JSON.stringify(codebook())};
    console.log(JSON.stringify(verifyFullCodecPrecision(entries, Buffer.from("offline-precision"))));`;
  const run = () => execFileSync(process.execPath,
    ["--import", "tsx", "--input-type=module", "-e", program],
    { encoding: "utf8", env: {}, timeout: 10_000 });
  const first = run();
  assert.equal(first, run());
  assert.equal(JSON.parse(first).verified, true);
});

test("every byte-pair LUT selection agrees with an independent Hamming oracle and stable tie order", () => {
  const entries = codebook();
  const lut = buildLut(entries);
  const popcount = (n: number) => n.toString(2).replace(/0/g, "").length;
  for (let word = 0; word < 65536; word++) {
    const distances = entries.map(e =>
      popcount((word >>> 8) ^ e.centroid[0]!) + popcount((word & 255) ^ e.centroid[1]!));
    assert.equal(lut[word], distances.indexOf(Math.min(...distances)));
  }
});

test("rejects changed bytes/digests, truncated frames, unknown tokens and trailing data", () => {
  const valid = encodeFull(codebook(), Buffer.from("precision\u0000π")).packed;
  const changed = valid.slice(); changed[8] ^= 1;
  const extra = Buffer.concat([valid, Buffer.from([255])]);
  for (const bytes of [changed, extra, frame(0, [4, 255]), valid.subarray(0, -1)]) {
    assert.throws(() => decodeFull(codebook(), bytes));
  }
  for (let length = 0; length < valid.length; length++) {
    assert.throws(() => decodeFull(codebook(), valid.subarray(0, length)));
  }
});

test("rejects invalid LZ offsets/lengths, raw truncation and output overflow before digest checks", () => {
  for (const tokens of [
    [1, 0, 0, 4, 255], [1, 0, 1, 4, 255], [2, 4, 0, 255],
    [2, 0, 255], [2, 1, 65, 2, 1, 65, 255],
  ]) assert.throws(() => decodeFull(codebook(), frame(1, tokens)));
});

test("unsigned length is bounded before expansion; caller may set a smaller offline budget", () => {
  for (const size of [0x80000000, 0xffffffff, FULL_DEFAULT_MAX_OUTPUT_BYTES + 1]) {
    assert.throws(() => decodeFull(codebook(), frame(size, [255], Buffer.alloc(0))), /output limit/);
  }
  const encoded = encodeFull(codebook(), Buffer.from([1, 2]));
  assert.throws(() => decodeFull(codebook(), encoded.packed, { maxOutputBytes: 1 }), /output limit/);
});

test("rejects invalid centroids, LUT entries and entropy parameters rather than coercing them", () => {
  const bad = codebook(); bad[0]!.centroid[0] = NaN;
  assert.throws(() => encodeFull(bad, Buffer.from([1])));
  for (const entropyThreshold of [NaN, Infinity, -1, 9]) {
    assert.throws(() => encodeFull(codebook(), Buffer.from([1]), { entropyThreshold }));
  }
  const lutCache = buildLut(codebook()); lutCache[0] = 16;
  assert.throws(() => encodeFull(codebook(), Buffer.from([0, 0]), { lutCache }));
});

test("rejects stale, mutated and forged LUTs even when every codeword is in the valid range", () => {
  const entries = codebook();
  const lutCache = buildLut(entries);
  const changed = structuredClone(entries); changed[0]!.centroid = [255, 255];
  assert.throws(() => encodeFull(changed, Buffer.from([0, 0]), { lutCache }), /lookup table/);
  const copy = lutCache.slice();
  assert.deepEqual(decodeFull(entries, encodeFull(entries, Buffer.from([0, 0]), { lutCache: copy }).packed),
    Buffer.from([0, 0]));
  lutCache[0] = (lutCache[0]! + 1) % 16;
  assert.throws(() => encodeFull(entries, Buffer.from([0, 0]), { lutCache }), /lookup table/);
  const forged = new Uint8Array(65536);
  assert.throws(() => encodeFull(entries, Buffer.from([0, 0]), { lutCache: forged }), /lookup table/);
});

test("rejects GCQ dimensions, Huffman trees/padding and correction-mask padding mutations", () => {
  const original = encodeFull(codebook(), Buffer.from([255])).packed;
  assert.equal(original[40], 3);
  const huffLen = original[45]! | (original[46]! << 8);
  for (const change of [
    (b: Uint8Array) => { b[41] = 0; b[42] = 0; },
    (b: Uint8Array) => { b[43] = 3; },
    (b: Uint8Array) => { b[45] = 0; b[46] = 0; },
    (b: Uint8Array) => { b[47] = 16; },
    (b: Uint8Array) => { b[63 + huffLen - 1] = 8; },
    (b: Uint8Array) => { b[63 + huffLen - 2]! |= 1; },
    (b: Uint8Array) => { b[63 + huffLen]! |= 128; },
  ]) {
    const bytes = original.slice(); change(bytes);
    assert.throws(() => decodeFull(codebook(), bytes));
  }
});
