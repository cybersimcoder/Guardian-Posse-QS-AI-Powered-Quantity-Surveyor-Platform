"""Prepare a NEW full desktop candidate from independently pinned inputs.

Never installs, launches, signs, downloads, copies credentials or changes inputs.
This produces a proposed input tree; it does not approve its own new inventory.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import tempfile

from desktop_payload import AGENT_DIR, MANIFEST, inventory, location, real_directory, validate_agent, verify
from jacob_runtime import validate_unified


def prepare(*, runtime, runtime_manifest, runtime_pin, agent, agent_manifest, agent_pin,
            output, platform, commit, publisher=None):
    if platform not in ("darwin", "win32") or not re.fullmatch("[a-f0-9]{40}", commit):
        raise ValueError("supported platform and reviewed source commit required")
    runtime, agent, output = map(lambda p: Path(p).absolute(), (runtime, agent, output))
    for p in (runtime, agent, output.parent):
        real_directory(p)
    if output.exists() or output.is_symlink() or any(
            a == b or a.is_relative_to(b) or b.is_relative_to(a)
            for a, b in ((runtime, agent), (output, runtime), (output, agent))):
        raise ValueError("new nonoverlapping candidate directory required")
    runtime_observed = verify(runtime, runtime_manifest, runtime_pin)
    agent_observed = verify(agent, agent_manifest, agent_pin)
    runtime_public = runtime_observed.get("reviewedPublicSourceFiles", {})
    agent_public = agent_observed.get("reviewedPublicSourceFiles", {})
    if (runtime / AGENT_DIR).exists():
        raise ValueError("refusing to replace an existing native payload")
    work = Path(tempfile.mkdtemp(prefix=".jacob-desktop-", dir=output.parent))
    os.chmod(work, 0o700)
    # Failed stages are deliberately retained; never retry over an existing stage.
    try:
        target = work / "hub-runtime"
        shutil.copytree(runtime, target, symlinks=True)
        native = target / AGENT_DIR
        shutil.copytree(agent, native / "app", symlinks=True)
        contract = json.loads(location(target, "lib/verigate-contract/src/jacob-release.json").read_text())
        if contract.get("desktopDelivery", {}).get("version") != "1.1.0":
            raise ValueError("current full Jacob v1.1 source contract required")
        record = {
            "schema": "gp.jacob.native-agent.v1", "platform": platform,
            "architecture": "arm64" if platform == "darwin" else "x64",
            "entry": "Guardian Posse LSOA.app" if platform == "darwin" else "Guardian Posse LSOA.exe",
            "version": "0.1.0", "bundleId": "com.guardianposse.lsoa",
            "sourceCommit": commit, "files": inventory(native / "app", agent_public),
            "qualification": "candidate", "nativeAcceptance": "NOT_VERIFIED",
        }
        if platform == "win32":
            record["publisherName"] = publisher
        if agent_public:
            record["reviewedPublicSourceFiles"] = agent_public
        (target / MANIFEST).write_text(json.dumps(record, indent=2) + "\n")
        validate_agent(target, platform)
        # This verifies actual unified assets, helpers and declared dependencies.
        # Native ABI, optional imports and target execution remain separate gates.
        unified = validate_unified(target, dependencies=True, platform=platform)
        for relative in ("artifacts/api-server/dist/index.mjs", "lib/nucleus-sdk/dist/index.js",
                         "scripts/offline/start-windows.ps1" if platform == "win32" else "scripts/offline/start.sh"):
            if not location(target, relative).is_file():
                raise ValueError("complete local runtime resource missing")
        public = {**runtime_public, **{AGENT_DIR + "/app/" + p: h for p, h in agent_public.items()}}
        proposed = {"schema": "gp.jacob.desktop-inputs.v1", "files": inventory(target, public)}
        if public:
            proposed["reviewedPublicSourceFiles"] = public
        raw = (json.dumps(proposed, indent=2) + "\n").encode()
        (work / "proposed-runtime-inventory.json").write_bytes(raw)
        report = {"schema": "gp.jacob.desktop-preparation.v1",
                  "status": "PROPOSED_FULL_DESKTOP_INPUTS_NOT_QUALIFIED", "releaseReady": False,
                  "sourceCommit": commit, "platform": platform, "version": "1.1.0",
                  "runtimeInputPin": runtime_pin, "agentInputPin": agent_pin,
                  "proposedInventorySha256": hashlib.sha256(raw).hexdigest(),
                  "delivery": unified, "nativeAcceptance": "NOT_VERIFIED",
                  "signed": False, "installed": False, "published": False}
        (work / "preparation.json").write_text(json.dumps(report, indent=2) + "\n")
        verify(runtime, runtime_manifest, runtime_pin)
        verify(agent, agent_manifest, agent_pin)
        if inventory(target, public) != proposed["files"]:
            raise ValueError("candidate changed during preparation")
        # Exclusive creation: no replacement of another output created during work.
        output.mkdir(mode=0o700)
        for item in work.iterdir():
            shutil.move(str(item), output / item.name)
        work.rmdir()
        return report
    except BaseException:
        (work / "failure.json").write_text('{"status":"FAILED_NOT_RELEASE_ACCEPTED","releaseReady":false}\n')
        raise


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    for key in ("runtime", "runtime-manifest", "runtime-pin", "agent", "agent-manifest",
                "agent-pin", "output", "platform", "commit"):
        cli.add_argument("--" + key, required=True)
    cli.add_argument("--publisher", help="independently approved Windows certificate CN; never infer from branding")
    args = vars(cli.parse_args())
    print(json.dumps(prepare(**{k.replace("-", "_"): v for k, v in args.items()})))


if __name__ == "__main__":
    try:
        main()
    except Exception:
        raise SystemExit("STOP: full Jacob candidate preparation refused; original inputs preserved")
