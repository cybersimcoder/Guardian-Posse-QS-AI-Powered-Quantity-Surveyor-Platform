"""Read-only canonical PR triage through the existing authenticated GitHub CLI."""
import concurrent.futures
import datetime
import html
import json
from pathlib import Path
import subprocess
from urllib.parse import quote

REPO = "cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform"


def api(suffix):
    result = subprocess.run(["gh", "api", "repos/" + REPO + suffix],
                            text=True, capture_output=True, timeout=30)
    if result.returncode:
        raise RuntimeError("GitHub metadata unavailable; no PR mutation performed")
    return json.loads(result.stdout)


def inspect(pr, base):
    number, head = pr["number"], pr["head"]["sha"]
    current = api("/pulls/" + str(number))
    if current["head"]["sha"] != head or current["base"]["ref"] != pr["base"]["ref"]:
        raise RuntimeError("PR changed during readback; rerun triage before any action")
    checks = api("/commits/" + head + "/check-runs?per_page=100")
    if checks["total_count"] > 100:
        raise RuntimeError("Check limit exceeded; do not infer a passing rollup")
    latest = {}
    for check in checks["check_runs"]:
        if check["name"] not in latest or check["id"] > latest[check["name"]]["id"]:
            latest[check["name"]] = check
    comparison = api("/compare/" + base + "..." + head)
    status = api("/commits/" + head + "/status")
    if api("/pulls/" + str(number))["head"]["sha"] != head:
        raise RuntimeError("PR head changed during check readback")
    return {
        "number": number, "title": pr["title"], "draft": current["draft"],
        "head": head, "baseBranch": pr["base"]["ref"], "basePin": base,
        "mergeable": current.get("mergeable"), "mergeableState": current.get("mergeable_state"),
        "comparison": {k: comparison.get(k) for k in ["status", "ahead_by", "behind_by"]},
        "checks": [{"name": c["name"], "status": c["status"], "conclusion": c["conclusion"]}
                   for c in sorted(latest.values(), key=lambda c: c["name"])],
        "legacyStatus": status["state"] if status.get("total_count", 0) else "NONE",
        "mergeAuthorized": False,
    }


def audit():
    prs = api("/pulls?state=open&per_page=100")
    if len(prs) >= 100:
        raise RuntimeError("PR enumeration cap reached; incomplete triage")
    bases = {p["base"]["ref"] for p in prs} | {"master"}
    pins = {b: api("/git/ref/heads/" + quote(b, safe=""))["object"]["sha"] for b in bases}
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as executor:
        rows = list(executor.map(lambda p: inspect(p, pins[p["base"]["ref"]]), prs))
    for branch, pin in pins.items():
        if api("/git/ref/heads/" + quote(branch, safe=""))["object"]["sha"] != pin:
            raise RuntimeError("Base branch changed during triage")
    return {"observedAtUtc": datetime.datetime.now(datetime.timezone.utc).isoformat(),
            "repository": REPO, "canonicalBranch": "master", "master": pins["master"],
            "pullRequests": rows, "mergesClosuresOrBranchDeletesPerformed": False}


def render(report):
    esc = lambda value: html.escape(str(value))
    rows = []
    for pr in report["pullRequests"]:
        check_text = "; ".join(c["name"] + ": " + str(c["conclusion"] or c["status"]) for c in pr["checks"])
        state = ("draft; " if pr["draft"] else "") + str(pr["mergeableState"])
        comparison = pr["comparison"]
        rows.append("<tr><td>#" + str(pr["number"]) + "</td><td>" + esc(pr["title"]) +
                    "<br><small>" + esc(pr["head"]) + "</small></td><td>" + esc(pr["baseBranch"]) +
                    "</td><td>" + esc(state) + "</td><td>" + esc(comparison["ahead_by"]) +
                    " ahead / " + esc(comparison["behind_by"]) + " behind</td><td>" +
                    esc(check_text) + "<br>Legacy status: " + esc(pr["legacyStatus"]) + "</td></tr>")
    return """<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Canonical PR baseline readback</title>
<style>body{font:15px/1.6 system-ui;max-width:1500px;margin:32px auto;padding:0 20px;color:#182332}
table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccd5df;padding:10px;vertical-align:top}
small,code{overflow-wrap:anywhere}.notice{background:#fff3d9;padding:18px}th{text-align:left;background:#edf2f7}</style>
<h1>Canonical PR baseline readback</h1><p class="notice">Read-only snapshot, not merge authorization.
No PR was merged, closed, rebased or deleted. A green draft is not an approved release.
Do not count checks from another head or treat an old branch as synchronized with master.</p><p>Observed: """ + esc(report["observedAtUtc"]) + \
        "<br>Repository: " + esc(report["repository"]) + "<br>Master pin: <code>" + esc(report["master"]) + \
        "</code></p><h2>Recommended cleanup order</h2><ol>" + \
        "<li>Review the green multi-app packaging candidate before its dependent sign-in PR. Keep both drafts until their intended scopes are approved.</li>" + \
        "<li>Reconcile older integration stacks against the admitted baseline in dependency order. Preserve independent features; do not close conflicts as duplicates without proof.</li>" + \
        "<li>Resolve or supersede dependency bumps only after the admitted baseline's exact package versions and checks are verified. Do not merge a failing upgrade to remove a queue item.</li>" + \
        "</ol><p>The workspace's catalog fixture checks are separate from GitHub admission, all-app regression completion and Mac recovery acceptance.</p>" + \
        "<table><thead><tr><th>PR</th><th>Scope / exact head</th><th>Base</th><th>State</th><th>Live-base comparison</th><th>Current-head checks</th></tr></thead><tbody>" + \
        "".join(rows) + "</tbody></table></html>"


if __name__ == "__main__":
    report = audit()
    output = Path(__file__).resolve().parents[2] / "generated-artifacts" / "canonical-pr-baseline"
    output.mkdir(parents=True, exist_ok=True)
    (output / "readback.json").write_text(json.dumps(report, indent=2) + "\n")
    (output / "readback.html").write_text(render(report))
    print(json.dumps({"openPullRequests": len(report["pullRequests"]), "master": report["master"],
                      "report": str(output / "readback.html"), "remoteChanges": False}))
