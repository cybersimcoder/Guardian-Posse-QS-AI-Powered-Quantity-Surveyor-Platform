"""Bounded availability observations inside one retained build; never execute packages."""
from collections import deque
import json
import os
from pathlib import Path
import re
import stat

from packaging_inputs import PRIVATE_NAMES, digest, directory, regular_bytes
from review_mac_app_stage import MANIFESTS, validate_expected
from stage_mac_hub_app import RECORDS, retained_records

PACKAGE = re.compile(r"(?:@[a-z0-9_-][a-z0-9_.-]*/)?[a-z0-9_-][a-z0-9_.-]*", re.I)


def confined_path(root, relative):
    """Resolve internal relative aliases component-by-component; never probe escaped targets."""
    todo = deque(relative.split("/"))
    resolved = []
    links = 0
    while todo:
        part = todo.popleft()
        if part in ("", "."):
            continue
        if part == "..":
            if not resolved:
                return None, "OUTSIDE_BUILD_LINK_NOT_FOLLOWED"
            resolved.pop()
            continue
        if (part.lower() in PRIVATE_NAMES or part.lower().startswith(".env") or
                "\\" in part or "\0" in part):
            return None, "PRIVATE_PATH_NOT_READ"
        candidate = root.joinpath(*resolved, part)
        try:
            before = candidate.lstat()
        except FileNotFoundError:
            return None, "ABSENT"
        if stat.S_ISLNK(before.st_mode):
            links += 1
            if links > 32:
                return None, "LINK_LIMIT_NOT_FOLLOWED"
            target = os.readlink(candidate)
            after = candidate.lstat()
            if (before.st_ino, before.st_mtime_ns) != (after.st_ino, after.st_mtime_ns):
                raise ValueError("dependency link changed")
            if target.startswith("/") or "\\" in target or "\0" in target:
                return None, "ABSOLUTE_OR_UNSUPPORTED_LINK_NOT_FOLLOWED"
            # Reject lexical escapes before probing any target components.
            depth = len(resolved)
            for component in target.split("/"):
                if component == "..":
                    depth -= 1
                elif component not in ("", "."):
                    depth += 1
                if depth < 0:
                    return None, "OUTSIDE_BUILD_LINK_NOT_FOLLOWED"
            todo.extendleft(reversed(target.split("/")))
            continue
        if before.st_uid != os.getuid() or before.st_mode & 0o022:
            return None, "UNSAFE_OWNERSHIP_OR_MODE_NOT_READ"
        if todo and not stat.S_ISDIR(before.st_mode):
            return None, "NON_DIRECTORY_COMPONENT"
        resolved.append(part)
    return root.joinpath(*resolved), "INTERNAL_ALIAS" if links else "DIRECT_PATH"


def directory_observation(root, relative, list_entries=True):
    path, status = confined_path(root, relative)
    result = {"path": relative, "pathStatus": status}
    if path is None:
        return result
    if not stat.S_ISDIR(path.lstat().st_mode):
        result["status"] = "NOT_A_DIRECTORY"
        return result
    result["status"] = "DIRECTORY_PRESENT_NOT_APPROVED"
    if list_entries:
        counts = {"directories": 0, "linksNotFollowed": 0, "regularFiles": 0, "other": 0}
        examined = 0
        truncated = False
        with os.scandir(path) as entries:
            for entry in entries:
                if examined == 2048:
                    truncated = True
                    break
                mode = entry.stat(follow_symlinks=False).st_mode
                key = ("linksNotFollowed" if stat.S_ISLNK(mode) else
                       "directories" if stat.S_ISDIR(mode) else
                       "regularFiles" if stat.S_ISREG(mode) else "other")
                counts[key] += 1
                examined += 1
        result.update(entryTypesExamined=counts, entryCountExamined=examined, truncated=truncated)
    else:
        result["storeContents"] = "NOT_ENUMERATED"
    return result


def package_metadata(root, relative):
    path, status = confined_path(root, relative)
    result = {"lookup": relative, "pathStatus": status}
    if path is None:
        return result
    st = path.lstat()
    if not stat.S_ISREG(st.st_mode):
        result["status"] = "NOT_REGULAR_METADATA"
        return result
    if st.st_nlink != 1:
        result["status"] = "SHARED_METADATA_NOT_READ"
        return result
    # Only package metadata under dependency trees or workspace library/artifact
    # directories is eligible. No credentials, config, package code or scripts are read.
    rel = path.relative_to(root).as_posix()
    if (not rel.startswith("source/") or not rel.endswith("/package.json") or
            not ("/node_modules/" in rel or rel.startswith(("source/lib/", "source/artifacts/")))):
        result["status"] = "NON_DEPENDENCY_TARGET_NOT_READ"
        return result
    raw = regular_bytes(path, 1024**2)
    data = json.loads(raw)
    name, version = data.get("name"), data.get("version")
    if (not isinstance(name, str) or len(name) > 150 or not PACKAGE.fullmatch(name) or
            not isinstance(version, str) or not re.fullmatch(r"[A-Za-z0-9_.+-]{1,100}", version)):
        result["status"] = "UNSUPPORTED_PACKAGE_METADATA"
        return result
    result.update(status="PACKAGE_METADATA_PRESENT_NOT_QUALIFIED", packageName=name,
                  version=version, metadataSha256=digest(raw))
    return result


