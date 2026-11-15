#!/usr/bin/env python3
"""Adversarial inert-runtime fixtures; no cloud, service, or application execution."""
import copy
import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import shutil
import subprocess
import tarfile
import tempfile
import unittest
from contextlib import ExitStack, redirect_stdout, redirect_stderr
from types import SimpleNamespace
from unittest.mock import patch

HERE = Path(__file__).resolve().parent


def load(name, filename):
    spec = importlib.util.spec_from_file_location(name, HERE / filename)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


binding = load("binding", "bind-pilot-runtime.py")
archive_gate = load("archive_gate", "verify-pilot-release.py")


def tar_bytes(entries):
    out = io.BytesIO()
    with tarfile.open(fileobj=out, mode="w:gz", format=tarfile.PAX_FORMAT) as archive:
        for name, kind, value in entries:
            entry = tarfile.TarInfo(name)
            entry.mode = 0o755 if kind in ("dir", "exec") else 0o644
            body = None
            if kind == "dir":
                entry.type = tarfile.DIRTYPE
            elif kind in ("link", "hardlink"):
                entry.type = tarfile.SYMTYPE if kind == "link" else tarfile.LNKTYPE
                entry.linkname = value
            elif kind == "fifo":
                entry.type = tarfile.FIFOTYPE
            else:
                entry.size = len(value)
                body = io.BytesIO(value)
                if kind == "setuid":
                    entry.mode = 0o4755
                if kind == "sparse":
                    entry.pax_headers = {"GNU.sparse.map": "0,1", "GNU.sparse.size": "1"}
            archive.addfile(entry, body)
    return out.getvalue()


GOOD = [
    (".", "dir", b""),
    ("./lib", "dir", b""),
    ("./lib/data.txt", "file", b"fixture content"),
    ("./tool", "exec", b"raise RuntimeError('APPLICATION MUST NEVER EXECUTE')\n"),
    ("./alias", "link", "lib"),
    ("./indirect", "link", "alias/data.txt"),
    ("./lib/self", "link", "."),
]


class EngineTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.base = Path(self.temp.name)
        self.addCleanup(self.cleanup)
        self.archive = self.base / "payload.tar.gz"

    def cleanup(self):
        if self.base.exists():
            binding.remove_private_stage(self.base)
        self.temp.cleanup()

    def write(self, entries=GOOD):
        raw = tar_bytes(entries)
        self.archive.write_bytes(raw)
        self.expected = {"size": len(raw), "sha256": hashlib.sha256(raw).hexdigest()}
        return self.expected

    def scan(self, **kwargs):
        return binding.scan_archive(self.archive, self.expected, owner=os.geteuid(), **kwargs)

    def extract(self):
        self.write()
        self.plan = self.scan()
        self.root = self.base / "extracted"
        with patch.object(subprocess, "run", side_effect=AssertionError("no process may run")):
            self.scan(destination=self.root, expected_plan=self.plan)
            binding.verify_tree(self.root, self.plan, owner=os.geteuid())
        return self.root

    def test_preserves_safe_internal_links_without_running_any_payload(self):
        root = self.extract()
        self.assertEqual((root / "indirect").read_bytes(), b"fixture content")
        self.assertEqual(os.readlink(root / "lib/self"), ".")
        self.assertEqual((root / "tool").stat().st_mode & 0o777, 0o555)
        self.assertEqual((root / "lib/data.txt").stat().st_mode & 0o777, 0o444)

    def test_absolute_traversing_control_and_duplicate_paths_are_rejected(self):
        cases = [
            [("/escape", "file", b"x")], [("../escape", "file", b"x")],
            [("a/../escape", "file", b"x")], [("a//b", "file", b"x")],
            [("a\\b", "file", b"x")], [("bad\nname", "file", b"x")],
            [("./same", "file", b"x"), ("same", "file", b"x")],
        ]
        for entries in cases:
            with self.subTest(entries=entries):
                self.write(entries)
                with self.assertRaises(RuntimeError):
                    self.scan()

    def test_special_permissions_hardlinks_fifos_and_sparse_are_rejected(self):
        for kind in ["setuid", "hardlink", "fifo", "sparse"]:
            with self.subTest(kind=kind):
                self.write([("bad", kind, "target" if kind == "hardlink" else b"x")])
                with self.assertRaises((RuntimeError, tarfile.TarError)):
                    self.scan()

    def test_no_file_or_symlink_may_be_used_as_a_write_parent(self):
        for kind, data in [("file", b"not a directory"), ("link", ".")]:
            with self.subTest(kind=kind):
                self.write([("parent", kind, data), ("parent/child", "file", b"x")])
                with self.assertRaisesRegex(RuntimeError, "non-directory parent"):
                    self.scan()

    def test_escaping_absolute_dangling_and_cyclic_links_are_rejected(self):
        cases = [[("link", "link", "../outside")],
                 [("link", "link", "/etc/passwd")],
                 [("link", "link", "missing")],
                 [("one", "link", "two"), ("two", "link", "one")],
                 [("safe", "dir", b""), ("safe/pivot", "link", ".."),
                  ("safe/bad", "link", "pivot/../outside")]]
        for entries in cases:
            with self.subTest(entries=entries):
                self.write(entries)
                with self.assertRaises(RuntimeError):
                    self.scan()

    def test_implicit_real_parent_directories_are_deterministic(self):
        self.write([("nested/deeper/file", "file", b"x")])
        plan = self.scan()
        self.assertEqual(plan["nested"], {"kind": "dir", "mode": 0o555})
        root = self.base / "implicit"
        self.scan(destination=root, expected_plan=plan)
        binding.verify_tree(root, plan, owner=os.geteuid())

    def test_member_and_entry_budgets_fail_closed(self):
        self.write()
        for attribute, value in [("MAX_ENTRIES", 2), ("MAX_FILE_BYTES", 1),
                                 ("MAX_COMPONENT_BYTES", 1)]:
            with self.subTest(attribute=attribute), patch.object(binding, attribute, value):
                with self.assertRaises(RuntimeError):
                    self.scan()

    def test_wrong_archive_hash_or_size_is_rejected_before_extraction(self):
        self.write()
        self.expected["sha256"] = "0" * 64
        with self.assertRaisesRegex(RuntimeError, "checksum changed"):
            self.scan(destination=self.base / "must-not-exist", expected_plan={})
        self.assertFalse((self.base / "must-not-exist").exists())
        self.expected["size"] += 1
        with self.assertRaisesRegex(RuntimeError, "size changed"):
            self.scan()

    def test_archive_symlink_and_hardlink_are_rejected(self):
        self.write()
        original = self.base / "original"
        self.archive.rename(original)
        self.archive.symlink_to(original)
        with self.assertRaisesRegex(RuntimeError, "unsafe trusted"):
            self.scan()
        self.archive.unlink()
        os.link(original, self.archive)
        with self.assertRaisesRegex(RuntimeError, "hardlinked"):
            self.scan()

    def test_different_extraction_plan_cannot_be_satisfied_by_changed_bytes(self):
        self.write()
        plan = self.scan()
        changed = copy.deepcopy(plan)
        changed["lib/data.txt"]["sha256"] = "0" * 64
        with self.assertRaisesRegex(RuntimeError, "validated extraction plan"):
            self.scan(destination=self.base / "bad-plan", expected_plan=changed)
        self.assertFalse((self.base / "bad-plan/alias").exists())

    def test_modified_file_missing_file_and_unexpected_file_are_rejected(self):
        root = self.extract()
        path = root / "lib/data.txt"
        path.chmod(0o644)
        path.write_bytes(b"x" * len(b"fixture content"))
        path.chmod(0o444)
        with self.assertRaisesRegex(RuntimeError, "checksum differs"):
            binding.verify_tree(root, self.plan, owner=os.geteuid())
        (root / "lib").chmod(0o755)
        path.unlink()
        (root / "lib").chmod(0o555)
        with self.assertRaisesRegex(RuntimeError, "missing extracted"):
            binding.verify_tree(root, self.plan, owner=os.geteuid())

    def test_unexpected_file_and_changed_link_are_rejected(self):
        root = self.extract()
        root.chmod(0o755)
        (root / "extra").write_bytes(b"x")
        root.chmod(0o555)
        with self.assertRaisesRegex(RuntimeError, "unexpected extracted"):
            binding.verify_tree(root, self.plan, owner=os.geteuid())
        root.chmod(0o755)
        (root / "extra").unlink()
        (root / "alias").unlink()
        (root / "alias").symlink_to("/etc")
        root.chmod(0o555)
        with self.assertRaisesRegex(RuntimeError, "changed extracted symlink"):
            binding.verify_tree(root, self.plan, owner=os.geteuid())

    def test_writable_runtime_or_wrong_owner_is_rejected(self):
        root = self.extract()
        (root / "tool").chmod(0o755)
        with self.assertRaisesRegex(RuntimeError, "unsafe extracted file"):
            binding.verify_tree(root, self.plan, owner=os.geteuid())
        with self.assertRaisesRegex(RuntimeError, "wrong extracted owner"):
            binding.verify_tree(root, self.plan, owner=os.geteuid() + 1)

    def test_no_replace_rename_preserves_even_an_empty_existing_directory(self):
        source, destination = self.base / "source", self.base / "destination"
        source.mkdir()
        destination.mkdir()
        before = destination.stat().st_ino
        with self.assertRaises(FileExistsError):
            binding.rename_no_replace(source, destination)
        self.assertEqual(destination.stat().st_ino, before)
        self.assertTrue(source.is_dir())

    def test_pinned_archive_verifier_has_not_drifted(self):
        raw = (HERE / "verify-pilot-release.py").read_bytes()
        self.assertEqual(hashlib.sha256(raw).hexdigest(), binding.ARCHIVE_VERIFIER_SHA256)
        self.assertEqual(binding.MANIFEST, archive_gate.PINS["manifestSha256"])

    def test_modified_control_plane_helper_is_not_executed(self):
        helper = self.base / "untrusted.py"
        helper.write_bytes(b"print('THIS MUST NOT EXECUTE')\n")
        with patch.object(binding, "ARCHIVE_VERIFIER", helper), \
                patch.object(binding, "secure_path"), patch("builtins.print") as output:
            with self.assertRaisesRegex(RuntimeError, "independent pin"):
                binding.load_archive_verifier()
            output.assert_not_called()


