import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const require = createRequire(import.meta.url);
const builderRequire = createRequire(require.resolve("electron-builder"));
const appBuilderRequire = createRequire(builderRequire.resolve("app-builder-lib"));
const asar = appBuilderRequire("@electron/asar");
const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const workspace = path.resolve(appRoot, "../..");
export const CASES = [
  "attach-text", "cancel-empty", "cancel-selected", "unicode-and-spaces",
  "remove", "deny-no-inference", "approved-model-content",
  "close-reopen-clears", "packaged-xlsx-worker",
];
export const sha256 = bytes => crypto.createHash("sha256").update(bytes).digest("hex");

/** Source/package comparison only: no Windows execution or acceptance claim. */
export function verifyPayload(stage, source = appRoot) {
  const archive = path.join(stage, "resources/app.asar");
  const files = {};
  const visit = directory => {
    for (const entry of fs.readdirSync(path.join(source, directory), { withFileTypes: true })) {
      const relative = `${directory}/${entry.name}`;
      assert(!entry.isSymbolicLink(), `Unexpected source symlink: ${relative}`);
      if (entry.isDirectory()) visit(relative);
      else if (!/\.(?:map|ts)$/.test(entry.name)) {
        const original = fs.readFileSync(path.join(source, relative));
        const stat = asar.statFile(archive, relative);
        if (stat.unpacked) {
          assert.equal(relative, "dist/spreadsheet-parser-worker.cjs", "Unexpected unpacked runtime file");
          const worker = path.join(stage, "resources/app.asar.unpacked", relative);
          assert(!fs.lstatSync(worker).isSymbolicLink(), "Worker must be a real file");
          assert.equal(sha256(fs.readFileSync(worker)), sha256(original), "Unpacked worker differs");
        }
        assert.equal(sha256(asar.extractFile(archive, relative)), sha256(original), `Packaged drift: ${relative}`);
        files[relative] = sha256(original);
      }
    }
  };
  visit("dist");
  visit("regulations");
  const packaged = asar.listPackage(archive).map(name => name.replace(/^[/\\]/, "").replaceAll("\\", "/"))
    .filter(name => /^(dist|regulations)\//.test(name) && !/\.(?:map|ts)$/.test(name))
    .filter(name => !asar.statFile(archive, name).files);
  assert.deepEqual(packaged.sort(), Object.keys(files).sort(), "Runtime file set differs");
  assert(Object.keys(files).includes("dist/main.js"), "Missing compiled main");
  assert(Object.keys(files).includes("dist/chat-attachments.js"), "Missing attachment implementation");
  assert(Object.keys(files).includes("dist/renderer/chat-files.js"), "Missing attachment UI");
  assert(asar.statFile(archive, "dist/spreadsheet-parser-worker.cjs").unpacked, "Worker must be unpacked");
  return { archiveSha256: sha256(fs.readFileSync(archive)), runtimeFiles: files };
}

export function evidenceTemplate(packageSha256) {
  assert.match(packageSha256, /^[a-f0-9]{64}$/);
  return {
    schema: "jacob-windows-attachment-qa/v1",
    packageSha256,
    classification: "UNSIGNED_QA_ONLY",
    acceptance: "NOT_ACCEPTED",
    independentReview: { status: "PENDING", reference: null },
    windows: { version: null, architecture: null, nativeSession: false },
    model: { origin: null, tag: null, digestBefore: null, digestAfter: null },
    custody: { separateTestAccountConfirmed: false, existingInstallUntouched: null, hashOnlyConsent: null },
    cases: CASES.map(id => ({
      id, status: "NOT_RUN", observedAt: null, evidence: [], observation: null,
    })),
    limitations: [
      "Source, JSDOM and package checks do not establish Windows-native acceptance.",
      "A model answer or chat receipt alone does not prove exact model input or absence of inference.",
      "Checksums are not signatures. No signing, installation change or publication is authorized.",
    ],
  };
}

export async function createFixtures(directory) {
  fs.mkdirSync(directory); // Refuse occupied fixture output.
  const ExcelJS = require("exceljs");
  const marker = `SYNTHETIC-${crypto.randomUUID()}`;
  const textName = "réunion 预算 notes.txt";
  fs.writeFileSync(path.join(directory, textName), `Synthetic QA only.\nSelected marker: ${marker}\nTotal: 418\n`, { flag: "wx" });
  fs.writeFileSync(path.join(directory, "never selected.txt"), "DECOY: this file must not reach the model.\n", { flag: "wx" });
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("QA cells");
  sheet.addRow(["Marker", "Amount"]);
  sheet.addRow([marker, 19]);
  sheet.addRow(["Synthetic row", 23]);
  sheet.getCell("B4").value = { formula: "SUM(B2:B3)", result: 42 };
  const xlsxName = "QA résumé workbook.xlsx";
  fs.writeFileSync(path.join(directory, xlsxName), Buffer.from(await workbook.xlsx.writeBuffer()), { flag: "wx" });
  const files = Object.fromEntries([textName, "never selected.txt", xlsxName].map(name => [
    name, sha256(fs.readFileSync(path.join(directory, name))),
  ]));
  return { syntheticOnly: true, marker, files, workbook: { sheet: "QA cells", markerCell: "A2", formulaCell: "B4", cachedValue: 42 } };
}

async function main() {
  // A new ignored output directory; never overwrite the maintained release media.
  const parent = path.join(workspace, "generated-artifacts/lsoa-windows-attachment-qa");
  fs.mkdirSync(parent, { recursive: true });
  const output = path.join(parent, `${new Date().toISOString().replaceAll(":", "-")}-${crypto.randomUUID()}`);
  fs.mkdirSync(output);
  const run = (command, args) => execFileSync(command, args, {
    cwd: workspace, stdio: "inherit",
    env: { ...process.env, CSC_IDENTITY_AUTO_DISCOVERY: "false" },
  });
  try {
    const buildArgs = ["--filter", "@workspace/lsoa-agent", "run", "dist:win:x64",
      `--config.directories.output=${output}`,
      "--config.win.signAndEditExecutable=false", "--config.forceCodeSigning=false"];
    run("pnpm", buildArgs);
    const archives = fs.readdirSync(output).filter(name => /-win-x64\.zip$/.test(name));
    assert.equal(archives.length, 1, "Expected one newly built Windows ZIP");
    const archive = archives[0];
    const hash = sha256(fs.readFileSync(path.join(output, archive)));
    // Check the delivered ZIP itself, not just electron-builder's staging tree.
    const extracted = path.join(output, "verified-zip");
    fs.mkdirSync(extracted);
    run("unzip", ["-q", path.join(output, archive), "-d", extracted]);
    run(process.execPath, [path.join(appRoot, "scripts/check-windows-x64-package.mjs"), extracted]);
    const payload = verifyPayload(extracted);
    const executable = path.join(extracted, "Guardian Posse LSOA.exe");
    const executableSha256 = sha256(fs.readFileSync(executable));
    const fixtures = await createFixtures(path.join(output, "synthetic-files"));
    const writeJson = (name, value) => fs.writeFileSync(path.join(output, name), `${JSON.stringify(value, null, 2)}\n`, { flag: "wx" });
    const inputs = {};
    for (const directory of ["src-main", "src-renderer", "scripts"]) {
      const visit = relative => {
        for (const entry of fs.readdirSync(path.join(appRoot, relative), { withFileTypes: true })) {
          if (entry.name === "__pycache__") continue;
          const name = `${relative}/${entry.name}`;
          if (entry.isDirectory()) visit(name);
          else if (entry.isFile()) inputs[`desktop/lsoa-agent/${name}`] = sha256(fs.readFileSync(path.join(appRoot, name)));
        }
      };
      visit(directory);
    }
    for (const name of ["desktop/lsoa-agent/package.json", "desktop/lsoa-agent/electron-builder.yml",
      "pnpm-lock.yaml", "pnpm-workspace.yaml", "docs/offline-edition/LSOA_WINDOWS_ATTACHMENT_QA.md"]) {
      inputs[name] = sha256(fs.readFileSync(path.join(workspace, name)));
    }
    writeJson("candidate.json", {
      schema: "jacob-windows-attachment-candidate/v1",
      classification: "UNSIGNED_QA_ONLY", nativeAcceptance: "NOT_RUN", independentReview: "PENDING",
      createdAt: new Date().toISOString(), buildHost: { platform: process.platform, arch: process.arch, node: process.version },
      sourceCommit: execFileSync("git", ["rev-parse", "HEAD"], { cwd: workspace, encoding: "utf8" }).trim(),
      sourceInputs: inputs, package: { name: archive, sha256: hash, executableSha256 }, payload, fixtures,
      buildCommand: ["pnpm", ...buildArgs.map(arg => arg.startsWith("--config.directories.output=") ? "--config.directories.output=<fresh-QA-directory>" : arg)],
      authority: { signing: false, installationChange: false, publication: false },
    });
    writeJson("windows-evidence.NOT_RUN.json", evidenceTemplate(hash));
    fs.writeFileSync(path.join(output, "SHA256SUMS.txt"), `${hash}  ${archive}\n`, { flag: "wx" });
    fs.copyFileSync(path.join(workspace, "docs/offline-edition/LSOA_WINDOWS_ATTACHMENT_QA.md"), path.join(output, "WINDOWS-QA.md"), fs.constants.COPYFILE_EXCL);
    console.log(`QA_CANDIDATE_PREPARED: ${path.relative(workspace, output)}`);
    console.log(`PACKAGE_SHA256: ${hash}\nINDEPENDENT_REVIEW: PENDING\nWINDOWS_NATIVE_ACCEPTANCE: NOT_RUN`);
  } catch (error) {
    fs.writeFileSync(path.join(output, "PREPARATION_FAILED.txt"), `${error.message}\nNo accepted QA candidate was prepared.\n`, { flag: "wx" });
    throw error; // Preserve failed attempt; never silently reuse it.
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
