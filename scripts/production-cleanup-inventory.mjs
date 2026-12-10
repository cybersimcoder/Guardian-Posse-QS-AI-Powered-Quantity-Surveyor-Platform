#!/usr/bin/env node
// Read-only inventory. No delete, untrack, upload, archive or host-control operation.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const ROOTS = ["attached_assets", ".agents/outputs", "docs", "desktop/lsoa-agent/release"];
const TEXT = /\.(?:[cm]?[jt]sx?|py|sh|ps1|md|html|json|toml|ya?ml|css|txt)$/i;
const escape = value => value.replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const literal = value => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function localFile(root, relative) {
  const absolute = path.resolve(root, relative);
  if (!absolute.startsWith(root + path.sep)) return null;
  try {
    const stat = fs.lstatSync(absolute);
    if (stat.isSymbolicLink() || !fs.realpathSync(absolute).startsWith(root + path.sep)) return null;
    return { absolute, stat };
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

export function inventory({
  workspace = process.cwd(), tracked,
  maxCandidates = 5000, maxFileBytes = 2 * 1024 ** 2,
  maxScanBytes = 192 * 1024 ** 2, maxMilliseconds = 60000,
} = {}) {
  const root = fs.realpathSync(workspace), started = Date.now();
  const names = tracked ?? execFileSync("git", ["ls-files", "-z"], {
    cwd: root, timeout: 15000, maxBuffer: 8 * 1024 ** 2,
    env: { ...process.env, GIT_OPTIONAL_LOCKS: "0" },
  }).toString().split("\0").filter(Boolean);
  const trackedSet = new Set(names), files = [], omissions = [];
  let candidateLimitReported = false;
  const visit = relative => {
    if (files.length >= maxCandidates || Date.now() - started >= maxMilliseconds) {
      if (!candidateLimitReported) omissions.push({ path: relative, reason: "candidate-count-or-time-budget" });
      candidateLimitReported = true;
      return;
    }
    const entry = localFile(root, relative);
    if (!entry) { omissions.push({ path: relative, reason: "missing-or-linked-path" }); return; }
    if (entry.stat.isDirectory()) {
      // Native archives are inventoried, but never traverse Electron staging or dependencies.
      if (relative.startsWith("desktop/lsoa-agent/release/")) return;
      for (const name of fs.readdirSync(entry.absolute).sort()) visit(`${relative}/${name}`);
    } else if (entry.stat.isFile()) {
      const group = relative.startsWith("attached_assets/") ? "upload"
        : relative.startsWith(".agents/outputs/") ? "retained-output"
          : relative.startsWith("docs/") ? "documentation" : "native-release";
      files.push({ path: relative, bytes: entry.stat.size, tracked: trackedSet.has(relative),
        group, references: [], referenceCount: 0, disposition: "retain" });
    }
  };
  for (const relative of ROOTS) {
    if (fs.existsSync(path.join(root, relative))) visit(relative);
  }
  const byName = new Map();
  for (const file of files) {
    const basename = path.basename(file.path);
    byName.set(basename, [...(byName.get(basename) ?? []), file]);
  }
  const matcher = byName.size ? new RegExp([...byName.keys()].sort((a, b) =>
    b.length - a.length).map(literal).join("|"), "g") : null;
  let scannedBytes = 0, scannedFiles = 0;
  for (const relative of names) {
    if ((!TEXT.test(relative) && relative !== ".replit") ||
        relative.startsWith(".agents/outputs/") || relative.startsWith(".agents/memory/") ||
        relative.startsWith("attached_assets/")) continue;
    if (Date.now() - started >= maxMilliseconds) {
      omissions.push({ path: relative, reason: "reference-time-budget-remaining-files-not-scanned" });
      break;
    }
    const entry = localFile(root, relative);
    if (!entry || !entry.stat.isFile()) {
      omissions.push({ path: relative, reason: "missing-or-linked-reference" }); continue;
    }
    if (entry.stat.size > maxFileBytes || scannedBytes + entry.stat.size > maxScanBytes) {
      omissions.push({ path: relative, reason: "reference-byte-budget" }); continue;
    }
    const bytes = fs.readFileSync(entry.absolute);
    if (bytes.subarray(0, 4096).includes(0)) continue;
    scannedBytes += bytes.length; scannedFiles++;
    if (!matcher) continue;
    const found = new Set(bytes.toString("utf8").match(matcher) ?? []);
    for (const name of found) for (const file of byName.get(name)) {
      if (file.path === relative) continue;
      file.referenceCount++;
      if (file.references.length < 8) file.references.push(relative);
    }
  }
  for (const file of files) {
    file.disposition = file.referenceCount ? "retain-referenced" : "retain-pending-owner-review";
  }
  const builder = localFile(root, "scripts/offline/build-operator-manual.py");
  const manualInputs = builder ? [...fs.readFileSync(builder.absolute, "utf8")
    .matchAll(/^[A-Z_]+\s*=\s*"([^"]+)"/gm)].map(match => match[1])
    .filter(relative => localFile(root, relative)?.stat.isFile()) : [];
  const groups = Object.fromEntries([...new Set(files.map(f => f.group))].map(group => {
    const rows = files.filter(f => f.group === group);
    return [group, { files: rows.length, bytes: rows.reduce((sum, f) => sum + f.bytes, 0) }];
  }));
  const reviewCandidates = files.filter(file => file.group === "upload" && !file.referenceCount &&
    (/^screenshot/i.test(path.basename(file.path)) ||
      path.basename(file.path) === "gp-cloud-signing-candidate-20261114_1794711288053.zip"))
    .map(file => file.path);
  return { schema: "gp.production-cleanup.inventory.v1", readOnly: true,
    limitations: [
      "Literal filename matches are leads, not proof of runtime use.",
      "No match never proves obsolescence: dynamic, encoded, external and native-host references may exist.",
      "Uploads and retained outputs require exact-file owner approval before deletion or untracking.",
      "Native staging, dependency stores, saved history and unlisted workspace roots were not sized.",
      "Declared manual inputs are not a complete transitive dependency graph.",
    ],
    scan: { scannedFiles, scannedBytes, complete: omissions.length === 0, omissions },
    trackedFiles: names.length, groups, manualInputs, reviewCandidates, files };
}

export function renderInventory(report) {
  const choices = new Set(report.reviewCandidates);
  const rows = report.files.map(file => `<tr><td>${escape(file.path)}</td><td>${file.bytes}</td>
    <td>${file.tracked ? "Yes" : "No"}</td><td>${escape(file.disposition)}${choices.has(file.path) ? " — optional screenshot/signing-ZIP review list" : ""}</td>
    <td>${file.references.map(escape).join("<br>") || "None found in bounded scan; not proof of obsolescence"}</td></tr>`).join("\n");
  return `<!doctype html><html lang="en"><meta charset="utf-8">
    <title>Production cleanup inventory</title><style>body{font:15px system-ui;margin:2rem;color:#172434}
    table{border-collapse:collapse;width:100%;font-size:12px}th,td{border:1px solid #ccd4de;padding:8px;text-align:left;vertical-align:top;overflow-wrap:anywhere}
    th{background:#edf2f6}td:first-child{max-width:420px}li{margin:.5rem 0}</style>
    <h1>Production cleanup inventory</h1><p><strong>No owner files deleted or untracked.</strong>
    This is a review list, not a deletion authorization. All sizes are logical bytes.</p>
    <h2>Measured groups</h2><pre>${escape(JSON.stringify(report.groups, null, 2))}</pre>
    <p>Reference scan: ${report.scan.scannedFiles} files; ${report.scan.scannedBytes} bytes;
    ${report.scan.complete ? "completed within selected scope" : "partial; see omissions below"}.</p>
    <h2>Limits and preservation</h2><ul>${report.limitations.map(s => `<li>${escape(s)}</li>`).join("")}</ul>
    <h2>Declared manual sources to retain</h2><ul>${report.manualInputs.map(s => `<li>${escape(s)}</li>`).join("")}</ul>
    <h2>Optional screenshot and older signing-ZIP review list</h2>
    <p>${report.reviewCandidates.length} files, ${report.files.filter(f => choices.has(f.path)).reduce((n, f) => n + f.bytes, 0)} bytes.
    Only these named files belong to that optional group; other documents and records remain protected.</p>
    <ol>${report.reviewCandidates.map(s => `<li>${escape(s)}</li>`).join("")}</ol>
    <h2>Full inventory and reference leads</h2><table><thead><tr><th>Exact path</th><th>Bytes</th><th>Saved with checkpoints</th><th>Disposition</th><th>Reference leads, up to eight</th></tr></thead><tbody>${rows}</tbody></table>
    <h2>Omissions</h2><pre>${escape(JSON.stringify(report.scan.omissions, null, 2))}</pre></html>`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  if (process.argv.length !== 2) throw new Error("No arguments accepted; output is private generated review material.");
  const report = inventory(), parent = path.resolve("generated-artifacts/production-cleanup");
  fs.mkdirSync(parent, { recursive: true });
  const output = fs.mkdtempSync(path.join(parent, "review-"));
  for (const [name, bytes] of [["inventory.json", JSON.stringify(report, null, 2) + "\n"],
    ["inventory.html", renderInventory(report)]]) {
    const target = path.join(output, name);
    fs.writeFileSync(target, bytes, { flag: "wx", mode: 0o600 });
  }
  console.log(JSON.stringify({ groups: report.groups, scanComplete: report.scan.complete,
    scannedFiles: report.scan.scannedFiles, reviewCandidates: report.reviewCandidates.length, output }));
}
