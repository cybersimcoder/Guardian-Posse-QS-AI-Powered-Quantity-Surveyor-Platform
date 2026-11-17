#!/usr/bin/env python3
"""Package the exact signed API successor and independently pinned live controls."""
import ast
import hashlib
import json
from pathlib import Path
import pprint
import subprocess
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[2]
GEN = ROOT / "generated-artifacts"
NEW = "a7338909369d16d916b7cd9c286ba6bc81747646d0afa8de1bc461b3bf2a737a"
OLD = "a9a8f784c155802ba96cf687f01f808d3dbf8efe793b6b24b858304dce94d4e4"
WEB = "ecb1419c84273580d815031fbb2c0372794f53d334b04a9d0b79edbc44416072"
RELEASE = GEN / "gp-cloud-project-audit-api-candidate"
BASE = GEN / "gp-cloud-canonical-runtime-resume-20261115"
KIT = GEN / "gp-cloud-project-api-live-update"
KEY = "projects/creatorvault-467515/locations/us-central1/keyRings/gp-cloud-release-signing/cryptoKeys/gp-cloud-platform/cryptoKeyVersions/1"
CHANGED = {"payloads/api-server.tar.gz", "build-provenance.json"}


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
    result = "".join(lines)
    functions = lambda text: [ast.dump(node) for node in ast.parse(text).body
                             if isinstance(node, (ast.FunctionDef, ast.ClassDef))]
    assert functions(source) == functions(result), "rebasing changed a control algorithm"
    compile(result, "<bound-api-update>", "exec")
    return result


def write_zip(path, names, manifest):
    with zipfile.ZipFile(path, "x", compression=zipfile.ZIP_STORED) as output:
        for name in sorted(names):
            header = zipfile.ZipInfo("release/" + name, (1980, 1, 1, 0, 0, 0))
            header.create_system = 3
            header.external_attr = 0o100444 << 16
            output.writestr(header, (RELEASE / name).read_bytes())


