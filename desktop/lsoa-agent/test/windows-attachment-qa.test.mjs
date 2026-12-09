import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { CASES, createFixtures, evidenceTemplate, sha256, verifyPayload } from "../scripts/windows-attachment-qa.mjs";

const require = createRequire(import.meta.url);
const builderRequire = createRequire(require.resolve("electron-builder"));
const asar = createRequire(builderRequire.resolve("app-builder-lib"))("@electron/asar");

test("Windows evidence starts unrun and unapproved for every required case", () => {
  const record = evidenceTemplate("a".repeat(64));
  assert.equal(record.acceptance, "NOT_ACCEPTED");
  assert.equal(record.independentReview.status, "PENDING");
  assert.equal(record.windows.nativeSession, false);
  assert.equal(record.cases.length, 9);
  assert.deepEqual(record.cases.map(item => item.id), CASES);
  assert(record.cases.every(item => item.status === "NOT_RUN" && !item.evidence.length));
  assert.throws(() => evidenceTemplate("not-a-hash"));
});

test("synthetic Unicode fixtures are hash-bound and include a real XLSX", async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "jacob-win-fixtures-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const output = path.join(root, "files");
  const fixtures = await createFixtures(output);
  for (const [name, hash] of Object.entries(fixtures.files)) {
    assert.equal(sha256(fs.readFileSync(path.join(output, name))), hash);
  }
  assert.match(fs.readFileSync(path.join(output, "réunion 预算 notes.txt"), "utf8"), new RegExp(fixtures.marker));
  const ExcelJS = require("exceljs");
  const book = new ExcelJS.Workbook();
  await book.xlsx.readFile(path.join(output, "QA résumé workbook.xlsx"));
  assert.equal(book.worksheets[0].getCell("A2").value, fixtures.marker);
  assert.deepEqual(book.worksheets[0].getCell("B4").value, { formula: "SUM(B2:B3)", result: 42 });
  await assert.rejects(createFixtures(output), /EEXIST/);
});

test("package parity refuses missing, extra, changed or non-unpacked workers", async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "jacob-win-asar-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const source = path.join(root, "source");
  const stage = path.join(root, "stage");
  const archive = path.join(stage, "resources/app.asar");
  fs.mkdirSync(path.dirname(archive), { recursive: true });
  const files = ["dist/main.js", "dist/chat-attachments.js", "dist/renderer/chat-files.js", "dist/spreadsheet-parser-worker.cjs", "regulations/reference.json"];
  for (const name of files) {
    fs.mkdirSync(path.dirname(path.join(source, name)), { recursive: true });
    fs.writeFileSync(path.join(source, name), `synthetic ${name}`);
  }
  const pack = async unpack => {
    asar.uncacheAll();
    await asar.createPackageWithOptions(source, archive, unpack ? { unpack: "**/spreadsheet-parser-worker.cjs" } : {});
    asar.uncacheAll();
  };
  await pack(true);
  assert.equal(Object.keys(verifyPayload(stage, source).runtimeFiles).length, files.length);
  const worker = path.join(stage, "resources/app.asar.unpacked/dist/spreadsheet-parser-worker.cjs");
  fs.writeFileSync(worker, "tampered");
  assert.throws(() => verifyPayload(stage, source), /worker differs/);
  await pack(true);
  fs.unlinkSync(worker);
  assert.throws(() => verifyPayload(stage, source), /ENOENT/);
  await pack(false);
  assert.throws(() => verifyPayload(stage, source), /Worker must be unpacked/);
  await pack(true);
  fs.writeFileSync(path.join(source, "dist/main.js"), "changed");
  assert.throws(() => verifyPayload(stage, source), /Packaged drift/);
  await pack(true);
  fs.unlinkSync(path.join(source, "dist/renderer/chat-files.js"));
  assert.throws(() => verifyPayload(stage, source), /Runtime file set differs/);
});
