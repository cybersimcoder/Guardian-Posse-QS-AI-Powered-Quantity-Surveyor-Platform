"""Prepare the already-approved, one-phase public Installer import handoff."""
import argparse
import base64
import gzip
import hashlib
import html
import json
from pathlib import Path
import import_mac_installer_certificate as importer

HERE = Path(__file__).resolve().parent
MODULES = ("inspect_mac_public_signers", "import_mac_installer_certificate")
MARKER = "GP_MAC_APPROVED_INSTALLER_PUBLIC_IMPORT"


def build(certificate):
    importer.approved_der(certificate)
    sources = {name: (HERE / (name + ".py")).read_text() for name in MODULES}
    payload = {"modules": sources, "certificateDerBase64": base64.b64encode(certificate).decode()}
    packed = gzip.compress(json.dumps(payload, sort_keys=True).encode(), mtime=0)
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
    payload = json.loads(gzip.decompress(packed))
    if set(payload) != {{"modules", "certificateDerBase64"}}:
        raise ValueError("PAYLOAD_FIELDS")
    sources = payload["modules"]
    certificate = base64.b64decode(payload["certificateDerBase64"], validate=True)
    names = {MODULES!r}
    if set(sources) != set(names):
        raise ValueError("MODULES")
    for name in names:
        module = types.ModuleType(name)
        sys.modules[name] = module
        exec(compile(sources[name], "<embedded-" + name + ">", "exec"), module.__dict__)
    action_started = True
    result = sys.modules[names[-1]].execute({pin!r}, certificate_der=certificate)
    print(json.dumps(result), flush=True)
except BaseException:
    print(json.dumps({{"schema":"gp.mac-hub.approved-installer-public-import.v1",
        "status":"STOPPED_INSTALLER_PUBLIC_IMPORT",
        "phase":"ACTION_INTERRUPTED_OR_REPORT_FAILED" if action_started else "PYTHON_AND_PAYLOAD",
        "reason":"IMPORT_ACTION_OUTCOME_UNKNOWN" if action_started else "EMBEDDED_IMPORT_PREREQUISITE_FAILED",
        "importAttempted":None if action_started else False,
        "importOutcome":"UNKNOWN_AFTER_ACTION_INTERRUPTION" if action_started else "NOT_ATTEMPTED",
        "signingPerformed":False, "releaseReady":False}}), flush=True)
    sys.exit(1)
