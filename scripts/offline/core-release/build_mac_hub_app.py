"""Isolated app-only path for build-macos-app.sh; never install or publish."""
import argparse
import json
import os
from pathlib import Path
import platform
import plistlib
import re
import shutil
import signal
import subprocess
import tempfile
import time

from mac_app_inputs import SHELL_FILES, file_below, file_digest, validate_inputs, verify_nested_macos_code, jacob_release_input
from packaging_inputs import (directory, inventory, output_parent, publish,
                              regular_bytes, verify, write_json, public_files_under)

APP_NAME = "Guardian Posse.app"


def native_run(args, env, cwd, timeout=1200):
    """Private bounded diagnostic output; terminate the process group on timeout."""
    with tempfile.TemporaryFile() as capture:
        child = subprocess.Popen(args, cwd=cwd, env=env, stdin=subprocess.DEVNULL,
                                 stdout=capture, stderr=capture, start_new_session=True)
        try:
            code = child.wait(timeout=timeout)
        finally:
            # A failed parent can leave sign/build descendants behind. Do not
            # permit them to keep modifying the candidate after we return.
            try:
                os.killpg(child.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
            child.wait()
            for attempt in range(20):
                try:
                    os.killpg(child.pid, 0)
                except ProcessLookupError:
                    break
                time.sleep(0.05)
            else:
                raise ValueError("native tool descendants have not exited; retain stage")
        if code:
            # Do not expose Keychain/tool diagnostics or private local paths.
            raise ValueError("native app build tool failed")
        capture.seek(0)
        output = capture.read(1024 * 1024 + 1)
        if len(output) > 1024 * 1024:
            raise ValueError("native app tool output exceeded bound")
        return output.decode("utf8")


def version_tuple(value):
    if not isinstance(value, str) or not re.fullmatch(r"\d+\.\d+\.\d+", value):
        raise ValueError("exact tool version required")
    return tuple(map(int, value.split(".")))


def identity_name(text, identity, team):
    matches = []
    for line in text.splitlines():
        m = re.fullmatch(r'\s*\d+\)\s+([a-fA-F0-9]{40})\s+"(Developer ID Application:.*\(([A-Z0-9]{10})\))"\s*', line)
        if m and m[1].lower() == identity.lower() and m[3] == team:
            matches.append(m[2])
    if len(matches) != 1:
        raise ValueError("approved Application identity not uniquely available")
    return matches[0]


def configuration(project, runtime, tools, out, identity, electron_version):
    # Never merge arbitrary hooks, publishers, scripts or rebuild settings from
    # the legacy configuration. Reuse its maintained shell, not its DMG workflow.
    jacob = jacob_release_input(project, runtime)
    # Stage hub-runtime into Contents/Resources/app after electron-builder signs
    # the Electron shell, then re-seal the outer .app with /usr/bin/codesign.
    # electron-builder's filter drops top-level node_modules and @electron/osx-sign's
    # walkAsync follows symlinks with unbounded concurrency (EMFILE on pnpm trees).
    return {
        "appId": "works.kojie.guardian-posse-offline", "productName": "Guardian Posse",
        "directories": {"app": str(project), "output": str(out)},
        "asar": True, "files": [*SHELL_FILES, "assets/**", "!assets/icon.iconset/**"],
        "extraResources": [{"from": str(project / "verify-windows-signatures.ps1"),
                            "to": "jacob-desktop/verify-windows-signatures.ps1"}],
        "electronDist": str(tools / "electron"), "electronVersion": electron_version,
        "npmRebuild": False, "nodeGypRebuild": False, "buildDependenciesFromSource": False,
        "forceCodeSigning": True, "publish": [],
        "mac": {
            # Runtime bytes, including the isolated agent, were separately
            # approved and signed. The outer builder must not re-sign them.
            # Post-build inventory equality and every nested Mach-O signature
            # remain mandatory; this is not permission to include unsigned code.
            "signIgnore": [r"(?:^|/)Contents/Resources/app(?:/|$)"],
            "extendInfo": ({"CFBundleDisplayName": "Jacob", "GPJacobRelease": jacob["releaseId"]}
                           if jacob else {}),
            "target": [{"target": "dir", "arch": ["arm64"]}],
            # electron-builder accepts the certificate hash as a qualifier.
            # A full "Developer ID Application:" name is explicitly rejected.
            "identity": identity.upper(), "hardenedRuntime": True, "notarize": False,
            "icon": str(project / ("assets/jacob.icns" if jacob and jacob.get("frontendDelivery") else "assets/icon.png")),
            "timestamp": "http://timestamp.apple.com/ts01",
            "entitlements": str(project / "assets/entitlements.mac.plist"),
            "entitlementsInherit": str(project / "assets/entitlements.mac.plist"),
        },
    }


def build(*, inputs, manifest, pin, tools, tools_manifest, tools_pin,
          output, commit, identity, team, electron_version, approve=False, run=native_run):
    if not approve:
        raise ValueError("explicit app signing and timestamp-network approval required")
    if platform.system() != "Darwin" or platform.machine() != "arm64" or os.getuid() == 0:
        raise ValueError("native non-root Apple Silicon host required")
    if not re.fullmatch(r"[a-fA-F0-9]{40}", identity) or not re.fullmatch(r"[A-Z0-9]{10}", team):
        raise ValueError("public certificate SHA-1 selector and Team ID required")
    if version_tuple(electron_version) < (39, 8, 10):
        raise ValueError("approved Electron version is below the maintained release floor")
    inputs, tools = directory(inputs), directory(tools)
    if inputs.is_relative_to(tools) or tools.is_relative_to(inputs):
        raise ValueError("input and toolchain trees must be separate")
    observed = verify(inputs, manifest, pin)
    tool_observed = verify(tools, tools_manifest, tools_pin)
    runtime_public = public_files_under(observed, "hub-runtime")
    assets_public = public_files_under(observed, "shell/assets")
    tool_public = tool_observed.get("reviewedPublicSourceFiles", {})
    shell, runtime, retained = validate_inputs(inputs, commit, dependencies=True)
    node = file_below(tools, "node")
    cli = file_below(tools, "builder/node_modules/electron-builder/cli.js")
    metadata = json.loads(regular_bytes(
        file_below(tools, "builder/node_modules/electron-builder/package.json"), 1024**2))
    if version_tuple(metadata["version"]) < (26, 15, 3):
        raise ValueError("approved electron-builder is below the maintained release floor")
    electron_info = plistlib.loads(regular_bytes(
        file_below(tools, "electron/Electron.app/Contents/Info.plist"), 1024**2))
    if electron_info.get("CFBundleShortVersionString") != electron_version:
        raise ValueError("approved Electron distribution version mismatch")
    # The packaged Electron executable must be native ARM64, not translated x64.
    electron = file_below(tools, "electron/Electron.app/Contents/MacOS/Electron")
    if not os.access(node, os.X_OK) or not os.access(electron, os.X_OK):
        raise ValueError("native tool executables unavailable")
    output = output_parent(output, inputs)
    if output.is_relative_to(tools) or tools.is_relative_to(output):
        raise ValueError("toolchain and output must not overlap")
    work = Path(tempfile.mkdtemp(prefix=".gp-app-only-", dir=output.parent))
    os.chmod(work, 0o700)
    phase = "verify_native_tools"
    report = {"schema": "gp.mac-hub.app-candidate.v1", "status": "BUILD_STARTED",
              "releaseReady": False, "installed": False, "published": False,
              "appExecuted": False, "notarization": "not-performed",
              "packageSigning": "not-performed", "sourceCommit": commit,
              "inputInventorySha256": pin, "toolInventorySha256": tools_pin,
              "signing": "not-performed",
              "approval": "operator CLI consent, not independently authenticated authority"}
    try:
        for name in ("tmp", "cache", "project"):
            (work / name).mkdir(mode=0o700)
        # Preserve the non-root operator HOME so macOS security/codesign can read
        # ~/Library/Keychains/login.keychain-db (matching finalize_jacob_mac.py).
        env = {"PATH": f"{tools}:/usr/bin:/bin:/usr/sbin:/sbin", "LC_ALL": "C",
               "HOME": os.path.expanduser("~"), "TMPDIR": str(work / "tmp"),
               "XDG_CACHE_HOME": str(work / "cache"), "CI": "true",
               "ELECTRON_BUILDER_CACHE": str(work / "cache"),
               "CSC_IDENTITY_AUTO_DISCOVERY": "false",
               "NPM_CONFIG_IGNORE_SCRIPTS": "true", "NPM_CONFIG_IGNORE_PNPMFILE": "true"}
        def command(args, timeout=1200):
            return run(args, env, work, timeout)
        if command([str(node), "-p", 'process.arch + ":" + process.versions.node']).strip().split(":")[0] != "arm64":
            raise ValueError("approved Node is not native ARM64")
        node_version = command([str(node), "-p", "process.versions.node"]).strip()
        if version_tuple(node_version)[0] < 22:
            raise ValueError("Node 22+ required")
        if command(["/usr/bin/lipo", "-archs", str(electron)]).split() != ["arm64"]:
            raise ValueError("Electron distribution must be ARM64-only")
        phase = "select_existing_application_identity"
        identity_name(command(["/usr/bin/security", "find-identity", "-v", "-p", "codesigning"]),
                      identity, team)
        phase = "stage_approved_shell"
        project = work / "project"
        for name in SHELL_FILES:
            shutil.copy2(shell / name, project / name)
            if file_digest(shell / name) != file_digest(project / name):
                raise ValueError("staged shell differs")
        shutil.copytree(shell / "assets", project / "assets", symlinks=True)
        if inventory(shell / "assets", assets_public) != inventory(project / "assets", assets_public):
            raise ValueError("staged shell assets differ")
        package = json.loads(regular_bytes(shell / "package.json", 1024**2))
        version_tuple(package["version"])
        write_json(project / "package.json", {
            "name": "guardian-posse-hub", "version": package["version"],
            "description": "Jacob · Guardian Posse full local Hub desktop candidate",
            "main": "main.js", "private": True, "jacobRuntimeInputPin": pin,
        })
        # Copy tools too: signing/build tools never receive retained source or
        # toolchain directories as writable build destinations.
        copied_tools = work / "tools"
        shutil.copytree(tools, copied_tools, symlinks=True)
        copied_runtime = work / "runtime"
        shutil.copytree(runtime, copied_runtime, symlinks=True)
        if (inventory(runtime, runtime_public) != inventory(copied_runtime, runtime_public) or
                inventory(tools, tool_public) != inventory(copied_tools, tool_public)):
            raise ValueError("staged runtime or toolchain differs")
        env["PATH"] = f"{copied_tools}:/usr/bin:/bin:/usr/sbin:/sbin"
        config = configuration(project, copied_runtime, copied_tools, work / "built", identity, electron_version)
        write_json(work / "app-only.json", config)
        phase = "build_and_sign_app"
        report["signing"] = "attempted-outcome-unknown"
        command([str(copied_tools / "node"),
                 str(copied_tools / cli.relative_to(tools)),
                 "--mac", "--arm64", "--dir", "--publish", "never",
                 "--projectDir", str(project), "--config", str(work / "app-only.json")])
        app = work / "built/mac-arm64" / APP_NAME
        directory(app)
        embedded_runtime = app / "Contents/Resources/app"
        if embedded_runtime.exists() or embedded_runtime.is_symlink():
            raise ValueError("unexpected pre-existing embedded runtime")
        shutil.copytree(copied_runtime, embedded_runtime, symlinks=True)
        # Re-seal only the outer bundle (never --deep) so CodeResources binds
        # every embedded runtime file/symlink while preserving all nested
        # Electron framework/helper and approved runtime Mach-O signatures.
        command(["/usr/bin/codesign", "--force", "--sign", identity.upper(),
                 "--timestamp", "--options", "runtime",
                 "--entitlements", str(project / "assets/entitlements.mac.plist"),
                 str(app)])
        phase = "verify_signed_app"
        requirement = ('=anchor apple generic and certificate leaf[field.1.2.840.113635.100.6.1.13] exists'
                       f' and certificate leaf = H"{identity}" and certificate leaf[subject.OU] = "{team}"')
        command(["/usr/bin/codesign", "--verify", "--deep", "--strict", "-R", requirement, str(app)])
        report["nestedCodeVerification"] = verify_nested_macos_code(app, command)
        displayed = command(["/usr/bin/codesign", "--display", "--verbose=4", str(app)])
        if (not re.search(r"^Timestamp=(?!none\s*$|unavailable\s*$).+", displayed, re.M | re.I) or
                not re.search(r"flags=0x[a-f0-9]+\([^)]*\bruntime\b", displayed, re.I) or
                not re.search(rf"^TeamIdentifier={team}\s*$", displayed, re.M)):
            raise ValueError("timestamp, hardened runtime or Team ID not verified")
        info = plistlib.loads(regular_bytes(file_below(app, "Contents/Info.plist"), 1024**2))
        executable = info.get("CFBundleExecutable")
        if not isinstance(executable, str) or not re.fullmatch(r"[A-Za-z0-9._ -]+", executable):
            raise ValueError("invalid app executable")
        binary = file_below(app, "Contents/MacOS/" + executable)
        if command(["/usr/bin/lipo", "-archs", str(binary)]).split() != ["arm64"]:
            raise ValueError("signed app executable must be ARM64-only")
        # Binding every packaged runtime file catches omissions and mutations by
        # the packager. Signature verification alone cannot prove this input set.
        if inventory(runtime, runtime_public) != inventory(directory(app / "Contents/Resources/app"), runtime_public):
            raise ValueError("embedded runtime differs from approved runtime")
        verify(inputs, manifest, pin)
        verify(tools, tools_manifest, tools_pin)
        validate_inputs(inputs, commit)
        result = work / "result"
        result.mkdir(mode=0o700)
        shutil.copytree(app, result / APP_NAME, symlinks=True)
        app_public = {"Contents/Resources/app/" + p: h for p, h in runtime_public.items()}
        for p, h in public_files_under(tool_observed, "electron/Electron.app").items():
            if (app / p).is_file():
                app_public[p] = h
        app_inventory = inventory(app, app_public)
        if app_inventory != inventory(result / APP_NAME, app_public):
            raise ValueError("signed app copy changed")
        write_json(result / "app-inventory.json", app_inventory)
        report.update(status="SIGNED_APP_CANDIDATE_NOT_RELEASE_ACCEPTED",
                      signing="developer-id-identity-team-runtime-timestamp-verified",
                      artifact=APP_NAME, node=node_version,
                      appInventorySha256=file_digest(result / "app-inventory.json")[1],
                      retainedArtifactCount=retained["artifactCount"])
        if retained.get("jacobDelivery"):
            report["jacobDelivery"] = retained["jacobDelivery"]
        write_json(result / "app-build-receipt.json", report)
        phase = "publish_local_candidate_directory"
        publish(result, output)
    except BaseException:
        report.update(status="FAILED_NOT_RELEASE_ACCEPTED", failureStage=phase)
        write_json(work / "failure-receipt.json", report)
        # Retain failed staging privately for inspection, never retry over it.
        raise
    else:
        shutil.rmtree(work)
    return report


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    for name in ("inputs", "manifest", "expected-manifest", "tools", "tools-manifest",
                 "expected-tools-manifest", "output", "expected-source-commit",
                 "identity-sha1", "team-id", "electron-version"):
        cli.add_argument("--" + name, required=True)
    cli.add_argument("--approve-app-signing-and-timestamp-network", action="store_true")
    args = cli.parse_args()
    report = build(inputs=args.inputs, manifest=args.manifest, pin=args.expected_manifest,
                   tools=args.tools, tools_manifest=args.tools_manifest, tools_pin=args.expected_tools_manifest,
                   output=args.output, commit=args.expected_source_commit, identity=args.identity_sha1,
                   team=args.team_id, electron_version=args.electron_version,
                   approve=args.approve_app_signing_and_timestamp_network)
    print(json.dumps(report))


if __name__ == "__main__":
    try:
        main()
    except Exception:
        raise SystemExit("STOP: app-only build refused or failed; no installation or release acceptance")
