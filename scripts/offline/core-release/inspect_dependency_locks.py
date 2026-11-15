"""Read-only, bounded comparison of the stopped Mac preparation's lock metadata."""
import base64
import hashlib
import json
import os
from pathlib import Path
import platform
import re
import stat

ATTEMPT = "GuardianPosse-production-dependencies-modecopy.ccbab141b6e1"
BUILD = "GuardianPosseHub-isolated-build.v8Lsk5"
SOURCE = "ccbab141b6e1101fefea2924ebe296e42d53d053"
BUILD_PIN = "a58a7ae59100f8903fd6ca1247e044149bd5a66f636b93acfd234701fed35075"
HANDOFF_PIN = "1158d3fba4076f9c5f6706548eb2df13783b177459a5bca9c853b4d047185eaf"
ORIGINAL_GIT_LOCK = "5474bdf35847b555f1acc338aa45f3b044461b4aa80d74c2f05733d403b4892d"
CANDIDATE = ATTEMPT + "/candidate"
WORK = CANDIDATE + "/dependency-candidate/work"
VERSION = r"[0-9]+\.[0-9]+\.[0-9]+(?:[-+][A-Za-z0-9.-]+)?"


class Refusal(Exception):
    pass


def need(ok, reason):
    if not ok:
        raise Refusal(reason)


