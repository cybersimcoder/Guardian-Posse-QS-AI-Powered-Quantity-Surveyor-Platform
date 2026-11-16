#!/usr/bin/env python3
"""Build a signed browser handoff without provisioning or API promotion."""
import ast
import hashlib
import json
from pathlib import Path
import pprint
import sys
import tempfile
import zipfile

ROOT = Path.cwd()
GEN = ROOT / "generated-artifacts"
assert sys.argv[1:] in ([], ["--application-auth"]), "Unknown build mode"
APPLICATION_AUTH = sys.argv[1:] == ["--application-auth"]
RELEASE = (GEN / "gp-cloud-application-auth-candidate" if APPLICATION_AUTH else
           GEN / "workspace-governance-pr/generated-artifacts/gp-cloud-cloudshell-transport-candidate")
OLD_KIT = GEN / "gp-cloud-private-browser-update-20261116"
BASE = GEN / "gp-cloud-canonical-runtime-resume-20261115"
KIT = GEN / ("gp-cloud-application-auth-update" if APPLICATION_AUTH else "gp-cloud-web-only-update")
ZIP = GEN / (KIT.name + ".zip")
OLD = "a9a8f784c155802ba96cf687f01f808d3dbf8efe793b6b24b858304dce94d4e4"
PREVIOUS = "ce4ef360f5756246b97bf07b22483c510728cfa5a09159db7616b5c92fa5ad4c"
NEW = ("ecb1419c84273580d815031fbb2c0372794f53d334b04a9d0b79edbc44416072"
       if APPLICATION_AUTH else PREVIOUS)
INSTALL = "/usr/local/libexec/guardian-posse-cloud/releases/" + NEW


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def value(source, name):
    return ast.literal_eval(next(node.value for node in ast.parse(source).body
        if isinstance(node, ast.Assign) and any(isinstance(target, ast.Name)
        and target.id == name for target in node.targets)))


def rebase(source, replacements):
    lines = source.splitlines(keepends=True)
    edits = []
    for name, expression in replacements.items():
        node = next(node for node in ast.parse(source).body if isinstance(node, ast.Assign)
            and len(node.targets) == 1 and isinstance(node.targets[0], ast.Name)
            and node.targets[0].id == name)
        edits.append((node, name + " = " + expression + "\n"))
    for node, replacement in sorted(edits, key=lambda edit: edit[0].lineno, reverse=True):
        lines[node.lineno - 1:node.end_lineno] = [replacement]
    output = "".join(lines)
    functions = lambda raw: [ast.dump(node) for node in ast.parse(raw).body
        if isinstance(node, (ast.FunctionDef, ast.ClassDef))]
    assert functions(source) == functions(output), "rebasing changed a control algorithm"
    compile(output, "<bound-web-update-control>", "exec")
    return output


raw = (RELEASE / "release-manifest.json").read_bytes()
assert sha(raw) == NEW
manifest = json.loads(raw)
report = json.loads((GEN / "cloudshell-browser-qa" / (
    "application-auth-publisher-verification.json" if APPLICATION_AUTH else
    "publisher-verification.json")).read_bytes())
assert report["status"] == "PUBLISHER_SIGNATURE_AND_FILES_VERIFIED"
assert report["manifestSha256"] == NEW
for entry in manifest["files"]:
    content = (RELEASE / entry["path"]).read_bytes()
    assert len(content) == entry["size"] and sha(content) == entry["sha256"]
assert sha((RELEASE / "release-signature.json").read_bytes()) == report["signatureEnvelopeSha256"]
old_packet = json.loads((OLD_KIT / "activation-inputs.json").read_bytes())
old_activation = old_packet["activation"]["controller"]
assert value(old_activation, "MANIFEST") == OLD

archive_source = (BASE / "verify-canonical-release.py").read_text()
archive_pins = value(archive_source, "PINS")
archive_pins.update(manifestSha256=NEW, filesCount=len(manifest["files"]) + 2,
                    componentsCount=len(manifest["components"]))
archive = rebase(archive_source, {
    "PINS": pprint.pformat(archive_pins, sort_dicts=False),
    "INSTALL": "Path(" + repr(INSTALL + "/verify-canonical-release.py") + ")",
})
binding = rebase((BASE / "bind-canonical-runtime.py").read_text(), {
    "MANIFEST": repr(NEW),
    "ARCHIVE_VERIFIER": "Path(" + repr(INSTALL + "/verify-canonical-release.py") + ")",
    "ARCHIVE_VERIFIER_SHA256": repr(sha(archive.encode())),
    "INSTALL": "Path(" + repr(INSTALL + "/bind-canonical-runtime.py") + ")",
})
sources = {"verify-canonical-release.py": archive, "bind-canonical-runtime.py": binding}
controller_pins = {
    "OLD_MANIFEST": repr(OLD), "MANIFEST": repr(NEW),
    "OLD_ACTIVATION_SHA": repr(sha(old_activation.encode())),
    "SOURCE_PINS": pprint.pformat({name: sha(text.encode()) for name, text in sources.items()}),
}
if APPLICATION_AUTH:
    previous_packet = json.loads((GEN / "gp-cloud-web-only-update/web-update-inputs.json").read_bytes())
    previous_controller = previous_packet["controller"]
    assert value(previous_controller, "MANIFEST") == PREVIOUS
    assert value(previous_controller, "OLD_MANIFEST") == OLD
    controller_pins.update({
        "PREVIOUS_WEB_MANIFEST": repr(PREVIOUS),
        "PREVIOUS_WEB_CONTROLLER_SHA": repr(sha(previous_controller.encode())),
    })
