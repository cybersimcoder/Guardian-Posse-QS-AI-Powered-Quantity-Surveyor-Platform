"""Bounded, data-only discovery for a later Mac dependency plan."""
import hashlib
import json
import os
from pathlib import Path
import platform
import re
import shlex
import stat
import time


class Refusal(Exception):
    pass


def need(value, reason):
    if not value:
        raise Refusal(reason)


def safe(value):
    need(isinstance(value, str) and 0 < len(value) < 1024 and
         not re.search(r"[\x00-\x1f\x7f\\]", value) and
         all(p not in ("", ".", "..") for p in value.split("/")) and
         not value.startswith("/") and len(value.split("/")) <= 64,
         "UNSAFE_RELATIVE_INPUT")
    return value


def inspect(home, config, *, native_check=True):
    report = {
        "schema": "gp.mac-hub.production-input-discovery.v1",
        "status": "INPUT_DISCOVERY_STOPPED", "releaseReady": False,
        "filesWritten": False, "networkRequested": False, "payloadExecuted": False,
        "nodeExecuted": False, "gitExecuted": False, "packageManagerExecuted": False,
        "keychainAccessed": False, "signingPerformed": False, "servicesChanged": False,
        "sourceCandidates": [], "nodeCandidates": [], "pnpmCandidates": [],
        "blockers": [], "limitations": [
            "Discovery is not the maintained producer's full plan or execution approval.",
            "Git HEAD is read as data; index cleanliness, hidden flags and Git configuration are not verified.",
            "Compiled outputs are not rehashed here; the later producer must reverify them.",
            "Receipt hashes calculated here identify observed bytes, not independent host attestation.",
            "No runtime, syntax, import, native ABI, service or signing qualification is performed.",
            "Search is bounded to HOME children and one additional GP/source/review folder level.",
            "A trusted idle host is assumed; this does not defeat hostile same-user modification.",
        ],
    }
    try:
        need(not native_check or (platform.system() == "Darwin" and
             platform.machine() == "arm64" and os.getuid() != 0), "NON_ROOT_ARM64_MAC_REQUIRED")
        home = Path(home)
        need(home.is_absolute() and home.resolve() == home, "REAL_HOME_REQUIRED")
        uid, deadline, total = os.getuid(), time.monotonic() + 300, 0
        observations = {}

        def identity(s):
            return (s.st_dev, s.st_ino, s.st_size, s.st_mtime_ns, s.st_ctime_ns,
                    s.st_mode, s.st_uid, s.st_nlink)

        def directory(p):
            s = p.lstat()
            need(stat.S_ISDIR(s.st_mode) and s.st_uid in (0, uid) and
                 not s.st_mode & 0o022, "UNSAFE_DIRECTORY")
            return s

        directory(home)

        def parent_chain(name):
            p = home
            parents = {p: identity(directory(p))}
            for part in safe(name).split("/")[:-1]:
                p /= part
                parents[p] = identity(directory(p))
            return parents

        def read(name, pin=None, capture=False, limit=256 * 1024**2):
            nonlocal total
            need(time.monotonic() <= deadline, "DISCOVERY_DEADLINE")
            parents = parent_chain(name)
            p = home / name
            before = p.lstat()
            need(stat.S_ISREG(before.st_mode) and before.st_uid == uid and
                 before.st_nlink == 1 and not before.st_mode & 0o022 and
                 0 <= before.st_size <= limit, "UNSAFE_REGULAR_INPUT")
            total += before.st_size
            need(total <= 4 * 1024**3, "TOTAL_READ_LIMIT")
            fd = os.open(p, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
            chunks, digest, count = [], hashlib.sha256(), 0
            try:
                need(identity(os.fstat(fd)) == identity(before), "INPUT_REPLACED")
                while True:
                    need(time.monotonic() <= deadline, "DISCOVERY_DEADLINE")
                    chunk = os.read(fd, 1024 * 1024)
                    if not chunk:
                        break
                    count += len(chunk)
                    need(count <= before.st_size, "INPUT_GREW")
                    digest.update(chunk)
                    if capture:
                        chunks.append(chunk)
                need(count == before.st_size and identity(os.fstat(fd)) == identity(before)
                     and identity(p.lstat()) == identity(before), "INPUT_CHANGED")
            finally:
                os.close(fd)
            for parent, old in parents.items():
                need(identity(directory(parent)) == old, "PARENT_CHANGED")
            pin_now = digest.hexdigest()
            need(pin is None or pin_now == pin, "INPUT_HASH_MISMATCH")
            observations[name] = identity(before)
            return b"".join(chunks), pin_now, count, before.st_mode

        def data(name, pin=None):
            raw, digest, _, _ = read(name, pin, True, 32 * 1024**2)
            return json.loads(raw), digest

        policy, node_policy, review = config["policy"], config["nodePolicy"], config["pnpmReview"]
        need(policy["approval"] == "OPERATOR_APPROVED_DEPENDENCY_PREPARATION_ONLY" and
             policy["releaseReady"] is False and policy["nativeCompatibility"] == "NOT_QUALIFIED",
             "EXACT_APPROVED_POLICY_REQUIRED")
        stage = safe(config["stageName"])
        need(re.fullmatch(r"GuardianPosseHub-isolated-build\.[A-Za-z0-9]+", stage),
             "EXACT_STAGE_REQUIRED")
        receipt, _ = data(stage + "/build-receipt.json", policy["buildReceiptSha256"])
        need(receipt["sourceCommit"] == policy["sourceCommit"] and
             receipt["status"] == "NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED" and
             receipt["sourceInventorySha256"] == policy["sourceInventorySha256"],
             "BUILD_POLICY_MISMATCH")
        original, _ = data(stage + "/source-inventory.json", policy["sourceInventorySha256"])
        need(isinstance(original, list) and 0 < len(original) <= 100000, "SOURCE_ROW_LIMIT")
        rows = {}
        for row in original:
            name = safe(row["path"])
            need(name not in rows and re.fullmatch(r"[a-f0-9]{64}", row["sha256"]) and
                 type(row["bytes"]) is int and 0 <= row["bytes"] <= 256 * 1024**2 and
                 row["mode"] in ("100644", "100755", "120000"), "INVALID_SOURCE_ROW")
            rows[name] = row
        need(set(policy["sourceFiles"]).issubset(rows), "SOURCE_POLICY_FILES_MISSING")

        def checkout_head(root):
            raw = read(root + "/.git/HEAD", capture=True, limit=4096)[0].decode().strip()
            if re.fullmatch(r"[a-f0-9]{40}", raw):
                return raw
            need(raw.startswith("ref: refs/"), "UNSUPPORTED_HEAD")
            ref = safe(raw[5:])
            try:
                return read(root + "/.git/" + ref, capture=True, limit=4096)[0].decode().strip()
            except FileNotFoundError:
                packed = read(root + "/.git/packed-refs", capture=True, limit=4 * 1024**2)[0]
                for line in packed.decode().splitlines():
                    if line.endswith(" " + ref):
                        return line.split(" ", 1)[0]
                raise Refusal("HEAD_REFERENCE_NOT_FOUND")

        scanned = 0
        homes = []
        with os.scandir(home) as entries:
            for entry in entries:
                scanned += 1
                need(scanned <= 3000, "HOME_ENTRY_LIMIT")
                if (not entry.name.startswith(".") and entry.name != "GuardianPosseHub" and
                    not entry.name.startswith(("GuardianPosseHub-isolated-build.",
                                               "GuardianPosse-Node-")) and
                        entry.is_dir(follow_symlinks=False)):
                    homes.append(entry.name)
        roots = list(homes)
        for root in homes:
            if re.match(r"(?i)^(guardian|gp[-_]|source|review)", root):
                try:
                    directory(home / root)
                    with os.scandir(home / root) as entries:
                        for entry in entries:
                            scanned += 1
                            need(scanned <= 6000, "DISCOVERY_ENTRY_LIMIT")
                            if (not entry.name.startswith(".") and entry.name not in
                                ("node_modules", "GuardianPosseHub") and
                                    entry.is_dir(follow_symlinks=False)):
                                roots.append(root + "/" + entry.name)
                except (OSError, Refusal) as error:
                    if isinstance(error, Refusal) and str(error) == "DISCOVERY_ENTRY_LIMIT":
                        report["searchTruncated"] = True
                        report["blockers"].append("DISCOVERY_SEARCH_LIMIT_REACHED")
                        break
                    # Do not enter inaccessible/private/writable unrelated folders.
                    continue
        matched = 0
        for root in sorted(set(roots)):
            try:
                directory(home / root)
                if not (home / root / ".git").exists():
                    continue
                if checkout_head(root) != policy["sourceCommit"]:
                    continue
                matched += 1
                if matched > 4:
                    report["searchTruncated"] = True
                    report["blockers"].append("MATCHING_CHECKOUT_LIMIT_REACHED")
                    break
                item = {"source": "~/" + root, "status": "SOURCE_CANDIDATE_STOPPED"}
                report["sourceCandidates"].append(item)
                for name, pin in policy["sourceFiles"].items():
                    read(root + "/" + safe(name), pin)
                for name, row in rows.items():
                    if row["mode"] == "120000":
                        need(name == "artifacts/guardian-qs/public/kojie-tools",
                             "UNAPPROVED_SOURCE_LINK")
                        parent_chain(root + "/" + name)
                        p = home / root / name
                        st = p.lstat()
                        need(stat.S_ISLNK(st.st_mode) and st.st_uid == uid and
                             os.readlink(p) == "../../kojie-tools/public" and
                             hashlib.sha256(os.readlink(p).encode()).hexdigest() == row["sha256"],
                             "SOURCE_LINK_CHANGED")
                    else:
                        _, _, size, mode = read(root + "/" + name, row["sha256"])
                        need(size == row["bytes"] and
                             bool(mode & 0o111) == (row["mode"] == "100755"),
                             "SOURCE_SIZE_OR_MODE_CHANGED")
                item.update(status="INVENTORIED_SOURCE_BYTES_MATCH_GIT_CLEANLINESS_NOT_CHECKED",
                            fileCountVerified=len(rows), gitCleanliness="NOT_CHECKED")
            except (OSError, Refusal, ValueError) as error:
                if report["sourceCandidates"] and report["sourceCandidates"][-1]["source"] == "~/" + root:
                    report["sourceCandidates"][-1]["reason"] = reason(error)
                # Candidate failures never trigger repair or stop other inputs.
                continue

        node_folders = sorted(home.glob("GuardianPosse-Node-build-runtime.*"))
        if len(node_folders) > 12:
            report["searchTruncated"] = True
            report["blockers"].append("NODE_CANDIDATE_LIMIT_REACHED")
        for folder in node_folders[:12]:
            item = {"runtimeFolder": "~/" + folder.name, "status": "NODE_CANDIDATE_STOPPED"}
            report["nodeCandidates"].append(item)
            try:
                value, pin = data(folder.name + "/qualification-receipt.json")
                need(value.get("schema") == "gp.mac-hub.private-build-node-qualification.v1" and
                     value.get("status") == "PRIVATE_NODE_AND_STATIC_API_REVIEW_COMPLETED_CLOSURE_REQUIRED" and
                     value.get("phase") == "FINISHED" and value.get("receiptWritten") is True and
                     value.get("nodeExecuted") is True and value.get("parserExecuted") is True and
                     value.get("syntheticFixturePassed") is True and
                     value.get("appleSignature", {}).get("strictVerificationPassed") is True and
                     value.get("executionPolicy") == node_policy and
                     value.get("privateRuntimeFolder") == "~/" + folder.name,
                     "SUCCESSFUL_APPROVED_NODE_RECORD_REQUIRED")
                _, _, size, _ = read(folder.name + "/node", node_policy["memberSha256"])
                need(size == node_policy["memberSize"], "NODE_SIZE_MISMATCH")
                item.update(status="APPROVED_NODE_BYTES_AND_RECORDED_QUALIFICATION_MATCH",
                            qualificationReceipt= "~/" + folder.name + "/qualification-receipt.json",
                            qualificationReceiptSha256=pin, nodeExecutedNow=False)
            except (OSError, Refusal, ValueError, KeyError, TypeError, AttributeError) as error:
                item["reason"] = reason(error)

        tools = {".cache/node/corepack/v1/pnpm/10.26.1"}
        try:
            raw = read(stage + "/build-tools/pnpm", capture=True, limit=8192)[0].decode()
            parts = shlex.split(raw.splitlines()[1])
            if parts[0] == "exec":
                for word in parts[1:]:
                    p = Path(word)
                    if p.is_absolute() and word.endswith("/bin/pnpm.cjs"):
                        tools.add(str(p.parent.parent.relative_to(home)))
        except (OSError, Refusal, ValueError, IndexError, UnicodeError):
            report["buildToolWrapperLocation"] = "NOT_RESOLVED_FROM_FIXED_DATA"
        for root in sorted(tools):
            item = {"toolRoot": "~/" + safe(root), "status": "PNPM_CANDIDATE_STOPPED"}
            report["pnpmCandidates"].append(item)
            try:
                parent_chain(root + "/member-placeholder")
                need(review["schema"] == "gp.pnpm-tool-review.v1" and
                     review["version"] == policy["pnpmVersion"] == "10.26.1" and
                     review["entry"] == "bin/pnpm.cjs", "REVIEWED_PNPM_REQUIRED")
                files = {safe(r["path"]): r for r in review["files"]}
                need(len(files) == len(review["files"]) and 0 < len(files) <= 2000,
                     "TOOL_REVIEW_LIMIT")
                dirs = {""}
                for name in files:
                    parts = name.split("/")
                    dirs.update("/".join(parts[:i]) for i in range(1, len(parts)))
                visited, seen, marker = 0, set(), False
                pending = [""]
                while pending:
                    rel = pending.pop()
                    directory(home / root / rel)
                    with os.scandir(home / root / rel) as entries:
                        for entry in entries:
                            visited += 1
                            need(visited <= 6000, "TOOL_ENTRY_LIMIT")
                            name = (rel + "/" if rel else "") + entry.name
                            st = entry.stat(follow_symlinks=False)
                            need(st.st_uid == uid and not st.st_mode & 0o7022, "UNSAFE_TOOL_MEMBER")
                            if stat.S_ISDIR(st.st_mode):
                                need(name in dirs, "EXTRA_TOOL_DIRECTORY")
                                pending.append(name)
                            elif name == ".corepack":
                                need(stat.S_ISREG(st.st_mode) and st.st_size <= 65536,
                                     "UNSAFE_COREPACK_METADATA")
                                marker = True
                            else:
                                need(stat.S_ISREG(st.st_mode) and name in files, "EXTRA_OR_LINKED_TOOL_FILE")
                                seen.add(name)
                need(seen == set(files), "TOOL_FILE_MISSING")
                for name, row in files.items():
                    _, _, size, mode = read(root + "/" + name, row["sha256"])
                    need(size == row["size"] and
                         (0o755 if mode & 0o111 else 0o644) == row["mode"], "TOOL_SIZE_OR_MODE_MISMATCH")
                need(files["bin/pnpm.cjs"]["sha256"] == policy["pnpmEntrySha256"],
                     "HISTORICAL_PNPM_ENTRY_MISMATCH")
                item.update(status="REVIEWED_FULL_VENDOR_BYTES_MATCH_NOT_EXECUTED",
                            fileCountVerified=len(files), corepackMarkerPresent=marker,
                            corepackMarkerRead=False, requiresSeparatePrivateToolCopy=marker)
            except (OSError, Refusal, ValueError, KeyError, TypeError) as error:
                item["reason"] = reason(error)
        for name, old in observations.items():
            parent_chain(name)
            need(identity((home / name).lstat()) == old, "DISCOVERY_INPUT_DRIFT")
        valid_sources = sum(i["status"].startswith("INVENTORIED_SOURCE_BYTES_MATCH")
                            for i in report["sourceCandidates"])
        if not valid_sources:
            report["blockers"].append("MATCHING_ORIGINAL_CHECKOUT_NOT_FOUND_OR_NOT_VERIFIED")
        elif valid_sources > 1:
            report["blockers"].append("MULTIPLE_MATCHING_CHECKOUTS_REQUIRE_EXPLICIT_SELECTION")
        if not any(i["status"].startswith("APPROVED_NODE_BYTES") for i in report["nodeCandidates"]):
            report["blockers"].append("QUALIFIED_PRIVATE_NODE_INPUT_NOT_VERIFIED")
        if not any(i["status"].startswith("REVIEWED_FULL_VENDOR_BYTES") for i in report["pnpmCandidates"]):
            report["blockers"].append("FULL_REVIEWED_PNPM_INPUT_NOT_VERIFIED")
        report.update(status="STATIC_INPUT_DISCOVERY_COMPLETED_FULL_PRODUCER_PLAN_NOT_RUN",
                      sourceCommit=policy["sourceCommit"], sourcePolicyApproval="POLICY_ONLY",
                      executionAuthority="NOT_GRANTED", fullProducerPlanPerformed=False)
    except (OSError, Refusal, ValueError, KeyError, TypeError, AttributeError) as error:
        report["reason"] = reason(error)
    return report


def reason(error):
    return str(error) if isinstance(error, Refusal) else "INPUT_UNAVAILABLE_OR_INVALID"
