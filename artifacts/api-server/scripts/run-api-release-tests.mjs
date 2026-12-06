import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import { finished } from "node:stream/promises";

/** Only these assertion-only import templates may run concurrently. Everything else stays serial. */
export function independentImportSmoke(file, source) {
  if (!file.endsWith(".smoke.test.ts")) return false;
  const name = path.basename(file, ".smoke.test.ts");
  const normalized = source.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "").replace(/\s+/g, "").replaceAll("'", '"');
  const match = /^import\{describe,it,expect\}from"vitest";describe\("[^"]+",\(\)=>\{it\("[^"]+",async\(\)=>\{constmod=awaitimport\("([^"]+)"\);(.*)\}\);\}\);$/.exec(normalized);
  if (!match || ![`./${name}`, `./${name}.js`].includes(match[1])) return false;
  let body = match[2];
  const fallback = 'constrouter=mod.default??mod[Object.keys(mod).find(k=>typeof(modasRecord<string,unknown>)[k]==="function")??""];expect(router).toBeDefined();expect(typeofrouter).toBe("function");';
  if (body === fallback || body === fallback.replace("typeof(modasRecord<string,unknown>)[k]", "typeofmod[k]")) return true;
  body = body.replace(/^constkeys=Object.keys\(mod\);expect\(keys.length\)\.toBeGreaterThan\(0\);$/, "");
  body = body.replace(/expect\(typeofmod(?:\.[A-Za-z_$][\w$]*)?\)\.toBe\("(?:function|object|boolean|string|number)"\);/g, "")
    .replace(/expect\(mod(?:\.[A-Za-z_$][\w$]*)?\)\.toBeDefined\(\);/g, "")
    .replace(/expect\(Object.keys\(mod\).length\)\.toBeGreaterThan\(0\);/g, "");
  return body.length === 0 && match[2].length > 0;
}

export function partitionFiles(files, read = file => fs.readFileSync(file, "utf8")) {
  if (!files.length || new Set(files).size !== files.length) throw Error("Test discovery must be nonempty and unique");
  const lanes = { importsA: [], importsB: [], serial: [] };
  let count = 0;
  for (const file of [...files].sort()) {
    if (independentImportSmoke(file, read(file))) lanes[count++ % 2 ? "importsB" : "importsA"].push(file);
    else lanes.serial.push(file);
  }
  return lanes;
}

export function verifyCoverage(expected, reports) {
  const seen = new Set();
  let passed = 0, failed = 0, pending = 0;
  for (const report of reports) {
    if (!Array.isArray(report.testResults)) throw Error("A lane has no test-file report");
    for (const result of report.testResults) {
      const file = path.resolve(result.name);
      if (seen.has(file)) throw Error(`Test file ran more than once: ${file}`);
      if (!Array.isArray(result.assertionResults) || !result.assertionResults.length) throw Error(`No assertions reported for ${file}`);
      seen.add(file);
    }
    passed += report.numPassedTests ?? 0;
    failed += report.numFailedTests ?? 0;
    pending += report.numPendingTests ?? 0;
  }
  const wanted = new Set(expected.map(file => path.resolve(file)));
  const missing = [...wanted].filter(file => !seen.has(file));
  const extra = [...seen].filter(file => !wanted.has(file));
  if (missing.length || extra.length) throw Error(`Coverage mismatch: ${missing.length} missing, ${extra.length} unexpected files`);
  return { files: seen.size, passed, failed, pending };
}

export async function orderedLanes(lanes, lane, isCancelled = () => false) {
  const results = (await Promise.all([lane("imports-a", lanes.importsA), lane("imports-b", lanes.importsB)])).filter(Boolean);
  if (isCancelled()) throw Error("API release cancelled");
  const serial = await lane("serial", lanes.serial);
  if (serial) results.push(serial);
  return results;
}

