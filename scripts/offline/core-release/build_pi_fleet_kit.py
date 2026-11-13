"""Assemble exact source-only fleet kit; no target access, enrollment or service effects."""
import argparse
import gzip
import io
import json
from pathlib import Path
import shutil
import tarfile
import tempfile

from packaging_inputs import directory, output_parent, publish, receipt, regular_bytes, run, verify, write_json

NAME = "pi-fleet-agent-linux-arm64.tar.gz"
FILES = ("pi-fleet-agent.mjs", "install-pi-fleet-agent.sh")
INSTALL = """#!/bin/bash
set -euo pipefail
[[ "$(uname -s)" == Linux && "$(uname -m)" == aarch64 ]] || {
  echo "STOP: Linux ARM64 required; nothing installed" >&2; exit 1;
}
unset NODE_OPTIONS NODE_PATH
for tool in node systemctl avahi-daemon flock install sha256sum; do
  command -v "$tool" >/dev/null || { echo "STOP: pre-provision approved prerequisites" >&2; exit 1; }
done
node -e 'if (+process.versions.node.split(".")[0] < 22 || process.arch !== "arm64") process.exit(1)'
role=""
args=("$@")
while (($#)); do
  case "$1" in
    --role) (($# >= 2)) && [[ -z "$role" ]] || exit 2; role="$2"; shift 2 ;;
    --api-url|--node-id) (($# >= 2)) || exit 2; shift 2 ;;
    *) echo "STOP: unsupported kit option; no installation" >&2; exit 2 ;;
  esac
done
[[ "$role" == sovereign || "$role" == pentest ]] || {
  echo "STOP: explicit existing sovereign or pentest role required" >&2; exit 2;
}
cd -- "$(dirname -- "${BASH_SOURCE[0]}")"
sha256sum --strict -c INPUTS.sha256 >/dev/null
exec /bin/bash ./install-pi-fleet-agent.sh "${args[@]}"
"""
README = """Guardian Posse ARM64 Pi fleet kit — PACKAGED_NOT_RELEASE_ACCEPTED

Verify the external signed release manifest and independently pinned public key
before extraction. INPUTS.sha256 is a checksum, not a signature or trust anchor.
This kit contains the maintained Node.js agent and installer, not a Node binary.
Pre-provision approved native ARM64 Node 22+, Bash, systemd, avahi-daemon,
util-linux (flock), coreutils, and the target OS dependencies. No downloads or
package-manager fallback are performed by this wrapper. Qualify each target's
actual prerequisites and offline behavior before release.

Only after separate installation authority, run:
sudo /bin/bash install.sh --api-url "$CONFIRMED_HUB_ORIGIN" --role "$EXISTING_PI_ROLE"

The maintained installer can enroll, write protected state, configure Avahi and
start/enable services. That is a host change, NOT a packaging/read-only command.
It preserves its existing role/identity checks; never re-enroll an occupied Pi
to force a pass. Enrollment tickets stay out of command arguments. Optional
passive-host diagnostics are not included or enabled by this core kit.
Neither packaging nor installation proves signed fleet/hardware acceptance.
Use the operations manual as the operator starting point.
"""


def build(inputs, manifest, pin, output):
    inputs = directory(inputs)
    rows = verify(inputs, manifest, pin)
    if {r["path"] for r in rows["entries"]} != set(FILES) or any(
            r["type"] != "file" for r in rows["entries"]):
        raise ValueError("Pi kit requires exactly the two maintained source files")
    output = output_parent(output, inputs)
    content = {name: regular_bytes(inputs / name) for name in FILES}
    # Parse syntax only. Never import or run an agent or installer.
    node = shutil.which("node")
    if not node:
        raise ValueError("trusted build-host Node required for syntax validation")
    run([node, "--check", str(inputs / "pi-fleet-agent.mjs")])
    run(["/bin/bash", "-n", str(inputs / "install-pi-fleet-agent.sh")])
    for name in FILES:
        if not content[name]:
            raise ValueError("empty fleet payload")
    content.update({"install.sh": INSTALL.encode(), "README.txt": README.encode()})
    from packaging_inputs import digest
    content["INPUTS.sha256"] = "".join(
        f"{digest(content[name])}  {name}\n" for name in sorted(content)).encode()
    with tempfile.TemporaryDirectory(prefix=".gp-pi-kit-", dir=output.parent) as temp:
        stage = Path(temp)
        archive = stage / NAME
        # Stable gzip/tar headers: no host account, timestamps or filesystem paths.
        with open(archive, "xb") as raw, gzip.GzipFile(filename="", mode="wb", fileobj=raw, mtime=0) as compressed:
            with tarfile.open(fileobj=compressed, mode="w", format=tarfile.USTAR_FORMAT) as tar:
                for name, data in sorted(content.items()):
                    entry = tarfile.TarInfo(name)
                    entry.size = len(data)
                    entry.mode = 0o755 if name.endswith((".sh", ".mjs")) else 0o644
                    tar.addfile(entry, io.BytesIO(data))
        verify(inputs, manifest, pin)
        report = receipt("pi-fleet-agent", NAME, archive, pin)
        report.update(architecture="linux/arm64", roles=["sovereign", "pentest"],
                      runtime="pre-provisioned native ARM64 Node >=22",
                      nativeValidation="not-performed", signing="external-manifest-required")
        write_json(stage / "packaging-receipt.json", report)
        publish(stage, output)
    return report


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    for name in ("inputs", "manifest", "expected-manifest", "output"):
        cli.add_argument("--" + name, required=True)
    args = cli.parse_args()
    print(json.dumps(build(args.inputs, args.manifest, args.expected_manifest, args.output)))


if __name__ == "__main__":
    try:
        main()
    except Exception:
        raise SystemExit("STOP: Pi packaging refused; no installation or release acceptance")
