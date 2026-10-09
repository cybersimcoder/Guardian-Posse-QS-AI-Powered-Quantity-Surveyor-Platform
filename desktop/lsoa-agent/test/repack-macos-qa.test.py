import importlib.util
import json
import os
from pathlib import Path
import plistlib
import stat
import struct
import tempfile
import unittest
import zipfile

spec = importlib.util.spec_from_file_location("qa", Path(__file__).parents[1] / "scripts/repack-macos-qa.py")
qa = importlib.util.module_from_spec(spec)
spec.loader.exec_module(qa)


class QaPackageTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.app = self.root / "Guardian Posse LSOA.app"
        for directory in ("Contents/MacOS", "Contents/Resources", "Contents/Frameworks"):
            (self.app / directory).mkdir(parents=True)
        (self.app / "Contents/Info.plist").write_bytes(plistlib.dumps({
            "CFBundleIdentifier": "com.guardianposse.lsoa", "CFBundleShortVersionString": "0.1.0",
            "CFBundleExecutable": "LSOA",
        }))
        (self.app / "Contents/MacOS/LSOA").write_bytes(struct.pack("<II", 0xFEEDFACF, 0x0100000C))
        self.source = self.root / "desktop/lsoa-agent/dist/main.js"
        self.source.parent.mkdir(parents=True)
        self.regulations = self.source.parent.parent / "regulations"
        self.regulations.mkdir()
        self.source.write_bytes(b"current source")
        self.regulation_source = self.regulations / "rule.json"
        self.regulation_source.write_bytes(b"regulation")
        (self.source.parent.parent / "package.json").write_text(json.dumps({"main": "dist/main.js"}))
        self.write_asar()

    def write_asar(self, extra_files=None, unpacked_files=None):
        files = {
            "dist/main.js": self.source.read_bytes(),
            "regulations/rule.json": self.regulation_source.read_bytes(),
        }
        files.update(extra_files or {})
        tree = {"files": {}}
        payload = bytearray()
        for path, contents in files.items():
            parts = Path(path).parts
            node = tree
            for part in parts[:-1]:
                node = node["files"].setdefault(part, {"files": {}})
            node["files"][parts[-1]] = (
                {"unpacked": True, "size": len(contents)}
                if path in (unpacked_files or set())
                else {"offset": str(len(payload)), "size": len(contents)}
            )
            payload.extend(contents)
        header = json.dumps(tree).encode()
        (self.app / "Contents/Resources/app.asar").write_bytes(
            struct.pack("<IIII", 4, 8 + len(header), 4 + len(header), len(header)) + header + payload
        )

    def tearDown(self):
        self.tmp.cleanup()

    def test_current_source_passes_but_stale_source_and_wrong_arch_fail(self):
        self.assertEqual(qa.validate_app(self.app, self.root), self.app)
        self.source.write_text("changed source")
        with self.assertRaisesRegex(ValueError, "Stale app payload"):
            qa.validate_app(self.app, self.root)
        (self.app / "Contents/MacOS/LSOA").write_bytes(struct.pack("<II", 0xFEEDFACF, 0x01000007))
        with self.assertRaisesRegex(ValueError, "ARM64"):
            qa.validate_app(self.app, self.root)

    def assert_directory_invalid(self, directory, source_file, missing, message):
        backup = directory.with_name(directory.name + "-removed")
        contents = source_file.read_bytes() if not missing else None
        if missing:
            directory.rename(backup)
        else:
            source_file.unlink()
        try:
            with self.assertRaisesRegex(ValueError, message):
                qa.validate_app(self.app, self.root)
        finally:
            if missing:
                backup.rename(directory)
            else:
                source_file.write_bytes(contents)

    def test_missing_dist_directory_is_rejected(self):
        self.assert_directory_invalid(
            self.source.parent, self.source, True, "Missing expected source directory: dist"
        )

    def test_empty_dist_directory_is_rejected(self):
        self.assert_directory_invalid(
            self.source.parent, self.source, False, "nonempty runtime source directory: dist"
        )

    def test_missing_regulations_directory_is_rejected(self):
        self.assert_directory_invalid(
            self.regulations, self.regulation_source, True,
            "Missing expected source directory: regulations",
        )

    def test_empty_regulations_directory_is_rejected(self):
        self.assert_directory_invalid(
            self.regulations, self.regulation_source, False,
            "nonempty runtime source directory: regulations",
        )

    def test_missing_compiled_application_entrypoint_is_rejected(self):
        (self.source.parent.parent / "package.json").write_text(
            json.dumps({"main": "dist/not-built.js"})
        )
        with self.assertRaisesRegex(ValueError, "Missing compiled application entrypoint"):
            qa.validate_app(self.app, self.root)

    def test_extra_stale_asar_file_is_rejected(self):
        self.write_asar({"dist/old-bundle.js": b"stale build output"})
        with self.assertRaisesRegex(ValueError, "extra packaged files: dist/old-bundle.js"):
            qa.validate_app(self.app, self.root)

    def test_standalone_worker_requires_exact_unpacked_bytes(self):
        relative = "dist/spreadsheet-parser-worker.cjs"
        contents = b"standalone parser"
        (self.source.parent / "spreadsheet-parser-worker.cjs").write_bytes(contents)
        self.write_asar({relative: contents}, {relative})
        target = self.app / "Contents/Resources/app.asar.unpacked" / relative
        with self.assertRaisesRegex(ValueError, "Missing regular unpacked worker"):
            qa.validate_app(self.app, self.root)
        target.parent.mkdir(parents=True)
        target.write_bytes(contents)
        self.assertEqual(qa.validate_app(self.app, self.root), self.app)
        target.write_bytes(b"stale")
        with self.assertRaisesRegex(ValueError, "Stale app payload"):
            qa.validate_app(self.app, self.root)

    def test_payload_parity_does_not_allow_qa_repacking_a_signed_app(self):
        (self.app / "Contents/_CodeSignature").mkdir()
        self.assertEqual(qa.validate_payload(self.app, self.root), self.app)
        with self.assertRaisesRegex(ValueError, "cannot replace a signed app"):
            qa.validate_app(self.app, self.root)

    def test_worker_file_and_parent_symlinks_are_rejected(self):
        relative = "dist/spreadsheet-parser-worker.cjs"
        contents = b"standalone parser"
        (self.source.parent / "spreadsheet-parser-worker.cjs").write_bytes(contents)
        self.write_asar({relative: contents}, {relative})
        outside = self.root / "outside"
        outside.mkdir()
        (outside / "worker.cjs").write_bytes(contents)
        target = self.app / "Contents/Resources/app.asar.unpacked" / relative
        target.parent.mkdir(parents=True)
        target.symlink_to(outside / "worker.cjs")
        with self.assertRaisesRegex(ValueError, "Missing regular unpacked worker"):
            qa.validate_payload(self.app, self.root)
        target.unlink()
        target.parent.rmdir()
        (outside / target.name).write_bytes(contents)
        target.parent.symlink_to(outside, target_is_directory=True)
        with self.assertRaisesRegex(ValueError, "Missing regular unpacked worker"):
            qa.validate_payload(self.app, self.root)

    def test_typescript_and_source_maps_are_excluded_from_both_file_sets(self):
        (self.source.parent / "main.ts").write_text("source-only TypeScript")
        (self.regulations / "regulations.map").write_text("source map")
        self.write_asar({
            "dist/old-output.ts": b"source-only TypeScript",
            "regulations/old-output.map": b"source map",
        })
        self.assertEqual(qa.validate_app(self.app, self.root), self.app)

    def test_signed_app_is_not_repacked_as_qa(self):
        (self.app / "Contents/_CodeSignature").mkdir()
        with self.assertRaisesRegex(ValueError, "signed app"):
            qa.validate_app(self.app, self.root)

    def test_framework_symlinks_are_preserved_not_flattened(self):
        framework = self.app / "Contents/Frameworks"
        (framework / "binary").write_bytes(b"native")
        (framework / "link").symlink_to("binary")
        output = self.root / "app.zip"
        qa.repack(self.app, output)
        with zipfile.ZipFile(output) as z:
            info = z.getinfo("Guardian Posse LSOA.app/Contents/Frameworks/link")
            self.assertTrue(stat.S_ISLNK(info.external_attr >> 16))
            self.assertEqual(z.read(info), b"binary")
        (framework / "outside").symlink_to("../../../../outside")
        with self.assertRaisesRegex(ValueError, "Unsafe app symlink"):
            qa.repack(self.app, self.root / "bad.zip")


if __name__ == "__main__":
    unittest.main()