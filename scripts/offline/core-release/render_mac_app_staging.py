"""Generate one self-contained, staging-only Mac handoff; no external downloads."""
import argparse
import base64
import gzip
import hashlib
import html
import json
from pathlib import Path
import re

HERE = Path(__file__).resolve().parent
FILES = (
    "scripts/offline/build-macos-app.sh",
    "scripts/offline/core-release/packaging_inputs.py",
    "scripts/offline/core-release/build_mac_hub_pkg.py",
    "scripts/offline/core-release/mac_app_inputs.py",
    "scripts/offline/core-release/jacob_runtime.py",
    "scripts/offline/core-release/desktop_payload.py",
    "scripts/offline/core-release/build_mac_hub_app.py",
    "scripts/offline/core-release/stage_mac_hub_app.py",
    "scripts/offline/core-release/APP_ONLY.md",
    "scripts/offline/core-release/PACKAGING.md",
)


def build(folder, commit):
    if not re.fullmatch(r"GuardianPosseHub-isolated-build\.[A-Za-z0-9]+", folder):
        raise ValueError("invalid retained folder")
    if not re.fullmatch(r"[a-f0-9]{40}", commit):
        raise ValueError("exact retained source commit required")
    root = HERE.parents[2]
    payload = {}
    for name in FILES:
        data = (root / name).read_bytes()
        payload[name] = {"base64": base64.b64encode(data).decode(),
                         "sha256": hashlib.sha256(data).hexdigest()}
    compressed = gzip.compress(json.dumps(payload, sort_keys=True).encode(), mtime=0)
    encoded = base64.b64encode(compressed).decode()
    pinned = hashlib.sha256(compressed).hexdigest()
    command = f"""python3 -I -B - <<'GP_APP_STAGING_ONLY'
import base64, gzip, hashlib, json, os, platform, sys, tempfile
from pathlib import Path
print("GP_APP_STAGING_ONLY_BEGIN", flush=True)
stage_root = None
try:
    if sys.version_info < (3, 9) or platform.system() != "Darwin" or platform.machine() != "arm64" or os.getuid() == 0:
        raise ValueError("HOST")
    raw = base64.b64decode({encoded!r}, validate=True)
    if hashlib.sha256(raw).hexdigest() != {pinned!r}:
        raise ValueError("PAYLOAD")
    payload = json.loads(gzip.decompress(raw))
    expected = {list(FILES)!r}
    if set(payload) != set(expected):
        raise ValueError("FILES")
    home = Path.home()
    for ancestor in (home, *home.parents):
        if ancestor.is_symlink():
            raise ValueError("LINKED_HOME")
    if home.stat().st_uid != os.getuid() or home.stat().st_mode & 0o022:
        raise ValueError("HOME")
    stage_root = Path(tempfile.mkdtemp(prefix="GuardianPosseHub-app-staging.", dir=home))
    os.chmod(stage_root, 0o700)
    procedure = stage_root / "procedure"
    for name in expected:
        entry = payload[name]
        data = base64.b64decode(entry["base64"], validate=True)
        if hashlib.sha256(data).hexdigest() != entry["sha256"]:
            raise ValueError("MEMBER")
        target = procedure / name
        target.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
        with open(target, "xb") as f:
            os.chmod(target, 0o600)
            f.write(data)
    (stage_root / "procedure-files.json").write_text(json.dumps({{n: payload[n]["sha256"] for n in expected}}, indent=2) + "\\n")
    os.chmod(stage_root / "procedure-files.json", 0o600)
    sys.path.insert(0, str(procedure / "scripts/offline/core-release"))
    from stage_mac_hub_app import stage
    report = stage(retained=home / {folder!r}, output=stage_root / "inputs", commit={commit!r})
    report["stageFolder"] = "~/" + stage_root.name
    report["procedurePayloadSha256"] = {pinned!r}
    print(json.dumps(report), flush=True)
except Exception:
    failure = {{"schema":"gp.mac-hub.app-staging.v1", "status":"STOPPED_NOT_APPROVED",
        "releaseReady":False, "signingPerformed":False, "buildPerformed":False,
        "reason":"STAGING_PREREQUISITE_OR_BYTE_CHECK_FAILED",
        "stageFolder": ("~/" + stage_root.name) if stage_root else None,
        "retention":"Preserve any new stage; do not retry over it or change retained builds."}}
    if stage_root:
        try:
            with open(stage_root / "staging-failure.json", "x") as f:
                os.chmod(stage_root / "staging-failure.json", 0o600)
                json.dump(failure, f)
        except Exception:
            pass
    print(json.dumps(failure), flush=True)
    sys.exit(1)
finally:
    print("GP_APP_STAGING_ONLY_END", flush=True)
GP_APP_STAGING_ONLY
"""
    return command, pinned


def render(folder, commit):
    command, payload_hash = build(folder, commit)
    command_hash = hashlib.sha256(command.encode()).hexdigest()
    escaped = html.escape(command)
    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>MacBook — retained Hub app staging only</title>
