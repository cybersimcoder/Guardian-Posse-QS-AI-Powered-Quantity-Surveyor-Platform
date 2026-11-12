"""Package a signed native owner app and reviewed built Hub tree; never activate."""
import argparse
import json
import os
from pathlib import Path
import platform
import plistlib
import re
import shutil
import shlex
import tempfile

from packaging_inputs import (directory, inventory, output_parent, publish, receipt,
                              regular_bytes, run, verify, write_json, public_files_under)

NAME = "mac-hub-arm64.pkg"
PLATFORMS = ("guardian-qs", "forward-plan-engine", "guardianposse-grid", "guardian-crm",
             "verified-legal-ai", "ai-governance-evidence", "kojie-tools",
             "kojie-talent-scout", "sovereign-wl-composer", "lsoa-desktop-agent", "autospec")


def validate_layout(inputs, observed=None):
    observed = observed or {}
    if {p.name for p in inputs.iterdir()} != {"app", "hub-runtime"}:
        raise ValueError("requires separate app and hub-runtime inputs")
    apps = list((inputs / "app").iterdir())
    if len(apps) != 1 or apps[0].suffix != ".app" or not apps[0].is_dir() or apps[0].is_symlink():
        raise ValueError("requires exactly one app")
    app = apps[0]
    # Even internal links cannot cross from the signed app to runtime or vice versa.
    inventory(app, public_files_under(observed, "app/" + app.name))
    hub = directory(inputs / "hub-runtime")
    inventory(hub, public_files_under(observed, "hub-runtime"))
    required = ["scripts/offline/install-mac-hub.sh", "scripts/offline/start.sh",
                "scripts/offline/configure-mac-hub-startup.cjs",
                "scripts/offline/lib/hub-platform-sources.sh", "pnpm-lock.yaml", "package.json",
                "artifacts/api-server/dist/index.mjs", "lib/nucleus-sdk/dist/index.js"]
    required += [f"artifacts/{name}/dist/public/index.html" for name in PLATFORMS]
    for item in required:
        p = hub / item
        if p.is_symlink() or not p.is_file() or not p.stat().st_size:
            raise ValueError("incomplete built Hub runtime")
    info = plistlib.loads(regular_bytes(app / "Contents/Info.plist", 1024 * 1024))
    executable = info.get("CFBundleExecutable", "")
    if not isinstance(executable, str) or not re.fullmatch(r"[A-Za-z0-9._ -]+", executable) or executable in (".", ".."):
        raise ValueError("invalid app executable")
    binary = app / "Contents/MacOS" / executable
    if binary.is_symlink() or not binary.is_file() or not os.access(binary, os.X_OK):
        raise ValueError("app executable missing")
    if not isinstance(info.get("CFBundleIdentifier"), str) or not info["CFBundleIdentifier"]:
        raise ValueError("bundle identity missing")
    return app, hub, binary


def preinstall_script(app_name, version):
    # The package stages only. Existing targets need separate reviewed cutover,
    # and Installer must not follow a pre-existing symlink outside the target.
    destinations = [f"/Applications/{app_name}",
                    f"/Library/Application Support/GuardianPosse/Hub/releases/{version}"]
    paths = set(destinations)
    for item in destinations:
        paths.update(str(p) for p in Path(item).parents if str(p) != "/")
    quoted = " ".join(shlex.quote(p) for p in sorted(paths))
    targets = " ".join(shlex.quote(p) for p in destinations)
    return f"""#!/bin/bash
set -euo pipefail
[[ "${{3:-}}" == / ]] || {{ echo "STOP: only the running system volume is supported" >&2; exit 1; }}
for item in {quoted}; do
  [[ ! -L "$item" ]] || {{ echo "STOP: linked installation path" >&2; exit 1; }}
done
for item in {targets}; do
  [[ ! -e "$item" ]] || {{ echo "STOP: existing Hub target requires separately approved cutover" >&2; exit 1; }}
done
"""


def build(inputs, manifest, pin, output, version):
    if platform.system() != "Darwin" or platform.machine() != "arm64":
        raise ValueError("native Apple Silicon packaging host required")
    if not re.fullmatch(r"[0-9]+(?:\.[0-9]+){0,2}", version):
        raise ValueError("numeric package version required")
    inputs = directory(inputs)
    observed = verify(inputs, manifest, pin)
    app, hub, binary = validate_layout(inputs, observed)
    output = output_parent(output, inputs)
    # Verification only; no codesign signing operation or key export here.
    run(["/usr/bin/codesign", "--verify", "--deep", "--strict",
         "-R", "anchor apple generic and certificate leaf[field.1.2.840.113635.100.6.1.13] exists",
         str(app)])
    if run(["/usr/bin/lipo", "-archs", str(binary)]).split() != ["arm64"]:
        raise ValueError("app executable must be ARM64-only")
    with tempfile.TemporaryDirectory(prefix=".gp-mac-pkg-", dir=output.parent) as temp:
        work = Path(temp)
        payload = work / "payload"
        app_dest = payload / "Applications" / app.name
        runtime_dest = payload / "Library/Application Support/GuardianPosse/Hub/releases" / version
        shutil.copytree(app, app_dest, symlinks=True)
        shutil.copytree(hub, runtime_dest, symlinks=True)
        # Match the exact reviewed bytes/modes after copying; preserve code signatures.
        app_public = public_files_under(observed, "app/" + app.name)
        hub_public = public_files_under(observed, "hub-runtime")
        if (inventory(app, app_public) != inventory(app_dest, app_public) or
                inventory(hub, hub_public) != inventory(runtime_dest, hub_public)):
            raise ValueError("staged payload differs from approved inputs")
        verify(inputs, manifest, pin)
        result = work / "result"
        result.mkdir()
        scripts = work / "scripts"
        scripts.mkdir()
        (scripts / "preinstall").write_text(preinstall_script(app.name, version))
        (scripts / "preinstall").chmod(0o755)
        artifact = result / NAME
        run(["/usr/bin/pkgbuild", "--root", str(payload), "--identifier", "com.guardianposse.hub",
             "--version", version, "--install-location", "/", "--ownership", "recommended",
             "--scripts", str(scripts),
             str(artifact)])
        if not artifact.is_file() or artifact.is_symlink() or not artifact.stat().st_size:
            raise ValueError("pkgbuild did not create a package")
        verify(inputs, manifest, pin)
        report = receipt("mac-hub", NAME, artifact, pin)
        report.update(architecture="darwin/arm64", appSignature="developer-id-verified-at-packaging",
                      packageSignature="unsigned", notarization="not-performed",
                      activation="not-performed", version=version)
        write_json(result / "packaging-receipt.json", report)
        publish(result, output)
    return report


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    for name in ("inputs", "manifest", "expected-manifest", "output", "version"):
        cli.add_argument("--" + name, required=True)
    args = cli.parse_args()
    print(json.dumps(build(args.inputs, args.manifest, args.expected_manifest, args.output, args.version)))


if __name__ == "__main__":
    try:
        main()
    except Exception:
        # Apple tool diagnostics can include local paths; retain no credentials in chat.
        raise SystemExit("STOP: Mac packaging refused; no installation or release acceptance")
