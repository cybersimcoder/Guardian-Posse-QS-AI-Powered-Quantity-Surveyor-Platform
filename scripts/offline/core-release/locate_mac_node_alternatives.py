"""Bounded metadata locator, never runtime selection or executable qualification."""
from collections import deque
import os
from pathlib import Path
import platform
import re
import stat

from review_mac_node_prerequisites import Refusal, error_code, metadata

MAX_ENTRIES = 24
VERSION = re.compile(r"v?[0-9]{1,3}\.[0-9]{1,4}\.[0-9]{1,4}")


class Scope:
    def __init__(self, home):
        self.home = home
        self.managers = (
            (home / ".nvm/versions/node", "bin/node"),
            (home / ".local/share/fnm/node-versions", "installation/bin/node"),
            (home / "Library/Application Support/fnm/node-versions", "installation/bin/node"),
            (home / ".volta/tools/image/node", "bin/node"),
        )
        self.roots = (Path("/opt/homebrew"), Path("/usr/local"),
                      *(root for root, _ in self.managers))

    def allowed(self, path):
        return any(path == root or path in root.parents or root in path.parents for root in self.roots)

    def label(self, path):
        if not self.allowed(path):
            return "WITHHELD_OUTSIDE_LOCATOR_SCOPE"
        if path == self.home:
            return "~"
        if self.home in path.parents:
            return "~/" + str(path.relative_to(self.home))
        if path in self.home.parents and str(path) not in ("/", "/Users"):
            return "HOME_ANCESTOR"
        return str(path)

    def resolve(self, path, links):
        pending, resolved, steps = deque(path.parts[1:]), Path("/"), 0
        while pending:
            steps += 1
            if steps > 160:
                raise Refusal("PATH_COMPONENT_BOUND")
            part = pending.popleft()
            if part in ("", "."):
                continue
            if part == "..":
                resolved = resolved.parent
                continue
            current = resolved / part
            if not self.allowed(current):
                raise Refusal("OUTSIDE_LOCATOR_SCOPE_NOT_INSPECTED")
            if len(part) > 160 or not re.fullmatch(r"[\w .+@-]+", part):
                raise Refusal("NONSTANDARD_COMPONENT_NOT_INSPECTED")
            info = current.lstat()
            if stat.S_ISLNK(info.st_mode):
                if len(links) >= 16:
                    raise Refusal("SYMLINK_BOUND")
                text = os.readlink(current)
                if len(text) > 1024:
                    raise Refusal("SYMLINK_TEXT_BOUND")
                target = Path(text)
                combined = target if target.is_absolute() else current.parent / target
                # Normalize dot segments before deciding whether link text is safe to return.
                normalized = Path(os.path.normpath(combined))
                links.append({"at": self.label(current), "target": self.label(normalized)})
                pending.extendleft(reversed(target.parts[1:] if target.is_absolute() else target.parts))
                if target.is_absolute():
                    resolved = Path("/")
            else:
                resolved = current
        return resolved


def candidate(scope, path, label, uid):
    row = {"location": scope.label(path), "versionLabelOnly": label, "links": [],
           "phase": "RESOLVE_CANDIDATE_METADATA", "regularFileObserved": None,
           "runtimeQualified": False}
    try:
        resolved = scope.resolve(path, row["links"])
        info = resolved.lstat()
        row.update(resolvedTarget=scope.label(resolved), target=metadata(info, uid),
                   regularFileObserved=stat.S_ISREG(info.st_mode),
                   executeBitsPresent=bool(info.st_mode & 0o111))
        row["phase"] = "ANCESTOR_METADATA"
        unsafe = []
        for ancestor in (resolved, *resolved.parents):
            st = ancestor.lstat()
            if stat.S_ISLNK(st.st_mode) or st.st_uid not in (0, uid) or st.st_mode & 0o022:
                unsafe.append({"path": scope.label(ancestor), **metadata(st, uid)})
        row["unsafeOwnerModeOrChangedPathObservations"] = unsafe
        row["singleLinkObserved"] = info.st_nlink == 1
        row["phase"], row["reason"] = "OBSERVATION_FINISHED", "METADATA_ONLY_NOT_A_RUNTIME_CHECK"
    except Exception as error:
        row["reason"] = error_code(error)
        if isinstance(error, OSError) and error.errno in (2, 20):
            row["regularFileObserved"] = False
    return row


