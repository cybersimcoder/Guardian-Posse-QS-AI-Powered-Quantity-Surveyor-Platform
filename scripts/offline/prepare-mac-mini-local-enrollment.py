"""Prepare a bounded, unsigned source candidate; never install or change a host."""
import hashlib
import json
import os
from pathlib import Path
import sys

BASE = "68e40ad171258e5908fab62eca1d418110180810"
TREE = "af7cf621da65881de42b2c2776d22b53a8cebe87"
COPIES = [
    "artifacts/api-server/src/middleware/offlineNucleusAuth.ts",
    "artifacts/api-server/src/middleware/offlineNucleusEnrollmentAuth.test.ts",
    "artifacts/api-server/src/routes/nucleus-field.ts",
    "artifacts/api-server/src/routes/nucleus-field.auth.test.ts",
    "artifacts/api-server/src/routes/nucleus-field.smoke.test.ts",
    "artifacts/guardian-qs/src/components/MacPublisherEnrollment.tsx",
    "artifacts/guardian-qs/src/components/MacPublisherEnrollment.test.tsx",
    "scripts/offline/start.sh",
    "scripts/offline/build-isolated-mac-hub.cjs",
    "scripts/offline/test-build-isolated-mac-hub.cjs",
    "scripts/offline/mac-nucleus-source-stage.cjs",
    "scripts/offline/test-mac-nucleus-source-stage.cjs",
    "scripts/offline/build-mac-nucleus-source-stage-command.cjs",
    "scripts/offline/prepare-mac-mini-local-enrollment.py",
    "scripts/offline/publish-mac-mini-local-enrollment.py",
    "scripts/offline/render-mac-mini-local-enrollment-build.cjs",
    "scripts/offline/test-mac-mini-local-enrollment-guide.cjs",
    "docs/MAC_MINI_LOCAL_ENROLLMENT_UPDATE.md",
]


def blob(data):
    return hashlib.sha1(f"blob {len(data)}\0".encode() + data).hexdigest()


def safe(name):
    assert isinstance(name, str) and not name.startswith("/")
    assert all(p and p not in (".", "..", ".git") for p in name.split("/"))
    assert "\\" not in name and not any(ord(c) < 32 for c in name)
    return name


def prepare(root, baseline, tree_file, destination):
    tree = json.loads(tree_file.read_text())
    assert tree["sha"] == TREE and not tree.get("truncated")
    assert not destination.exists(), "Candidate destination occupied"
    destination.mkdir(mode=0o700)
    entries = [x for x in tree["tree"] if x["type"] == "blob"]
    assert len({x["path"] for x in entries}) == len(entries)
    for x in entries:
        name = safe(x["path"])
        src, dst = baseline / name, destination / name
        data = os.readlink(src).encode() if src.is_symlink() else src.read_bytes()
        assert blob(data) == x["sha"], f"Baseline source mismatch: {name}"
        dst.parent.mkdir(parents=True, exist_ok=True)
        if x["mode"] == "120000":
            dst.symlink_to(data.decode())
        else:
            assert x["mode"] in ("100644", "100755")
            dst.write_bytes(data)
            dst.chmod(0o755 if x["mode"] == "100755" else 0o644)

    for name in COPIES:
        src, dst = root / name, destination / name
        assert src.is_file() and not src.is_symlink()
        dst.parent.mkdir(parents=True, exist_ok=True)
        dst.write_bytes(src.read_bytes())
        dst.chmod(0o755 if name == "scripts/offline/start.sh" else 0o644)

    # Keep the installed telemetry view, adding only the public-key approval UI.
    view = "artifacts/guardian-qs/src/components/NucleusOperatorTelemetry.tsx"
    body = (baseline / view).read_text()
    assert body.count("{strip}") in (1, 2)
    body = 'import { MacPublisherEnrollment } from "./MacPublisherEnrollment";\n' + body
    body = body.replace("{strip}", "{strip}\n          <MacPublisherEnrollment onEnrolled={t.refresh} />")
    (destination / view).write_text(body)

    # Preserve the older source's existing regression gate and dependency set.
    package = json.loads((baseline / "package.json").read_text())
    current = json.loads((root / "package.json").read_text())
    package["gpMacHubBuildProfile"] = "native-local"
    package["scripts"]["test:mac-nucleus-enrollment"] = current["scripts"]["test:mac-nucleus-enrollment"]
    old = package["scripts"]["build:sovereign-source"]
    assert old.startswith("pnpm run test:mac-nucleus-build && ")
    sdk = "pnpm --filter @guardian-posse/nucleus-sdk run build && "
    assert old.count(sdk) == 1
    package["scripts"]["build:sovereign-source"] = old.replace(
        sdk, sdk + "pnpm run test:mac-nucleus-enrollment && ", 1)
    (destination / "package.json").write_text(json.dumps(package, indent=2) + "\n")
    changes = COPIES + [view, "package.json"]
    result = {
        "status": "SOURCE_CANDIDATE_PREPARED_NOT_TRANSFERRED",
        "baseCommit": BASE, "baseTree": TREE, "baselineFilesVerified": len(entries),
        "changedPaths": changes, "sourceFolder": str(destination),
        "buildProfile": "native-local", "nativeRuntimeUpdated": False,
        "defaultBranchUpdated": False, "signing": "NOT_VERIFIED", "productionReady": False,
    }
    (destination.parent / "prepared.json").write_text(json.dumps(result, indent=2) + "\n")
    return result


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[2]
    out = Path(sys.argv[1]).resolve()
    print(json.dumps(prepare(root,
        root / "generated-artifacts/mac-mini-native-update/source",
        out / "base-tree.json", out / "source"), indent=2))
