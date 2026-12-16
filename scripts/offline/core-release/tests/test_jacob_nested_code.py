"""Synthetic only: checks orchestration, never performs Apple verification."""
import sys
import json
from pathlib import Path
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from mac_app_inputs import verify_nested_macos_code, jacob_release_input

class NestedCodeTests(unittest.TestCase):
    def test_new_jacob_shell_requires_matching_candidate_metadata(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            shell, runtime = root / "shell", root / "runtime"
            shell.mkdir(); runtime.mkdir()
            (shell / "main.js").write_text('entryPath: "jacob"')
            (shell / "package.json").write_text('{"version":"1.0.0"}')
            with self.assertRaises((ValueError, FileNotFoundError)):
                jacob_release_input(shell, runtime)
            source = Path(__file__).resolve().parents[4] / "lib/verigate-contract/src/jacob-release.json"
            data = json.loads(source.read_text())
            (shell / "package.json").write_text(json.dumps({"version": data["desktopDelivery"]["version"]}))
            target = runtime / "lib/verigate-contract/src/jacob-release.json"
            target.parent.mkdir(parents=True)
            target.write_text(json.dumps(data))
            self.assertEqual(jacob_release_input(shell, runtime)["qualification"], "candidate")
            data["desktopRelease"] = "wrong-version"
            target.write_text(json.dumps(data))
            with self.assertRaisesRegex(ValueError, "shell version"):
                jacob_release_input(shell, runtime)
            (shell / "main.js").write_text("retained legacy shell")
            self.assertIsNone(jacob_release_input(shell, runtime))

    def test_resources_helpers_and_libraries_are_verified_without_execution(self):
        with tempfile.TemporaryDirectory() as temp:
            app = Path(temp) / "Guardian Posse.app"
            resources = app / "Contents/Resources"
            resources.mkdir(parents=True)
            for name in ("native-helper", "addon.node", "library.dylib"):
                (resources / name).write_bytes(bytes.fromhex("cffaedfe") + b"synthetic")
            (resources / "web.js").write_text("export default 'no Apple signature needed';")
            (resources / "alias").symlink_to(resources / "native-helper")
            calls = []
            result = verify_nested_macos_code(app, calls.append)
            self.assertEqual(result["machOFilesVerified"], 3)
            self.assertFalse(result["signedOrExecuted"])
            self.assertEqual(len(calls), 3)
            self.assertTrue(all(row[:3] == ["/usr/bin/codesign", "--verify", "--strict"] for row in calls))

    def test_unsigned_nested_code_fails_the_whole_gate(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "helper").write_bytes(bytes.fromhex("cffaedfe") + b"synthetic")
            def reject(args):
                raise ValueError("signature refused")
            with self.assertRaisesRegex(ValueError, "signature refused"):
                verify_nested_macos_code(root, reject)

    def test_linked_external_directory_is_not_followed(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            app = root / "app"
            app.mkdir()
            external = root / "external"
            external.mkdir()
            (external / "helper").write_bytes(bytes.fromhex("cffaedfe"))
            (app / "outside").symlink_to(external)
            calls = []
            self.assertEqual(verify_nested_macos_code(app, calls.append)["machOFilesVerified"], 0)
            self.assertEqual(calls, [])

if __name__ == "__main__":
    unittest.main()