def inspect():
    if platform.system() != "Darwin" or platform.machine() != "arm64" or os.getuid() == 0:
        raise Refusal("NON_ROOT_APPLE_SILICON_HOST_REQUIRED")
    home = Path.home()
    # This locator is deliberately narrower than arbitrary custom home/symlink discovery.
    if not home.is_absolute() or ".." in home.parts:
        raise Refusal("HOME_SCOPE_UNSUPPORTED")
    scope, uid = Scope(home), os.getuid()
    candidates = [
        candidate(scope, Path(prefix) / "opt" / name / "bin/node", name, uid)
        for prefix in ("/opt/homebrew", "/usr/local")
        for name in ("node", "node@22", "node@24", "node@26")
    ]
    roots = []
    for root, suffix in scope.managers:
        row = {"location": scope.label(root), "phase": "ENUMERATION_ROOT_METADATA",
               "links": [], "entriesExamined": 0, "unreturnedNonVersionNames": 0,
               "entryLimitReached": False, "enumerationComplete": False}
        roots.append(row)
        try:
            resolved = scope.resolve(root, row["links"])
            # Never list a link-redirected manager root or an unsafe/shared tree.
            if resolved != root:
                raise Refusal("ALIASED_ENUMERATION_ROOT_NOT_LISTED")
            for ancestor in (root, *root.parents):
                st = ancestor.lstat()
                if (not stat.S_ISDIR(st.st_mode) or st.st_uid not in (0, uid) or
                        st.st_mode & 0o022):
                    raise Refusal("UNSAFE_ENUMERATION_ANCESTRY_NOT_LISTED")
            row["phase"] = "BOUNDED_VERSION_NAME_LIST"
            names = []
            with os.scandir(root) as entries:
                for entry in entries:
                    row["entriesExamined"] += 1
                    if row["entriesExamined"] > MAX_ENTRIES:
                        row["entryLimitReached"] = True
                        break
                    if VERSION.fullmatch(entry.name):
                        names.append(entry.name)
                    else:
                        row["unreturnedNonVersionNames"] += 1
                else:
                    row["enumerationComplete"] = True
            # Sort only the bounded sample, never the whole directory.
            for name in sorted(names):
                candidates.append(candidate(scope, root / name / suffix, name, uid))
            row["phase"], row["reason"] = "OBSERVATION_FINISHED", "BOUNDED_NAMES_OBSERVED"
        except Exception as error:
            row["reason"] = error_code(error)
    return {
        "schema": "gp.mac-hub.node-alternative-locator.v1",
        "status": "ALTERNATIVE_NODE_METADATA_OBSERVED_NOT_QUALIFIED",
        "context": "FOLLOW_UP_TO_Z5LE81_NODE_PREREQUISITE_REFUSAL",
        "fixedAliasCount": 8, "managerRoots": roots, "candidates": candidates,
        "regularFileCandidateCount": sum(row["regularFileObserved"] is True for row in candidates),
        "candidateCountLimit": 104, "versionNameLimitPerRoot": MAX_ENTRIES,
        "maximumDirectoryEntriesExaminedPerRoot": MAX_ENTRIES + 1,
        "exhaustiveSearch": False, "candidateSelected": False,
        "limitations": [
            "path labels do not establish executable version or association with a retained build",
            "metadata only; no architecture/header, effective-execute, startup or byte qualification",
            "unsafe or redirected manager roots are not listed; truncated samples remain incomplete",
            "no arbitrary PATH, project, disk, package-cache or custom-location search",
            "a Homebrew alternative may retain the same group-writable Cellar ancestor",
            "original parser failure phase and complete runtime dependency closure remain unknown",
        ],
        "nodeExecuted": False, "parserExecuted": False, "executableBytesRead": 0,
        "retainedBuildRead": False, "appStageRead": False, "dependenciesInstalled": False,
        "dependenciesCopied": False, "runtimeCopied": False, "permissionsChanged": False,
        "linksChanged": False, "keychainAccessed": False, "signingPerformed": False,
        "networkRequested": False, "servicesChanged": False, "releaseReady": False,
        "writeScope": "NO_APPLICATION_FILES_WRITTEN",
    }
