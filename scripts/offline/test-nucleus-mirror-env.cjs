"use strict";
// Synthetic shell fragments only: never execute start.sh, credential setup,
// a publisher, configuration reads, or a network/service command.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { spawnSync } = require("node:child_process");
const start = fs.readFileSync(path.join(__dirname, "start.sh"), "utf8");
const helper = start.match(/^_nucleus_mirror_env\(\) \{\n[\s\S]*?^\}/m)?.[0];
// Exact scoped helper from canonical master observed at
// 60a768db45ab794bd3255773e6b65c9b1ef7c76b; unrelated launcher differences
// (including prebuilt startup) are deliberately not imported.
const approvedHelper = `_nucleus_mirror_env() {
  if [ "$OS" = Darwin ] && [ -n "\${NUCLEUS_TELEMETRY_MIRROR_ROOT:-}" ]; then
    export NUCLEUS_TELEMETRY_MIRROR_CONFIG="\${NUCLEUS_TELEMETRY_MIRROR_ROOT%/}/$1/mirror-config.json"
  fi
}`;
const sha = text => crypto.createHash("sha256").update(text).digest("hex");

test("matches the canonical helper without editing pinned credential setup", () => {
  assert.equal(helper, approvedHelper);
  const role = start.match(/^_nucleus_role_env\(\) \{\n[\s\S]*?^\}/m)?.[0];
  assert.equal(sha(role), "38db42f2fe496051325b9497ee1d679c083b4b92808c06e887b2b2e2226afd94");
  const { candidate } = require("./mac-telemetry-activation-preflight.cjs");
  assert.throws(() => candidate(start, "/synthetic/not-read"),
    /INSTALLED_LAUNCHER_CHANGED/);
});

for (const role of ["encoder", "decoder"]) {
  const prefix = start.match(new RegExp(
    "\\(\\n(  _nucleus_role_env " + role + "\\n[\\s\\S]*?)(?:  _nucleus_command=|  exec node)"))?.[1];
  test(`${role} uses a separate mirror helper inside its own process`, () => {
    assert.equal(prefix, `  _nucleus_role_env ${role}\n  _nucleus_mirror_env ${role}\n`);
    assert.equal(start.split(`_nucleus_mirror_env ${role}\n`).length - 1, 1);
  });

  for (const os of ["Darwin", "Linux"]) {
    for (const root of [undefined, "", "/synthetic/mirrors", "/synthetic/path with spaces",
      "/synthetic/path with spaces/", "/"]) {
      for (const config of [undefined, "", `/synthetic/existing ${role}/mirror-config.json`]) {
        test(`${role} ${os} root=${JSON.stringify(root)} config=${JSON.stringify(config)}`, () => {
          const env = { PATH: "/usr/bin:/bin", OS: os };
          if (root !== undefined) env.NUCLEUS_TELEMETRY_MIRROR_ROOT = root;
          if (config !== undefined) env.NUCLEUS_TELEMETRY_MIRROR_CONFIG = config;
          const script = `set -eu
${helper}
_nucleus_role_env() { :; }
(
${prefix}
# A child sees exported bindings, as the actual publisher would.
/bin/bash -c 'printf "%s|%s" "\${NUCLEUS_TELEMETRY_MIRROR_CONFIG+x}" "\${NUCLEUS_TELEMETRY_MIRROR_CONFIG-}"'
)
printf '\\n%s|%s' "\${NUCLEUS_TELEMETRY_MIRROR_CONFIG+x}" "\${NUCLEUS_TELEMETRY_MIRROR_CONFIG-}"
`;
          const result = spawnSync("/bin/bash", ["--noprofile", "--norc", "-c", script],
            { env, encoding: "utf8", timeout: 5000 });
          assert.equal(result.status, 0, result.stderr);
          const original = `${config === undefined ? "" : "x"}|${config ?? ""}`;
          const selected = os === "Darwin" && root
            ? `x|${root.replace(/\/$/, "")}/${role}/mirror-config.json` : original;
          assert.equal(result.stdout, `${selected}\n${original}`);
        });
      }
    }
  }
}
