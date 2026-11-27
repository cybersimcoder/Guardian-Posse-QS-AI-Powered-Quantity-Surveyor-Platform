#!/usr/bin/env node
/**
 * Guardian Posse installation readiness receipt contract.
 *
 * The receipt is deliberately self-contained and unsigned: receiptHash is
 * tamper evidence, not an authenticity claim.  A customer can validate it
 * without the application, PostgreSQL, or network.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const RECEIPT_SCHEMA = "guardian-posse.installation-readiness.v1";
export const DEFAULT_RECEIPT_NAME = "installation-readiness.json";

const REQUIRED_READINESS = [
  "api",
  "postgresql",
  "nucleusEncoder",
  "nucleusDecoder",
  "ollama",
  "model",
  "govRnd",
  "auditStorage",
  "webSurfaces",
];

function fail(message, code = 1) {
  console.error(`installation-receipt: ${message}`);
  process.exitCode = code;
  return null;
}

function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, stable(value[key])]));
  }
  return value;
}

export function canonicalReceiptPayload(receipt) {
  const { receiptHash: _receiptHash, ...payload } = receipt;
  return JSON.stringify(stable(payload));
}

export function digestReceipt(receipt) {
  return crypto.createHash("sha256").update(canonicalReceiptPayload(receipt)).digest("hex");
}

function bool(value) {
  return value === true;
}

function normaliseCheck(value, fallbackDetail) {
  if (typeof value === "boolean") return { ready: value, required: true, detail: fallbackDetail };
  if (!value || typeof value !== "object") return { ready: false, required: true, detail: fallbackDetail };
  return {
    ready: bool(value.ready),
    required: value.required !== false,
    detail: typeof value.detail === "string" ? value.detail : fallbackDetail,
    ...(typeof value.version === "string" ? { version: value.version } : {}),
    ...(typeof value.endpoint === "string" ? { endpoint: value.endpoint } : {}),
  };
}

function normaliseReadiness(input = {}, allInOne = false) {
  const readiness = {};
  for (const name of REQUIRED_READINESS) {
    readiness[name] = normaliseCheck(
      input[name],
      name === "webSurfaces" ? "No web-surface result was supplied." : `No ${name} result was supplied.`,
    );
  }
  if (allInOne || Object.hasOwn(input, "nativeSecurity")) {
    readiness.nativeSecurity = normaliseCheck(input.nativeSecurity, "Native security/power observations are missing.");
    if (allInOne) readiness.nativeSecurity.required = true;
  }
  const requiredChecks = Object.values(readiness).filter((check) => check.required);
  const ready = requiredChecks.length > 0 && requiredChecks.every((check) => check.ready);
  return { checks: readiness, ready };
}

function normaliseDependencies(input = []) {
  if (!Array.isArray(input)) return [];
  return input.map((dependency) => ({
    name: String(dependency?.name ?? "unknown"),
    required: dependency?.required !== false,
    present: dependency?.present === true,
    ...(dependency?.version ? { version: String(dependency.version) } : {}),
    ...(dependency?.detail ? { detail: String(dependency.detail) } : {}),
  }));
}

function readJson(file) {
  try {
    // Windows PowerShell 5.1 emits a UTF-8 BOM with -Encoding UTF8.
    return JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
  } catch (error) {
    throw new Error(`cannot read JSON file ${file}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

export function buildReceipt(config, predecessorHash = null) {
  const readiness = normaliseReadiness(config.readiness, config.componentVersions?.deploymentProfile === "all-in-one");
  const dependencies = normaliseDependencies(config.dependencies);
  const requiredDependencies = dependencies.filter((dependency) => dependency.required);
  const dependenciesReady = requiredDependencies.every((dependency) => dependency.present);
  const ready = readiness.ready && dependenciesReady;
  const issuedAt = typeof config.issuedAt === "string" ? config.issuedAt : new Date().toISOString();
  const completedAt = typeof config.completedAt === "string" ? config.completedAt : issuedAt;
  const releaseVersion = String(config.releaseVersion ?? config.release?.version ?? "unknown");
  const bundleDigest = String(config.bundleDigest ?? config.release?.bundleDigest ?? "unavailable");
  const targetArchitecture = String(config.targetArchitecture ?? config.release?.targetArchitecture ?? process.arch);
  const componentVersions = config.componentVersions && typeof config.componentVersions === "object"
    ? stable(config.componentVersions)
    : {};
  const receipt = {
    schema: RECEIPT_SCHEMA,
    receiptType: "installation-readiness",
    status: ready ? "READY" : "NOT_READY",
    selfAssessment: {
      classification: ready ? "local-self-assessment-ready" : "local-self-assessment-not-ready",
      statement: ready
        ? "READY means every required local check passed at receipt time; it is not an independent certification."
        : "NOT_READY means installation configuration or one or more required runtime checks is incomplete; do not treat this installation as operational.",
      independentCertification: false,
    },
    integrity: {
      algorithm: "sha256",
      authenticity: "not-authenticated",
      statement: "receiptHash detects accidental or unrecomputed changes only; it is not a signature or proof of issuer identity.",
    },
    release: {
      version: releaseVersion,
      bundleDigest,
      targetArchitecture,
    },
    targetArchitecture,
    componentVersions,
    dependencies,
    readiness: readiness.checks,
    readinessSummary: {
      readyChecks: Object.values(readiness.checks).filter((check) => check.ready).length,
      requiredChecks: Object.values(readiness.checks).filter((check) => check.required).length,
      dependenciesReady,
    },
    timestamps: {
      startedAt: String(config.startedAt ?? issuedAt),
      issuedAt,
      completedAt,
    },
    predecessorHash: predecessorHash || null,
    installer: String(config.installer ?? "unknown"),
    receiptHash: "",
  };
  receipt.receiptHash = digestReceipt(receipt);
  return receipt;
}

function existingPredecessor(output) {
  try {
    const prior = readJson(output);
    return typeof prior.receiptHash === "string" && /^[a-f0-9]{64}$/i.test(prior.receiptHash)
      ? prior.receiptHash
      : null;
  } catch {
    return null;
  }
}

function writeReceipt(configFile, output) {
  const config = readJson(configFile);
  const predecessor = config.predecessorHash === undefined ? existingPredecessor(output) : config.predecessorHash;
  const receipt = buildReceipt(config, predecessor);
  fs.mkdirSync(path.dirname(output), { recursive: true, mode: 0o700 });
  const temp = `${output}.tmp-${process.pid}`;
  fs.writeFileSync(temp, `${JSON.stringify(receipt, null, 2)}\n`, { mode: 0o600 });
  fs.renameSync(temp, output);
  console.log(JSON.stringify({ ok: true, status: receipt.status, receiptPath: output, receiptHash: receipt.receiptHash }));
  return receipt;
}

export function verifyReceipt(receipt, expectedArchitecture = "") {
  const errors = [];
  if (!receipt || typeof receipt !== "object") errors.push("receipt is not a JSON object");
  if (receipt?.schema !== RECEIPT_SCHEMA) errors.push(`schema must be ${RECEIPT_SCHEMA}`);
  if (receipt?.receiptType !== "installation-readiness") errors.push("receiptType is missing or invalid");
  if (!["READY", "NOT_READY"].includes(receipt?.status)) errors.push("status must be READY or NOT_READY");
  if (receipt?.selfAssessment?.independentCertification !== false) errors.push("self-assessment wording is missing");
  if (receipt?.integrity?.algorithm !== "sha256" || receipt?.integrity?.authenticity !== "not-authenticated") {
    errors.push("receipt integrity limitation is missing");
  }
  if (!receipt?.release?.version || !receipt?.release?.bundleDigest) errors.push("release version and bundle digest are required");
  const architecture = receipt?.targetArchitecture ?? receipt?.release?.targetArchitecture;
  if (!architecture) errors.push("target architecture is required");
  if (expectedArchitecture && architecture !== expectedArchitecture) {
    errors.push(`architecture mismatch: receipt=${architecture}, expected=${expectedArchitecture}`);
  }
  if (!receipt?.timestamps?.startedAt || !receipt?.timestamps?.issuedAt || !receipt?.timestamps?.completedAt) {
    errors.push("timestamps are required");
  }
  if (!(receipt?.predecessorHash === null || /^[a-f0-9]{64}$/i.test(receipt?.predecessorHash ?? ""))) {
    errors.push("predecessorHash must be null or a SHA-256 digest");
  }
  for (const name of REQUIRED_READINESS) {
    const check = receipt?.readiness?.[name];
    if (!check || typeof check.ready !== "boolean" || typeof check.required !== "boolean") {
      errors.push(`missing readiness check: ${name}`);
    }
  }
  if (receipt?.componentVersions?.deploymentProfile === "all-in-one") {
    const check = receipt?.readiness?.nativeSecurity;
    if (!check || typeof check.ready !== "boolean" || check.required !== true) {
      errors.push("all-in-one requires a mandatory nativeSecurity check");
    }
  }
  if (!Array.isArray(receipt?.dependencies)) errors.push("dependencies must be an array");
  else if (receipt.dependencies.some((dependency) => typeof dependency.present !== "boolean")) errors.push("dependency checks must include present booleans");
  if (receipt?.receiptHash !== digestReceipt(receipt)) errors.push("receiptHash does not match receipt contents");
  const requiredChecks = Object.values(receipt?.readiness ?? {}).filter((check) => check?.required);
  const dependenciesReady = (receipt?.dependencies ?? []).filter((dependency) => dependency.required !== false).every((dependency) => dependency.present);
  const shouldBeReady = requiredChecks.length > 0 && requiredChecks.every((check) => check.ready) && dependenciesReady;
  if (receipt?.status === "READY" && !shouldBeReady) errors.push("READY receipt contains a failed required check");
  return { valid: errors.length === 0, status: receipt?.status, errors };
}

function verifyFile(file, expectedArchitecture) {
  let receipt;
  try {
    receipt = readJson(file);
  } catch (error) {
    return fail(error instanceof Error ? error.message : String(error), 1);
  }
  const result = verifyReceipt(receipt, expectedArchitecture);
  if (!result.valid) {
    console.error(JSON.stringify(result, null, 2));
    return fail("receipt verification failed", 1);
  }
  console.log(JSON.stringify({ ok: true, ...result, receiptPath: file }));
  if (result.status !== "READY") process.exitCode = 2;
  return result;
}

export function runReceiptCli(argv = process.argv.slice(2)) {
const [command, ...args] = argv;
if (command === "write") {
  const configIndex = args.indexOf("--config");
  const outputIndex = args.indexOf("--output");
  if (configIndex < 0 || outputIndex < 0 || !args[configIndex + 1] || !args[outputIndex + 1]) {
    fail("write requires --config FILE --output FILE");
  } else {
    try { writeReceipt(args[configIndex + 1], args[outputIndex + 1]); }
    catch (error) { fail(error instanceof Error ? error.message : String(error)); }
  }
} else if (command === "verify") {
  const fileIndex = args.indexOf("--file");
  const archIndex = args.indexOf("--expected-architecture");
  if (fileIndex < 0 || !args[fileIndex + 1]) fail("verify requires --file FILE");
  else verifyFile(args[fileIndex + 1], archIndex >= 0 ? args[archIndex + 1] : "");
} else if (command) {
  fail(`unknown command '${command}'`);
} else {
  fail("usage: installation-receipt.mjs write|verify ...");
}
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) runReceiptCli();