<style>body{{font:16px/1.6 system-ui,sans-serif;max-width:1000px;margin:32px auto;padding:0 22px;color:#182430;background:#f5f7fa}}
section{{background:white;border:1px solid #ccd4df;border-radius:8px;padding:22px;margin:20px 0}}
.warning{{border-left:5px solid #946000;background:#fff3d6;padding:16px}}code{{overflow-wrap:anywhere}}
textarea{{width:100%;height:280px;box-sizing:border-box;font:12px/1.5 monospace}}
button{{font:inherit;background:#174e7a;color:white;border:0;border-radius:6px;padding:12px 18px;cursor:pointer}}
button:focus-visible{{outline:3px solid #b07800;outline-offset:3px}}small{{display:block;overflow-wrap:anywhere}}</style></head>
<body><h1>MacBook: stage the retained Hub app inputs</h1>
<p class="warning"><strong>One phase only: creates a new private review stage.</strong>
No rebuild, app execution, signing, Keychain access, installation, service changes,
notarization, upload or publication. This is not a read-only command: it copies files into a new folder.</p>
<section><h2>Exact retained candidate</h2><p>Folder: <code>~/{html.escape(folder)}</code><br>
Recorded source commit: <code>{html.escape(commit)}</code></p>
<p>This command carries the exact current workspace preparation helpers. It requires no
Git checkout, repository update or source download. It makes no claim about the live GitHub tip.
The included checksums detect changed handoff bytes; they are not release signatures or independent build attestations.</p>
<h2>Numbered procedure</h2><ol>
<li>Use the same Apple Silicon MacBook, signed in as its normal operator. Do not use <code>sudo</code>.</li>
<li>Open a fresh Terminal tab. If a saved-log viewer is open, exit it with <code>q</code> first.</li>
<li>Use the existing Python 3.9+. If <code>python3</code> is unavailable, stop; this handoff does not authorize installing it.</li>
<li>Copy the one command below and paste it once. It may take time to verify and copy retained files.
Do not run it concurrently or rerun it after a failure.</li>
<li>Return only the JSON between <code>GP_APP_STAGING_ONLY_BEGIN</code> and <code>GP_APP_STAGING_ONLY_END</code>.
Keep file contents and local review records private.</li></ol></section>
<section><h2>Copy this staging command only</h2>
<button id="copy" type="button">Copy staging command</button><p id="status" role="status" aria-live="polite"></p>
<label for="command">Complete self-contained Mac Terminal command</label>
<textarea id="command" readonly spellcheck="false">{escaped}</textarea>
<small>Command SHA-256: {command_hash}</small><small>Procedure payload SHA-256: {payload_hash}</small></section>
<section><h2>What it stages and what remains open</h2>
<p>The command verifies the selected retained completion receipt and both final inventories,
copies only their inventoried source/build files, and stages the matching maintained shell.
Unlisted files, dependency stores, private state, keys, journals and queues are not copied.
Both original build folders and the installed LSOA app remain unchanged.</p>
<p>A new <code>~/GuardianPosseHub-app-staging.*</code> folder holds the procedure,
<code>inputs/</code>, a staging receipt and an <strong>unapproved review proposal</strong>.
The proposal is deliberately not accepted as a builder inventory.
Public-key, template and noncredential configuration candidates require individual review.
No signing consent or approved input pin is generated.</p>
<p>Success is <code>STAGED_FOR_REVIEW_NOT_APPROVED</code>, not package readiness.
Native tools are not staged, runtime dependency closure is not reviewed, and
no Apple signing, signature/timestamp probe or package build runs.
These remain separate steps under WI-SIGN-04 of the Guardian Posse Operations Manual
and the included <code>APP_ONLY.md</code>/<code>PACKAGING.md</code> supplements.</p>
<p>On <code>STOPPED_NOT_APPROVED</code>, preserve the new stage and return its short JSON.
Do not delete retained evidence, repair keys or rerun builds to force a pass.</p></section>
<script>
document.getElementById('copy').addEventListener('click', async () => {{
 const field = document.getElementById('command');
 const status = document.getElementById('status');
 try {{ await navigator.clipboard.writeText(field.value); status.textContent='Staging command copied. Paste it once in the MacBook Terminal.'; }}
 catch {{ field.focus(); field.select(); status.textContent='Command selected. Press Command+C, then paste it once in the MacBook Terminal.'; }}
}});
</script></body></html>
"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--retained-folder", required=True)
    parser.add_argument("--source-commit", required=True)
    parser.add_argument("--output", required=True)
    args = parser.parse_args()
    output = Path(args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    with open(output, "x", encoding="utf8") as f:
        f.write(render(args.retained_folder, args.source_commit))
    print(json.dumps({"status": "STAGING_HANDOFF_PREPARED_NOT_EXECUTED",
                      "output": str(output), "signingPerformed": False}))


if __name__ == "__main__":
    main()