def inspect(root, expected, folder):
    validate_expected(expected)
    if not re.fullmatch(r"GuardianPosseHub-isolated-build\.[A-Za-z0-9]+", folder):
        raise ValueError("invalid retained folder")
    import platform
    if platform.system() != "Darwin" or platform.machine() != "arm64" or os.getuid() == 0:
        raise ValueError("native non-root Mac required")
    root = directory(root)
    if root.name != folder or root.stat().st_uid != os.getuid() or root.stat().st_mode & 0o077:
        raise ValueError("wrong or non-private retained build")
    source, raw, build, rows = retained_records(root, expected["sourceCommit"])
    for record, field in zip(RECORDS, ("retainedBuildReceiptSha256",
                                     "artifactInventorySha256", "postbuildSourceInventorySha256")):
        if digest(raw[record]) != expected[field]:
            raise ValueError("retained evidence mismatch")
    if build["artifactCount"] != expected["artifactCount"] or len(rows) != expected["copiedInventoriedFileCount"]:
        raise ValueError("retained count mismatch")
    locations = [directory_observation(root, "source/" + relative) for relative in
                 ("node_modules", "artifacts/api-server/node_modules",
                  "lib/nucleus-sdk/node_modules", "node_modules/.pnpm")]
    locations.append(directory_observation(root, "pnpm-store", list_entries=False))
    packages = []
    for manifest in MANIFESTS:
        if manifest not in rows:
            packages.append({"manifest": manifest, "status": "NOT_IN_RETAINED_INVENTORY"})
            continue
        # A manifest must still match its inventoried bytes when read.
        data_raw = regular_bytes(source / manifest, 1024**2)
        if digest(data_raw) != rows[manifest]["sha256"]:
            raise ValueError("changed dependency declarations")
        data = json.loads(data_raw)
        declared = {}
        for field in ("dependencies", "optionalDependencies", "peerDependencies"):
            values = data.get(field, {})
            if not isinstance(values, dict):
                raise ValueError("invalid dependency declarations")
            for name in values:
                if not isinstance(name, str) or len(name) > 150 or not PACKAGE.fullmatch(name):
                    raise ValueError("unsafe dependency name")
                declared.setdefault(name, []).append(field)
        if len(declared) > 100:
            raise ValueError("declaration report bound exceeded")
        parent = Path(manifest).parent
        lookup_dirs = ["source/" + (p / "node_modules").as_posix()
                       for p in (parent, *parent.parents)]
        observed = []
        for name, kinds in sorted(declared.items()):
            lookups = [package_metadata(root, base + "/" + name + "/package.json")
                       for base in lookup_dirs]
            observed.append({"package": name, "declarationKinds": kinds, "lookups": lookups})
        packages.append({"manifest": manifest, "packages": observed})
    # Uninventoried dependency metadata is availability evidence only. It is not
    # pinned release input, and mutable package trees are not attested here.
    _, after, _, _ = retained_records(root, expected["sourceCommit"])
    if raw != after:
        raise ValueError("retained records changed during inspection")
    return {
        "schema": "gp.mac-hub.retained-dependency-review.v1",
        "status": "RETAINED_AVAILABILITY_INSPECTED_NOT_APPROVED",
        "retainedBuildFolder": folder, "sourceCommit": expected["sourceCommit"],
        "retainedBuildReceiptSha256": expected["retainedBuildReceiptSha256"],
        "artifactCount": build["artifactCount"], "locations": locations, "declaredPackages": packages,
        "scope": "ONE_RETAINED_BUILD_ONLY_NO_GLOBAL_CACHE_SCAN",
        "runtimeDependencyClosure": "NOT_ESTABLISHED_METADATA_AVAILABILITY_ONLY",
        "dependencyInputApproval": "NOT_GRANTED", "nativeTools": "NOT_INSPECTED_OR_STAGED",
        "writeScope": "NO_APPLICATION_FILES_WRITTEN",
        "packagesExecuted": False, "outsideBuildLinksFollowed": False,
        "dependenciesCopied": False, "dependenciesInstalled": False,
        "keychainAccessed": False, "signingPerformed": False, "buildPerformed": False,
        "appExecuted": False, "servicesChanged": False, "networkRequested": False,
        "installed": False, "published": False, "releaseReady": False,
    }
