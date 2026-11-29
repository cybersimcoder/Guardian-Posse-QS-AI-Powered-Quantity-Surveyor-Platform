#!/usr/bin/env python3
"""Build a deterministic, source-only operator handoff. Never contact a Mac."""
import base64
import gzip
import hashlib
import html
import io
import json
from pathlib import Path
import stat
import tarfile

ROOT = Path(__file__).resolve().parents[2]
MODULES = [
    "scripts/offline/gp-rtos-mac-timing-producer.mjs",
    "scripts/offline/gp-rtos-timing-contract.mjs",
    "scripts/offline/gp-rtos-mac-hub-bridge.mjs",
    "scripts/offline/gp-rtos-bridge-contract.mjs",
    "scripts/offline/gp-rtos-bridge-process.mjs",
]
INPUTS = {name: name for name in MODULES}
INPUTS.update({
    "docs/GUARDIAN_POSSE_OPERATIONS_MANUAL.md":
        "generated-artifacts/guardian-posse-operator-manual/Guardian-Posse-Operator-Manual.md",
    "docs/public-telemetry-followups.md": "scripts/qualification/public-telemetry-followups.md",
})
PACKAGE_ROOT = "gp-rtos-mac-timing-source"

# Run only after the archive hash matches the handoff's literal checksum.
# This verifier reads source as data; it does NOT import the delivered modules.
VERIFIER = r"""
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
const root = process.argv[2];
const allowed = EXPECTED_PATHS;
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const read = name => {
  const filename = path.join(root, name), s = fs.lstatSync(filename);
  if (!s.isFile() || s.isSymbolicLink() || s.nlink !== 1 || s.size > 1048576 ||
      s.uid !== process.getuid() || (s.mode & 0o077)) throw Error("unsafe_source");
  return fs.readFileSync(filename);
};
try {
  const m = JSON.parse(read("manifest.json"));
  if (m.schema !== "gp.rtos.timing.source-handoff.v1" || m.productionReady !== false ||
      !Array.isArray(m.files) || m.files.length !== allowed.length ||
      new Set(m.files.map(f => f.path)).size !== allowed.length)
    throw Error("manifest_invalid");
  let total = 0;
  for (const f of m.files) {
    if (!allowed.includes(f.path)) throw Error("unexpected_source");
    const bytes = read(f.path); total += bytes.length;
    if (f.bytes !== bytes.length || f.sha256 !== digest(bytes)) throw Error("source_mismatch");
  }
  if (total > 5242880) throw Error("source_limit");
  let entries = 0;
  function walk(dir = "") {
    for (const name of fs.readdirSync(path.join(root, dir))) {
      if (++entries > 64) throw Error("entry_limit");
      const rel = dir ? `${dir}/${name}` : name;
      const s = fs.lstatSync(path.join(root, rel));
      if (s.isSymbolicLink()) throw Error("symlink_refused");
      if (s.isDirectory()) {
        if (!allowed.some(f => f.startsWith(rel + "/"))) throw Error("unexpected_directory");
        walk(rel);
      } else if (!allowed.includes(rel) && rel !== "manifest.json") throw Error("unexpected_file");
    }
  }
  walk();
  for (const name of allowed.filter(f => f.endsWith(".mjs"))) {
    const text = read(name).toString("utf8");
    if (/\bimport\s*\(/.test(text)) throw Error("dynamic_import_unreviewed");
    for (const match of text.matchAll(/\bfrom\s+["']([^"']+)["']/g)) {
      const specifier = match[1];
      if (specifier.startsWith("node:")) continue;
      const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(name), specifier));
      if (!specifier.startsWith("./") || !allowed.includes(resolved))
        throw Error("dependency_gap");
    }
  }
  console.log(JSON.stringify({status:"SOURCE_STAGED_VERIFIED", files:allowed.length,
    applicationImported:false, workerExecuted:false, credentialsRead:false,
    receiverAdmission:"not_attempted", productionReady:false}));
} catch {
  console.log(JSON.stringify({status:"BLOCKED_OR_INCOMPLETE", automaticRetry:false,
    productionReady:false}));
  process.exitCode = 1;
}
"""


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def read_source(root, relative):
    p = root / relative
    if p.resolve() != p or root not in p.parents:
        raise ValueError("Source path redirected")
    before = p.lstat()
    if not stat.S_ISREG(before.st_mode) or before.st_nlink != 1 or before.st_size > 1048576:
        raise ValueError("Source must be a bounded regular file")
    data = p.read_bytes()
    after = p.lstat()
    if (before.st_ino, before.st_size, before.st_mtime_ns) != (
            after.st_ino, after.st_size, after.st_mtime_ns):
        raise ValueError("Source changed during packaging")
    return data


def verifier():
    return VERIFIER.replace("EXPECTED_PATHS", json.dumps(sorted(INPUTS)))


