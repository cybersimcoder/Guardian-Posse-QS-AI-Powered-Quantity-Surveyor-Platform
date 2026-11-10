#!/usr/bin/env node
import { runSigningFollowOn, validateFollowOn } from "./mac-signing-follow-on.mjs";
const usage = `Use one of:
  timestamp --identity-sha1 CERTIFICATE_SHA1 --team-id APPLE_TEAM_ID --approve-disposable-signing-and-timestamp-network
  notarization-access --profile EXISTING_KEYCHAIN_PROFILE --approve-read-only-apple-history
No private keys, passwords, customer binaries, output directories or submissions accepted.
`;
const args = process.argv.slice(2);
try {
  const mode = args.shift();
  if (!["timestamp", "notarization-access"].includes(mode)) throw Error("MODE");
  const allowed = mode === "timestamp"
    ? { "--identity-sha1": "identity", "--team-id": "team", "--approve-disposable-signing-and-timestamp-network": "approve" }
    : { "--profile": "profile", "--approve-read-only-apple-history": "approve" };
  const request = { mode }, seen = new Set();
  while (args.length) {
    const option = args.shift(), key = Object.hasOwn(allowed, option) ? allowed[option] : null;
    if (!key || seen.has(key)) throw Error("OPTION");
    seen.add(key);
    if (key === "approve") request.approve = true;
    else {
      const value = args.shift();
      if (!value || value.startsWith("--")) throw Error("VALUE");
      request[key] = value;
    }
  }
  if (!validateFollowOn(request)) throw Error("ARGUMENTS");
  const report = runSigningFollowOn(request);
  process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  process.exitCode = report.status.endsWith("_OBSERVED") ? 0 : 1;
} catch {
  process.stderr.write(usage);
  process.exitCode = 2;
}
