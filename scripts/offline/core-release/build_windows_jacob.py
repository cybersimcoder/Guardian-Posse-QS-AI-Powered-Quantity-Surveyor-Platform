"""Native Windows-only full-Jacob candidate builder; never install or publish."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import platform
import re
import shutil
import subprocess
import tempfile

from desktop_payload import inventory, real_directory, validate_agent, verify
from jacob_runtime import validate_unified
from mac_app_inputs import SHELL_FILES


def configuration(project, runtime, tools, output, publisher, endpoint, account, profile, electron_version, runtime_files):
    if (not publisher or len(publisher) > 200 or any(c in publisher for c in "\r\n`\"") or
            not re.fullmatch(r"https://[a-z0-9-]+\.codesigning\.azure\.net/?", endpoint) or
            any(not re.fullmatch("[A-Za-z0-9-]{3,64}", x) for x in (account, profile)) or
            electron_version != "43.8.1"):
        raise ValueError("approved Azure public signing configuration and qualified Electron required")
    # Builder 26.15.3 signs .exe extraResources on COPY, before signApp.
    # Exact negative suffixes protect every already-approved runtime executable,
    # both at the source and destination. Outer main/NSIS/uninstaller signing
    # stays enabled. Never use a global !.exe or signExecutable:false here.
    exclusions = []
    for row in runtime_files:
        if row["type"] == "file" and row["path"].endswith(".exe"):
            parts = row["path"].split("/")
            if any(p in ("", ".", "..") or "\\" in p or ":" in p for p in parts):
                raise ValueError("unsafe runtime executable path")
            for base in (runtime, output / "win-unpacked/resources/app"):
                exclusions.append("!" + str(base.joinpath(*parts).absolute()))
    if not exclusions:
        raise ValueError("approved native runtime executable inventory required")
    return {
        "appId": "works.kojie.guardian-posse-offline", "productName": "Guardian Posse",
        "directories": {"app": str(project), "output": str(output)},
        "files": [*SHELL_FILES, "assets/**", "!assets/icon.iconset/**"], "asar": True,
        "extraResources": [{"from": str(runtime), "to": "app", "filter": ["**/*"]},
                           {"from": str(project / "verify-windows-signatures.ps1"),
                            "to": "jacob-desktop/verify-windows-signatures.ps1"}],
        "electronDist": str(tools / "electron"), "electronVersion": electron_version,
        "npmRebuild": False, "nodeGypRebuild": False, "buildDependenciesFromSource": False,
        "forceCodeSigning": True, "publish": [],
        "artifactName": "Jacob-1.1.0-${os}-${arch}.${ext}",
        "win": {
            "signExts": exclusions,
            "target": [{"target": "nsis", "arch": ["x64"]}],
            "icon": str(project / "assets/jacob.ico"), "verifyUpdateCodeSignature": True,
            "azureSignOptions": {
                "publisherName": publisher, "endpoint": endpoint,
                "codeSigningAccountName": account, "certificateProfileName": profile,
                "fileDigest": "SHA256", "timestampDigest": "SHA256",
                "timestampRfc3161": "http://timestamp.acs.microsoft.com",
                "ExcludeEnvironmentCredential": "true", "ExcludeWorkloadIdentityCredential": "true",
                "ExcludeManagedIdentityCredential": "true", "ExcludeSharedTokenCacheCredential": "true",
                "ExcludeVisualStudioCredential": "true", "ExcludeVisualStudioCodeCredential": "true",
                "ExcludeAzureCliCredential": "false", "ExcludeAzurePowerShellCredential": "true",
                "ExcludeAzureDeveloperCliCredential": "true", "ExcludeInteractiveBrowserCredential": "true",
            },
        },
        "nsis": {"oneClick": False, "perMachine": False, "allowToChangeInstallationDirectory": True,
                 "createDesktopShortcut": True, "createStartMenuShortcut": True, "shortcutName": "Jacob"},
    }


def build(args):
    if not args.approve_signing_network or platform.system() != "Windows" or platform.machine().lower() not in ("amd64", "x86_64"):
        raise ValueError("approved native Windows x64 host and signing-network consent required")
    if not re.fullmatch("[a-f0-9]{40}", args.commit):
        raise ValueError("reviewed source commit required")
    runtime, tools, output = map(lambda p: Path(p).absolute(), (args.runtime, args.tools, args.output))
    source = Path(__file__).resolve().parents[3]
    for p in (runtime, tools, output.parent):
        real_directory(p)
    if output.exists() or any(a.is_relative_to(b) or b.is_relative_to(a)
                              for a, b in ((runtime, tools), (output, runtime), (output, tools))):
        raise ValueError("new nonoverlapping Windows build destination required")
    observed = verify(runtime, args.manifest, args.pin)
    verify(tools, args.tools_manifest, args.tools_pin)
    validate_agent(runtime, "win32")
    validate_unified(runtime, dependencies=True, platform="win32")
    agent_record = json.loads((runtime / "desktop/jacob-native-agent/payload.json").read_text())
    if agent_record.get("sourceCommit") != args.commit:
        raise ValueError("native agent source record does not match candidate")
    node = tools / "node.exe"
    cli = tools / "builder/node_modules/electron-builder/cli.js"
    metadata = json.loads((tools / "builder/node_modules/electron-builder/package.json").read_text())
    if metadata["version"] != "26.15.3":
        raise ValueError("qualified exact Windows builder 26.15.3 required")
    public = observed.get("reviewedPublicSourceFiles", {})
    work = Path(tempfile.mkdtemp(prefix=".jacob-windows-", dir=output.parent))
    report = {"schema": "gp.jacob.windows-candidate.v1", "releaseReady": False,
              "installed": False, "published": False, "sourceCommit": args.commit,
              "runtimeInputPin": args.pin, "toolInputPin": args.tools_pin,
              "nativeAcceptance": "NOT_VERIFIED", "status": "STARTED"}
    def run(command):
        with tempfile.TemporaryFile() as stdout, tempfile.TemporaryFile() as stderr:
            result = subprocess.run(list(map(str, command)), cwd=work, stdout=stdout,
                                    stderr=stderr, timeout=2400, env=env)
            if result.returncode:
                raise ValueError("Windows native tool failed; keep private build stage for review")
            if stdout.tell() + stderr.tell() > 4 * 1024**2:
                raise ValueError("Windows native tool output bound exceeded")
            stdout.seek(0)
            return stdout.read(4 * 1024**2).decode("utf8", errors="strict").strip()
    # Azure CLI supplies the short-lived signing session; no cloud-app secrets.
    env = {k: os.environ[k] for k in ("SystemRoot", "WINDIR", "USERPROFILE", "APPDATA",
        "LOCALAPPDATA", "PATH", "TEMP", "TMP", "AZURE_CONFIG_DIR") if k in os.environ}
    env.update(CSC_IDENTITY_AUTO_DISCOVERY="false", CI="true", USE_HARD_LINKS="false")
    try:
        copied_tools = work / "tools"
        shutil.copytree(tools, copied_tools, symlinks=True)
        verify(copied_tools, args.tools_manifest, args.tools_pin)
        node = copied_tools / "node.exe"
        cli = copied_tools / "builder/node_modules/electron-builder/cli.js"
        if run([node, "-p", 'process.platform+":"+process.arch+":"+process.versions.node']) != "win32:x64:22.23.5":
            raise ValueError("qualified Node 22.23.5 Windows x64 required")
        project = work / "project"
        project.mkdir()
        for name in SHELL_FILES:
            shutil.copy2(source / "scripts/offline/macos-app" / name, project / name)
        shutil.copytree(source / "scripts/offline/macos-app/assets", project / "assets")
        package = {"name": "guardian-posse-hub", "version": "1.1.0", "main": "main.js",
                   "private": True, "jacobRuntimeInputPin": args.pin}
        (project / "package.json").write_text(json.dumps(package))
        copied = work / "runtime"
        shutil.copytree(runtime, copied, symlinks=True)
        config = configuration(project, copied, copied_tools, work / "built", args.publisher,
                               args.endpoint, args.account, args.profile, args.electron_version, observed["files"])
        (work / "builder.json").write_text(json.dumps(config))
        run([node, cli, "--win", "--x64", "--publish", "never",
             "--projectDir", project, "--config", work / "builder.json"])
        unpacked = work / "built/win-unpacked"
        if inventory(unpacked / "resources/app", public) != observed["files"]:
            raise ValueError("Windows packager changed the approved runtime")
        ps = Path(env["SystemRoot"]) / "System32/WindowsPowerShell/v1.0/powershell.exe"
        verifier = project / "verify-windows-signatures.ps1"
        run([ps, "-NoProfile", "-NonInteractive", "-File", verifier, "-Root", unpacked,
             "-ExpectedPublisher", args.publisher, "-MainExecutable", "Guardian Posse.exe"])
        installers = list((work / "built").glob("Jacob-1.1.0-win-x64.exe"))
        if len(installers) != 1:
            raise ValueError("exactly one full Jacob Windows installer required")
        verify(runtime, args.manifest, args.pin)
        verify(tools, args.tools_manifest, args.tools_pin)
        # Verify the outer installer separately after NSIS has embedded the
        # builder-signed uninstaller. No install/extraction or execution here.
        final = work / "result"
        final.mkdir()
        shutil.copy2(installers[0], final / installers[0].name)
        run([ps, "-NoProfile", "-NonInteractive", "-File", verifier, "-Root", final,
             "-ExpectedPublisher", args.publisher, "-MainExecutable", installers[0].name, "-NsisInstaller"])
        report.update(status="SIGNED_WINDOWS_CANDIDATE_NOT_TARGET_ACCEPTED",
                      artifactSha256=hashlib.sha256((final / installers[0].name).read_bytes()).hexdigest())
        (final / "windows-build-receipt.json").write_text(json.dumps(report, indent=2) + "\n")
        output.mkdir()
        for item in final.iterdir():
            shutil.move(str(item), output / item.name)
        return report
    except BaseException:
        report["status"] = "FAILED_NOT_RELEASE_ACCEPTED"
        (work / "failure.json").write_text(json.dumps(report))
        raise


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    for key in ("runtime", "manifest", "pin", "tools", "tools-manifest", "tools-pin", "commit",
                "output", "publisher", "endpoint", "account", "profile", "electron-version"):
        cli.add_argument("--" + key, required=True)
    cli.add_argument("--approve-signing-network", action="store_true")
    print(json.dumps(build(cli.parse_args())))


if __name__ == "__main__":
    try:
        main()
    except Exception:
        raise SystemExit("STOP: Windows candidate build refused; no installation or release acceptance")