def semantic(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def integrity(value):
    if not isinstance(value, str) or not value.startswith("sha512-"):
        return False
    try:
        return len(base64.b64decode(value[7:], validate=True)) == 64
    except ValueError:
        return False


def package_membership(raw, packages):
    """Deliberately limited PNPM 9 packages-map reader, never a YAML evaluator."""
    unsupported = {"status": "UNSUPPORTED_LOCK_LAYOUT", "packages": []}
    try:
        text = raw.decode("utf-8")
        lines = text.splitlines()
        if len(lines) > 500000 or any(len(line) > 65536 or "\t" in line for line in lines):
            return unsupported
        versions = re.findall(r"^lockfileVersion: ['\"]?([0-9.]+)['\"]?\s*$", text, re.M)
        if versions != ["9.0"] or lines.count("packages:") != 1:
            return unsupported
        start = lines.index("packages:") + 1
        blocks, key, body = [], None, []
        for line in lines[start:]:
            if line and not line.startswith(" ") and not line.startswith("#"):
                break
            if line.startswith("  ") and not line.startswith("   ") and line.strip():
                if not line.endswith(":") or line.strip().startswith(("<<:", "?", "!", "&", "*")):
                    return unsupported
                if key is not None:
                    blocks.append((key, body))
                key, body = line[2:-1], []
                if key.startswith("'") and key.endswith("'"):
                    key = key[1:-1].replace("''", "'")
                elif key.startswith('"') and key.endswith('"'):
                    key = json.loads(key)
                elif key.startswith(("'", '"')) or key.endswith(("'", '"')):
                    return unsupported
            elif key is not None:
                body.append(line)
        if key is not None:
            blocks.append((key, body))
        result = []
        for pkg in packages:
            rows, seen, malformed = [], set(), False
            for key, body in blocks:
                if not isinstance(key, str) or not key.startswith(pkg["name"] + "@"):
                    continue
                suffix = key[len(pkg["name"]) + 1:]
                match = re.fullmatch("(" + VERSION + r")(?:\([^()\r\n]*\))*", suffix)
                if match is None or key in seen:
                    malformed = True
                    continue
                seen.add(key)
                pins = []
                for n, line in enumerate(body):
                    if re.match(r"^    resolution:\s*\{", line):
                        m = re.fullmatch(r"    resolution: \{integrity: (['\"]?)(sha512-[A-Za-z0-9+/=]+)\1\}", line)
                        if m:
                            pins.append(m[2])
                    elif line == "    resolution:":
                        for following in body[n + 1:]:
                            if following.strip() and not following.startswith("      "):
                                break
                            m = re.fullmatch(r"      integrity: (['\"]?)(sha512-[A-Za-z0-9+/=]+)\1", following)
                            if m:
                                pins.append(m[2])
                known = len(pins) == 1 and integrity(pins[0])
                rows.append({"version": match[1], "integrityRecordedAndSupported": known,
                             "integrityMatchesPriorPublicArchive": pins[0] == pkg["registryIntegrity"] if known else None})
            if len(rows) > 25:
                return {"status": "TARGETED_VERSION_LIMIT", "packages": []}
            expected = [r for r in rows if r["version"] == pkg["version"]]
            result.append({"name": pkg["name"], "observedVersion": pkg["version"],
                           "status": "UNSUPPORTED_OR_DUPLICATE_TARGET_ENTRY" if malformed else "PACKAGES_MEMBERSHIP_ONLY",
                           "versions": rows,
                           "observedVersionPresent": None if malformed else bool(expected),
                           "observedIntegrityMatches": (all(r["integrityMatchesPriorPublicArchive"] is True for r in expected)
                                                        if expected and not malformed and
                                                        all(r["integrityRecordedAndSupported"] for r in expected) else None)})
        return {"status": "TARGETED_PNPM_9_PACKAGES_SCAN_COMPLETED", "packages": result,
                "membershipProvesSelectedDependencyGraph": False}
    except (ValueError, TypeError, UnicodeError, RecursionError, MemoryError):
        return unsupported


class Reader:
    def __init__(self, home):
        self.home, self.total, self.snapshots = Path(home), 0, []
        need(self.home.is_absolute() and self.home.resolve() == self.home, "REAL_HOME_REQUIRED")

    @staticmethod
    def identity(s):
        return (s.st_dev, s.st_ino, s.st_size, s.st_mode, s.st_mtime_ns, s.st_ctime_ns)

    def parents(self, rel):
        need(isinstance(rel, str) and len(rel) < 1024 and not rel.startswith("/") and
             not re.search(r"[\\\x00-\x1f\x7f]", rel) and
             all(x not in ("", ".", "..") for x in rel.split("/")), "UNSAFE_METADATA_PATH")
        parent = self.home
        for part in [None, *rel.split("/")[:-1]]:
            if part is not None:
                parent /= part
            s = parent.lstat()
            need(stat.S_ISDIR(s.st_mode) and s.st_uid == os.getuid() and not s.st_mode & 0o022,
                 "UNSAFE_METADATA_PARENT")

    def read(self, rel, pin=None, limit=32 * 1024**2):
        self.parents(rel)
        file = self.home / rel
        before = file.lstat()
        need(stat.S_ISREG(before.st_mode) and before.st_uid == os.getuid() and
             not before.st_mode & 0o022 and before.st_size <= limit, "UNSAFE_METADATA_FILE")
        self.total += before.st_size
        need(self.total <= 256 * 1024**2 and len(self.snapshots) < 64, "LOCK_INSPECTION_BUDGET")
        fd = os.open(file, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
        try:
            need(self.identity(os.fstat(fd)) == self.identity(before), "METADATA_REPLACED")
            chunks, count = [], 0
            while True:
                raw = os.read(fd, 65536)
                if not raw:
                    break
                count += len(raw)
                need(count <= before.st_size, "METADATA_GREW")
                chunks.append(raw)
            need(count == before.st_size and self.identity(os.fstat(fd)) ==
                 self.identity(before) == self.identity(file.lstat()), "METADATA_CHANGED")
        finally:
            os.close(fd)
        raw = b"".join(chunks)
        digest = hashlib.sha256(raw).hexdigest()
        need(pin is None or digest == pin, "METADATA_PIN_MISMATCH")
        self.snapshots.append((rel, self.identity(before)))
        return raw, digest

    def metadata(self, rel, pin=None):
        raw, digest = self.read(rel, pin)
        return json.loads(raw), digest

    def finish(self):
        for rel, identity in self.snapshots:
            self.parents(rel)
            need(self.identity((self.home / rel).lstat()) == identity, "METADATA_CHANGED_DURING_COMPARISON")


def inspect(home, packages, *, native_check=True):
    report = {
        "schema": "gp.mac-hub.read-only-dependency-locks.v1",
        "status": "READ_ONLY_LOCK_COMPARISON_NOT_COMPLETED",
        "preparationBlockerRemains": "DEPLOYMENT_LOCK_BINDING_REVIEW_REQUIRED",
        "blockerCleared": False, "releaseReady": False,
        "evidenceBasis": "HASH_BOUND_OPERATOR_OBSERVATIONS_NOT_HOST_ATTESTATION",
        "thisInspection": {"outputWritten": False, "packageManagerExecuted": False,
                           "applicationExecuted": False, "networkRequested": False,
                           "servicesChanged": False, "signingPerformed": False},
        "locks": [], "deployedPackageManifests": [],
        "comparisonScope": "EIGHT_OBSERVED_PACKAGES_NOT_COMPLETE_DEPENDENCY_GRAPH",
    }
    try:
        need(not native_check or (platform.system() == "Darwin" and os.getuid() != 0),
             "NON_ROOT_MAC_REQUIRED")
        need(isinstance(packages, list) and 0 < len(packages) <= 8, "BOUNDED_PUBLIC_PACKAGE_SCOPE_REQUIRED")
        need(len({p["name"] for p in packages}) == len(packages), "DUPLICATE_PUBLIC_PACKAGE_SCOPE")
        for p in packages:
            need(re.fullmatch(r"(?:@[a-z0-9._-]+/)?[a-z0-9._-]+", p["name"]) and
                 re.fullmatch(VERSION, p["version"]) and integrity(p["registryIntegrity"]) and
                 re.fullmatch(r"[a-f0-9]{64}", p["manifestSha256"]), "PUBLIC_PACKAGE_SCOPE_INVALID")
        reader = Reader(home)
        outer, _ = reader.metadata(ATTEMPT + "/mode-copy-handoff-receipt.json", HANDOFF_PIN)
        producer, _ = reader.metadata(CANDIDATE + "/copy-mode-preparation-receipt.json")
        downstream, _ = reader.metadata(CANDIDATE + "/dependency-candidate/dependency-bundle-receipt.json")
        need(semantic(producer) == semantic(outer["producerReceipt"]) and
             semantic(downstream) == semantic(producer["dependencyReceipt"]) and
             downstream["reason"] == producer["reason"] == "PRIVATE_KEY_CONTENT_REFUSED" and
             producer["sourceCommit"] == SOURCE and producer["buildReceiptSha256"] == BUILD_PIN,
             "STOPPED_RECEIPT_BINDING_MISMATCH")
        transition, _ = reader.metadata(CANDIDATE + "/compiled-cli-copy-transformation.json",
                                        producer["copyTransformationSha256"])
        need(producer["transformations"] == [transition] and transition["sourceCommit"] == SOURCE and
             transition["buildReceiptSha256"] == BUILD_PIN and transition["path"] != "pnpm-lock.yaml",
             "COPY_TRANSFORMATION_BINDING_MISMATCH")
        build, _ = reader.metadata(BUILD + "/build-receipt.json", BUILD_PIN)
        need(build["sourceCommit"] == SOURCE and build["status"] == "NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED",
             "RETAINED_BUILD_IDENTITY_MISMATCH")
        post, _ = reader.metadata(BUILD + "/postbuild-source-inventory.json", build["postbuildSourceInventorySha256"])
        inputs, _ = reader.metadata(CANDIDATE + "/copy-input-inventory.json", transition["inputInventorySha256"])
        need(isinstance(post, list) and len(post) <= 100000 and
             inputs["schema"] == "gp.compiled-cli-copy-input-inventory.v1" and
             isinstance(inputs["rows"], list) and len(inputs["rows"]) <= 100000, "BOUNDED_LOCK_INVENTORIES_REQUIRED")
        old = [r for r in post if r.get("path") == "pnpm-lock.yaml"]
        copied = [r for r in inputs["rows"] if r.get("path") == "pnpm-lock.yaml"]
        need(len(old) == len(copied) == 1 and old[0]["mode"] in ("100644", "100755") and
             copied[0].get("link") is None and old[0]["sha256"] == copied[0]["sha256"] and
             old[0]["bytes"] == copied[0]["size"], "LOCK_INVENTORY_BINDING_MISMATCH")
        expected = old[0]["sha256"]
        need(re.fullmatch(r"[a-f0-9]{64}", expected) is not None, "LOCK_ROW_HASH_REQUIRED")
        report.update(receiptAndInventoryBindingsMatched=True,
                      expectedRetainedRootLockSha256=expected,
                      expectedRetainedRootLockMatchesOriginalGit=expected == ORIGINAL_GIT_LOCK,
                      originalGitSourceLockSha256=ORIGINAL_GIT_LOCK)
        locations = [
            ("retained_build_root", BUILD + "/source/pnpm-lock.yaml", True),
            ("normalized_copy_root", CANDIDATE + "/normalized-build-source/pnpm-lock.yaml", True),
            ("working_source_root", WORK + "/source/pnpm-lock.yaml", True),
            ("deployment_root", WORK + "/deployment/pnpm-lock.yaml", False),
            ("deployment_modules", WORK + "/deployment/node_modules/.pnpm/lock.yaml", False),
        ]
        for label, rel, required in locations:
            entry = {"role": label, "relativePath": rel, "required": required}
            report["locks"].append(entry)
            try:
                raw, digest = reader.read(rel)
            except FileNotFoundError:
                entry["status"] = "MISSING"
                need(not required, "REQUIRED_LOCK_MISSING")
                continue
            entry.update(status="READ_CURRENT_LOCK_METADATA", bytes=len(raw), sha256=digest,
                         matchesBoundRetainedRoot=digest == expected,
                         matchesOriginalGitSource=digest == ORIGINAL_GIT_LOCK,
                         historicalByteBinding="BOUND_INVENTORY_EXPECTED_ROOT" if required else "CURRENT_DEPLOYMENT_OBSERVATION_ONLY")
            if required:
                need(digest == expected and len(raw) == old[0]["bytes"], "ROOT_LOCK_BYTES_DIFFER_FROM_BOUND_INVENTORY")
            entry["packageMembership"] = package_membership(raw, packages)
        for p in packages:
            _, digest = reader.read(WORK + "/deployment/node_modules/" + p["name"] + "/package.json",
                                    limit=2 * 1024**2)
            report["deployedPackageManifests"].append({
                "name": p["name"], "priorObservedVersion": p["version"], "currentSha256": digest,
                "matchesPriorPublicPackageObservation": digest == p["manifestSha256"]})
        reader.finish()
        report.update(status="READ_ONLY_LOCK_COMPARISON_COMPLETED_NO_AUTHORITY_CHANGE",
                      metadataBytesRead=reader.total, metadataFilesRead=len(reader.snapshots),
                      requiredRootLocksMatchedBoundInventory=True,
                      presentDeploymentLocks=sum(x.get("status") == "READ_CURRENT_LOCK_METADATA"
                                                 for x in report["locks"] if not x["required"]),
                      allPresentLocksHaveSupportedMembership=all(
                          x["packageMembership"]["status"] == "TARGETED_PNPM_9_PACKAGES_SCAN_COMPLETED" and
                          all(p["status"] == "PACKAGES_MEMBERSHIP_ONLY" for p in x["packageMembership"]["packages"])
                          for x in report["locks"] if "packageMembership" in x),
                      allObservedManifestHashesMatch=all(
                          p["matchesPriorPublicPackageObservation"] for p in report["deployedPackageManifests"]),
                      fullDependencyGraphVerified=False, observedMetadataUnchangedDuringReads=True)
    except (Refusal, OSError, ValueError, KeyError, TypeError, AttributeError,
            RecursionError, MemoryError, KeyboardInterrupt) as error:
        report["reason"] = str(error) if isinstance(error, Refusal) else "READ_ONLY_LOCK_COMPARISON_REFUSED"
    return report