finally:
    print("{MARKER}_END", flush=True)
{MARKER}
""", pin


def render(certificate):
    command, pin = build(certificate)
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>MacBook — Import the embedded approved public Installer certificate</title>
<style>body{{font:16px/1.6 system-ui,sans-serif;max-width:960px;margin:32px auto;padding:0 22px;background:#f5f7fa;color:#182430}}
section{{background:#fff;border:1px solid #ccd4df;border-radius:8px;padding:22px;margin:20px 0}}
.warning{{background:#fff3d6;border-left:5px solid #946000;padding:16px}}
code,small{{overflow-wrap:anywhere}}small{{display:block}}textarea{{width:100%;height:230px;box-sizing:border-box;font:12px/1.5 monospace}}
button{{background:#174e7a;color:white;padding:12px 18px;border:0;border-radius:6px;font:inherit;cursor:pointer}}
button:focus-visible{{outline:3px solid #946000;outline-offset:3px}}</style></head><body>
<h1>Import only the approved public Installer certificate</h1>
<p class="warning"><strong>WI-SIGN-22 — KEYCHAIN WRITE, NOT A READ-ONLY CHECK.</strong>
This implements the operator's existing approval for the exact public certificate
only. No new approval is requested. Preparing this HTML did not run it on a Mac.
It is not a signing, trust-repair or private-key-import procedure.</p>
<section><h2>Numbered operator procedure</h2><ol>
<li>Use the same Apple Silicon MacBook and normal user that created the CSR.
Preserve the Application identity, working Hub, LSOA, retained builds, stages,
keys and telemetry baseline. No sudo, new tools, Node execution or restart.</li>
<li>Open a fresh Terminal tab and ensure the normal shell prompt is visible.
Do not run the older manual hash/drag steps or the read-only-only handoff instead.</li>
<li>Click the one Copy button, paste once and press Return. If the exact approved
certificate is already present, it only observes and does not import again.</li>
<li><strong>No file chooser, drag-and-drop or local certificate path is needed.</strong>
This self-contained command carries only the already-reviewed public Installer
certificate, not a private key. Do not run the older file-picker handoff.</li>
<li>The command checks its embedded certificate's exact 1,481-byte size and
approved SHA-256 before any Keychain operation. A substituted CSR, Application
certificate or other bytes are refused. No manual hash comparison is required.</li>
<li>Only the approved public bytes are copied to a fresh private temporary file,
then added once to the existing user <strong>login</strong> Keychain. The copy
is removed afterward. No System Keychain, new Keychain, private key or trust
setting is changed by this procedure.</li>
<li>It automatically performs the bounded public identity check after import.
Return only JSON between <code>{MARKER}_BEGIN</code> and
<code>{MARKER}_END</code>. No separate inspection command is needed.</li>
<li>Cancel unexpected credential/unlock prompts and stop. On cancel, mismatch,
trust errors or missing identity, return the marked report; do not repair,
replace, unlock, export, retry import or alter trust.</li></ol></section>
<section><h2>One complete Mac Terminal command</h2>
<button id="copy" type="button">Copy approved public Installer import</button>
<p id="status" role="status" aria-live="polite"></p>
<label for="command">Exact current-phase command</label>
<textarea id="command" readonly spellcheck="false">{html.escape(command)}</textarea>
<small>Command SHA-256: {hashlib.sha256(command.encode()).hexdigest()}</small>
<small>Payload SHA-256: {pin}</small></section>
<section><h2>Approved input and fixed operations</h2>
<p>Team <code>4QUDTVQXHN</code>. Certificate/file SHA-256:</p>
<code>27dc817940d33c719c09ad70238e6f7c0fe2502814222b661dcb9d8673a8a0e9</code>
<p>There is no file-picker dependency or local selected-file metadata check.
Uses only <code>security add-certificates -k</code> targeting
the existing user's <code>Library/Keychains/login.keychain-db</code>
(20-second deadline, 64 KiB combined output limit, closed stdin and sanitized
environment). Native child process groups are terminated after calls.
Protected tool paths, login-path ownership/permissions and the private public-copy
directory are checked. The approved public DER is embedded in the hash-checked
payload, revalidated before import, and staged as a private temporary public copy.
The staged copy is opened without following a final symlink, its owner/mode and
bytes are rechecked, and no original Downloads/Documents file is opened.</p>
<p>Public observations reuse WI-SIGN-20's fixed identity/certificate/OpenSSL
operations, each with a 15-second timeout and 256 KiB output cap. There are no
private-key operations, password reads, unlock, Always Trust, new keys,
codesign/productsign, app build, timestamp request, notarization, installation,
service changes or reboot. OS trust services may use their caches/network.
This is not an OS-wide zero-write/zero-network claim.</p>
<h2>Configuration-management evidence checklist</h2><ul>
<li>Retain this command/payload hash, exact approved public hash and marked report.</li>
<li>Check <code>importAttempted</code>, <code>importToolSucceeded</code>,
<code>importOutcome</code>, status/phase/reason and the nested public identity report.</li>
<li>A failed/timed-out add has an unknown outcome, not a claim of no Keychain change.
Do not retry automatically.</li>
<li>An existing exact certificate is never reimported. If it lacks a listed valid
identity, the command stops without key replacement or trust repair.</li>
<li><code>signerApproved:false</code> inside the generic observer does not undo
the separately recorded operator approval. Preserve the report unchanged.</li></ul>
<p>Success means public certificate visibility and basic-policy identity-list
correspondence only. It does not test actual signing, timestamp service,
Installer-purpose execution, notarization, host identity or lifecycle acceptance.
The report is unsigned and <code>releaseReady</code> stays false.</p></section>
<script>document.getElementById('copy').addEventListener('click',async()=>{{
const field=document.getElementById('command'),status=document.getElementById('status');
try{{await navigator.clipboard.writeText(field.value);status.textContent='Copied. Paste once on the CSR-creating MacBook.';}}
catch{{field.focus();field.select();status.textContent='Command selected. Copy manually and paste once on the MacBook.';}}
}});</script></body></html>"""


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--certificate", required=True)
    parser.add_argument("--output", required=True)
    args = parser.parse_args()
    with Path(args.certificate).open("rb") as source:
        certificate = source.read(importer.CERTIFICATE_SIZE + 1)
    importer.approved_der(certificate)
    output = Path(args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open("x", encoding="utf8") as stream:
        stream.write(render(certificate))
    print("GUARDED_PUBLIC_INSTALLER_IMPORT_PREPARED_NOT_EXECUTED")
