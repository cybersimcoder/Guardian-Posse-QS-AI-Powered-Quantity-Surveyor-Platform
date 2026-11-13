"""Prepare WI-SIGN-20; never inspect the workspace or Mac Keychain."""
import argparse
import base64
import gzip
import hashlib
import html
from pathlib import Path

HERE = Path(__file__).resolve().parent
MARKER = "GP_MAC_PUBLIC_SIGNER_IDENTIFIERS"
SOURCE = HERE / "inspect_mac_public_signers.py"


def build():
    packed = gzip.compress(SOURCE.read_bytes(), mtime=0)
    pin = hashlib.sha256(packed).hexdigest()
    encoded = base64.b64encode(packed).decode()
    literal = "(\n" + "\n".join("        " + repr(encoded[i:i+100])
                               for i in range(0, len(encoded), 100)) + "\n    )"
    return f"""python3 -I -B - <<'{MARKER}'
import base64, gzip, hashlib, json, sys, types
print("{MARKER}_BEGIN", flush=True)
try:
    if sys.version_info < (3, 9):
        raise ValueError("PYTHON")
    packed = base64.b64decode({literal}, validate=True)
    if hashlib.sha256(packed).hexdigest() != {pin!r}:
        raise ValueError("PAYLOAD")
    module = types.ModuleType("inspect_mac_public_signers")
    exec(compile(gzip.decompress(packed), "<embedded-inspect_mac_public_signers>", "exec"), module.__dict__)
    print(json.dumps(module.collect({pin!r})), flush=True)
except Exception:
    print(json.dumps({{"schema":"gp.mac-hub.public-signing-identifiers.v1",
        "status":"STOPPED_PUBLIC_SIGNER_INSPECTION",
        "phase":"PYTHON_AND_PAYLOAD", "reason":"EMBEDDED_PUBLIC_SIGNER_PREREQUISITE_FAILED",
        "privateKeyExported":False, "signingPerformed":False,
        "filesWrittenByThisProcedure":False, "releaseReady":False}}), flush=True)
    sys.exit(1)
finally:
    print("{MARKER}_END", flush=True)
{MARKER}
""", pin


