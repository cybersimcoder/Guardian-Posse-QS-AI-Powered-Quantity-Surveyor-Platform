"""Notarize/archive a separately approved signed Mac app; never install/publish."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import platform
import plistlib
import re
import shutil
import subprocess
import tempfile

from packaging_inputs import inventory, verify
from mac_app_inputs import verify_nested_macos_code


def finalize(args):
    if (not args.approve_notarization_network or platform.system() != "Darwin" or
            platform.machine() != "arm64" or os.getuid() == 0):
        raise ValueError("approved non-root Apple Silicon notarization host required")
    if not re.fullmatch("[a-fA-F0-9]{40}", args.identity_sha1) or not re.fullmatch("[A-Z0-9]{10}", args.team_id):
        raise ValueError("approved public Application certificate selector and Team ID required")
    if not re.fullmatch("[A-Za-z0-9_.-]{1,100}", args.keychain_profile):
        raise ValueError("existing notarytool Keychain profile required")
    app, output = Path(args.app).absolute(), Path(args.output).absolute()
    if app.name != "Guardian Posse.app" or output.exists() or output.is_relative_to(app) or app.is_relative_to(output):
        raise ValueError("new nonoverlapping finalization output required")
    observed = verify(app, args.manifest, args.pin)
    work = Path(tempfile.mkdtemp(prefix=".jacob-notary-", dir=output.parent))
    os.chmod(work, 0o700)
    env = {"PATH": "/usr/bin:/bin:/usr/sbin:/sbin", "HOME": os.path.expanduser("~"), "LC_ALL": "C"}
    def run(command):
        with tempfile.TemporaryFile() as stdout, tempfile.TemporaryFile() as stderr:
            p = subprocess.run(list(map(str, command)), stdout=stdout, stderr=stderr,
                               cwd=work, env=env, timeout=2400)
            if p.returncode or stdout.tell() + stderr.tell() > 1024**2:
                raise ValueError("native notarization/archive tool failed")
            stdout.seek(0); stderr.seek(0)
            return (stdout.read(1024**2) + stderr.read(1024**2)).decode("utf8")
    report = {"schema": "gp.jacob.mac-archive.v1", "releaseReady": False, "installed": False,
              "published": False, "nativeAcceptance": "NOT_VERIFIED", "approvedAppInventorySha256": args.pin}
    try:
        copied = work / app.name
        shutil.copytree(app, copied, symlinks=True)
        verify(copied, args.manifest, args.pin)
        info = plistlib.loads((copied / "Contents/Info.plist").read_bytes())
        executable = info.get("CFBundleExecutable", "")
        if (info.get("CFBundleShortVersionString") != "1.1.0" or
                info.get("CFBundleIdentifier") != "works.kojie.guardian-posse-offline" or
                not re.fullmatch("[A-Za-z0-9._ -]+", executable)):
            raise ValueError("Jacob v1.1 preserved application identity required")
        if run(["/usr/bin/lipo", "-archs", copied / "Contents/MacOS" / executable]).split() != ["arm64"]:
            raise ValueError("native arm64 application required")
        requirement = ('=anchor apple generic and certificate leaf[field.1.2.840.113635.100.6.1.13] exists'
                       f' and certificate leaf = H"{args.identity_sha1}"'
                       f' and certificate leaf[subject.OU] = "{args.team_id}"'
                       ' and identifier "works.kojie.guardian-posse-offline"')
        run(["/usr/bin/codesign", "--verify", "--deep", "--strict", "-R", requirement, copied])
        display = run(["/usr/bin/codesign", "--display", "--verbose=4", copied])
        directory_hash = re.search(r"^CDHash=([a-f0-9]{40})$", display, re.M)
        if not directory_hash:
            raise ValueError("signed code directory hash not observed")
        verify_nested_macos_code(copied, run)
        submission = work / "submission.zip"
        run(["/usr/bin/ditto", "-c", "-k", "--sequesterRsrc", "--keepParent", copied, submission])
        accepted = json.loads(run(["/usr/bin/xcrun", "notarytool", "submit", submission,
                                  "--keychain-profile", args.keychain_profile, "--wait", "--output-format", "json"]))
        if accepted.get("status") != "Accepted":
            raise ValueError("Apple notarization not accepted")
        run(["/usr/bin/xcrun", "stapler", "staple", copied])
        run(["/usr/bin/xcrun", "stapler", "validate", copied])
        run(["/usr/bin/codesign", "--verify", "--deep", "--strict", "-R", requirement, copied])
        if not re.search(r"^CDHash=" + directory_hash[1] + "$",
                         run(["/usr/bin/codesign", "--display", "--verbose=4", copied]), re.M):
            raise ValueError("notarization changed the signed code identity")
        run(["/usr/sbin/spctl", "--assess", "--type", "execute", copied])
        result = work / "result"
        result.mkdir(mode=0o700)
        archive = result / "Jacob-1.1.0-mac-arm64.zip"
        run(["/usr/bin/ditto", "-c", "-k", "--sequesterRsrc", "--keepParent", copied, archive])
        volume = work / "volume"
        volume.mkdir()
        shutil.copytree(copied, volume / app.name, symlinks=True)
        (volume / "Applications").symlink_to("/Applications", target_is_directory=True)
        dmg = result / "Jacob-1.1.0-mac-arm64.dmg"
        run(["/usr/bin/hdiutil", "create", "-srcfolder", volume, "-volname", "Jacob", "-format", "UDZO", dmg])
        run(["/usr/bin/codesign", "--sign", args.identity_sha1, "--timestamp", dmg])
        accepted_dmg = json.loads(run(["/usr/bin/xcrun", "notarytool", "submit", dmg,
            "--keychain-profile", args.keychain_profile, "--wait", "--output-format", "json"]))
        if accepted_dmg.get("status") != "Accepted":
            raise ValueError("DMG notarization not accepted")
        run(["/usr/bin/xcrun", "stapler", "staple", dmg])
        run(["/usr/bin/xcrun", "stapler", "validate", dmg])
        run(["/usr/bin/codesign", "--verify", "--strict", "-R",
             requirement.rsplit(" and identifier ", 1)[0], dmg])
        verify(app, args.manifest, args.pin)  # Approved original was never stapled/mutated.
        def digest(p):
            h = hashlib.sha256()
            with p.open("rb") as stream:
                for block in iter(lambda: stream.read(1024**2), b""):
                    h.update(block)
            return h.hexdigest()
        # New inventory after stapling. Never relabel the historical input pin.
        app_inventory = result / "final-app-inventory.json"
        app_inventory.write_text(json.dumps(inventory(copied, observed.get("reviewedPublicSourceFiles")), indent=2) + "\n")
        report.update(status="SIGNED_NOTARIZED_ARCHIVES_NOT_TARGET_ACCEPTED", notarization="Accepted",
                      finalAppInventorySha256=digest(app_inventory),
                      artifacts={p.name: digest(p) for p in (archive, dmg)})
        (result / "mac-archive-receipt.json").write_text(json.dumps(report, indent=2) + "\n")
        output.mkdir(mode=0o700)
        for p in result.iterdir():
            shutil.move(str(p), output / p.name)
        return report
    except BaseException:
        report["status"] = "FAILED_NOT_RELEASE_ACCEPTED"
        (work / "failure.json").write_text(json.dumps(report))
        raise


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    for key in ("app", "manifest", "pin", "output", "identity-sha1", "team-id", "keychain-profile"):
        cli.add_argument("--" + key, required=True)
    cli.add_argument("--approve-notarization-network", action="store_true")
    try:
        print(json.dumps(finalize(cli.parse_args())))
    except Exception:
        raise SystemExit("STOP: Mac finalization refused; original candidate preserved, no release acceptance")
