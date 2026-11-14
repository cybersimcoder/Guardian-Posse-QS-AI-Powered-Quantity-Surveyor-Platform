"""Prepare WI-SIGN-23, never signs or accesses a Mac/Keychain during preparation."""
import argparse
import base64
import gzip
import hashlib
import html
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
MODULES = ("inspect_mac_node_candidate", "mac_release_signatures", "probe_mac_installer_signing")
MARKER = "GP_MAC_DISPOSABLE_INSTALLER_SIGNING"


def build():
    sources = {name: (HERE / (name + ".py")).read_text() for name in MODULES}
    packed = gzip.compress(json.dumps(sources, sort_keys=True).encode(), mtime=0)
    pin = hashlib.sha256(packed).hexdigest()
    encoded = base64.b64encode(packed).decode()
    literal = "(\n" + "\n".join("        " + repr(encoded[i:i+100])
                               for i in range(0, len(encoded), 100)) + "\n    )"
    return f"""python3 -I -B - <<'{MARKER}'
import base64, gzip, hashlib, json, sys, types
print("{MARKER}_BEGIN", flush=True)
action_started = False
try:
    if sys.version_info < (3, 9):
        raise ValueError("PYTHON")
    packed = base64.b64decode({literal}, validate=True)
    if hashlib.sha256(packed).hexdigest() != {pin!r}:
        raise ValueError("PAYLOAD")
    sources = json.loads(gzip.decompress(packed))
    names = {MODULES!r}
    if set(sources) != set(names):
        raise ValueError("MODULES")
    for name in names:
        module = types.ModuleType(name)
        sys.modules[name] = module
        exec(compile(sources[name], "<embedded-" + name + ">", "exec"), module.__dict__)
    action_started = True
    result = sys.modules[names[-1]].execute({pin!r}, approve=True)
    print(json.dumps(result), flush=True)
except BaseException:
    print(json.dumps({{"schema":"gp.mac-hub.installer-signing-probe.v1",
        "status":"STOPPED_INSTALLER_SIGNING_PROBE",
        "phase":"ACTION_INTERRUPTED_OR_REPORT_FAILED" if action_started else "PYTHON_AND_PAYLOAD",
        "reason":"PROBE_OUTCOME_UNKNOWN" if action_started else "EMBEDDED_PROBE_PREREQUISITE_FAILED",
        "signingAttempted":None if action_started else False,
        "privateKeyMayHaveBeenUsed":None if action_started else False,
        "packageInstalled":False, "releaseReady":False}}), flush=True)
    sys.exit(1)
finally:
    print("{MARKER}_END", flush=True)
{MARKER}
""", pin


