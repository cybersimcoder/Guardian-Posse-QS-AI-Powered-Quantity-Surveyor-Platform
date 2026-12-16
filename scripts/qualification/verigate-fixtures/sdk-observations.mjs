import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { registerHooks, stripTypeScriptTypes } from "node:module";
import { root } from "./guard.mjs";

const sha = bytes => createHash("sha256").update(bytes).digest("hex");

/** Closed, hash-pinned source imports; no dist, TS loader package or plugins. */
export async function observeSdk(fixtures) {
  if (typeof registerHooks !== "function" || typeof stripTypeScriptTypes !== "function")
    return { status: "BLOCKED", reason: "NODE_TYPE_STRIPPING_UNAVAILABLE" };
  const files = Object.fromEntries(["codec", "fastCodec", "codebookBuilder"]
    .map(name => [name, pathToFileURL(path.join(root, `lib/nucleus-sdk/src/${name}.ts`)).href]));
  for (const [name, url] of Object.entries(files)) {
    if (sha(fs.readFileSync(new URL(url))) !== fixtures.sourcePins[name])
      return { status: "BLOCKED", reason: "SDK_SOURCE_PIN_MISMATCH" };
  }
  const allowed = new Set(Object.values(files));
  const hook = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === "./codec.js" && [files.codebookBuilder, files.fastCodec].includes(context.parentURL))
        return { url: files.codec, shortCircuit: true };
      return next(specifier, context);
    },
    load(url, context, next) {
      if (!allowed.has(url)) return next(url, context);
      const text = fs.readFileSync(new URL(url));
      const name = Object.keys(files).find(key => files[key] === url);
      if (sha(text) !== fixtures.sourcePins[name]) throw Error("SDK_SOURCE_PIN_MISMATCH");
      // Existing tsc removes this unmarked type-only import. Node's lightweight
      // stripper requires the explicit type modifier. This exact pinned-source
      // edit changes no executable statements; do not generalize it to plugins.
      const source = name === "fastCodec"
        ? text.toString("utf8").replace(
          'import { CodebookEntry, CODEBOOK_SIZE, BLOCK_BYTES } from "./codec.js";',
          'import { type CodebookEntry, CODEBOOK_SIZE, BLOCK_BYTES } from "./codec.js";',
        )
        : text.toString("utf8");
      return {
        format: "module", shortCircuit: true,
        source: stripTypeScriptTypes(source, { mode: "strip", sourceUrl: url }),
      };
    },
  });
  try {
    const { encodeFull, decodeFull } = await import(files.fastCodec);
    // Hand-authored synthetic centroids, NOT an approved generated codebook.
    const entries = Array.from({ length: 16 }, (_, idx) => ({
      idx, centroid: [idx * 17, idx * 17], uses: 0, worn: false,
    }));
    const input = Buffer.from(fixtures.byteVector.hex, "hex");
    if (sha(input) !== fixtures.byteVector.sha256) throw Error("FIXTURE_DIGEST_MISMATCH");
    const encoded = encodeFull(entries, input);
    const restored = decodeFull(entries, encoded.packed, { maxOutputBytes: input.length });
    if (!input.equals(restored)) throw Error("RESTORED_BYTES_MISMATCH");
    // Deliberately bypass no checks: damaged input must be rejected by the real decoder.
    const damaged = Uint8Array.from(encoded.packed);
    damaged[damaged.length - 1] ^= 1;
    let rejectsDamage = false;
    try { decodeFull(entries, damaged, { maxOutputBytes: input.length }); }
    catch { rejectsDamage = true; }
    if (!rejectsDamage) throw Error("DAMAGED_STREAM_NOT_REJECTED");
    return {
      status: "PASS", scope: "existing-lossless-codec-component-only",
      sourceTransform: "node-strip-types-plus-pinned-type-import-annotation-v1",
      codebook: "hand-authored-synthetic-centroids-not-approved-generation",
      inputSha256: sha(input), restoredSha256: sha(restored),
      encodedSha256: sha(encoded.packed), inputBytes: input.length,
      codecStreamBytes: encoded.packed.length,
      attestationEnvelopeBytes: null, crtaAccepted: false,
      exactBytes: true, damagedStreamRejected: true,
    };
  } finally { hook.deregister(); }
}
