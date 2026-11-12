#!/usr/bin/env node
// Offline only. Key values are read from an owner-private file, never command arguments/env output.
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import { keyConfiguration, verifyAurBundle } from "../../lib/governance-documents/aur-integrity.mjs";

function readJson(file, maximum, privateFile = false) {
  const before = fs.lstatSync(file);
  if (!before.isFile() || before.isSymbolicLink() || before.nlink !== 1 || before.size > maximum ||
      (privateFile && (before.uid !== process.getuid?.() || (before.mode & 0o077) !== 0)))
    throw new Error("UNSAFE_INPUT_FILE");
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const opened = fs.fstatSync(fd);
    if (opened.dev !== before.dev || opened.ino !== before.ino || opened.size > maximum ||
        !opened.isFile() || opened.nlink !== 1 ||
        (privateFile && (opened.uid !== process.getuid?.() || (opened.mode & 0o077) !== 0)))
      throw new Error("UNSAFE_INPUT_FILE");
    const data = Buffer.alloc(opened.size + 1);
    const count = fs.readSync(fd, data, 0, data.length, 0);
    if (count > maximum || count > opened.size) throw new Error("INPUT_FILE_CHANGED");
    return JSON.parse(data.subarray(0, count).toString("utf8"));
  } finally { fs.closeSync(fd); }
}
export function main(args) {
  const options = {};
  for (let index = 0; index < args.length; index += 2) {
    if (!["--bundle", "--keys", "--expected-snapshot", "--scope"].includes(args[index]) ||
        !args[index + 1] || options[args[index]]) throw new Error("INVALID_ARGUMENTS");
    options[args[index]] = args[index + 1];
  }
  if (!options["--bundle"] || !options["--keys"] ||
      (options["--scope"] && !["whole", "authenticated-suffix"].includes(options["--scope"]))) throw new Error("INVALID_ARGUMENTS");
  const keyFile = readJson(options["--keys"], 131072, true);
  if (Object.keys(keyFile).some(key => !["currentKey", "currentKeyId", "legacyKeyId", "retired"].includes(key)))
    throw new Error("INVALID_KEY_FILE");
  const config = keyConfiguration(keyFile);
  const result = verifyAurBundle(readJson(options["--bundle"], 64 * 1024 * 1024), config, options["--expected-snapshot"]);
  const requestedScope = options["--scope"] || "whole";
  const qualifiedForRequestedScope = requestedScope === "whole" ? result.completeForPinnedSnapshot : result.authenticatedSuffixForPinnedSnapshot;
  process.stdout.write(JSON.stringify({ ...result, requestedScope, qualifiedForRequestedScope }) + "\n");
  return qualifiedForRequestedScope ? 0 : 2;
}
if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  try { process.exitCode = main(process.argv.slice(2)); }
  catch {
    // Parsing/key errors can contain secret-bearing input; never print the thrown exception.
    process.stderr.write("AUR verification could not run safely. Check arguments, private key-file permissions and input structure. No keys or input contents were printed.\n");
    process.exitCode = 1;
  }
}