def recovery_command(filename, digest, archive_bytes):
    return f"""\
/bin/sh <<'GP_ARCHIVE_RECOVERY'
set -eu
umask 077
if [ "$(/usr/bin/uname -s)" != Darwin ] || [ "$(/usr/bin/uname -m)" != arm64 ]; then
  printf 'BLOCKED: Apple Silicon Mac required.\\n'
  exit 1
fi
gp_node=$(command -v node) || {{ printf 'BLOCKED: existing Node required.\\n'; exit 1; }}
case "$gp_node" in /*) ;; *) printf 'BLOCKED: absolute Node path required.\\n'; exit 1;; esac
gp_html=$(/usr/bin/osascript -e 'POSIX path of (choose file with prompt "Choose the downloaded Mac Timing Source Staging Handoff HTML")') || exit 1
/usr/bin/env -i PATH=/usr/bin:/bin LC_ALL=C "$gp_node" --input-type=module - "$gp_html" "$HOME/Downloads" <<'GP_ARCHIVE_NODE'
import fs from "node:fs";
import path from "node:path";
import {{ createHash }} from "node:crypto";
const expected = "{digest}";
const hash = b => createHash("sha256").update(b).digest("hex");
let stage = "read_document";
try {{
  const source = process.argv[2], folder = process.argv[3];
  const s = fs.lstatSync(source);
  if (!s.isFile() || s.isSymbolicLink() || s.uid !== process.getuid() || s.size > 1048576)
    throw Error();
  const text = fs.readFileSync(source, "utf8");
  stage = "verify_embedded_archive";
  const matches = [...text.matchAll(/data:application\\/gzip;base64,([A-Za-z0-9+/=]+)/g)];
  const payloads = matches.map(m => Buffer.from(m[1], "base64"))
    .filter(b => b.length === {archive_bytes} && hash(b) === expected);
  if (payloads.length !== 1) throw Error();
  stage = "check_destination";
  const d = fs.lstatSync(folder);
  if (!d.isDirectory() || d.isSymbolicLink() || d.uid !== process.getuid()) throw Error();
  const filename = "{filename}";
  const target = path.join(folder, filename);
  let alreadyPresent = false;
  try {{
    const old = fs.lstatSync(target);
    if (!old.isFile() || old.isSymbolicLink() || old.uid !== process.getuid() ||
        old.size !== {archive_bytes} || hash(fs.readFileSync(target)) !== expected)
      throw Error();
    alreadyPresent = true;
  }} catch (e) {{ if (e.code !== "ENOENT") throw e; }}
  stage = "save_archive";
  if (!alreadyPresent) {{
    const fd = fs.openSync(target, fs.constants.O_WRONLY | fs.constants.O_CREAT |
      fs.constants.O_EXCL | fs.constants.O_NOFOLLOW, 0o600);
    try {{ fs.writeFileSync(fd, payloads[0]); fs.fsyncSync(fd); }}
    finally {{ fs.closeSync(fd); }}
  }}
  console.log(JSON.stringify({{status:"ARCHIVE_SAVED_VERIFIED", filename,
    bytes:{archive_bytes}, alreadyPresent, stagingExecuted:false, workerExecuted:false}}));
}} catch {{
  console.log(JSON.stringify({{status:"BLOCKED", stage, existingFilesPreserved:true}}));
  process.exitCode = 1;
}}
GP_ARCHIVE_NODE
GP_ARCHIVE_RECOVERY
"""


def stage_command(filename, digest, archive_bytes):
    return f"""\
/bin/sh <<'GP_TIMING_STAGE'
set -eu
umask 077
if [ "$(/usr/bin/uname -s)" != Darwin ] || [ "$(/usr/bin/uname -m)" != arm64 ]; then
  printf 'BLOCKED: Apple Silicon Mac required.\\n'
  exit 1
fi
gp_node=$(command -v node) || {{ printf 'BLOCKED: existing Node required.\\n'; exit 1; }}
case "$gp_node" in /*) ;; *) printf 'BLOCKED: existing absolute Node path required.\\n'; exit 1;; esac
/usr/bin/env -i PATH=/usr/bin:/bin LC_ALL=C "$gp_node" --input-type=module -e 'if (Number(process.versions.node.split(".")[0]) < 22) process.exit(1)' ||
  {{ printf 'BLOCKED: existing Node 22 or newer required; no tools installed.\\n'; exit 1; }}
gp_archive="$HOME/Downloads/{filename}"
if [ ! -f "$gp_archive" ] || [ -L "$gp_archive" ]; then
  printf 'BLOCKED: expected downloaded regular archive is missing.\\n'
  exit 1
fi
if [ "$(/usr/bin/stat -f %z "$gp_archive")" != "{archive_bytes}" ]; then
  printf 'BLOCKED: downloaded archive size differs from the handoff.\\n'
  exit 1
fi
gp_stage=$(/usr/bin/mktemp -d "$HOME/GP-RTOS-Timing-Review.XXXXXX")
printf 'Separate staging folder: %s\\n' "$gp_stage"
/bin/cp "$gp_archive" "$gp_stage/source.tar.gz"
/bin/chmod 600 "$gp_stage/source.tar.gz"
gp_actual=$(/usr/bin/shasum -a 256 "$gp_stage/source.tar.gz")
gp_actual=${{gp_actual%% *}}
if [ "$gp_actual" != "{digest}" ]; then
  printf 'BLOCKED: archive checksum mismatch. Preserve this stage; do not retry automatically.\\n'
  exit 1
fi
/bin/mkdir "$gp_stage/content"
/usr/bin/tar -xzf "$gp_stage/source.tar.gz" -C "$gp_stage/content"
/usr/bin/env -i PATH=/usr/bin:/bin LC_ALL=C "$gp_node" --input-type=module - "$gp_stage/content/{PACKAGE_ROOT}" <<'GP_TIMING_VERIFY'
{verifier()}
GP_TIMING_VERIFY
GP_TIMING_STAGE
"""


