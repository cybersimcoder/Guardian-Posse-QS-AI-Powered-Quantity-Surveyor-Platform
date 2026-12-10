import contextlib
import hashlib
import importlib.util
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import warnings
import zipfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
spec = importlib.util.spec_from_file_location("successor", HERE / "stage-web-successor.py")
successor = importlib.util.module_from_spec(spec)
spec.loader.exec_module(successor)
sha = lambda raw: hashlib.sha256(raw).hexdigest()


def bundle(files):
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", compression=zipfile.ZIP_STORED) as archive:
        for name, raw in files:
            header = zipfile.ZipInfo("release/" + name, (1980, 1, 1, 0, 0, 0))
            header.create_system = 3
            header.external_attr = 0o100444 << 16
            archive.writestr(header, raw)
    return out.getvalue()


class StagingTests(unittest.TestCase):
    def fixture(self, root, alter=None):
        previous = root / "previous"
        (previous / "payloads").mkdir(parents=True)
        api = b"unchanged API archive fixture"
        (previous / "payloads/api-server.tar.gz").write_bytes(api)
        gateway = b"signed gateway fixture"
        manifest = {
            "schema": "gp.cloud-release-manifest.v1",
            "product": "guardian-posse-cloud-platform",
            "components": [{"kind": "api"}],
            "files": [
                {"path": "payloads/api-server.tar.gz", "size": len(api), "sha256": sha(api)},
                {"path": "controls/cloudshell-gateway-template.py",
                 "size": len(gateway), "sha256": sha(gateway)},
            ],
        }
        if alter:
            alter(manifest)
        raw = json.dumps(manifest).encode()
        files = {
            "release-manifest.json": raw,
            "release-signature.json": b'{"fixture":true}',
            "controls/cloudshell-gateway-template.py": gateway,
        }
        delta = bundle(files.items())
        full = bundle(sorted({**files, "payloads/api-server.tar.gz": api}.items()))
        pins = {
            "manifestSha256": sha(raw), "deltaSha256": sha(delta),
            "zipSize": len(full), "zipSha256": sha(full),
        }
        return previous, files, delta, full, pins

    def reader(self, path, owner, limit, capture):
        raw = path.read_bytes()
        self.assertLessEqual(len(raw), limit)
        return len(raw), sha(raw), raw

    def test_exact_reconstruction_reuses_api_without_execution(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            previous, _, delta, full, pins = self.fixture(root)
            output = root / "full.zip"
            report = successor.reconstruct(delta, previous, output, pins, self.reader)
            self.assertEqual(output.read_bytes(), full)
            self.assertTrue(report["unchangedArchivesReused"])

    def test_delta_corruption_rejected_before_archive_parsing(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            previous, _, delta, _, pins = self.fixture(root)
            with self.assertRaisesRegex(RuntimeError, "delta checksum"):
                successor.reconstruct(delta + b"x", previous, root / "out", pins, self.reader)

    def test_changed_signed_gateway_rejected(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            previous, files, _, _, pins = self.fixture(root)
            files["controls/cloudshell-gateway-template.py"] += b"changed"
            delta = bundle(files.items())
            pins["deltaSha256"] = sha(delta)
            with self.assertRaisesRegex(RuntimeError, "reassembled file"):
                successor.reconstruct(delta, previous, root / "out", pins, self.reader)

    def test_changed_vm_archive_rejected(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            previous, _, delta, _, pins = self.fixture(root)
            (previous / "payloads/api-server.tar.gz").write_bytes(b"changed")
            with self.assertRaisesRegex(RuntimeError, "VM archive differs"):
                successor.reconstruct(delta, previous, root / "out", pins, self.reader)

    def test_extra_delta_entry_rejected(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            previous, files, _, _, pins = self.fixture(root)
            delta = bundle([*files.items(), ("unexpected", b"x")])
            pins["deltaSha256"] = sha(delta)
            with self.assertRaisesRegex(RuntimeError, "delta inventory"):
                successor.reconstruct(delta, previous, root / "out", pins, self.reader)

    def test_duplicate_delta_entry_rejected(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            previous, files, _, _, pins = self.fixture(root)
            with warnings.catch_warnings():
                warnings.simplefilter("ignore", UserWarning)
                delta = bundle([*files.items(), ("release-manifest.json", files["release-manifest.json"])])
            pins["deltaSha256"] = sha(delta)
            with self.assertRaisesRegex(RuntimeError, "delta inventory"):
                successor.reconstruct(delta, previous, root / "out", pins, self.reader)

    def test_manifest_path_traversal_rejected(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            previous, _, delta, _, pins = self.fixture(
                root, lambda m: m["files"][0].update(path="../escape"))
            with self.assertRaisesRegex(RuntimeError, "unsafe manifest"):
                successor.reconstruct(delta, previous, root / "out", pins, self.reader)

    def test_existing_output_is_never_overwritten(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            previous, _, delta, _, pins = self.fixture(root)
            output = root / "out"
            output.write_bytes(b"preserve")
            with self.assertRaises(FileExistsError):
                successor.reconstruct(delta, previous, output, pins, self.reader)
            self.assertEqual(output.read_bytes(), b"preserve")

    def test_final_full_archive_identity_is_enforced(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            previous, _, delta, _, pins = self.fixture(root)
            pins["zipSha256"] = "0" * 64
            with self.assertRaisesRegex(RuntimeError, "full reassembled"):
                successor.reconstruct(delta, previous, root / "out", pins, self.reader)

    def test_main_rejects_wrong_target_before_loading_controls(self):
        with patch.object(successor.os, "geteuid", return_value=0), \
             patch.object(successor.socket, "gethostname", return_value="not-the-vm"):
            with self.assertRaisesRegex(RuntimeError, "wrong target"):
                successor.main()

    def test_actual_packaged_successor_reconstructs_exact_signed_release(self):
        kit = ROOT / "generated-artifacts/gp-cloud-application-auth-update"
        if not kit.exists():
            self.skipTest("Build the application-auth handoff first.")
        stage = {"__name__": "local_packaged_stage_fixture"}
        exec(compile((kit / "stage-release.py").read_text(), "<packaged-stage>", "exec"), stage)
        controls = {"__name__": "local_packaged_pins_fixture"}
        exec(compile(stage["STAGE_CONTROL_SOURCE"], "<packaged-pins>", "exec"), controls)
        packet = json.loads((kit / "web-update-inputs.json").read_text())
        controller = {"__name__": "local_controller_fixture"}
        exec(compile(packet["controller"], "<packaged-controller>", "exec"), controller)
        self.assertEqual(controller["MANIFEST"], stage["MANIFEST"])
        self.assertEqual(controller["PREVIOUS_WEB_MANIFEST"], stage["PREVIOUS"])
        self.assertNotEqual(controller["OLD_MANIFEST"], stage["PREVIOUS"])
        previous = ROOT / (
            "generated-artifacts/workspace-governance-pr/generated-artifacts/"
            "gp-cloud-cloudshell-transport-candidate")
        with tempfile.TemporaryDirectory() as temporary:
            result = stage["reconstruct"](
                (kit / "signed-browser-update.zip").read_bytes(), previous,
                Path(temporary) / "full.zip",
                dict(controls["PINS"], deltaSha256=stage["UPDATE_SHA"]), self.reader)
            self.assertEqual(result["manifestSha256"], controller["MANIFEST"])


if __name__ == "__main__":
    unittest.main()
