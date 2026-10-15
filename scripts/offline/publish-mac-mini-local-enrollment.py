"""Publish a prepared source-only candidate to a new private review ref."""
import base64
import hashlib
import json
from pathlib import Path
import subprocess
import sys

REPO = "cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform"
BRANCH = "review/mac-mini-local-nucleus-enrollment-20261015"


def api(path, body=None):
    args = ["gh", "api", f"repos/{REPO}" + (f"/{path}" if path else "")]
    if body is not None:
        args += ["--method", "POST", "--input", "-"]
    r = subprocess.run(args, input=json.dumps(body) if body is not None else None,
                       text=True, capture_output=True, timeout=60)
    if r.returncode:
        raise RuntimeError("Authenticated GitHub request failed; preserve source and inspect access")
    return json.loads(r.stdout)


def git_hash(kind, data):
    return hashlib.sha1(f"{kind} {len(data)}\0".encode() + data).hexdigest()


def tree_hash(files):
    root = {}
    for name, entry in files.items():
        current = root
        parts = name.split("/")
        for p in parts[:-1]:
            current = current.setdefault(p, {})
        current[parts[-1]] = entry

    def digest(directory):
        rows = []
        for name, entry in directory.items():
            folder = isinstance(entry, dict)
            mode, sha = ("40000", digest(entry)) if folder else entry
            rows.append((name.encode() + (b"/" if folder else b""),
                         mode.encode() + b" " + name.encode() + b"\0" + bytes.fromhex(sha)))
        return git_hash("tree", b"".join(x[1] for x in sorted(rows)))
    return digest(root)


def publish(folder):
    prepared = json.loads((folder / "prepared.json").read_text())
    assert prepared["status"] == "SOURCE_CANDIDATE_PREPARED_NOT_TRANSFERRED"
    source = folder / "source"
    base = json.loads((folder / "base-tree.json").read_text())
    assert not base.get("truncated") and base["sha"] == prepared["baseTree"]
    files = {x["path"]: (x["mode"], x["sha"]) for x in base["tree"] if x["type"] == "blob"}
    assert tree_hash(files) == prepared["baseTree"]
    metadata = api("")
    assert metadata["private"] and metadata["permissions"]["push"]
    default = metadata["default_branch"]
    tip = api(f"git/ref/heads/{default}")["object"]["sha"]
    assert api(f"git/commits/{prepared['baseCommit']}")["tree"]["sha"] == prepared["baseTree"]
    lookup = subprocess.run(["gh", "api", f"repos/{REPO}/git/ref/heads/{BRANCH}"],
                            capture_output=True, text=True, timeout=60)
    assert lookup.returncode and "404" in lookup.stderr, "Review ref occupied or unreadable"
    changed = set(prepared["changedPaths"])
    for name, (_, sha) in files.items():
        if name in changed:
            continue
        p = source / name
        data = str(p.readlink()).encode() if p.is_symlink() else p.read_bytes()
        assert git_hash("blob", data) == sha, f"Unselected source changed: {name}"
    rows, inventory = [], []
    for name in prepared["changedPaths"]:
        p = source / name
        assert p.is_file() and not p.is_symlink()
        data = p.read_bytes()
        sha = api("git/blobs", {"content": base64.b64encode(data).decode(), "encoding": "base64"})["sha"]
        assert sha == git_hash("blob", data)
        mode = files.get(name, ("100644", ""))[0]
        rows.append({"path": name, "mode": mode, "type": "blob", "sha": sha})
        files[name] = (mode, sha)
        inventory.append({"path": name, "gitBlob": sha, "mode": mode,
                          "sha256": hashlib.sha256(data).hexdigest(), "bytes": len(data)})
    tree = api("git/trees", {"base_tree": prepared["baseTree"], "tree": rows})
    assert tree["sha"] == tree_hash(files)
    commit = api("git/commits", {"message": "Add explicit native local administrator Nucleus enrollment",
        "tree": tree["sha"], "parents": [prepared["baseCommit"]]})
    assert commit["tree"]["sha"] == tree["sha"]
    assert [p["sha"] for p in commit["parents"]] == [prepared["baseCommit"]]
    api("git/refs", {"ref": f"refs/heads/{BRANCH}", "sha": commit["sha"]})
    assert api(f"git/ref/heads/{BRANCH}")["object"]["sha"] == commit["sha"]
    for row in inventory:
        b = api(f"git/blobs/{row['gitBlob']}")
        data = base64.b64decode(b["content"])
        assert hashlib.sha256(data).hexdigest() == row["sha256"]
    assert api(f"git/ref/heads/{default}")["object"]["sha"] == tip
    result = {
        "status": "PRIVATE_SOURCE_REVIEW_READBACK_VERIFIED_NOT_INSTALLED",
        "repository": REPO, "private": True, "branch": BRANCH,
        "sourceCommit": commit["sha"], "sourceTree": tree["sha"],
        "parent": prepared["baseCommit"], "defaultBranchUnchanged": tip, "files": inventory,
        "nativeBuild": "NOT_VERIFIED", "trustedHubIdentity": "NOT_VERIFIED",
        "signing": "NOT_VERIFIED", "productionReady": False,
    }
    (folder / "source-transfer.json").write_text(json.dumps(result, indent=2) + "\n")
    print(json.dumps({k: v for k, v in result.items() if k != "files"}, indent=2))


if __name__ == "__main__":
    publish(Path(sys.argv[1]).resolve())