def build(root=ROOT, output_parent=None):
    root = Path(root).resolve()
    payload = {dest: read_source(root, src) for dest, src in INPUTS.items()}
    manual = payload["docs/GUARDIAN_POSSE_OPERATIONS_MANUAL.md"]
    if b"WI-RTOS-03" not in manual or b"{{" in manual:
        raise ValueError("Rebuild the assembled operator manual first")
    if sum(map(len, payload.values())) > 5242880:
        raise ValueError("Source package too large")
    manifest = {
        "schema": "gp.rtos.timing.source-handoff.v1",
        "sourceBasis": "workspace-snapshot-not-independently-signed-or-upstream-verified",
        "scope": "isolated-source-staging-only",
        "productionReady": False,
        "files": [{"path": name, "bytes": len(data), "sha256": sha256(data)}
                  for name, data in sorted(payload.items())],
    }
    payload["manifest.json"] = (json.dumps(manifest, sort_keys=True, indent=2) + "\n").encode()
    tar_bytes = io.BytesIO()
    with tarfile.open(fileobj=tar_bytes, mode="w", format=tarfile.USTAR_FORMAT) as archive:
        for name, data in sorted(payload.items()):
            member = tarfile.TarInfo(f"{PACKAGE_ROOT}/{name}")
            member.size, member.mode, member.mtime = len(data), 0o600, 0
            member.uid = member.gid = 0
            archive.addfile(member, io.BytesIO(data))
    packed = gzip.compress(tar_bytes.getvalue(), mtime=0)
    import subprocess
    subprocess.run(["python3", str(Path(__file__).resolve().parents[1] / "release-content-gate.py"),
                    "--stdin-archive", "source.tar.gz"], input=packed,
                   capture_output=True, check=True)
    digest = sha256(packed)
    filename = f"GP-RTOS-Mac-Timing-Source-{digest[:12]}.tar.gz"
    parent = Path(output_parent) if output_parent else root / "generated-artifacts/mac-timing-source"
    out = parent / digest[:12]
    out.mkdir(mode=0o700, parents=True, exist_ok=False)
    archive_path = out / filename
    archive_path.write_bytes(packed)
    archive_path.chmod(0o600)
    command = stage_command(filename, digest, len(packed))
    (out / "stage-command.txt").write_text(command)
    recovery = recovery_command(filename, digest, len(packed))
    (out / "recover-command.txt").write_text(recovery)
    rows = "".join(f"<tr><td>{html.escape(f['path'])}</td><td>{f['bytes']}</td>"
                   f"<td><code>{f['sha256']}</code></td></tr>" for f in manifest["files"])
    document = f"""<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mac Timing Source Staging Handoff</title>
<style>body{{font:16px/1.6 system-ui;color:#172b3d;background:#f3f6f8;margin:0}}
main{{max-width:980px;margin:24px auto;padding:28px;background:white}}
h1{{line-height:1.2}}pre,code{{overflow-wrap:anywhere}}pre{{white-space:pre-wrap;background:#edf3f7;padding:18px;font-size:12px}}
.notice{{padding:16px;border-left:4px solid #ad7000;background:#fff6df}}
a,button{{font:inherit}}.download,button{{display:inline-block;padding:12px 18px;background:#134f72;color:white;border:0;border-radius:4px}}
table{{border-collapse:collapse;width:100%;font-size:12px}}td{{border:1px solid #ccd7de;padding:8px;word-break:break-word}}
@media(max-width:650px){{main{{margin:0;padding:18px}}}}</style><main>
<h1>Mac timing: isolated source staging</h1>
<p>Supplement to <strong>GP-OPS-001, WI-RTOS-03</strong>. The assembled operator
manual is included in the archive and remains the installation starting point.</p>
<div class="notice"><strong>Prepared, not executed. NOT_READY.</strong> Approval
to prepare this handoff is not approval to stage, install, enroll, activate or
execute a timing job. This is a workspace snapshot, not a signed release or
independently verified upstream commit.</div>
<h2>1. Review the scope</h2><p>The source package contains five JavaScript modules,
the assembled manual and timing-admission notes. No executable binary, private
key, credential, environment file, customer input, configuration or live state is included.</p>
<p>No existing Hub checkout is selected or overwritten. No source repository,
database, service, key store, Pi, firewall or runtime configuration is changed.</p>
<h2>2. Download the exact source archive</h2>
<a class="download" download="{filename}" href="data:application/gzip;base64,{base64.b64encode(packed).decode()}">Download source-only archive</a>
<p>Save in your Mac's Downloads folder with this exact name:
<code>{filename}</code>. Do not extract it with Finder first.</p>
<p>Expected archive SHA-256: <code>{digest}</code></p>
<p>Checksums detect byte differences against this handoff. They do not authenticate
the publisher or replace independent release approval.</p>
<details><summary>If the archive download button does not work</summary>
<p>Run this readable command on the Mac and select this downloaded HTML document
in the file chooser. It reads the embedded archive as data, verifies the pinned
checksum and saves the exact archive in Downloads. It never executes document
scripts, overwrites a different existing archive or stages source.</p>
<pre id="recovery">{html.escape(recovery)}</pre></details>
<h2>3. Stage only after separate approval</h2>
<p>The command below requires an Apple Silicon Mac and existing Node 22 or newer.
It creates one new private <code>~/GP-RTOS-Timing-Review.*</code> directory,
copies the archive into it, verifies the literal checksum before extraction,
then reads the extracted files to verify hashes and local dependency closure.
It does not import the application modules, contact the network, read bridge
credentials, start the producer or launch a worker. It never installs tools.</p>
<p>Stop on any failure. Keep partial stages; do not retry automatically, weaken
checks, alter permissions on existing files, or restart services.</p>
<button id="copy" type="button">Copy staging command</button>
<p id="status" role="status"></p>
<details><summary>Review the complete staging command</summary><pre id="command">{html.escape(command)}</pre></details>
<h2>4. Retain the configuration-management evidence</h2><ul>
<li>Archive checksum matched the literal pin before extraction.</li>
<li>Seven source/document hashes and the exact local import closure matched.</li>
<li>The new private stage is separate from the working installation.</li>
<li>Keep the archive, manifest and final sanitized JSON; no source contents or keys in chat.</li>
<li><code>SOURCE_STAGED_VERIFIED</code> means source staging only, not timing preflight.</li></ul>
<h2>5. Stop before activation</h2><p>The signed Mac worker, independently pinned
bridge configuration, existing distinct node/authority/release identities,
receiver-installed publication approval and scoped execution ticket remain
unverified. This package does not create them or adopt the current Hub.
Missing prerequisites remain blockers; source staging cannot qualify hardware.</p>
<p>Leave the stage unused to abandon the attempt. The working installation is
not modified, so no service rollback is needed or authorized.</p>
<h2>Source inventory</h2><table><tr><th>File</th><th>Bytes</th><th>SHA-256</th></tr>{rows}</table>
<p>Test results accompanying delivery are software checks, not on-Mac acceptance.</p>
</main><script>
document.querySelector('a.download').addEventListener('click',event=>{{
event.preventDefault();
const source=event.currentTarget;
const encoded=source.getAttribute('href').split(',')[1];
const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
const url=URL.createObjectURL(new Blob([bytes],{{type:'application/gzip'}}));
const link=document.createElement('a');link.href=url;link.download=source.download;
document.body.appendChild(link);link.click();link.remove();
setTimeout(()=>URL.revokeObjectURL(url),30000);
}});
document.getElementById('copy').onclick=async()=>{{
const text=document.getElementById('command'),status=document.getElementById('status');
try{{await navigator.clipboard.writeText(text.textContent);status.textContent='Copied; run only after separate staging approval.';}}
catch{{document.querySelector('details').open=true;const range=document.createRange();range.selectNodeContents(text);
const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
status.textContent='Command selected. Press Command-C to copy.';}}
}};
</script></html>"""
    handoff = out / "Mac-Timing-Source-Staging-Handoff.html"
    handoff.write_text(document)
    return handoff, archive_path, digest


if __name__ == "__main__":
    handoff, archive, digest = build()
    print(json.dumps({"handoff": str(handoff.relative_to(ROOT)), "archive": str(archive.relative_to(ROOT)),
                      "archiveSha256": digest, "productionReady": False}))
