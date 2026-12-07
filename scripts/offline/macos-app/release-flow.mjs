#!/usr/bin/env node
/**
 * Guided release flow: from the shared code to Apple TestFlight and App Review.
 *
 *   node release-flow.mjs [--brand <id>] [--export-record <file>] [--export-sha256 <hex>] [--skip-tests] [--json]
 *
 * Walks every step in order and says, in plain English, what is done, what is
 * blocked and what only the owner can do. It runs the automatic checks itself.
 * It never signs, uploads or submits anything, and it never marks an Apple
 * step as done: those happen in the owner's Apple account and this tool cannot
 * see them.
 *
 * The direct-download Hub (DMG) is a separate path with its own gate
 * (release-gate.mjs). It is unchanged and is not built here.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { masSourceFailures, masSigningFailures } from "./mas-gate.mjs";
import { brandArg, stageBrand, DEFAULT_BRAND } from "./mas-build.mjs";
import { brandProvenance, provenanceArgs, PROVENANCE, RECORD_DIR } from "./brand-provenance.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const OUTPUT_DIR = path.resolve(here, "../../../dist/macos-app-store");

export const STATUS = Object.freeze({
  PASS: "PASS",          // checked automatically and passed
  BLOCKED: "BLOCKED",    // checked automatically and failed
  WAITING: "WAITING",    // cannot run until an earlier step passes or on the owner's Mac
  OWNER: "OWNER ONLY",   // done in the owner's Apple account; not visible to this tool, NOT DONE here
  UNMATCHED: "NOT MATCHED", // no WhiteLabel export record to compare; not blocking, but NOT confirmed as approved
});

/**
 * Pure step computation so every branch can be tested.
 * @param {object} input
 * @param {string[]} input.sourceFailures
 * @param {{ ok: boolean, brand?: object, error?: string }} input.brand
 * @param {boolean|null} input.testsPassed  null when skipped
 * @param {string[]} input.signingFailures
 * @param {string} input.platform
 * @param {string|null} input.packagePath  an App Store .pkg found in the output folder, if any
 * @param {{ state: string, detail: string }|null} [input.provenance]  brand-provenance.mjs result; null when it could not run
 */
export function flowSteps({ sourceFailures, brand, testsPassed, signingFailures, platform, packagePath, provenance = null }) {
  const steps = [];
  const add = (title, status, detail, next) => steps.push({ number: steps.length + 1, title, status, detail, next });
  const name = brand.ok ? brand.brand.productName : "the selected brand";

  add("Shared App Store code passes its safety checks",
    sourceFailures.length ? STATUS.BLOCKED : STATUS.PASS,
    sourceFailures.length ? sourceFailures.join(" ") : "Client only, sandboxed, no Hub installers, minimal permissions.",
    sourceFailures.length ? "Fix the listed problems and run this again." : null);

  add(`Brand is valid: ${name}`,
    brand.ok ? STATUS.PASS : STATUS.BLOCKED,
    brand.ok ? `Bundle ID ${brand.brand.appId}; hosted address ${brand.brand.hostedUrl}.` : brand.error,
    brand.ok ? null : "Correct the brand file in brands/ and run this again.");

  const idForHint = brand.ok ? brand.brand.id : "<id>";
  if (!brand.ok || !provenance) {
    add("Brand file matches a WhiteLabel export", STATUS.WAITING,
      "Not checked until the brand file is valid.", "Correct the brand file first.");
  } else if (provenance.state === PROVENANCE.MATCHED) {
    add("Brand file matches a WhiteLabel export", STATUS.PASS, provenance.detail, null);
  } else if (provenance.state === PROVENANCE.UNMATCHED) {
    add("Brand file matches a WhiteLabel export", STATUS.UNMATCHED, provenance.detail,
      `To check it, download the export record from the WhiteLabel console and run with --export-record <file> (or save it as ${RECORD_DIR}/${idForHint}.json).`);
  } else {
    add("Brand file matches a WhiteLabel export", STATUS.BLOCKED, provenance.detail,
      provenance.state === PROVENANCE.EDITED
        ? "Export the brand file again from the WhiteLabel console and replace the edited copy; do not package an edited file."
        : "Download the export record again from the WhiteLabel console.");
  }

  add("Automated tests pass",
    testsPassed === null ? STATUS.WAITING : testsPassed ? STATUS.PASS : STATUS.BLOCKED,
    testsPassed === null ? "Skipped (--skip-tests)." : testsPassed ? "All client, connection and trust-boundary tests passed." : "One or more tests failed (see output above).",
    testsPassed === false ? "Fix the failing tests." : testsPassed === null ? "Run without --skip-tests." : null);

  // A NOT MATCHED brand is labelled, not blocked: provenance checking is optional.
  const readyToBuild = steps.every((s) => s.status === STATUS.PASS || s.status === STATUS.UNMATCHED);
  const onMac = platform === "darwin";
  add("This Mac can sign for the App Store",
    !onMac ? STATUS.WAITING : signingFailures.length ? STATUS.BLOCKED : STATUS.PASS,
    !onMac ? "Signing only works on the owner's Mac with their Apple certificates." : signingFailures.length ? signingFailures.join(" ") : "Apple team, distribution certificate and provisioning profile are present.",
    !onMac ? "On the owner's Mac, run: node release-flow.mjs" : signingFailures.length ? "Install the missing Apple items (operations manual, WI-SIGN-MAS-01)." : null);

  const canBuild = readyToBuild && onMac && !signingFailures.length;
  add("App Store package built",
    packagePath ? STATUS.PASS : STATUS.WAITING,
    packagePath ? `Found ${packagePath}. Its signature is checked by Apple on upload, not by this tool.` : "No App Store package found yet.",
    packagePath ? null : canBuild ? `Run: node mas-build.mjs --brand ${brand.ok ? brand.brand.id : DEFAULT_BRAND}` : "Finish the steps above first.");

  add("Uploaded to TestFlight", STATUS.OWNER,
    "Done in the owner's Apple account with Transporter or Xcode. Not done and not visible here.",
    "Owner: upload the package with Transporter, then wait for Apple's processing email.");

  add("Tested from TestFlight", STATUS.OWNER,
    `Install from TestFlight on a Mac. Check: ${brand.ok ? brand.brand.assistantName : "the assistant"}'s first screen, connect to the hosted service, sign in, then Change connection….`,
    "Owner: record what you saw; do not submit until it works end to end.");

  add("Submitted for App Review", STATUS.OWNER,
    "Uses the reviewer demo account and review notes from the operations manual. Not done here.",
    "Owner: submit in App Store Connect after TestFlight passes.");

  return steps;
}

