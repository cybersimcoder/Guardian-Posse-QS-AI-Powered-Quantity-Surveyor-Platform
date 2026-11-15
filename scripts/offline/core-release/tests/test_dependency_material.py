import hashlib
import importlib.util
import json
from pathlib import Path
import stat
import tempfile
import unittest
from unittest.mock import patch

HERE = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("material", HERE / "inspect_dependency_material.py")
M = importlib.util.module_from_spec(spec)
spec.loader.exec_module(M)

# Construct synthetic delimiters at runtime; never commit a contiguous PEM header.
PRIVATE_HEADER = b"-----BEGIN " + b"PRIVATE KEY-----"
RSA_PRIVATE_HEADER = b"-----BEGIN " + b"RSA PRIVATE KEY-----"


class MaterialTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.home = Path(self.tmp.name).resolve()
        transition = self.put(M.ATTEMPT + "/candidate/compiled-cli-copy-transformation.json", {"fixture": True})
        self.downstream = {"reason": "PRIVATE_KEY_CONTENT_REFUSED"}
        self.producer = {"dependencyReceipt": self.downstream, "copyTransformationSha256": transition,
                         "originalRetainedInputsReverification": "PASS"}
        self.outer = {"producerReceipt": self.producer}
        self.put(M.ATTEMPT + "/mode-copy-handoff-receipt.json", self.outer)
        self.put(M.ATTEMPT + "/candidate/copy-mode-preparation-receipt.json", self.producer)
        self.put(M.ATTEMPT + "/candidate/dependency-candidate/dependency-bundle-receipt.json", self.downstream)
        p = patch.object(M, "OBSERVATION", M.semantic(self.outer))
        p.start()
        self.addCleanup(p.stop)
        self.put(M.ROOT + "/example/package.json", {"name": "@fixture/example", "version": "1.2.3",
                                                  "privateField": "DO_NOT_EXPORT_PACKAGE_FIELDS"})

    def put(self, name, raw):
        raw = json.dumps(raw).encode() if not isinstance(raw, bytes) else raw
        file = self.home / name
        file.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
        file.write_bytes(raw)
        file.chmod(0o600)
        return hashlib.sha256(raw).hexdigest()

    def inspect(self):
        return M.inspect(self.home, native_check=False)

    def snapshot(self):
        return {str(p.relative_to(self.home)): (p.read_bytes(), p.stat().st_mode, p.stat().st_mtime_ns)
                for p in self.home.rglob("*") if stat.S_ISREG(p.lstat().st_mode)}

    def test_literal_marker_is_reported_without_exporting_contents_or_changing_policy(self):
        source = b'export const PRIVATE_HEADER = "' + PRIVATE_HEADER + b'";\n'
        pin = self.put(M.ROOT + "/example/header.js", source)
        before = self.snapshot()
        result = self.inspect()
        self.assertEqual(result["status"], "READ_ONLY_MATERIAL_INSPECTION_COMPLETED_NO_POLICY_CHANGE")
        self.assertEqual(result["flaggedFiles"], 1)
        found = result["findings"][0]
        self.assertEqual(found["relativePath"], "example/header.js")
        self.assertEqual(found["sha256"], pin)
        self.assertEqual(found["shape"], "PRIVATE_HEADER_MARKER_ONLY")
        self.assertEqual(found["package"]["name"], "@fixture/example")
        serialized = json.dumps(result)
        self.assertNotIn("PRIVATE_HEADER =", serialized)
        self.assertNotIn("BEGIN PRIVATE KEY", serialized)
        self.assertNotIn("DO_NOT_EXPORT_PACKAGE_FIELDS", serialized)
        self.assertFalse(result["classificationIsCredentialValidation"])
        self.assertFalse(result["releaseReady"])
        self.assertFalse(any(result["thisInspection"].values()))
        self.assertEqual(before, self.snapshot())

    def test_synthetic_pem_shape_is_not_a_credential_verdict_and_body_never_leaves_report(self):
        body = b"RklYVFVSRV9PTkxZX05PVF9BX0tFWQ=="
        self.put(M.ROOT + "/example/fixture.pem",
                 RSA_PRIVATE_HEADER + b"\n" + body + b"\n-----END RSA PRIVATE KEY-----\n")
        result = self.inspect()
        self.assertEqual(result["findings"][0]["shape"], "PEM_SHAPED_TEXT_NOT_CREDENTIAL_VALIDATION")
        self.assertNotIn(body.decode(), json.dumps(result))
        self.assertNotIn("BEGIN RSA", json.dumps(result))

    def test_nested_module_type_scope_does_not_hide_the_owning_package_identity(self):
        self.put(M.ROOT + "/example/dist/package.json", {"type": "module"})
        self.put(M.ROOT + "/example/dist/key-format.js", b'const marker="' + PRIVATE_HEADER + b'";')
        result = self.inspect()
        self.assertEqual(result["findings"][0]["package"]["name"], "@fixture/example")
        self.assertFalse(result["deploymentBytesBoundToHistoricalInventory"])

    def test_header_footer_literals_are_not_classified_as_pem_body(self):
        self.put(M.ROOT + "/example/format.js", b'const begin="' + PRIVATE_HEADER + b'";\n'
                 b'function format(x){return x;}\nconst end="-----END PRIVATE KEY-----";')
        self.assertEqual(self.inspect()["findings"][0]["shape"], "HEADER_AND_FOOTER_WITHOUT_PEM_SHAPED_BODY")

    def test_changed_receipt_refuses_without_scanning_dependency_data(self):
        self.put(M.ATTEMPT + "/mode-copy-handoff-receipt.json", {"CHANGED": True})
        result = self.inspect()
        self.assertEqual(result["status"], "READ_ONLY_MATERIAL_INSPECTION_NOT_COMPLETED")
        self.assertEqual(result["scannedFiles"], 0)

    def test_changed_transformation_refuses(self):
        self.put(M.ATTEMPT + "/candidate/compiled-cli-copy-transformation.json", {"CHANGED": True})
        self.assertEqual(self.inspect()["scannedFiles"], 0)

    def test_links_are_counted_not_followed_and_no_false_clean_acceptance_is_emitted(self):
        self.put("outside/private.pem", PRIVATE_HEADER + b"\nDO_NOT_READ_OUTSIDE")
        (self.home / M.ROOT / "example/link.pem").symlink_to(self.home / "outside/private.pem")
        result = self.inspect()
        self.assertEqual(result["unfollowedLinks"], 1)
        self.assertEqual(result["flaggedFiles"], 0)
        self.assertFalse(result["releaseReady"])

    def test_oversized_dependency_is_not_loaded(self):
        file = self.home / M.ROOT / "oversized.bin"
        with file.open("wb") as out:
            out.truncate(513 * 1024**2)  # Sparse disposable fixture; no large workspace asset.
        file.chmod(0o600)
        result = self.inspect()
        self.assertEqual(result["status"], "READ_ONLY_MATERIAL_INSPECTION_NOT_COMPLETED")
        self.assertLess(result["scannedBytes"], 512 * 1024**2)

    def test_findings_are_bounded_but_all_flagged_files_are_counted(self):
        for i in range(41):
            self.put(M.ROOT + f"/example/marker-{i}.js", b'const marker="' + PRIVATE_HEADER + b'";')
        result = self.inspect()
        self.assertEqual(result["flaggedFiles"], 41)
        self.assertEqual(len(result["findings"]), 40)
        self.assertTrue(result["findingsTruncated"])

    def test_parser_errors_do_not_echo_contents(self):
        self.put(M.ATTEMPT + "/mode-copy-handoff-receipt.json", b"UNEXPECTED_PRIVATE_TEXT_NOT_FOR_OUTPUT")
        result = self.inspect()
        self.assertNotIn("UNEXPECTED_PRIVATE_TEXT", json.dumps(result))
        self.assertEqual(result["scannedFiles"], 0)
