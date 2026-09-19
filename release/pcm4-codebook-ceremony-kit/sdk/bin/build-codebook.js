#!/usr/bin/env tsx
/**
 * Guardian Posse Nucleus Codec — Codebook Builder (S-05)
 *
 * Runs GCQ (Geometric Centroid Quantization) — Invention GP-#34 —
 * on deterministic baseline data or an explicitly approved local corpus and
 * saves the optimised codebook to
 * .nucleus/codebook.json so field servers can load it on startup
 * instead of using uniform initial centroids.
 *
 * Algorithm: LBG with GCQ bitwise-majority-vote centroid update.
 *   - Training set: deterministic synthetic baseline or approved local files
 *   - K = 16 centroids (4-bit codeword space, matching CODEBOOK_SIZE)
 *   - Max 300 iterations; stops when total distortion changes < 0.1
 *   - Centroid update: bitwise majority vote — minimises total Hamming
 *     distance (GCQ.1 property from formal/LeapB/GCQ_Properties.thy)
 *
 * Usage:
 *   pnpm --filter @guardian-posse/nucleus-sdk run build:codebook
 * Or via shell wrapper:
 *   bash scripts/offline/build-codebook.sh
 *
 * Output: $REPO_ROOT/.nucleus/codebook.json
 */
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { BLOCK_BYTES, CODEBOOK_ID, CODEBOOK_SIZE } from "../codec.js";
import { CODEBOOK_ALGORITHM, buildGcqCodebook, deterministicSyntheticBytes, sourceDigest, } from "../codebookBuilder.js";
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
// ── Constants ─────────────────────────────────────────────────────────────────
const MAX_SOURCE_BYTES = 64 * 1024 * 1024;
const ALLOWED_EXTENSIONS = new Set([".csv", ".json", ".jsonl", ".md", ".txt", ".yaml", ".yml"]);
function sha256Parts(files) {
    const hash = createHash("sha256");
    for (const file of files) {
        hash.update(`${Buffer.byteLength(file.relativePath)}:${file.relativePath}:`);
        hash.update(file.content);
    }
    return hash.digest("hex");
}
function collectApprovedFiles(target) {
    const absoluteTarget = path.resolve(target);
    if (!fs.existsSync(absoluteTarget))
        throw new Error(`Approved training path does not exist: ${absoluteTarget}`);
    const root = fs.statSync(absoluteTarget).isDirectory() ? absoluteTarget : path.dirname(absoluteTarget);
    const candidates = [];
    function visit(candidate) {
        const stat = fs.lstatSync(candidate);
        if (stat.isSymbolicLink())
            throw new Error(`Symlinks are not accepted in approved training input: ${candidate}`);
        if (stat.isDirectory()) {
            for (const entry of fs.readdirSync(candidate).sort())
                visit(path.join(candidate, entry));
            return;
        }
        if (!stat.isFile())
            return;
        if (!ALLOWED_EXTENSIONS.has(path.extname(candidate).toLowerCase()))
            return;
        candidates.push(candidate);
    }
    visit(absoluteTarget);
    if (candidates.length === 0)
        throw new Error("Approved training path contains no supported local text/data files");
    let totalBytes = 0;
    return candidates.sort().map(candidate => {
        const content = fs.readFileSync(candidate);
        totalBytes += content.byteLength;
        if (totalBytes > MAX_SOURCE_BYTES) {
            throw new Error(`Approved codebook training input exceeds ${MAX_SOURCE_BYTES} bytes`);
        }
        return {
            relativePath: path.relative(root, candidate).replaceAll(path.sep, "/"),
            content,
        };
    });
}
// ── Main ──────────────────────────────────────────────────────────────────────
const repoRoot = process.env.REPO_ROOT ?? path.resolve(__dirname, "../../../..");
const outputDir = path.join(repoRoot, ".nucleus");
const outputPath = path.join(outputDir, "codebook.json");
const approvedPath = process.env.NUCLEUS_CODEBOOK_TRAINING_PATH?.trim();
const approvalId = process.env.NUCLEUS_CODEBOOK_APPROVAL_ID?.trim() || null;
fs.mkdirSync(outputDir, { recursive: true });
console.log(`[build-codebook] Guardian Posse Nucleus Codec — GCQ Codebook Builder`);
console.log(`[build-codebook] K=${CODEBOOK_SIZE} centroids · ${BLOCK_BYTES}-byte blocks · deterministic v2`);
let source;
let trainingRequest;
if (approvedPath) {
    if (!approvalId) {
        throw new Error("NUCLEUS_CODEBOOK_APPROVAL_ID is required with NUCLEUS_CODEBOOK_TRAINING_PATH");
    }
    const files = collectApprovedFiles(approvedPath);
    source = Buffer.concat(files.map(file => file.content));
    trainingRequest = {
        mode: "approved-local-corpus",
        sourceManifestDigest: sha256Parts(files),
        sourceFileCount: files.length,
        approvalId,
    };
    console.log(`[build-codebook] Approved local corpus: ${files.length} files · ${source.byteLength} bytes`);
    console.log(`[build-codebook] Source digest: ${sourceDigest(source)}`);
}
else {
    source = deterministicSyntheticBytes();
    trainingRequest = {
        mode: "synthetic-baseline",
        sourceManifestDigest: null,
        sourceFileCount: 0,
        approvalId: null,
    };
    console.log("[build-codebook] Using deterministic synthetic baseline (no customer corpus configured)");
}
console.log("[build-codebook] Running deterministic GCQ LBG optimisation...");
const result = buildGcqCodebook(source, trainingRequest);
const output = {
    version: "2",
    codebookId: CODEBOOK_ID,
    generatedAt: new Date().toISOString(),
    algorithm: CODEBOOK_ALGORITHM,
    trainingSize: result.trainingVectorCount,
    codebookSize: CODEBOOK_SIZE,
    blockBytes: BLOCK_BYTES,
    training: result.provenance,
    iterations: result.iterations,
    finalDistortion: result.finalDistortion,
    artifactDigest: result.artifactDigest,
    entries: result.entries,
};
fs.writeFileSync(outputPath, JSON.stringify(output, null, 2), "utf8");
console.log(`[build-codebook] ✓ Codebook saved: ${outputPath}`);
console.log(`[build-codebook] Artifact digest: ${result.artifactDigest}`);
console.log(`[build-codebook] Centroids (hex):`);
for (const e of result.entries) {
    const hex = e.centroid.map(v => v.toString(16).padStart(2, "0")).join(" ");
    console.log(`  [${String(e.idx).padStart(2)}]  ${hex}`);
}
console.log(`[build-codebook] Done. Field servers will load this codebook at startup via NUCLEUS_CODEBOOK_PATH.`);
//# sourceMappingURL=build-codebook.js.map