/** Notes that apply to the whole flow. */
export function flowNotes(brand) {
  const notes = [
    "Apple's reviewers will use the hosted option. The hosted address must be live and the demo account must work.",
    "The direct-download Hub (DMG) is a separate, unchanged path. Use it when testers need a Hub on their own Mac.",
  ];
  notes.push("The WhiteLabel export check compares file bytes with an administrative audit record. A match is not Apple TestFlight or App Review acceptance.");
  if (brand.ok && brand.brand.id !== DEFAULT_BRAND) {
    notes.push(`White-label build: Apple requires apps made from a shared template to be submitted from the customer's own Apple Developer account (App Review Guideline 4.2.6). Submit ${brand.brand.productName} under ${brand.brand.companyName}'s account.`);
  }
  return notes;
}

function findPackage(dir = OUTPUT_DIR) {
  try {
    const stack = [dir];
    while (stack.length) {
      const current = stack.pop();
      for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
        const full = path.join(current, entry.name);
        if (entry.isDirectory()) stack.push(full);
        else if (entry.name.endsWith(".pkg")) return path.relative(path.resolve(here, "../../.."), full);
      }
    }
  } catch { /* no output yet */ }
  return null;
}

function runTests() {
  const result = spawnSync(process.execPath, ["--test", "mas-client.test.mjs", "mas-client.behavior.test.cjs", "release-flow.test.mjs"], { cwd: here, stdio: ["ignore", "ignore", "inherit"] });
  return result.status === 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv;
  let brand;
  let provenance = null;
  try {
    const id = brandArg(argv);
    const args = provenanceArgs(argv);
    // Check provenance before staging so an edited file is never copied into the client.
    try { provenance = brandProvenance(id, args); } catch { provenance = null; }
    const blockedProvenance = provenance && (provenance.state === PROVENANCE.EDITED || provenance.state === PROVENANCE.INVALID_RECORD);
    brand = { ok: true, brand: stageBrand(id, { copy: !blockedProvenance }) };
  } catch (error) { brand = { ok: false, error: error.message }; }
  const steps = flowSteps({
    provenance,
    sourceFailures: masSourceFailures(),
    brand,
    testsPassed: argv.includes("--skip-tests") ? null : runTests(),
    signingFailures: masSigningFailures(),
    platform: process.platform,
    packagePath: findPackage(),
  });
  const notes = flowNotes(brand);
  if (argv.includes("--json")) {
    console.log(JSON.stringify({ steps, notes }, null, 2));
  } else {
    console.log("App Store release flow — from shared code to Apple TestFlight and review\n");
    for (const step of steps) {
      console.log(`${String(step.number).padStart(2)}. [${step.status}] ${step.title}`);
      console.log(`    ${step.detail}`);
      if (step.next) console.log(`    Next: ${step.next}`);
    }
    console.log("\nNotes:");
    for (const note of notes) console.log(` - ${note}`);
    const next = steps.find((s) => s.status !== STATUS.PASS);
    console.log(`\nYou are at step ${next ? next.number : steps.length}: ${next ? next.title : "all automatic steps passed"}.`);
  }
  process.exit(steps.some((s) => s.status === STATUS.BLOCKED) ? 1 : 0);
}