def build():
    assert not KIT.exists() and not KIT.with_suffix(".zip").exists(), "never overwrite a handoff"
    raw = (RELEASE / "release-manifest.json").read_bytes()
    assert sha(raw) == NEW, "candidate identity differs"
    subprocess.run(["node", str(ROOT / "scripts/cloud/verify-cloud-release.mjs"),
                    str(RELEASE), str(GEN / "workspace-governance-pr/deploy/google-cloud/publisher-trust.json"),
                    KEY], check=True)
    report = json.loads((GEN / "workspace-governance-pr/generated-artifacts/cloud-api-cold-boot-report.json").read_text())
    assert report["manifestSha256"] == NEW and report["status"] == "ISOLATED_CLOUD_API_COLD_BOOT_AND_RESTART_PASSED"
    assert report["apiAuditRowsRetained"] and report["localSubjectAuditReceiptsRetained"]
    manifest = json.loads(raw)
    previous = json.loads((GEN / "gp-cloud-application-auth-candidate/release-manifest.json").read_text())
    assert sha((GEN / "gp-cloud-application-auth-candidate/release-manifest.json").read_bytes()) == WEB
    entries = {entry["path"]: entry for entry in manifest["files"]}
    prior_entries = {entry["path"]: entry for entry in previous["files"]}
    assert entries.keys() == prior_entries.keys()
    assert {name for name in entries if entries[name] != prior_entries[name]} == CHANGED
    old_packet = json.loads((GEN / "gp-cloud-private-browser-update-20261116/activation-inputs.json").read_text())
    old = old_packet["activation"]["controller"]
    web_packet = json.loads((GEN / "gp-cloud-application-auth-update/web-update-inputs.json").read_text())
    web = web_packet["controller"]
    assert value(old, "MANIFEST") == OLD and value(web, "MANIFEST") == WEB
    install = "/usr/local/libexec/guardian-posse-cloud/releases/" + NEW
    original_archive = (BASE / "verify-canonical-release.py").read_text()
    archive_pins = value(original_archive, "PINS")
    archive_pins.update(manifestSha256=NEW, filesCount=len(manifest["files"]) + 2,
                        componentsCount=len(manifest["components"]))
    archive = rebase(original_archive, {
        "PINS": pprint.pformat(archive_pins, sort_dicts=False),
        "INSTALL": "Path(" + repr(install + "/verify-canonical-release.py") + ")",
    })
    binder = rebase((BASE / "bind-canonical-runtime.py").read_text(), {
        "MANIFEST": repr(NEW),
        "ARCHIVE_VERIFIER": "Path(" + repr(install + "/verify-canonical-release.py") + ")",
        "ARCHIVE_VERIFIER_SHA256": repr(sha(archive.encode())),
        "INSTALL": "Path(" + repr(install + "/bind-canonical-runtime.py") + ")",
    })
    native = (BASE / "check-canonical-native.py").read_text()
    sources = {"verify-canonical-release.py": archive, "bind-canonical-runtime.py": binder,
               "native-probe-library.py": native}
    controller = rebase((ROOT / "scripts/cloud/update-private-api.py").read_text(), {
        "OLD_MANIFEST": repr(OLD), "MANIFEST": repr(NEW), "WEB_MANIFEST": repr(WEB),
        "OLD_ACTIVATION_SHA": repr(sha(old.encode())),
        "WEB_CONTROLLER_SHA": repr(sha(web.encode())),
        "SOURCE_PINS": pprint.pformat({name: sha(source.encode()) for name, source in sources.items()}),
    })
    names = set(entries) | {"release-manifest.json", "release-signature.json"}
    with tempfile.TemporaryDirectory(prefix=".api-handoff-", dir=GEN) as temporary:
        stage = Path(temporary)
        delta = stage / "signed-api-delta.zip"
        write_zip(delta, CHANGED | {"release-manifest.json", "release-signature.json"}, manifest)
        full = stage / "full.zip"
        write_zip(full, names, manifest)
        full_hash, full_size = sha(full.read_bytes()), full.stat().st_size
        original_stage = (ROOT / "scripts/cloud/stage-pilot-release.py").read_text()
        stage_pins = value(original_stage, "PINS")
        stage_pins.update(zipSize=full_size, zipSha256=full_hash,
                          manifestSha256=NEW, prefix="release/", trust=archive_pins["trust"])
        stage_control = rebase(original_stage, {"PINS": pprint.pformat(stage_pins, sort_dicts=False)})
        stager = rebase((ROOT / "scripts/cloud/stage-web-successor.py").read_text(), {
            "MANIFEST": repr(NEW), "PREVIOUS": repr(WEB), "UPDATE_SHA": repr(sha(delta.read_bytes())),
            "PREVIOUS_CONTROL_SOURCE": repr(web_packet["sources"]["verify-canonical-release.py"]),
            "STAGE_CONTROL_SOURCE": repr(stage_control),
            "CHANGED_PAYLOADS": repr(CHANGED), "MAX_DELTA_BYTES": str(256 * 1024 * 1024),
            "MAX_ENTRY_BYTES": str(256 * 1024 * 1024),
        })
        assert value(stager, "PREVIOUS") == WEB
        (stage / "stage-api-release.py").write_text(stager)
        packet = json.dumps({"controller": controller, "sources": sources},
                            sort_keys=True, separators=(",", ":")).encode()
        assert len(packet) < 1024 * 1024
        (stage / "api-update-inputs.json").write_bytes(packet)
        bootstrap = (
            "import sys,json,hashlib;request=json.loads(sys.stdin.buffer.read(1048577));"
            "source=request['controller'];"
            "assert hashlib.sha256(source.encode()).hexdigest()==" + repr(sha(controller.encode())) + ";"
            "scope={'__name__':'operator_admitted_api_update'};"
            "exec(compile(source,'<verified-api-update>','exec'),scope);"
            "scope['apply'](request['sources'],source)"
        )
        pins = {name: sha((stage / name).read_bytes()) for name in (
            "signed-api-delta.zip", "stage-api-release.py", "api-update-inputs.json")}
        launcher = '''#!/usr/bin/env python3
"""Run once in authorized Cloud Shell. Never provisions users or databases."""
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
    if sys.argv[1:]==["--verify-only"]:
        print("API_UPDATE_HANDOFF_CHECKSUMS_VERIFIED");return
    if sys.argv[1:]:raise RuntimeError("Use no arguments or --verify-only")
    print("Updating the API with a private backup and rollback rehearsal; brief API interruptions are expected.",flush=True)
    remote=subprocess.check_output(["gcloud","compute","ssh","gp-cloud-pilot-1",*TARGET,
        '--command=umask 077; mktemp -d "$HOME/gp-api-incoming.XXXXXXXX"'],
        text=True,timeout=180).strip()
    if not re.fullmatch(r"/home/[A-Za-z0-9._-]+/gp-api-incoming\\.[A-Za-z0-9]{8}",remote):
        raise RuntimeError("unexpected remote incoming directory")
    remote_zip=remote+"/signed-api-delta.zip"
    subprocess.run(["gcloud","compute","scp",*TARGET,str(ROOT/"signed-api-delta.zip"),
        "gp-cloud-pilot-1:"+remote_zip],check=True,timeout=1800)
    subprocess.run(["gcloud","compute","ssh","gp-cloud-pilot-1",*TARGET,
        "--command=sudo -n /usr/bin/python3 -I - "+shlex.quote(remote_zip)],
        input=(ROOT/"stage-api-release.py").read_bytes(),check=True,timeout=1200)
    subprocess.run(["gcloud","compute","ssh","gp-cloud-pilot-1",*TARGET,
        "--command=sudo -n /usr/bin/python3 -I -c "+shlex.quote(__BOOTSTRAP__)],
        input=(ROOT/"api-update-inputs.json").read_bytes(),check=True,timeout=2400)
    print("API promotion returned; real browser acceptance, restore qualification and data cutover remain separate.",flush=True)
if __name__=="__main__":
    try:main()
    except Exception as error:
        sys.exit("API_UPDATE_STOPPED: "+str(error)+"; preserve the VM and inspect the result; do not rerun provisioning.")
'''.replace("__PINS__", pprint.pformat(pins)).replace("__BOOTSTRAP__", repr(bootstrap))
        compile(launcher, "<api-update-launcher>", "exec")
        (stage / "run-api-update.py").write_text(launcher)
        (stage / "README.md").write_text(
            "# Existing private Google VM — signed API promotion\n\n"
            "Verify this ZIP, extract into a fresh Cloud Shell directory, then run "
            "`python3 -I run-api-update.py`. Use `--verify-only` for local handoff checks.\n\n"
            "This preserves existing VM-local accounts, credentials, database schema, "
            "private state, current browser service, network sandbox and older releases. "
            "It stages the signed API, takes a root-private local database backup, verifies "
            "native Node/Sharp under the retained sandbox, and rehearses old-API rollback "
            "before retaining the new API. Expect brief API interruptions.\n\n"
            "No database or administrator provisioning, schema migration, identity reset, "
            "IAM/firewall change, public port, new cloud resource, host-boot enablement "
            "or live-project import is included. Backup archive readability is not a "
            "database restore rehearsal or off-host disaster-recovery acceptance. "
            "Health probes are not authenticated browser or complete-product acceptance.\n\n"
            "The release is publisher-signed. These exact-byte pinned installation "
            "controls are independently operator-admitted, not separately publisher-signed. "
            "If interrupted or refused, inspect retained evidence and service state; do not "
            "rerun the initial installer or overwrite immutable controls.\n"
        )
        (stage / "SHA256SUMS").write_text("".join(
            sha(file.read_bytes()) + "  " + file.name + "\n"
            for file in sorted(stage.iterdir()) if file.name != "full.zip"))
        full.unlink()
        stage.rename(KIT)
    output = KIT.with_suffix(".zip")
    with zipfile.ZipFile(output, "x", compression=zipfile.ZIP_STORED) as wrapper:
        for file in sorted(KIT.iterdir()):
            wrapper.write(file, KIT.name + "/" + file.name)
    result = {
        "status": "SIGNED_API_UPDATE_HANDOFF_PREPARED_TARGET_ACCEPTANCE_PENDING",
        "file": str(output.relative_to(ROOT)), "bytes": output.stat().st_size,
        "sha256": sha(output.read_bytes()), "manifestSha256": NEW,
        "previousApiManifestSha256": OLD, "preservedWebManifestSha256": WEB,
        "signatureVerified": True, "databaseProvisioningIncluded": False,
        "targetChanged": False, "productionQualified": False,
    }
    (GEN / "cloudshell-browser-qa/project-api-live-handoff.json").write_text(json.dumps(result, indent=2) + "\n")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    build()
