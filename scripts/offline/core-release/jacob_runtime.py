"""Read-only unified payload checks. Never execute retained source or native tools."""
import hashlib
import json
import os
from pathlib import Path
import re

from desktop_payload import regular_bytes, validate_agent

MODULES = ("ai-governance-evidence", "autospec", "forward-plan-engine", "guardian-crm",
           "guardianposse-grid", "kojie-talent-scout", "kojie-tools",
           "lsoa-desktop-agent", "sovereign-wl-composer", "verified-legal-ai")


def frontend_build_evidence(delivery):
    """Project only the existing frontend producer contract, never assembly facts."""
    keys = ("frontendCount", "moduleCount", "releaseId", "desktopRelease",
            "frontendInputSha256", "runtimeDependencyClosure", "nativeAcceptance")
    if not isinstance(delivery, dict) or set(delivery) != {*keys, "nativeAgent"}:
        raise ValueError("unexpected unified evidence shape")
    return {key: delivery[key] for key in keys}


def regular(root, relative):
    if (not isinstance(relative, str) or "\\" in relative or
            any(p in ("", ".", "..") for p in relative.split("/"))):
        raise ValueError("unsafe Jacob resource path")
    item = Path(root)
    for part in relative.split("/"):
        item /= part
        if item.is_symlink():
            raise ValueError("linked Jacob resource")
    return regular_bytes(item, 256 * 1024**2)


def contract(root):
    location = Path(root) / "lib/verigate-contract/src/jacob-release.json"
    if not location.exists():
        return None
    c = json.loads(regular(root, "lib/verigate-contract/src/jacob-release.json"))
    if "frontendDelivery" not in c:
        return None  # Preserve historical candidates; never upgrade their receipts.
    d = c["frontendDelivery"]
    if (c.get("schema") != "gp.jacob.release.v1" or c.get("qualification") != "candidate" or
            c.get("entryPath") != "/jacob" or c.get("protocolVersion") != 1 or
            c.get("bundleId") != "works.kojie.guardian-posse-offline" or
            d.get("mode") != "single-frontend" or d.get("id") != "guardian-qs" or
            d.get("output") != "artifacts/guardian-qs/dist/public" or
            sorted(d.get("moduleIds", [])) != sorted(MODULES) or
            sorted(r["id"] for r in c["components"] if r["kind"] == "web-assets") != sorted(("guardian-qs", *MODULES)) or
            not any(p.get("desktopRelease") == c.get("desktopRelease") and
                    p.get("cloudRelease") == c.get("releaseId") and p.get("protocolVersion") == 1 and
                    p.get("qualification") == "candidate" for p in c.get("compatibility", []))):
        raise ValueError("invalid unified Jacob release")
    return c


def aliases(root):
    result = {"artifacts/guardian-qs/public/kojie-tools": "../../kojie-tools/public"}
    if contract(root):
        for module in MODULES:
            result[f"artifacts/{module}/src"] = f"../../lib/jacob-{module}/src"
            if (Path(root) / f"artifacts/{module}/public").exists():
                result[f"lib/jacob-{module}/public"] = f"../../artifacts/{module}/public"
    return result


def verify_alias(root, relative):
    expected = aliases(root).get(relative)
    if not expected:
        raise ValueError("unapproved retained source link")
    link = Path(root) / relative
    # Every parent must be real: even an apparently confined target is insufficient.
    regular_parent = link.parent
    while regular_parent != Path(root):
        if regular_parent.is_symlink():
            raise ValueError("linked compatibility parent")
        regular_parent = regular_parent.parent
    target = link.parent / expected
    if (not link.is_symlink() or os.readlink(link) != expected or
            link.resolve(strict=True) != Path(os.path.abspath(target)) or
            not link.resolve().is_relative_to(Path(root).resolve()) or not target.is_dir()):
        raise ValueError("retained source alias changed or escaped")
    return expected


def output_rows(root):
    result = []
    for folder, dirs, files in os.walk(root, followlinks=False):
        for name in (*dirs, *files):
            if (Path(folder) / name).is_symlink():
                raise ValueError("linked unified output")
        for name in files:
            p = Path(folder) / name
            relative = p.relative_to(root).as_posix()
            if relative not in ("jacob-desktop-build.json", "pi-web-build.json", ".hub-base-path"):
                result.append({"path": relative, "sha256": hashlib.sha256(regular(root, relative)).hexdigest()})
    return sorted(result, key=lambda r: r["path"])