def render():
    command, pin = build()
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>MacBook — One approved disposable Installer signing test</title>
<style>body{{font:16px/1.6 system-ui,sans-serif;max-width:960px;margin:32px auto;padding:0 22px;background:#f5f7fa;color:#182430}}
section{{background:#fff;border:1px solid #ccd4df;border-radius:8px;padding:22px;margin:20px 0}}
.warning{{background:#fff3d6;border-left:5px solid #946000;padding:16px}}
code,small{{overflow-wrap:anywhere}}small{{display:block}}textarea{{width:100%;height:230px;box-sizing:border-box;font:12px/1.5 monospace}}
button{{background:#174e7a;color:white;padding:12px 18px;border:0;border-radius:6px;font:inherit;cursor:pointer}}
button:focus-visible{{outline:3px solid #946000;outline-offset:3px}}</style></head><body>
<h1>One disposable Installer signing test</h1>
<p class="warning"><strong>WI-SIGN-23 — USES THE APPROVED INSTALLER PRIVATE KEY AND APPLE TIMESTAMP SERVICE.</strong>
This executes the operator's existing approval for one disposable signing test.
Preparing this file did not run it on a Mac. Never open or install either test PKG.</p>
<section><h2>Numbered operator procedure</h2><ol>
<li>Use the same Apple Silicon MacBook and normal user, with existing Python 3.9+.
Preserve the Application identity, Hub, LSOA, retained builds, stages, Node data
and baseline. No sudo, downloads, provisioning, new keys or trust repair.</li>
<li>Open a fresh Terminal tab at the normal prompt. Use only this current-phase
file, not an earlier import or public-inspection handoff.</li>
<li>Click the one Copy button and paste once. It atomically creates the new
private <code>~/GuardianPosse-Installer-signing-probe</code> folder. If that name
already exists, it stops. Do not delete/rename it or run again to force a test.</li>
<li>It builds a component containing only <code>NEVER-INSTALL.txt</code>, assembles
a product archive, then invokes <code>productsign</code> once with the exact
approved Installer selector and explicit secure timestamp.</li>
<li>macOS may ask permission to use that existing Installer key for this one
operation. Only allow this operation once; do not choose Always Allow or alter
key permissions. Cancel any password/unlock/trust-repair prompt and stop.
The signing call allows up to three minutes including timestamp communication.</li>
<li>The command checks the signed package with <code>pkgutil --check-signature</code>,
pins the Installer leaf/team, requires an unambiguous trusted timestamp and
rehashes retained inputs/output. It does not install, open or execute the PKG.</li>
<li>Return only JSON between <code>{MARKER}_BEGIN</code> and
<code>{MARKER}_END</code>. Keep the whole private probe folder and
<code>probe-report.json</code>, even on failure. No automatic retries or cleanup.</li></ol></section>
<section><h2>One complete Mac Terminal command</h2>
<button id="copy" type="button">Copy approved single signing test</button>
<p id="status" role="status" aria-live="polite"></p>
<label for="command">Exact current-phase command</label>
<textarea id="command" readonly spellcheck="false">{html.escape(command)}</textarea>
<small>Command SHA-256: {hashlib.sha256(command.encode()).hexdigest()}</small>
<small>Payload SHA-256: {pin}</small></section>
<section><h2>Exact scope and evidence checklist</h2>
<p>The one signing identity is selected by SHA-1
<code>7b1a181172098cf6bdb821ce1015d9a35a77d657</code>.
Verification requires Team <code>4QUDTVQXHN</code> and Installer certificate SHA-256
<code>27dc817940d33c719c09ad70238e6f7c0fe2502814222b661dcb9d8673a8a0e9</code>.
The Application private key is not used. No private key is read/exported by Python.</p>
<p>Only fixed system <code>pkgbuild</code>, <code>productbuild</code>,
<code>productsign --sign … --timestamp</code> and
<code>pkgutil --check-signature</code> operations are allowed. No scripts or
executables are in the payload, no shell command is built, and all outputs must
be new files inside the fresh private probe. The fixed folder is an atomic
single-attempt claim; an existing folder never receives additional writes.</p>
<p>Native stdin is closed, environment stripped, combined output capped at 256 KiB,
and process groups terminated. Signing has 180 seconds; other calls have 60.
Completed native calls retain private <code>tool-1.log</code> through
<code>tool-4.log</code> as applicable. Share only the marked JSON, not raw logs;
a nonzero exit returns a redacted message category, not a guessed root cause.
The explicit timestamp operation may contact Apple and OS trust services may
use their own network/caches; no OS-wide zero-network claim is made.</p><ul>
<li>Retain the approval, handoff/payload hash, status/phase/reason, signing-attempt
flags, receipt outcome and unsigned/signed package hashes.</li>
<li>The signed probe remains <strong>DO NOT INSTALL</strong>. A tool failure or
interruption after the signing attempt may already have used the key/contacted
the timestamp service; never claim rollback or retry automatically.</li>
<li><code>DISPOSABLE_INSTALLER_SIGNING_TIMESTAMP_VERIFIED_NOT_RELEASE_ACCEPTED</code>
means this disposable artifact passed the exact certificate/timestamp checks.
It does not sign or qualify the real Hub, establish notarization or accept any
customer/offline lifecycle. <code>releaseReady</code> remains false.</li></ul>
<p>No Application re-signing, staged Node/parser execution, private-key export,
new keys, trust changes, Keychain unlock, notarization submission, package
installation, service change, restart or reboot is authorized.</p></section>
<script>document.getElementById('copy').addEventListener('click',async()=>{{
const field=document.getElementById('command'),status=document.getElementById('status');
try{{await navigator.clipboard.writeText(field.value);status.textContent='Copied. Paste once on the approved MacBook.';}}
catch{{field.focus();field.select();status.textContent='Command selected. Copy manually and paste once; no retries.';}}
}});</script></body></html>"""


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", required=True)
    args = parser.parse_args()
    output = Path(args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open("x", encoding="utf8") as stream:
        stream.write(render())
    print("DISPOSABLE_INSTALLER_SIGNING_HANDOFF_PREPARED_NOT_EXECUTED")