def render():
    command, pin = build()
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>MacBook — Proposed read-only public Apple signer identifiers</title>
<style>body{{font:16px/1.6 system-ui,sans-serif;max-width:960px;margin:32px auto;padding:0 22px;background:#f5f7fa;color:#182430}}
section{{background:white;border:1px solid #ccd4df;padding:22px;margin:20px 0;border-radius:8px}}
.warning{{background:#fff3d6;border-left:5px solid #946000;padding:16px}}
code,small{{overflow-wrap:anywhere}}small{{display:block}}
textarea{{width:100%;height:230px;box-sizing:border-box;font:12px/1.5 monospace}}
button{{background:#174e7a;color:white;padding:12px 18px;border:0;border-radius:6px;font:inherit;cursor:pointer}}
button:focus-visible{{outline:3px solid #946000;outline-offset:3px}}</style></head><body>
<h1>Existing public Apple signing identifiers — no signing</h1>
<p class="warning"><strong>WI-SIGN-20 — PREPARED ONLY. Separate Mac-side execution approval required.</strong>
Do not paste before that approval. This reads existing Keychain public certificate
metadata to supply missing signer-policy identifiers. No passwords, private-key
export/use for signing, key creation, trust repair, certificate installation,
build, baseline capture or restart is performed. It does not validate a build that
has not yet been signed.</p>
<section><h2>Numbered operator procedure — after separate approval only</h2><ol>
<li>Use the same Apple Silicon MacBook and normal non-root operator with existing
Python 3.9+. No sudo, Homebrew changes, package installation or Node execution.</li>
<li>Preserve the working Hub, installed LSOA, retained build Z5LE81, both existing
stages, certificates/keys and the historical telemetry baseline. None is repaired,
recreated, signed, restarted, read for configuration or replaced.</li>
<li>After approval, open a fresh Terminal tab at the normal prompt. Use the single
Copy button and paste once. Cancel any unexpected credential/unlock prompt and
stop; do not enter passwords, unlock Keychains or change trust to force a result.</li>
<li>Return only JSON between <code>{MARKER}_BEGIN</code> and
<code>{MARKER}_END</code>. It contains public certificate fingerprints and Team IDs,
not raw certificates, subject names, private keys or Keychain paths.</li>
<li>Stop on completion, missing candidates or failure. Do not retry, renew, import,
replace, sign, build, submit, install, repair or restart anything.</li></ol></section>
<section><h2>Proposed command — preparation is not execution approval</h2>
<button id="copy" type="button">Copy proposed public-identifier inspection</button>
<p id="status" role="status" aria-live="polite"></p>
<label for="command">Complete self-contained Mac Terminal command</label>
<textarea id="command" readonly spellcheck="false">{html.escape(command)}</textarea>
<small>Command SHA-256: {hashlib.sha256(command.encode()).hexdigest()}</small>
<small>Payload SHA-256: {pin}</small></section>
<section><h2>Exact operations and evidence limits</h2>
<p>Checks non-linked root-owned non-writable paths for the existing system
<code>/usr/bin/security</code> and <code>/usr/bin/openssl</code>.
Only these fixed operations are allowed:</p><ul>
<li><code>security find-identity -v -p codesigning</code> for Application candidates.</li>
<li><code>security find-identity -v -p basic</code> for Installer pairing candidates;
basic policy is not proof of Installer signing purpose or operability.</li>
<li><code>security find-certificate -a -c "Developer ID Application" -p</code> and
the equivalent <code>"Developer ID Installer"</code> lookup. These output only
public X.509 certificates into memory, never a Keychain export/private-key operation.</li>
<li><code>openssl x509 -noout -subject -enddate -nameopt RFC2253</code> with one
bounded public certificate on stdin, not a file, key or signing input.</li></ul>
<p>Computes SHA-1 public certificate selectors and SHA-256 fingerprints directly
from DER bytes. SHA-1 is a legacy public selector, not a new message-authentication
claim. Requires agreement between certificate role, subject Team ID and listed
identity. Identical duplicate certificates collapse to one candidate; conflicts
stop review. Only role, Team ID, fingerprints, not-after display and identity-list
correspondence are returned. Personal/company subject names and raw tool errors
are withheld.</p>
<p>Each tool has a 15-second deadline, closed stdin except the explicit public PEM
input, stripped environment, 256 KiB combined output cap and process-group
termination. Input PEM is at most 16 KiB. Each role is bounded to 12 unique public
certificates/identities and 24 returned PEM blocks before deduplication.
Exit 44 from certificate lookup is a no-match observation only when no matching
valid identity was listed; other failures are explicit stops, not proof of absence.</p>
<p>No private-key signing, key export, unlock, <code>security export</code>,
password lookup, codesign/productsign, timestamp request or notarization submission
is invoked. No baseline, process/service or network probe is repeated.
OS trust services may access their own caches/services; there is no OS-wide
zero-network/zero-write attestation. Keychain public metadata is read, not denied.</p>
<h2>Configuration-management evidence checklist</h2><ul>
<li>Retain this HTML's command/payload hashes and marked returned JSON.</li>
<li>Retain status/phase/reason and Application/Installer public candidate identifiers.</li>
<li>Keep basic-policy Installer pairing distinct from actual signing-purpose proof.</li>
<li>Check any same-Team pairs against independently approved GP signing ownership.
Enumeration never selects or approves an identity automatically.</li>
<li>Keep the telemetry baseline separate: its node fingerprints are not Apple
release-signing certificate fingerprints.</li></ul>
<p><code>PUBLIC_SIGNER_METADATA_OBSERVED_NOT_APPROVED</code> means only the public
metadata inspection finished. Zero or multiple candidates remain observations,
not a reason to replace keys. An operator-approved GP policy, actual app signing,
Installer signing, artifact validation, notarization and full native/offline
acceptance remain separate. <code>signerApproved</code> and
<code>releaseReady</code> stay false. No local receipt or policy file is written.</p>
</section><script>document.getElementById('copy').addEventListener('click',async()=>{{
const field=document.getElementById('command'),status=document.getElementById('status');
try{{await navigator.clipboard.writeText(field.value);status.textContent='Copied. Do not paste until separate Mac-side execution approval.';}}
catch{{field.focus();field.select();status.textContent='Command selected. Copy manually when needed; execution still requires separate approval.';}}
}});</script></body></html>"""


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", required=True)
    args = parser.parse_args()
    output = Path(args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open("x", encoding="utf8") as stream:
        stream.write(render())
    print("PUBLIC_SIGNER_HANDOFF_PREPARED_NOT_EXECUTED")
