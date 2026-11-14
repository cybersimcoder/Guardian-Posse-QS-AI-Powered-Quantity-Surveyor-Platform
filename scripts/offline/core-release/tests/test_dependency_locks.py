import base64
import hashlib
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

HERE = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("locks", HERE / "inspect_dependency_locks.py")
M = importlib.util.module_from_spec(spec)
spec.loader.exec_module(M)
PIN = "sha512-" + base64.b64encode(b"SYNTHETIC_ONLY_NOT_A_KEY".ljust(64, b"_")).decode()
OTHER = "sha512-" + base64.b64encode(b"OTHER_SYNTHETIC_BYTES".ljust(64, b"_")).decode()
PACKAGES = [{"name": "@scope/example", "version": "2.0.0", "registryIntegrity": PIN, "manifestSha256": "a" * 64}]


def lock(version="2.0.0", pin=PIN):
    return (f"lockfileVersion: '9.0'\n\npackages:\n\n  '@scope/example@{version}':\n"
            f"    resolution: {{integrity: {pin}}}\n\nsnapshots:\n\n  '@scope/example@{version}': {{}}\n").encode()


class MembershipTests(unittest.TestCase):
    def parse(self, data):
        return M.package_membership(data, PACKAGES)

    def test_scoped_package_and_integrity(self):
        r = self.parse(lock())
        self.assertEqual(r["status"], "TARGETED_PNPM_9_PACKAGES_SCAN_COMPLETED")
        self.assertTrue(r["packages"][0]["observedIntegrityMatches"])
        self.assertFalse(r["membershipProvesSelectedDependencyGraph"])

    def test_snapshot_is_not_a_package_resolution(self):
        r = self.parse(lock("1.0.0").replace(b"example@1.0.0': {}", b"example@2.0.0': {}"))
        self.assertFalse(r["packages"][0]["observedVersionPresent"])

    def test_multiline_integrity(self):
        r = self.parse(lock().replace(f"    resolution: {{integrity: {PIN}}}".encode(),
                                     f"    resolution:\n      integrity: '{PIN}'".encode()))
        self.assertTrue(r["packages"][0]["observedIntegrityMatches"])

    def test_missing_integrity_does_not_return_url_or_call_it_a_match(self):
        r = self.parse(lock().replace(f"integrity: {PIN}".encode(), b"tarball: 'https://NOT_FOR_EXPORT@example.invalid/file'"))
        self.assertTrue(r["packages"][0]["observedVersionPresent"])
        self.assertIsNone(r["packages"][0]["observedIntegrityMatches"])
        self.assertNotIn("NOT_FOR_EXPORT", json.dumps(r))

    def test_duplicate_entry_is_not_an_absence_or_success_verdict(self):
        raw = lock().replace(b"\nsnapshots:", f"\n  '@scope/example@2.0.0':\n    resolution: {{integrity: {PIN}}}\n\nsnapshots:".encode())
        p = self.parse(raw)["packages"][0]
        self.assertEqual(p["status"], "UNSUPPORTED_OR_DUPLICATE_TARGET_ENTRY")
        self.assertIsNone(p["observedVersionPresent"])

    def test_unparsed_target_version_is_not_reported_absent(self):
        p = self.parse(lock("UNSUPPORTED_SHAPE"))["packages"][0]
        self.assertIsNone(p["observedVersionPresent"])

    def test_duplicate_integrity_is_unsupported(self):
        r = self.parse(lock().replace(f"integrity: {PIN}".encode(), f"integrity: {PIN}, integrity: {PIN}".encode()))
        self.assertIsNone(r["packages"][0]["observedIntegrityMatches"])

    def test_unsupported_layouts_are_explicit(self):
        for raw in [lock().replace(b"'9.0'", b"'6.0'"), lock().replace(b"packages:", b"packages: &merge"),
                    lock().replace(b"  '@scope", b"  <<: *other\n  '@scope"),
                    lock().replace(b"packages:", b"packages:\npackages:"),
                    lock().replace(b"    resolution:", b"\tresolution:"),
                    lock().replace(b"example@2.0.0':", b"example@2.0.0:")]:
            with self.subTest():
                self.assertEqual(self.parse(raw)["status"], "UNSUPPORTED_LOCK_LAYOUT")


class LockInspectionTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.home = Path(self.tmp.name).resolve()
        self.packages = [dict(PACKAGES[0])]
        self.packages[0]["manifestSha256"] = self.put(M.WORK + "/deployment/node_modules/@scope/example/package.json",
                                                      {"name": "@scope/example", "version": "2.0.0",
                                                       "privateField": "DO_NOT_EXPORT_MANIFEST_VALUES"})
        self.raw = lock("1.0.0", OTHER)
        self.root_pin = hashlib.sha256(self.raw).hexdigest()
        for rel in [M.BUILD + "/source/pnpm-lock.yaml", M.CANDIDATE + "/normalized-build-source/pnpm-lock.yaml",
                    M.WORK + "/source/pnpm-lock.yaml"]:
            self.put(rel, self.raw)
        self.put(M.WORK + "/deployment/node_modules/.pnpm/lock.yaml", lock())
        self.post = [{"path": "pnpm-lock.yaml", "sha256": self.root_pin, "bytes": len(self.raw), "mode": "100644"}]
        self.rows = [{"path": "pnpm-lock.yaml", "sha256": self.root_pin, "size": len(self.raw), "mode": 0o644}]
        self.seal()

    def put(self, rel, raw):
        raw = json.dumps(raw).encode() if not isinstance(raw, bytes) else raw
        f = self.home / rel
        f.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
        f.write_bytes(raw)
        f.chmod(0o600)
        return hashlib.sha256(raw).hexdigest()

    def seal(self):
        post = self.put(M.BUILD + "/postbuild-source-inventory.json", self.post)
        build = self.put(M.BUILD + "/build-receipt.json",
                         {"sourceCommit": M.SOURCE, "status": "NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED",
                          "postbuildSourceInventorySha256": post})
        inventory = self.put(M.CANDIDATE + "/copy-input-inventory.json",
                             {"schema": "gp.compiled-cli-copy-input-inventory.v1", "rows": self.rows})
        transition = {"sourceCommit": M.SOURCE, "buildReceiptSha256": build,
                      "path": "lib/nucleus-sdk/dist/bin/nucleus-field.js", "inputInventorySha256": inventory}
        trans = self.put(M.CANDIDATE + "/compiled-cli-copy-transformation.json", transition)
        downstream = {"reason": "PRIVATE_KEY_CONTENT_REFUSED"}
        producer = {"sourceCommit": M.SOURCE, "buildReceiptSha256": build,
                    "reason": "PRIVATE_KEY_CONTENT_REFUSED", "dependencyReceipt": downstream,
                    "copyTransformationSha256": trans, "transformations": [transition]}
        self.put(M.CANDIDATE + "/copy-mode-preparation-receipt.json", producer)
        self.put(M.CANDIDATE + "/dependency-candidate/dependency-bundle-receipt.json", downstream)
        handoff = self.put(M.ATTEMPT + "/mode-copy-handoff-receipt.json", {"producerReceipt": producer})
        for key, value in [("BUILD_PIN", build), ("HANDOFF_PIN", handoff), ("ORIGINAL_GIT_LOCK", "f" * 64)]:
            p = patch.object(M, key, value)
            p.start()
            self.addCleanup(p.stop)

    def inspect(self):
        return M.inspect(self.home, self.packages, native_check=False)

    def snapshot(self):
        return {str(p.relative_to(self.home)): (hashlib.sha256(p.read_bytes()).hexdigest(),
                                               p.stat().st_mode, p.stat().st_mtime_ns)
                for p in self.home.rglob("*") if p.is_file()}

    def test_complete_comparison_is_read_only_and_never_clears_blocker(self):
        before = self.snapshot()
        r = self.inspect()
        self.assertEqual(r["status"], "READ_ONLY_LOCK_COMPARISON_COMPLETED_NO_AUTHORITY_CHANGE")
        self.assertTrue(r["requiredRootLocksMatchedBoundInventory"])
        self.assertFalse(r["expectedRetainedRootLockMatchesOriginalGit"])
        self.assertFalse(r["locks"][0]["packageMembership"]["packages"][0]["observedVersionPresent"])
        self.assertTrue(r["locks"][-1]["packageMembership"]["packages"][0]["observedVersionPresent"])
        self.assertEqual(r["locks"][-2]["status"], "MISSING")
        self.assertFalse(r["blockerCleared"])
        self.assertFalse(r["releaseReady"])
        self.assertFalse(any(r["thisInspection"].values()))
        self.assertNotIn("DO_NOT_EXPORT_MANIFEST_VALUES", json.dumps(r))
        self.assertNotIn(self.raw.decode(), json.dumps(r))
        self.assertEqual(before, self.snapshot())

    def test_changed_handoff_stops_before_lock_reads(self):
        self.put(M.ATTEMPT + "/mode-copy-handoff-receipt.json", {"CHANGED": True})
        r = self.inspect()
        self.assertEqual(r["reason"], "METADATA_PIN_MISMATCH")
        self.assertEqual(r["locks"], [])

    def test_retained_lock_drift_stops_without_exporting_bytes(self):
        self.put(M.BUILD + "/source/pnpm-lock.yaml", b"UNEXPECTED_PRIVATE_CONTENT")
        r = self.inspect()
        self.assertEqual(r["reason"], "ROOT_LOCK_BYTES_DIFFER_FROM_BOUND_INVENTORY")
        self.assertNotIn("UNEXPECTED_PRIVATE_CONTENT", json.dumps(r))

    def test_normalized_lock_drift_is_not_confused_with_original_git_difference(self):
        self.put(M.CANDIDATE + "/normalized-build-source/pnpm-lock.yaml", lock())
        r = self.inspect()
        self.assertEqual(r["reason"], "ROOT_LOCK_BYTES_DIFFER_FROM_BOUND_INVENTORY")
        self.assertEqual(r["locks"][-1]["role"], "normalized_copy_root")

    def test_ambiguous_inventory_row_refuses(self):
        self.rows.append(dict(self.rows[0]))
        self.seal()
        self.assertEqual(self.inspect()["reason"], "LOCK_INVENTORY_BINDING_MISMATCH")

    def test_missing_required_lock_refuses(self):
        (self.home / M.WORK / "source/pnpm-lock.yaml").unlink()
        self.assertEqual(self.inspect()["reason"], "REQUIRED_LOCK_MISSING")

    def test_missing_optional_deployment_locks_are_explicit_not_a_pass(self):
        (self.home / M.WORK / "deployment/node_modules/.pnpm/lock.yaml").unlink()
        r = self.inspect()
        self.assertEqual(r["presentDeploymentLocks"], 0)
        self.assertFalse(r["blockerCleared"])
        self.assertEqual(sum(x["status"] == "MISSING" for x in r["locks"]), 2)

    def test_symlink_is_not_followed(self):
        file = self.home / M.BUILD / "source/pnpm-lock.yaml"
        file.unlink()
        file.symlink_to("/DO_NOT_READ")
        self.assertEqual(self.inspect()["reason"], "UNSAFE_METADATA_FILE")

    def test_manifest_drift_is_explicit_and_never_echoes_fields(self):
        self.put(M.WORK + "/deployment/node_modules/@scope/example/package.json", {"PRIVATE": "NEVER_ECHO_THIS"})
        r = self.inspect()
        self.assertFalse(r["allObservedManifestHashesMatch"])
        self.assertNotIn("NEVER_ECHO_THIS", json.dumps(r))

    def test_unsupported_deployment_lock_never_becomes_successful_membership(self):
        self.put(M.WORK + "/deployment/node_modules/.pnpm/lock.yaml", b"NOT_SUPPORTED_DO_NOT_ECHO")
        r = self.inspect()
        self.assertFalse(r["allPresentLocksHaveSupportedMembership"])
        self.assertFalse(r["blockerCleared"])
        self.assertNotIn("DO_NOT_ECHO", json.dumps(r))

    def test_parser_errors_never_echo_receipt_data(self):
        self.put(M.CANDIDATE + "/copy-mode-preparation-receipt.json", b"PRIVATE_PARSE_TEXT")
        r = self.inspect()
        self.assertNotIn("PRIVATE_PARSE_TEXT", json.dumps(r))

    def test_final_metadata_change_check(self):
        reader = M.Reader(self.home)
        reader.read(M.BUILD + "/source/pnpm-lock.yaml")
        self.put(M.BUILD + "/source/pnpm-lock.yaml", b"CHANGED")
        with self.assertRaisesRegex(M.Refusal, "METADATA_CHANGED_DURING_COMPARISON"):
            reader.finish()

    def test_file_and_total_read_limits_refuse_before_contents_are_returned(self):
        reader = M.Reader(self.home)
        with self.assertRaisesRegex(M.Refusal, "UNSAFE_METADATA_FILE"):
            reader.read(M.BUILD + "/source/pnpm-lock.yaml", limit=4)
        reader.total = 256 * 1024**2
        with self.assertRaisesRegex(M.Refusal, "LOCK_INSPECTION_BUDGET"):
            reader.read(M.BUILD + "/source/pnpm-lock.yaml")

    def test_writable_parent_is_refused(self):
        (self.home / M.BUILD / "source").chmod(0o777)
        self.assertEqual(self.inspect()["reason"], "UNSAFE_METADATA_PARENT")