export async function runReleaseTests(apiDir, reporter = "default") {
  const children = new Set();
  const closed = new Map(), killTimers = new Map();
  let cancelled = false;
  const stopChildren = signal => {
    for (const child of children) {
      const signalGroup = value => {
        try { process.kill(-child.pid, value); }
        catch { try { child.kill(value); } catch { /* already exited */ } }
      };
      signalGroup(signal);
      if (!killTimers.has(child)) killTimers.set(child, setTimeout(() => signalGroup("SIGKILL"), 10000).unref());
    }
  };
  const cancel = signal => {
    cancelled = true;
    process.exitCode = signal === "SIGINT" ? 130 : 143;
    stopChildren(signal);
  };
  const onTerm = () => cancel("SIGTERM"), onInt = () => cancel("SIGINT");
  process.on("SIGTERM", onTerm); process.on("SIGINT", onInt);
  const out = path.resolve(apiDir, "../../generated-artifacts/api-release", `${new Date().toISOString().replaceAll(":", "-")}-${randomUUID()}`);
  fs.mkdirSync(out, { recursive: true });
  async function command(program, args, output) {
    if (cancelled) throw Error("API release cancelled");
    return new Promise((resolve, reject) => {
      const child = spawn(program, args, { cwd: apiDir, env: process.env, detached: true, stdio: ["ignore", "pipe", "pipe"] });
      children.add(child);
      closed.set(child, new Promise(done => child.once("close", done)));
      let stdout = "";
      child.stdout.on("data", chunk => {
        if (output) { output.write(chunk); process.stdout.write(chunk); }
        else stdout += chunk;
      });
      child.stderr.on("data", chunk => { output?.write(chunk); process.stderr.write(chunk); });
      child.on("error", reject);
      child.on("close", (code, signal) => {
        children.delete(child); clearTimeout(killTimers.get(child)); killTimers.delete(child);
        resolve({ code, signal, stdout });
      });
    });
  }
  try {
    const discovery = await command("pnpm", ["exec", "vitest", "list", "--filesOnly", "--json"]);
    if (discovery.code !== 0) throw Error("Full test discovery failed");
    const discovered = JSON.parse(discovery.stdout);
    const files = discovered.map(item => path.resolve(item.file));
    const sourceRoot = path.join(apiDir, "src") + path.sep;
    if (files.some(file => !file.startsWith(sourceRoot))) throw Error("Unexpected test discovery scope");
    const lanes = partitionFiles(files);
    fs.writeFileSync(path.join(out, "selection.json"), JSON.stringify({ expected: files, lanes }, null, 2));
    console.log(`[api-release] ${files.length} files: ${lanes.importsA.length + lanes.importsB.length} assertion-only import checks; ${lanes.serial.length} serial checks.`);
    async function lane(name, selected) {
      if (!selected.length) return null;
      console.log(`[api-release] Starting ${name}: ${selected.length} files, one worker, private disposable database.`);
      const log = fs.createWriteStream(path.join(out, `${name}.log`));
      let logFailure;
      const logClosed = finished(log).catch(error => { logFailure = error; stopChildren("SIGTERM"); });
      const reportPath = path.join(out, `${name}.json`);
      try {
        const result = await command("bash", ["scripts/test-with-ephemeral-db.sh",
          ...selected, `--reporter=${reporter}`, "--reporter=json", `--outputFile=${reportPath}`], log);
        return { name, ...result, reportPath };
      } finally {
        log.end(); await logClosed;
        if (logFailure) throw logFailure;
      }
    }
    // No archive-tamper tests or other assertion bodies overlap these import-only lanes.
    const results = await orderedLanes(lanes, lane, () => cancelled);
    const coverage = verifyCoverage(files, results.map(result => JSON.parse(fs.readFileSync(result.reportPath, "utf8"))));
    const ok = results.every(result => result.code === 0) && coverage.failed === 0;
    const summary = { schema: "gp.api-release-verification.v1", ...coverage,
      lanes: results.map(({ name, code, signal }) => ({ name, code, signal })), ok };
    fs.writeFileSync(path.join(out, "summary.json"), JSON.stringify(summary, null, 2));
    console.log(`[api-release] ${JSON.stringify(summary)}\n[api-release] Evidence: ${out}`);
    if (!ok) throw Error("Full API release checks failed; inspect the retained lane reports");
    return summary;
  } finally {
    stopChildren("SIGTERM");
    await Promise.all([...closed.values()]);
    process.off("SIGTERM", onTerm); process.off("SIGINT", onInt);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  if (args.some(arg => !/^--reporter=(default|verbose)$/.test(arg))) {
    console.error("Full API release accepts only an optional --reporter=default|verbose; use focused tests separately.");
    process.exitCode = 64;
  } else {
    const reporter = args.at(-1)?.split("=")[1] ?? "default";
    await runReleaseTests(path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), reporter)
      .catch(error => { console.error(`[api-release] ${error.message}`); process.exitCode ||= 1; });
  }
}