controller = rebase((ROOT / "scripts/cloud/update-private-web.py").read_text(), controller_pins)
KIT.mkdir(mode=0o700, exist_ok=False)
packet = json.dumps({"controller": controller, "sources": sources},
                    sort_keys=True, separators=(",", ":")).encode()
assert len(packet) < 1024 * 1024
(KIT / "web-update-inputs.json").write_bytes(packet)
api = next(component for component in manifest["components"] if component["kind"] == "api")
api_name = api["payload"]
api_entry = next(entry for entry in manifest["files"] if entry["path"] == api_name)
names = sorted([entry["path"] for entry in manifest["files"]] +
               ["release-manifest.json", "release-signature.json"])


def write_zip(destination, selected):
    with zipfile.ZipFile(destination, "x", compression=zipfile.ZIP_STORED) as output:
        for name in selected:
            header = zipfile.ZipInfo("release/" + name, (1980, 1, 1, 0, 0, 0))
            header.create_system = 3
            header.external_attr = 0o100444 << 16
            output.writestr(header, (RELEASE / name).read_bytes())


update = KIT / "signed-browser-update.zip"
delta_names = ["release-manifest.json", "release-signature.json",
               "controls/cloudshell-gateway-template.py"]
write_zip(update, delta_names if APPLICATION_AUTH else [name for name in names if name != api_name])
with tempfile.TemporaryDirectory(prefix="web-update-transport-", dir=GEN) as temporary:
    full = Path(temporary) / "full.zip"
    write_zip(full, names)
    full_size, full_hash = full.stat().st_size, sha(full.read_bytes())
stage_source = (ROOT / "scripts/cloud/stage-pilot-release.py").read_text()
stage_pins = value(stage_source, "PINS")
stage_pins.update(zipSize=full_size, zipSha256=full_hash,
                  manifestSha256=NEW, prefix="release/", trust=archive_pins["trust"])
stage_control = rebase(stage_source, {"PINS": pprint.pformat(stage_pins, sort_dicts=False)})
if APPLICATION_AUTH:
    previous_archive = previous_packet["sources"]["verify-canonical-release.py"]
    assert value(previous_archive, "PINS")["manifestSha256"] == PREVIOUS
    stage = rebase((ROOT / "scripts/cloud/stage-web-successor.py").read_text(), {
        "MANIFEST": repr(NEW), "PREVIOUS": repr(PREVIOUS),
        "UPDATE_SHA": repr(sha(update.read_bytes())),
        "PREVIOUS_CONTROL_SOURCE": repr(previous_archive),
        "STAGE_CONTROL_SOURCE": repr(stage_control),
    })
else:
    merge_source = (OLD_KIT / "stage-release.py").read_text()
    old_comparison = "sha(manifest)==" + repr(OLD)
    assert merge_source.count(old_comparison) == 1
    merge_source = merge_source.replace(old_comparison, "sha(manifest)==" + repr(NEW))
    stage = rebase(merge_source, {
        "UPDATE_SHA": repr(sha(update.read_bytes())), "FULL_SHA": repr(full_hash),
        "API_NAME": repr(api_name), "API_SIZE": repr(api_entry["size"]), "API_SHA": repr(api_entry["sha256"]),
        "FROZEN_API": "Path(" + repr("/srv/guardian-posse/cloud-releases/" + OLD + "/" + api_name) + ")",
        "ARCHIVE_CONTROL": repr(archive), "STAGE_CONTROL": repr(stage_control),
    })
(KIT / "stage-release.py").write_text(stage)
bootstrap = (
    "import sys,json,hashlib;request=json.loads(sys.stdin.buffer.read(1048577));"
    "source=request['controller'];"
    "assert hashlib.sha256(source.encode()).hexdigest()==" + repr(sha(controller.encode())) + ";"
    "scope={'__name__':'operator_admitted_web_update'};"
    "exec(compile(source,'<verified-web-update>','exec'),scope);"
    "scope['apply'](request['sources'],source)"
)
pins = {name: sha((KIT / name).read_bytes()) for name in (
    "signed-browser-update.zip", "stage-release.py", "web-update-inputs.json")}
