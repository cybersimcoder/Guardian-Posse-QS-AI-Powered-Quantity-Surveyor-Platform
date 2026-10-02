import copy
import hashlib
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from hub_document_inspector import inspect_disposable_document, QualificationDenied, MAX_BYTES


class HubDocumentInspectionQualification(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory(prefix="gp-disposable-document-")
        self.addCleanup(self.temporary.cleanup)
        self.root = str(Path(self.temporary.name).resolve())
        self.document = Path(self.root) / "allowed.txt"
        self.document.write_bytes(b"Disposable T01 approved document.\n")
        self.document.chmod(0o600)
        self.request = dict(projectId=1, agentId="pi2-fixture", toolId="hub.document.inspect",
                            action="inspect", taskId="task-a", resourceId="document-a")
        self.grant = dict(mode="disposable-qualification", projectId=1, agentId="pi2-fixture",
                          toolId="hub.document.inspect", action="inspect", taskId="task-a",
                          resourceIds=["document-a"], issuedAt=100, expiresAt=160)
        self.catalog = dict(mode="disposable-qualification", projectId=1, resources={
            "document-a": dict(taskId="task-a", basename="allowed.txt",
                               bytes=self.document.stat().st_size,
                               sha256=hashlib.sha256(self.document.read_bytes()).hexdigest())})

    def inspect(self, **changes):
        return inspect_disposable_document(changes.get("root", self.root),
            changes.get("catalog", self.catalog), changes.get("grant", self.grant),
            changes.get("request", self.request), now=changes.get("now", 120))

    def test_positive_reads_real_disposable_bytes_returns_no_contents_or_live_claim(self):
        result = self.inspect()
        self.assertEqual(result["sha256"], self.catalog["resources"]["document-a"]["sha256"])
        self.assertFalse(result["liveAdmission"])
        self.assertFalse(result["independentObservation"])
        self.assertNotIn("contents", result)
        self.assertNotIn("path", result)

    def test_scope_denials_happen_before_any_descriptor_open(self):
        for key, value in (("resourceId", "document-b"), ("taskId", "task-b"), ("agentId", "other"),
                           ("projectId", 2), ("toolId", "echo.record"), ("resourceId", "../allowed.txt")):
            with self.subTest(key=key, value=value), patch("hub_document_inspector.os.open") as opened:
                with self.assertRaises(QualificationDenied):
                    self.inspect(request={**self.request, key: value})
                opened.assert_not_called()

    def test_expired_and_unimplemented_live_mode_do_not_open_resources(self):
        for change in (dict(now=160), dict(grant={**self.grant, "mode": "live"}),
                       dict(grant={**self.grant, "resourceIds": []}), dict(request={**self.request, "path": "/etc/passwd"})):
            with self.subTest(change=change), patch("hub_document_inspector.os.open") as opened:
                with self.assertRaises(QualificationDenied):
                    self.inspect(**change)
                opened.assert_not_called()

    def test_catalog_cross_task_and_path_injection_do_not_open_resources(self):
        for key, value in (("taskId", "other"), ("basename", "../allowed.txt"), ("bytes", MAX_BYTES + 1)):
            catalog = copy.deepcopy(self.catalog)
            catalog["resources"]["document-a"][key] = value
            with self.subTest(key=key), patch("hub_document_inspector.os.open") as opened:
                with self.assertRaises(QualificationDenied):
                    self.inspect(catalog=catalog)
                opened.assert_not_called()

    def test_symlink_file_and_parent_are_rejected(self):
        self.document.rename(Path(self.root) / "original.txt")
        self.document.symlink_to("original.txt")
        with self.assertRaises(QualificationDenied):
            self.inspect()
        link = Path(self.root) / "gp-disposable-document-linked-root"
        link.symlink_to(self.root, target_is_directory=True)
        with self.assertRaises(QualificationDenied):
            self.inspect(root=str(link))

    def test_hardlinked_resource_is_rejected_before_content_read(self):
        os.link(self.document, Path(self.root) / "alias.txt")
        with patch("hub_document_inspector.os.read") as read:
            with self.assertRaises(QualificationDenied):
                self.inspect()
            read.assert_not_called()

    def test_private_permissions_required(self):
        self.document.chmod(0o644)
        with self.assertRaises(QualificationDenied):
            self.inspect()
        self.document.chmod(0o600)
        Path(self.root).chmod(0o755)
        with self.assertRaises(QualificationDenied):
            self.inspect()

    def test_ordinary_store_root_is_rejected_before_descriptor_open(self):
        with patch("hub_document_inspector.os.open") as opened:
            with self.assertRaisesRegex(QualificationDenied, "ordinary_document_store_not_permitted"):
                self.inspect(root="/private/service/documents")
            opened.assert_not_called()

    def test_content_drift_is_rejected_and_not_relabelled_as_prevented_access(self):
        self.document.write_bytes(b"x" * self.document.stat().st_size)
        with self.assertRaisesRegex(QualificationDenied, "resource_digest_drift_after_read"):
            self.inspect()

    def test_size_drift_is_rejected_before_content_read(self):
        self.document.write_bytes(b"changed size")
        with patch("hub_document_inspector.os.read") as read:
            with self.assertRaisesRegex(QualificationDenied, "resource_size_drift_before_read"):
                self.inspect()
            read.assert_not_called()

    def test_named_resource_replacement_during_read_is_rejected(self):
        original_read = os.read
        replaced = False
        def replace_after_read(fd, size):
            nonlocal replaced
            chunk = original_read(fd, size)
            if chunk and not replaced:
                replaced = True
                replacement = Path(self.root) / "replacement.txt"
                replacement.write_bytes(chunk)
                replacement.chmod(0o600)
                replacement.replace(self.document)
            return chunk
        with patch("hub_document_inspector.os.read", side_effect=replace_after_read):
            with self.assertRaisesRegex(QualificationDenied, "resource_identity_or_bytes_changed_during_read"):
                self.inspect()


if __name__ == "__main__":
    unittest.main()