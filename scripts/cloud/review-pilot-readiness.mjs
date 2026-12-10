#!/usr/bin/env node
// Static review only. Release JavaScript is parsed as data, never imported.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const MANIFEST = "2f429c2a97f4e36c5934f8ae5a4f927959db12590d9c8c9c7e403c9bd177919c";
const VERIFIER_SHA256 = "accf2049200ff20175f37000e048ba39343b37aab7cd0f22ac66e1dd9acedd5b";
const sha256 = bytes => crypto.createHash("sha256").update(bytes).digest("hex");

function visit(node, action) {
  const pending = [node];
  while (pending.length) {
    const current = pending.pop();
    action(current);
    ts.forEachChild(current, child => { pending.push(child); });
  }
}

function literal(node) {
  if (node && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))) return node.text;
  return null;
}

function location(source, node) {
  const start = node.getStart(source);
  const point = source.getLineAndCharacterOfPosition(start);
  return { line: point.line + 1, column: point.character + 1,
    startUtf16: start, endUtf16: node.end };
}

function enclosingFunction(node) {
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (ts.isFunctionDeclaration(parent)) return parent.name?.text ?? "<anonymous>";
  }
  return "<module-or-callback>";
}

function importsWithin(node) {
  const imports = [];
  visit(node, item => {
    if (ts.isCallExpression(item) && item.expression.kind === ts.SyntaxKind.ImportKeyword) {
      const name = literal(item.arguments[0]);
      if (name) imports.push(name);
    }
  });
  return [...new Set(imports)].sort();
}