launcher = '''#!/usr/bin/env python3
"""Run only in the operator's authorized Cloud Shell. No account prompts."""
import hashlib,re,shlex,subprocess,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parent
PINS=__PINS__
TARGET=["--project=creatorvault-467515","--zone=us-central1-a","--tunnel-through-iap"]
def main():
    for name,pin in PINS.items():
        file=ROOT/name
        if file.is_symlink() or not file.is_file() or hashlib.sha256(file.read_bytes()).hexdigest()!=pin:
            raise RuntimeError("handoff file checksum mismatch: "+name)
    print("WEB_ONLY_HANDOFF_CHECKSUMS_VERIFIED",flush=True)
    if sys.argv[1:]==["--verify-only"]:return
    if sys.argv[1:]:raise RuntimeError("Use no arguments or --verify-only")
    print("Updating private browser service only; API process, accounts and database preserved.",flush=True)
    remote=subprocess.check_output(["gcloud","compute","ssh","gp-cloud-pilot-1",*TARGET,
        '--command=umask 077; mktemp -d "$HOME/gp-web-incoming.XXXXXXXX"'],
        text=True,timeout=180).strip()
    if not re.fullmatch(r"/home/[A-Za-z0-9._-]+/gp-web-incoming\\.[A-Za-z0-9]{8}",remote):
        raise RuntimeError("unexpected remote incoming directory")
    remote_zip=remote+"/signed-browser-update.zip"
    subprocess.run(["gcloud","compute","scp",*TARGET,str(ROOT/"signed-browser-update.zip"),
        "gp-cloud-pilot-1:"+remote_zip],check=True,timeout=1800)
    subprocess.run(["gcloud","compute","ssh","gp-cloud-pilot-1",*TARGET,
        "--command=sudo -n /usr/bin/python3 -I - "+shlex.quote(remote_zip)],
        input=(ROOT/"stage-release.py").read_bytes(),check=True,timeout=1200)
    subprocess.run(["gcloud","compute","ssh","gp-cloud-pilot-1",*TARGET,
        "--command=sudo -n /usr/bin/python3 -I -c "+shlex.quote(__BOOTSTRAP__)],
        input=(ROOT/"web-update-inputs.json").read_bytes(),check=True,timeout=2400)
    print("Keep your existing Cloud Shell tunnel. Reload Web Preview and test the existing VM account.",flush=True)
if __name__=="__main__":
    try:main()
    except Exception as error:
        sys.exit("WEB_ONLY_UPDATE_STOPPED: "+str(error)+"; preserve the VM and return the output above.")
'''.replace("__PINS__", pprint.pformat(pins)).replace("__BOOTSTRAP__", repr(bootstrap))
compile(launcher, "<cloudshell-web-update-launcher>", "exec")
(KIT / "run-web-update.py").write_text(launcher)
(KIT / "README.md").write_text(
    "# Signed private browser correction — existing VM only\n\n"
    "Verify the outer ZIP checksum, extract into a fresh directory, then run "
    "`python3 -I run-web-update.py` from the extracted directory in authorized "
    "Cloud Shell. `--verify-only` checks local files without contacting Google.\n\n"
    "This stages the independently publisher-signed browser release, reuses the "
    "exact existing API archive, installs separate versioned archive/binding "
    "controls and a new browser-only service. Existing immutable controls remain "
    "unchanged. The new gateway is derived from the publisher-signed template; "
    "the admission controller itself is operator-admitted through the pinned "
    "handoff, not represented as independently publisher-signed.\n\n"
    "Only the old private web service is stopped during the switch. The API "
    "process is not restarted. No database initialization, password changes, "
    "account creation, schema changes, data import, IAM grants, firewall changes, "
    "new cloud resources or Mac Hub changes occur. New services remain disabled "
    "at host boot. If switching fails, the helper attempts to restore the old "
    "web service and explicitly reports whether restoration was verified.\n\n"
    "After the success report, acceptance must use the existing Cloud Shell port-8080 preview "
    "and existing VM-local credentials. API-origin probes are "
    "not interactive browser acceptance. Project data import is separate "
    "and must follow verified browser login and target-schema/ownership checks. "
    "Do not run the earlier first-install/administrator-provisioning helper.\n"
)
(KIT / "SHA256SUMS").write_text("".join(
    sha(file.read_bytes()) + "  " + file.name + "\n"
    for file in sorted(KIT.iterdir()) if file.is_file()))
with zipfile.ZipFile(ZIP, "x", compression=zipfile.ZIP_STORED) as output:
    for file in sorted(KIT.iterdir()):
        output.write(file, KIT.name + "/" + file.name)
result = {"status": "SIGNED_WEB_ONLY_UPDATE_PREPARED_TARGET_ACCEPTANCE_PENDING",
          "path": str(ZIP.relative_to(ROOT)), "size": ZIP.stat().st_size,
          "zipSha256": sha(ZIP.read_bytes()), "manifestSha256": NEW,
          "signatureVerified": True, "apiArchiveReuploadRequired": False,
          "databaseProvisioningIncluded": False, "vmChanged": False}
(GEN / "cloudshell-browser-qa/web-update-handoff.json").write_text(json.dumps(result, indent=2) + "\n")
print(json.dumps(result, indent=2))