class SignedBindingTests(unittest.TestCase):
    # These exercise the same engine under a genuinely signed fixture manifest.
    cleanup = EngineTests.cleanup
    write = EngineTests.write

    def setUp(self):
        EngineTests.setUp(self)
        self.write()
        self.release = self.base / "release"
        (self.release / "payloads").mkdir(parents=True)
        target = self.release / "payloads/api-server.tar.gz"
        target.write_bytes(self.archive.read_bytes())
        self.manifest = {
            "schema": "gp.cloud-release-manifest.v1", "product": "guardian-posse-cloud-platform",
            "components": [{"directory": "artifacts/api-server", "kind": "api", "basePath": "/api",
                            "payload": "payloads/api-server.tar.gz", "regularFiles": 2}],
            "files": [{"path": "payloads/api-server.tar.gz", **self.expected}],
        }
        raw = json.dumps(self.manifest).encode()
        self.manifest_hash = hashlib.sha256(raw).hexdigest()
        fixture = json.loads(subprocess.check_output([shutil.which("node"), "-e", """
const c=require('node:crypto'),fs=require('node:fs');
const {privateKey,publicKey}=c.generateKeyPairSync('ec',{namedCurve:'prime256v1'});
const b=fs.readFileSync(0);
console.log(JSON.stringify({pem:publicKey.export({type:'spki',format:'pem'}),
pin:c.createHash('sha256').update(publicKey.export({type:'spki',format:'der'})).digest('hex'),
sig:c.sign('sha256',b,privateKey).toString('base64')}));
"""], input=raw))
        pins = {"manifestSha256": self.manifest_hash, "filesCount": 3, "componentsCount": 1,
                "trust": {"keys": [{"keyId": "fixture", "algorithm": "ECDSA_P256_SHA256",
                                   "status": "active", "spkiSha256": fixture["pin"],
                                   "publicKeyPem": fixture["pem"]}]}}
        (self.release / "release-manifest.json").write_bytes(raw)
        (self.release / "release-signature.json").write_text(json.dumps({
            "schema": "gp.release-signature-envelope.v1", "algorithm": "ECDSA_P256_SHA256",
            "keyId": "fixture", "signature": fixture["sig"]}))
        for path in self.release.rglob("*"):
            if path.is_file():
                path.chmod(0o444)
        self.gate = {
            "RELEASE": self.release, "read_checked": archive_gate.read_checked,
            "verify_release": lambda: archive_gate.verify_release(
                self.release, shutil.which("node"), pins, owner=os.geteuid(),
                anchor=self.base, check_runtime=False, work_root=self.base)}
        self.pinned = patch.object(binding, "MANIFEST", self.manifest_hash)
        self.pinned.start()
        self.addCleanup(self.pinned.stop)

    def prepared(self):
        plans, index, files = binding.build_plans(self.gate, owner=os.geteuid())
        root = binding.prepare_runtime(self.gate, plans, index, files, parent=self.base / "runtimes",
                                       owner=os.geteuid(), anchor=self.base)
        return root, plans, index, files

    def test_signed_archive_to_extracted_binding_is_verified_and_idempotent(self):
        root, plans, index, files = self.prepared()
        checked = binding.verify_runtime(root, plans, index, owner=os.geteuid())
        self.assertTrue(checked["publisherSignatureVerified"])
        self.assertTrue(checked["extractedRuntimeVerified"])
        self.assertFalse(checked["applicationStarted"])
        self.assertFalse(checked["serviceGateWired"])
        before = (root / "api-server/tool").stat().st_ino
        retried = binding.prepare_runtime(self.gate, plans, index, files, parent=root.parent,
                                         owner=os.geteuid(), anchor=self.base)
        self.assertEqual(root, retried)
        self.assertEqual((root / "api-server/tool").stat().st_ino, before)

    def test_bad_signature_stops_before_any_runtime_directory_is_created(self):
        path = self.release / "release-signature.json"
        path.chmod(0o644)
        envelope = json.loads(path.read_text())
        envelope["signature"] = "AAAA"
        path.write_text(json.dumps(envelope))
        with self.assertRaisesRegex(RuntimeError, "publisher signature rejected"):
            binding.build_plans(self.gate, owner=os.geteuid())
        self.assertFalse((self.base / "runtimes").exists())

    def test_forging_local_binding_index_does_not_change_signed_expectations(self):
        root, plans, index, _ = self.prepared()
        metadata = root / binding.INDEX
        metadata.chmod(0o644)
        changed = copy.deepcopy(index)
        changed["components"][0]["treeSha256"] = "0" * 64
        metadata.write_bytes(binding.canonical(changed))
        metadata.chmod(0o444)
        rebuilt, expected_index, _ = binding.build_plans(self.gate, owner=os.geteuid())
        with self.assertRaisesRegex(RuntimeError, "signed-archive reconstruction"):
            binding.verify_runtime(root, rebuilt, expected_index, owner=os.geteuid())

    def test_partial_existing_runtime_is_not_replaced_or_repaired(self):
        plans, index, files = binding.build_plans(self.gate, owner=os.geteuid())
        destination = self.base / "runtimes" / self.manifest_hash
        destination.mkdir(parents=True)
        destination.chmod(0o555)
        before = destination.stat().st_ino
        with self.assertRaisesRegex(RuntimeError, "missing runtime"):
            binding.prepare_runtime(self.gate, plans, index, files, parent=destination.parent,
                                    owner=os.geteuid(), anchor=self.base)
        self.assertEqual(destination.stat().st_ino, before)
        self.assertEqual(list(destination.iterdir()), [])

    def test_extraction_failure_cleans_only_new_private_stage(self):
        plans, index, files = binding.build_plans(self.gate, owner=os.geteuid())
        parent = self.base / "runtimes"
        parent.mkdir()
        untouched = parent / "other-release"
        untouched.mkdir()
        (untouched / "keep").write_bytes(b"preserve")
        with patch.object(binding, "scan_archive", side_effect=RuntimeError("fixture failure")):
            with self.assertRaisesRegex(RuntimeError, "fixture failure"):
                binding.prepare_runtime(self.gate, plans, index, files, parent=parent,
                                        owner=os.geteuid(), anchor=self.base)
        self.assertEqual([p.name for p in parent.iterdir()], ["other-release"])
        self.assertEqual((untouched / "keep").read_bytes(), b"preserve")

    def test_insufficient_space_stops_before_stage_creation(self):
        plans, index, files = binding.build_plans(self.gate, owner=os.geteuid())
        usage = shutil.disk_usage(self.base)._replace(free=0)
        with patch.object(shutil, "disk_usage", return_value=usage):
            with self.assertRaisesRegex(RuntimeError, "insufficient space"):
                binding.prepare_runtime(self.gate, plans, index, files,
                                        parent=self.base / "runtimes",
                                        owner=os.geteuid(), anchor=self.base)
        self.assertEqual(list((self.base / "runtimes").iterdir()), [])


class InstallationTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.lock = Path(self.temp.name) / "lock"
        self.source = b"fixture binding helper"
        self.checked = {"status": "PILOT_EXTRACTED_RUNTIME_BINDING_VERIFIED",
                        "publisherSignatureVerified": True, "extractedRuntimeVerified": True,
                        "applicationStarted": False, "serviceGateWired": False}

    def install(self, *, existing=False, archive_error=False, child_error=False, lock_uid=0):
        self.gate = {"require_target": unittest.mock.Mock(),
                     "read_checked": unittest.mock.Mock(return_value=(9, "hash", b"different")),
                     "publish_verifier": unittest.mock.Mock()}
        original_open = os.open
        def opened(path, *args, **kwargs):
            if Path(path).name == "binding.lock":
                path = self.lock
            return original_open(path, *args, **kwargs)
        with ExitStack() as stack:
            stack.enter_context(patch.object(binding, "load_archive_verifier", return_value=self.gate))
            stack.enter_context(patch.object(binding, "secure_path"))
            stack.enter_context(patch.object(binding, "private_lock_directory",
                                             return_value=Path(self.temp.name)))
            stack.enter_context(patch.object(os, "open", side_effect=opened))
            stack.enter_context(patch.object(os, "fstat", return_value=SimpleNamespace(
                st_mode=0o100600, st_uid=lock_uid, st_nlink=1)))
            stack.enter_context(patch.object(os.path, "lexists", return_value=existing))
            self.build = stack.enter_context(patch.object(binding, "build_plans",
                side_effect=RuntimeError("archive rejected") if archive_error else None,
                return_value=({}, {}, {})))
            self.prepare = stack.enter_context(patch.object(binding, "prepare_runtime"))
            self.run = stack.enter_context(patch.object(subprocess, "run",
                return_value=subprocess.CompletedProcess([], 1 if child_error else 0,
                    json.dumps(self.checked), "fixture child rejection" if child_error else "")))
            output = stack.enter_context(redirect_stdout(io.StringIO()))
            stack.enter_context(redirect_stderr(io.StringIO()))
            binding.install_from_source(self.source)
            return json.loads(output.getvalue())

    def test_installed_copy_is_rechecked_before_success_is_reported(self):
        checked = self.install()
        self.assertEqual(checked["status"], "PILOT_RUNTIME_BOUND_NOT_ACTIVATED")
        self.assertFalse(checked["applicationStarted"])
        self.gate["publish_verifier"].assert_called_once_with(self.source, destination=binding.INSTALL)
        self.assertEqual(self.run.call_args.args[0], ["/usr/bin/python3", "-I", str(binding.INSTALL)])
        self.assertEqual(self.run.call_args.kwargs["env"], {"PATH": "/usr/bin:/bin", "LANG": "C.UTF-8"})
        self.assertEqual(self.run.call_args.kwargs["timeout"], 600)

    def test_archive_failure_prevents_extraction_and_installation(self):
        with self.assertRaisesRegex(RuntimeError, "archive rejected"):
            self.install(archive_error=True)
        self.prepare.assert_not_called()
        self.gate["publish_verifier"].assert_not_called()

    def test_conflicting_verifier_is_not_replaced_and_no_runtime_is_prepared(self):
        with self.assertRaisesRegex(RuntimeError, "different binding verifier"):
            self.install(existing=True)
        self.build.assert_not_called()
        self.prepare.assert_not_called()

    def test_failed_installed_verifier_has_no_success_result(self):
        with self.assertRaisesRegex(RuntimeError, "fixture child rejection"):
            self.install(child_error=True)

    def test_unsafe_lock_prevents_all_runtime_mutation(self):
        with self.assertRaisesRegex(RuntimeError, "unsafe binding lock"):
            self.install(lock_uid=1000)
        self.build.assert_not_called()
        self.prepare.assert_not_called()


class PrivateLockDirectoryTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.base = Path(self.temp.name)
        self.directory = self.base / "guardian-posse-cloud"

    def prepare(self):
        return binding.private_lock_directory(self.directory, owner=os.geteuid(), anchor=self.base)

    def test_shared_sticky_lock_directory_does_not_block_private_lock_creation(self):
        shared = self.base / "lock"
        shared.mkdir()
        shared.chmod(0o1777)
        before = shared.stat()
        self.assertEqual(self.prepare(), self.directory)
        self.assertEqual(self.directory.stat().st_mode & 0o7777, 0o700)
        self.assertEqual(shared.stat().st_ino, before.st_ino)
        self.assertEqual(shared.stat().st_mode & 0o7777, 0o1777)
        self.assertEqual(self.prepare(), self.directory)

    def test_existing_nonprivate_directory_is_rejected_without_chmod(self):
        self.directory.mkdir(mode=0o755)
        with self.assertRaisesRegex(RuntimeError, "mode 0700"):
            self.prepare()
        self.assertEqual(self.directory.stat().st_mode & 0o777, 0o755)

    def test_symlink_or_file_at_private_lock_path_is_rejected(self):
        self.directory.symlink_to(self.base, target_is_directory=True)
        with self.assertRaisesRegex(RuntimeError, "unsafe trusted"):
            self.prepare()
        self.directory.unlink()
        self.directory.write_bytes(b"preserve")
        with self.assertRaisesRegex(RuntimeError, "unsafe trusted"):
            self.prepare()
        self.assertEqual(self.directory.read_bytes(), b"preserve")

    def test_untrusted_parent_is_rejected_before_creation(self):
        self.base.chmod(0o777)
        with self.assertRaisesRegex(RuntimeError, "unsafe trusted"):
            self.prepare()
        self.assertFalse(self.directory.exists())
        self.base.chmod(0o700)


if __name__ == "__main__":
    unittest.main()
