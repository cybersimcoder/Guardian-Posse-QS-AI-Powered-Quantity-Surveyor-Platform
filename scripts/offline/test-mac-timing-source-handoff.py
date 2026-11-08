#!/usr/bin/env python3
"""Source-only handoff checks. Synthetic fixtures are never Mac acceptance."""
import base64
import hashlib
import html
import importlib.util
import io
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tarfile
import tempfile
import unittest

HERE = Path(__file__).resolve().parent
SPEC = importlib.util.spec_from_file_location("timing_handoff", HERE / "build-mac-timing-source-handoff.py")
handoff = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(handoff)


class HandoffTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        for dest, src in handoff.INPUTS.items():
            p = self.root / src
            p.parent.mkdir(parents=True, exist_ok=True)
            if dest.endswith(".mjs"):
                p.write_text('import fs from "node:fs";\nexport const fixture = true;\n')
            else:
                p.write_text("# WI-RTOS-03\nSynthetic operator document fixture.\n")
        self.node = shutil.which("node")
        self.assertIsNotNone(self.node)

    def build(self, suffix="out"):
        return handoff.build(self.root, self.root / suffix)

    def extract(self, archive):
        target = self.root / "extracted"
        target.mkdir()
        with tarfile.open(archive, "r:gz") as tar:
            tar.extractall(target, filter="data")
        # The delivered staging command sets umask 077. Mirror it for verifier tests.
        return target / handoff.PACKAGE_ROOT

    def verify(self, root, script=None):
        return subprocess.run([self.node, "--input-type=module", "-", str(root)],
                              input=script or handoff.verifier(), text=True,
                              capture_output=True, timeout=10,
                              env={"PATH": "/usr/bin:/bin", "LC_ALL": "C"})

    def test_deterministic_archive_is_allowlisted_regular_source_with_private_modes(self):
        _, archive, digest = self.build()
        _, second, second_digest = self.build("second")
        self.assertEqual(archive.read_bytes(), second.read_bytes())
        self.assertEqual(digest, second_digest)
        self.assertEqual(hashlib.sha256(archive.read_bytes()).hexdigest(), digest)
        with tarfile.open(archive, "r:gz") as tar:
            expected = {f"{handoff.PACKAGE_ROOT}/{p}" for p in handoff.INPUTS} | {
                f"{handoff.PACKAGE_ROOT}/manifest.json"}
            self.assertEqual({m.name for m in tar}, expected)
            for member in tar.getmembers():
                self.assertTrue(member.isfile())
                self.assertEqual(member.mode, 0o600)
                self.assertEqual(member.mtime, 0)
                self.assertNotIn("..", member.name.split("/"))
        with self.assertRaises(FileExistsError):
            self.build()

    def test_document_archive_and_literal_command_are_identical_delivered_bytes(self):
        doc, archive, digest = self.build()
        text = doc.read_text()
        encoded = re.search(r'href="data:application/gzip;base64,([^"]+)"', text)[1]
        self.assertEqual(base64.b64decode(encoded), archive.read_bytes())
        command = html.unescape(re.search(r'<pre id="command">(.*?)</pre>', text, re.S)[1])
        self.assertEqual(command, (doc.parent / "stage-command.txt").read_text())
        self.assertIn(digest, command)
        self.assertIn(archive.name, command)
        self.assertLess(command.index("gp_actual=$"), command.index("/usr/bin/tar -xzf"))
        self.assertNotIn("curl ", command)
        self.assertNotIn("launchctl", command)
        syntax = subprocess.run(["/bin/sh", "-n"], input=command, text=True,
                                capture_output=True, timeout=5)
        self.assertEqual(syntax.returncode, 0, syntax.stderr)
        if os.uname().sysname != "Darwin":
            refused = subprocess.run(["/bin/sh"], input=command, text=True,
                                     capture_output=True, timeout=5, env={"HOME": str(self.root)})
            self.assertNotEqual(refused.returncode, 0)
            self.assertIn("Apple Silicon Mac required", refused.stdout)
            self.assertFalse(list(self.root.glob("GP-RTOS-Timing-Review.*")))

    def test_exact_delivered_verifier_reads_sources_without_importing_them(self):
        sentinel = self.root / "SHOULD_NOT_EXIST"
        module = self.root / handoff.MODULES[0]
        module.write_text(f'import fs from "node:fs"; fs.writeFileSync({json.dumps(str(sentinel))}, "bad");\n')
        doc, archive, _ = self.build()
        command = html.unescape(re.search(r'<pre id="command">(.*?)</pre>', doc.read_text(), re.S)[1])
        script = command.split("<<'GP_TIMING_VERIFY'\n", 1)[1].split("\nGP_TIMING_VERIFY", 1)[0]
        result = self.verify(self.extract(archive), script)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads(result.stdout)["status"], "SOURCE_STAGED_VERIFIED")
        self.assertFalse(sentinel.exists())

    def test_mutated_missing_extra_and_symlinked_files_are_rejected(self):
        _, archive, _ = self.build()
        root = self.extract(archive)
        file = root / handoff.MODULES[0]
        original = file.read_bytes()
        file.write_text("changed")
        self.assertNotEqual(self.verify(root).returncode, 0)
        file.unlink()
        self.assertNotEqual(self.verify(root).returncode, 0)
        file.write_bytes(original)
        file.chmod(0o600)
        extra = root / "unexpected.env"
        extra.write_text("fixture")
        self.assertNotEqual(self.verify(root).returncode, 0)
        extra.unlink()
        file.unlink()
        file.symlink_to(self.root / handoff.MODULES[0])
        self.assertNotEqual(self.verify(root).returncode, 0)

    def test_source_symlinks_hardlinks_oversize_and_unassembled_manual_refused(self):
        p = self.root / handoff.MODULES[0]
        p.unlink()
        p.symlink_to(self.root / handoff.MODULES[1])
        with self.assertRaises(ValueError):
            self.build()
        p.unlink()
        os.link(self.root / handoff.MODULES[1], p)
        with self.assertRaises(ValueError):
            self.build()
        p.unlink()
        p.write_bytes(b"x" * (1048576 + 1))
        with self.assertRaises(ValueError):
            self.build()
        p.write_text("export const fixture = true;")
        manual = self.root / handoff.INPUTS["docs/GUARDIAN_POSSE_OPERATIONS_MANUAL.md"]
        manual.write_text("# WI-RTOS-03\n{{DAILY_OPERATIONS}}")
        with self.assertRaises(ValueError):
            self.build()

    def test_dependency_gap_and_manifest_duplicates_refused_even_with_matching_hashes(self):
        p = self.root / handoff.MODULES[0]
        p.write_text('import { missing } from "./missing.mjs";\n')
        _, archive, _ = self.build()
        root = self.extract(archive)
        self.assertNotEqual(self.verify(root).returncode, 0)
        manifest = root / "manifest.json"
        m = json.loads(manifest.read_text())
        m["files"][-1] = m["files"][0]
        manifest.write_text(json.dumps(m))
        self.assertNotEqual(self.verify(root).returncode, 0)

    def test_actual_workspace_module_closure_is_complete_without_imports(self):
        # Current source, not a fabricated stand-in; still not native qualification.
        for name in handoff.MODULES:
            shutil.copyfile(handoff.ROOT / name, self.root / name)
        _, archive, _ = self.build()
        result = self.verify(self.extract(archive))
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads(result.stdout)["files"], 7)

    def recover(self, doc, folder, script=None):
        if script is None:
            command = (doc.parent / "recover-command.txt").read_text()
            script = command.split("<<'GP_ARCHIVE_NODE'\n", 1)[1].split("\nGP_ARCHIVE_NODE", 1)[0]
        return subprocess.run([self.node, "--input-type=module", "-", str(doc), str(folder)],
                              input=script, text=True, capture_output=True, timeout=10,
                              env={"PATH": "/usr/bin:/bin", "LC_ALL": "C"})

    def test_exact_document_recovery_command_saves_pinned_archive_without_executing_html(self):
        doc, archive, digest = self.build()
        text = doc.read_text()
        command = html.unescape(re.search(r'<pre id="recovery">(.*?)</pre>', text, re.S)[1])
        self.assertEqual(command, (doc.parent / "recover-command.txt").read_text())
        syntax = subprocess.run(["/bin/sh", "-n"], input=command, text=True,
                                capture_output=True, timeout=5)
        self.assertEqual(syntax.returncode, 0, syntax.stderr)
        script = command.split("<<'GP_ARCHIVE_NODE'\n", 1)[1].split("\nGP_ARCHIVE_NODE", 1)[0]
        downloads = self.root / "Downloads"; downloads.mkdir()
        sentinel = self.root / "SHOULD_NOT_RUN"
        doc.write_text(text + f'<script>require("fs").writeFileSync("{sentinel}", "bad")</script>')
        result = self.recover(doc, downloads, script)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        saved = downloads / archive.name
        self.assertEqual(saved.read_bytes(), archive.read_bytes())
        self.assertEqual(hashlib.sha256(saved.read_bytes()).hexdigest(), digest)
        self.assertEqual(saved.stat().st_mode & 0o777, 0o600)
        self.assertFalse(sentinel.exists())
        before = saved.stat().st_mtime_ns
        again = self.recover(doc, downloads, script)
        self.assertTrue(json.loads(again.stdout)["alreadyPresent"])
        self.assertEqual(saved.stat().st_mtime_ns, before)

    def test_recovery_preserves_wrong_existing_file_and_refuses_symlinks(self):
        doc, archive, _ = self.build()
        downloads = self.root / "Downloads"; downloads.mkdir()
        target = downloads / archive.name
        target.write_text("preserve existing file")
        result = self.recover(doc, downloads)
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(target.read_text(), "preserve existing file")
        target.unlink()
        target.symlink_to(archive)
        self.assertNotEqual(self.recover(doc, downloads).returncode, 0)
        self.assertTrue(target.is_symlink())

    def test_recovery_rejects_wrong_or_missing_payload_without_writing_archive(self):
        doc, _, _ = self.build()
        downloads = self.root / "Downloads"; downloads.mkdir()
        text = doc.read_text()
        doc.write_text(re.sub(r'data:application/gzip;base64,[A-Za-z0-9+/=]+',
                             'data:application/gzip;base64,AAAA', text))
        result = self.recover(doc, downloads)
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(json.loads(result.stdout)["stage"], "verify_embedded_archive")
        self.assertEqual(list(downloads.iterdir()), [])
        doc.write_text("<html>No archive</html>")
        self.assertNotEqual(self.recover(doc, downloads).returncode, 0)


if __name__ == "__main__":
    unittest.main()