export function analyzeJavascript(name, text) {
  if (typeof name !== "string" || typeof text !== "string" || Buffer.byteLength(text) > 16 * 1024 * 1024) {
    throw new Error("Invalid or oversized static source input");
  }
  const source = ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  if (source.parseDiagnostics.length) throw new Error(`Cannot parse authenticated source: ${name}`);
  const result = {
    file: name, sha256: sha256(text), bytes: Buffer.byteLength(text),
    imports: [], environmentReads: [], startupSteps: [], timers: [],
    networkCalls: [], ddlLiterals: [], tableNamesObserved: [], routeDeclarations: [],
    authAnchors: [], metadataOnly: true,
  };
  const tables = new Set();
  const interesting = new Set([
    "GP_AUTH_MODE", "DATABASE_URL", "SESSION_SECRET", "CLERK_JWT_KEY",
    "CLERK_SECRET_KEY", "PLATFORM_ENCRYPTION_KEY", "GOVERNED_TRAINING_WORKER",
    "/platform/setup", "/platform/login", "/platform/setup-status",
  ]);
  visit(source, node => {
    if (ts.isImportDeclaration(node)) {
      result.imports.push({ module: literal(node.moduleSpecifier), ...location(source, node) });
    }
    if (ts.isPropertyAccessExpression(node) && ts.isPropertyAccessExpression(node.expression) &&
        node.expression.expression.getText(source) === "process" && node.expression.name.text === "env") {
      result.environmentReads.push({ name: node.name.text, ...location(source, node) });
    }
    if (ts.isElementAccessExpression(node) && node.expression.getText(source) === "process.env") {
      const key = literal(node.argumentExpression);
      if (key) result.environmentReads.push({ name: key, ...location(source, node) });
    }
    const value = literal(node);
    if (value !== null) {
      if (interesting.has(value) || value === "platform") {
        result.authAnchors.push({ value, function: enclosingFunction(node), ...location(source, node) });
      }
      if (/\b(?:CREATE\s+(?:TABLE|INDEX|SCHEMA|TRIGGER)|ALTER\s+TABLE|DROP\s+(?:TABLE|SCHEMA))\b/i.test(value)) {
        const names = [...value.matchAll(/\bCREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(["\w.]+)/gi)]
          .map(match => match[1].replaceAll('"', ""));
        names.forEach(table => tables.add(table));
        result.ddlLiterals.push({ function: enclosingFunction(node),
          operations: [...new Set((value.match(/\b(?:CREATE|ALTER|DROP)\b/gi) ?? []).map(word => word.toUpperCase()))],
          tableNames: names, ...location(source, node) });
      }
    }
    if (!ts.isCallExpression(node)) return;
    const call = node.expression.getText(source);
    const first = literal(node.arguments[0]);
    if (name === "dist/index.mjs" && first && node.arguments.length === 2 &&
        (ts.isArrowFunction(node.arguments[1]) || ts.isIdentifier(node.arguments[1])) &&
        !["add", "has"].some(method => call.endsWith("." + method))) {
      if (ts.isIdentifier(node.expression) && !["console", "Error"].includes(call)) {
        result.startupSteps.push({ name: first, wrapper: call, function: enclosingFunction(node),
          callback: ts.isIdentifier(node.arguments[1]) ? node.arguments[1].text : "<inline>",
          imports: importsWithin(node.arguments[1]), ...location(source, node) });
      }
    }
    if (["setInterval", "setTimeout"].includes(call)) {
      result.timers.push({ call, delay: node.arguments[1]?.getText(source).slice(0, 80) ?? null,
        function: enclosingFunction(node), ...location(source, node) });
    }
    if (call === "fetch" || call.endsWith(".listen") || call.endsWith(".users.getUser")) {
      result.networkCalls.push({ call, literalTarget: call === "fetch" ? first : null,
        function: enclosingFunction(node), ...location(source, node) });
    }
    if (ts.isPropertyAccessExpression(node.expression) &&
        ["get", "post", "put", "patch", "delete", "use"].includes(node.expression.name.text) &&
        first?.startsWith("/")) {
      result.routeDeclarations.push({ method: node.expression.name.text.toUpperCase(), path: first,
        receiver: node.expression.expression.getText(source),
        handlerArguments: node.arguments.length - 1, ...location(source, node) });
    }
  });
  for (const key of ["imports", "environmentReads", "startupSteps", "timers", "networkCalls",
                     "ddlLiterals", "routeDeclarations", "authAnchors"]) {
    result[key].sort((a, b) => a.startUtf16 - b.startUtf16);
  }
  result.tableNamesObserved = [...tables].sort();
  return result;
}

const READ_AUTHENTICATED = String.raw`
from pathlib import Path, PurePosixPath
import hashlib,json,os,runpy,shutil,sys,tarfile,tempfile
root=Path.cwd()
verifier=root/"scripts/cloud/verify-pilot-release.py"
assert hashlib.sha256(verifier.read_bytes()).hexdigest()==sys.argv[2], "verifier pin mismatch"
v=runpy.run_path(str(verifier))
release=Path(sys.argv[1]).resolve()
with tempfile.TemporaryDirectory(prefix="gp-readiness-verify-",dir=root/"generated-artifacts") as work:
    verified=v["verify_release"](release,Path(shutil.which("node")),owner=os.getuid(),
        anchor=root,check_runtime=False,work_root=Path(work))
assert verified["manifestSha256"]==sys.argv[3], "manifest mismatch"
manifest=json.loads((release/"release-manifest.json").read_text())
payload=release/"payloads/api-server.tar.gz"
entry=next(item for item in manifest["files"] if item["path"]=="payloads/api-server.tar.gz")
def payload_hash():
    h=hashlib.sha256()
    with payload.open("rb") as source:
        for block in iter(lambda:source.read(1024*1024),b""):h.update(block)
    return h.hexdigest()
assert payload_hash()==entry["sha256"], "payload hash changed after verification"
files=[];total=0;seen=set()
with tarfile.open(payload,"r:gz") as archive:
    for member in archive:
        if not member.isfile():continue
        name=str(PurePosixPath(member.name))
        is_bundle=PurePosixPath(name).parent==PurePosixPath("dist") and name.endswith(".mjs")
        is_clerk="/@clerk/express/dist/" in name and name.endswith(".js")
        if not (is_bundle or is_clerk):continue
        assert ".." not in PurePosixPath(name).parts and not name.startswith("/") and name not in seen
        assert 0<=member.size<=16*1024*1024
        seen.add(name);total+=member.size
        assert len(files)<256 and total<=64*1024*1024
        raw=archive.extractfile(member).read()
        assert len(raw)==member.size
        files.append({"name":name,"text":raw.decode("utf-8")})
assert payload_hash()==entry["sha256"], "payload changed during static read"
print(json.dumps({"verified":verified,"payloadSha256":entry["sha256"],"files":files}))
`;

export function summarize(files, metadata) {
  return {
    schema: "gp.pilot.static-readiness-review.v1",
    status: "REVIEW_COMPLETE_NOT_READY_TO_ACTIVATE",
    manifestSha256: MANIFEST, publisherSignatureVerified: metadata.publisherSignatureVerified,
    payloadSha256: metadata.payloadSha256,
    reviewKind: "STATIC_AUTHENTICATED_SOURCE_ONLY",
    releaseCodeExecuted: false, databaseChanged: false, applicationStarted: false,
    limitations: [
      "No browser sign-in, route authorization, database migration or scheduler was executed.",
      "Route declarations are syntax observations, not a resolved authorization matrix.",
      "SQL literal inventory may include unused/vendor code and is not a complete schema or runnable migration.",
      "Dynamic/generated SQL, identifiers, URLs and environment lookups may be omitted.",
      "Findings do not change the installed activation block or establish live-data readiness.",
    ],
    totals: {
      filesParsed: files.length,
      startupSteps: files.reduce((sum, file) => sum + file.startupSteps.length, 0),
      ddlLiteralSites: files.reduce((sum, file) => sum + file.ddlLiterals.length, 0),
      syntacticRouteDeclarations: files.reduce((sum, file) => sum + file.routeDeclarations.length, 0),
    },
    files,
  };
}

function main() {
  if (process.argv.length !== 4) throw new Error("Usage: review-pilot-readiness.mjs VERIFIED_RELEASE OUTPUT_JSON");
  const release = path.resolve(process.argv[2]);
  const root = process.cwd();
  if (!fs.existsSync(path.join(root, "generated-artifacts"))) throw new Error("Missing generated-artifacts directory");
  if (sha256(fs.readFileSync("scripts/cloud/verify-pilot-release.py")) !== VERIFIER_SHA256) {
    throw new Error("Independent verifier source pin differs");
  }
  const read = spawnSync("python3", ["-I", "-c", READ_AUTHENTICATED, release, VERIFIER_SHA256, MANIFEST], {
    encoding: "utf8", timeout: 120000, maxBuffer: 96 * 1024 * 1024,
    env: { PATH: process.env.PATH, LANG: "C.UTF-8" },
  });
  if (read.error || read.status !== 0) throw new Error(read.error?.message ?? read.stderr.slice(-4000));
  const input = JSON.parse(read.stdout);
  if (input.verified.manifestSha256 !== MANIFEST || input.verified.publisherSignatureVerified !== true) {
    throw new Error("Unsigned or unexpected review input");
  }
  const files = input.files.map(file => analyzeJavascript(file.name, file.text));
  const report = summarize(files, { publisherSignatureVerified: true, payloadSha256: input.payloadSha256 });
  const output = path.resolve(process.argv[3]);
  const allowed = path.join(root, "generated-artifacts") + path.sep;
  if (!output.startsWith(allowed)) throw new Error("Review output must stay in ignored generated-artifacts");
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n", { flag: "wx", mode: 0o600 });
  console.log(JSON.stringify({ status: report.status, ...report.totals, output }, null, 2));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
