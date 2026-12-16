import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";

const script = fileURLToPath(new URL("./check-secure-meet-relay-macos.sh", import.meta.url));
function fixture(overrides = {}, args = []) {
  return spawnSync("bash", ["-c", `
    source "$1"
    shift
    secure_meet_relay_probe() {
      case "$1" in
        kernel) printf '%s' "\${FIXTURE_KERNEL:-Darwin}" ;;
        version) printf '%s' "\${FIXTURE_VERSION:-15.7.2}" ;;
        architecture) printf '%s' "\${FIXTURE_ARCH:-arm64}" ;;
        brew) return 0 ;;
        turnserver) return 1 ;;
        tcp|udp)
          case "\${FIXTURE_SOCKET:-none}" in
            occupied) printf 'PRIVATE_PROCESS_ID_7654321\\n'; return 0 ;;
            unknown) printf 'PRIVATE_ADDRESS_OR_ERROR' >&2; return 127 ;;
            *) return 1 ;;
          esac ;;
        *) return 64 ;;
      esac
    }
    secure_meet_relay_preflight "$@"
  `, "fixture", script, ...args], {
    encoding: "utf8",
    env: { PATH: process.env.PATH, LC_ALL: "C", ...overrides },
    timeout: 5000,
  });
}

test("reports a synthetic macOS guest without claiming installed relay or free ports", () => {
  const result = fixture();
  assert.equal(result.status, 0);
  assert.match(result.stdout, /qualification=NOT_QUALIFIED/);
  assert.match(result.stdout, /os_version=15.7.2/);
  assert.match(result.stdout, /architecture=arm64/);
  assert.match(result.stdout, /brew=FOUND_NOT_EXECUTED/);
  assert.match(result.stdout, /turnserver=NOT_FOUND_IN_STANDARD_LOCATIONS/);
  assert.equal((result.stdout.match(/NOT_OBSERVED_NOT_VERIFIED_FREE/g) ?? []).length, 6);
  assert.match(result.stdout, /dns_tls_external_reachability=NOT_TESTED/);
  assert.match(result.stdout, /host_changes=NONE/);
});
test("visible sockets prohibit replacement without exporting process IDs or addresses", () => {
  const result = fixture({ FIXTURE_SOCKET: "occupied" });
  assert.equal(result.status, 0);
  assert.equal((result.stdout.match(/VISIBLE_SOCKET_DO_NOT_REPLACE/g) ?? []).length, 6);
  assert.doesNotMatch(result.stdout + result.stderr, /PRIVATE|7654321/);
});
test("missing or failed listener inspection stays unknown, never free", () => {
  const result = fixture({ FIXTURE_SOCKET: "unknown" });
  assert.equal((result.stdout.match(/=UNKNOWN/g) ?? []).length, 6);
  assert.doesNotMatch(result.stdout + result.stderr, /PRIVATE|NOT_VERIFIED_FREE/);
});
test("an unknown platform fails rather than counting as macOS qualification", () => {
  const result = fixture({ FIXTURE_KERNEL: "Linux" });
  assert.equal(result.status, 2);
  assert.match(result.stdout, /UNSUPPORTED_OR_UNAVAILABLE/);
  assert.doesNotMatch(result.stdout, /os_version=/);
});
test("unexpected version and architecture values are not reflected into output", () => {
  const result = fixture({ FIXTURE_VERSION: "PRIVATE_VERSION_STRING", FIXTURE_ARCH: "PRIVATE_ARCH" });
  assert.match(result.stdout, /os_version=unavailable/);
  assert.match(result.stdout, /architecture=unavailable/);
  assert.doesNotMatch(result.stdout, /PRIVATE/);
});
test("help and invalid arguments do not invoke host inspection", () => {
  const help = fixture({}, ["--help"]);
  assert.equal(help.status, 0);
  assert.doesNotMatch(help.stdout, /schema=/);
  const invalid = fixture({}, ["--install"]);
  assert.equal(invalid.status, 64);
  assert.equal(invalid.stdout, "");
  assert.match(invalid.stderr, /Usage:/);
});
test("the maintained script parses and sourcing alone has no output or effects", () => {
  const syntax = spawnSync("bash", ["-n", script], { encoding: "utf8", timeout: 5000 });
  assert.equal(syntax.status, 0, syntax.stderr);
  const sourced = spawnSync("bash", ["-c", 'source "$1"', "fixture", script], { encoding: "utf8", timeout: 5000 });
  assert.equal(sourced.status, 0);
  assert.equal(sourced.stdout + sourced.stderr, "");
});
