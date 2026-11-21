import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import {fileURLToPath} from "node:url";
import {spawnSync} from "node:child_process";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const [inputLabel, outputLabel] = process.argv.slice(2);
if (process.argv.length !== 4 || ![inputLabel, outputLabel].every(s => /^[a-zA-Z0-9-]{1,60}$/.test(s ?? "")))
  throw Error("Usage: node build-jacob-cmmc-evaluation-kit.mjs existing-reference-label new-kit-label");
const input = path.join(root, "generated-artifacts", inputLabel);
const output = path.join(root, "generated-artifacts", outputLabel);
fs.mkdirSync(output, {mode: 0o700}); // Never overwrite an existing generation.
const inputs = {
  "authorization.json": "docs/lsoa/cmmc-evaluation-authorization.json",
  "source-register.json": "docs/lsoa/cmmc-source-register.json",
  "applicability-source-register.json": "docs/lsoa/cmmc-applicability-review.json",
  "native-retrieval-candidate.json": path.relative(root, path.join(input, "native-retrieval-candidate.json")),
  "evaluation-plan.json": path.relative(root, path.join(input, "evaluation-plan.json")),
  "evaluate-jacob-cmmc.cjs": "scripts/training/evaluate-jacob-cmmc.cjs",
};
for (const [name, source] of Object.entries(inputs)) fs.copyFileSync(path.join(root, source), path.join(output, name));
const build = spawnSync(path.join(root, "desktop/lsoa-agent/node_modules/.bin/esbuild"),
  [path.join(root, "desktop/lsoa-agent/src-main/subject-grounding.ts"), "--bundle", "--platform=node",
    "--format=cjs", "--target=node20", `--outfile=${path.join(output, "subject-grounding.cjs")}`], {encoding: "utf8"});
if (build.status !== 0) throw Error("Shared native retrieval build failed");
const names = [...Object.keys(inputs), "subject-grounding.cjs"];
const hash = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const files = Object.fromEntries(names.map(name => [name, hash(fs.readFileSync(path.join(output, name)))]));
fs.writeFileSync(path.join(output, "kit-manifest.json"), JSON.stringify({
  schema: "jacob.cmmc.evaluation-kit.v1", files,
  meaning: "Checksum inventory, not a digital signature, source admission or target attestation",
}, null, 2) + "\n");
// Validate everything without importing Electron, discovering models or sending questions.
const {createRequire} = await import("node:module");
createRequire(import.meta.url)(path.join(output, "evaluate-jacob-cmmc.cjs")).loadInputs(output);
fs.copyFileSync(path.join(root, "docs/lsoa/jacob-cmmc-local-evaluation.md"), path.join(output, "READ-ME.md"));
// Flat, ordinary stored ZIP: no directory-only entries, symlinks or ZIP64.
// Python's standard library is part of the source preparation environment,
// not a requirement for the Mac evaluator.
const archive = `${output}.zip`;
const zip = spawnSync("python3", ["-c", [
  "import pathlib, sys, zipfile",
  "root, archive = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])",
  "names = sys.argv[3:]",
  "with zipfile.ZipFile(archive, 'x', compression=zipfile.ZIP_STORED, allowZip64=False) as z:",
  "    for name in names:",
  "        p = root / name",
  "        assert p.is_file() and not p.is_symlink()",
  "        z.writestr(name, p.read_bytes())",
  "with zipfile.ZipFile(archive) as z:",
  "    assert z.namelist() == names and len(names) == 9",
  "    assert not any(i.is_dir() for i in z.infolist())",
  "    assert z.testzip() is None",
  "    for name in names:",
  "        assert z.read(name) == (root / name).read_bytes()",
].join("\n"), output, archive, ...names, "kit-manifest.json", "READ-ME.md"], {encoding: "utf8"});
if (zip.status !== 0) throw Error("Evaluation ZIP creation or byte verification failed");
console.log(JSON.stringify({status: "PREPARED_NOT_EXECUTED", output, archive,
  archiveSha256: hash(fs.readFileSync(archive)), archiveFiles: 9, modelsRun: 0, questionsRun: 0}));