def dependency_floor(root):
    """Resolve declared dependencies as data, without importing package code.

    Optional/peer/native import behavior still needs separate target acceptance.
    All symlinks must independently pass the complete packaging inventory.
    """
    root = Path(root).resolve()
    root_meta = json.loads(regular(root, "package.json"))
    overrides = root_meta.get("pnpm", {}).get("overrides", {})
    omitted_edges = set()
    omitted_global = set()
    if isinstance(overrides, dict):
        for spec, target in overrides.items():
            if target == "-":
                if ">" in spec:
                    parent_pkg, child_pkg = spec.split(">", 1)
                    omitted_edges.add((parent_pkg.split("@", 1)[0] if not parent_pkg.startswith("@") else parent_pkg, child_pkg))
                else:
                    omitted_global.add(spec)
    pending = [(root / "artifacts/api-server", json.loads(regular(root, "artifacts/api-server/package.json"))),
               (root / "artifacts/guardian-qs", json.loads(regular(root, "artifacts/guardian-qs/package.json"))),
               (root / "lib/nucleus-sdk", json.loads(regular(root, "lib/nucleus-sdk/package.json")))]
    seen = set()
    while pending:
        folder, metadata = pending.pop()
        if folder in seen:
            continue
        seen.add(folder)
        if len(seen) > 5000:
            raise ValueError("runtime dependency inventory bound exceeded")
        pkg_name = metadata.get("name", "")
        required = dict(metadata.get("dependencies", {}))
        if folder == root / "artifacts/guardian-qs":
            required["vite"] = "runtime preview server"
        # Explicitly optional dependencies are not an implicit readiness pass.
        for optional in metadata.get("optionalDependencies", {}):
            required.pop(optional, None)
        for name in required:
            if name in omitted_global or (pkg_name, name) in omitted_edges:
                continue
            if not re.fullmatch(r"(?:@[a-z0-9_.-]+/)?[a-z0-9_.-]+", name) or name in (".", ".."):
                raise ValueError("invalid runtime dependency name")
            for parent in (folder, *folder.parents):
                if not parent.is_relative_to(root):
                    raise ValueError("required runtime dependency missing")
                candidate = parent / "node_modules" / name / "package.json"
                if candidate.exists():
                    actual = candidate.resolve(strict=True)
                    if not actual.is_relative_to(root):
                        raise ValueError("escaping runtime dependency")
                    pending.append((actual.parent, json.loads(regular_bytes(actual, 1024**2))))
                    break
            else:
                raise ValueError("required runtime dependency missing")
    return len(seen)


def validate_unified(root, dependencies=False, platform=None):
    c = contract(root)
    if not c:
        return None
    root = Path(root)
    for alias in aliases(root):
        verify_alias(root, alias)
    for module in MODULES:
        regular(root, f"lib/jacob-{module}/package.json")
        if not (root / f"lib/jacob-{module}/src").is_dir():
            raise ValueError("canonical Jacob module missing")
    for resource in ("scripts/offline/install-spiderclaw.sh", "scripts/offline/check-spiderclaw-field-status.mjs",
                     "isolated-governance-monitor/hub-governance-monitor.mjs",
                     "lib/nucleus-sdk/dist/bin/nucleus-field.js"):
        if not regular(root, resource):
            raise ValueError("required native/helper resource missing")
    out = root / c["frontendDelivery"]["output"]
    record = json.loads(regular(out, "jacob-desktop-build.json"))
    owner = json.loads(regular(out, "owner-access-build.json"))
    if (record.get("schema") != "gp.jacob.desktop-build.v1" or record.get("frontendCount") != 1 or
            record.get("releaseId") != c["releaseId"] or record.get("desktopRelease") != c["desktopRelease"] or
            record.get("moduleIds") != c["frontendDelivery"]["moduleIds"] or
            not re.fullmatch("[a-f0-9]{64}", record.get("inputSha256", "")) or
            record.get("auth") != {"authMode": "local", "localOperatorAccess": "loopback"} or
            owner.get("flags") != record["auth"] or owner.get("profile") != "native-loopback" or
            record.get("outputFiles") != output_rows(out)):
        raise ValueError("Jacob build identity, resources or native-loopback profile mismatch")
    for resource in ("index.html", "brown-federal-demo/index.html", "brown-federal-workspace/index.html",
                     "jacob-icons/jacob-32.png", "jacob-icons/jacob-180.png"):
        if not regular(out, resource):
            raise ValueError("required unified frontend asset missing")
    for module in MODULES:
        public = root / f"artifacts/{module}/public"
        if not public.exists():
            continue
        for folder, dirs, files in os.walk(public, followlinks=False):
            if any((Path(folder) / n).is_symlink() for n in (*dirs, *files)):
                raise ValueError("unapproved public resource link")
            for name in files:
                relative = (Path(folder) / name).relative_to(public).as_posix()
                if regular(out, f"{module}/{relative}") != regular(public, relative):
                    raise ValueError("module public resource missing or changed")
    if dependencies:
        dependency_floor(root)
    native_agent = validate_agent(root, platform)
    return {"frontendCount": 1, "moduleCount": len(MODULES), "releaseId": c["releaseId"],
            "desktopRelease": c["desktopRelease"], "frontendInputSha256": record["inputSha256"],
            "nativeAgent": native_agent,
            "runtimeDependencyClosure": "NOT_VERIFIED", "nativeAcceptance": "NOT_VERIFIED"}
