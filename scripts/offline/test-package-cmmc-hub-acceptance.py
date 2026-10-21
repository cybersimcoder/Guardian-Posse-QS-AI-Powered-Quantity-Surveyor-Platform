import hashlib
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
import zipfile

spec = importlib.util.spec_from_file_location(
    "package_cmmc", Path(__file__).with_name("package-cmmc-hub-acceptance.py"))
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class AcceptanceKitTests(unittest.TestCase):
    def test_deterministic_allowlisted_package_with_exact_member_pins(self):
        with tempfile.TemporaryDirectory() as tmp:
            a, b = Path(tmp) / "a", Path(tmp) / "b"
            first = module.package(a, "a" * 40, "b" * 40)
            second = module.package(b, "a" * 40, "b" * 40)
            self.assertEqual(first, second)
            with zipfile.ZipFile(a / "cmmc-hub-acceptance-kit.zip") as z:
                self.assertEqual(set(z.namelist()), {
                    "verify-cmmc-hub-exports.mjs", "acceptance-guide.md",
                    "source-status.json", "SHA256SUMS"})
                for line in z.read("SHA256SUMS").decode().splitlines():
                    expected, name = line.split("  ", 1)
                    self.assertEqual(expected, hashlib.sha256(z.read(name)).hexdigest())
                status = json.loads(z.read("source-status.json"))
                self.assertFalse(status["productionReady"])
                self.assertFalse(status["sourceUpdateIncluded"])
                self.assertFalse(status["githubSourceVerified"])
                self.assertEqual(status["releaseSignature"], "NOT_PROVIDED")
            self.assertEqual(a.stat().st_mode & 0o077, 0)

    def test_html_embeds_the_exact_zip_and_has_no_external_asset_dependency(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "kit"
            module.package(out, "a" * 40, "b" * 40)
            text = (out / "mac-hub-cmmc-preparation-and-acceptance.html").read_text()
            import base64
            import re
            encoded = re.search(r"data:application/zip;base64,([^\"]+)", text).group(1)
            self.assertEqual(base64.b64decode(encoded), (out / "cmmc-hub-acceptance-kit.zip").read_bytes())
            self.assertNotIn('src="http', text)
            self.assertNotIn('href="http', text)
            self.assertIn("not a source update", text)

    def test_refuses_existing_output_without_replacing_it(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "keep"
            out.mkdir()
            keep = out / "do-not-change"
            keep.write_text("preserve")
            with self.assertRaises(ValueError):
                module.package(out, "a" * 40, "b" * 40)
            self.assertEqual(keep.read_text(), "preserve")
            self.assertEqual(list(out.iterdir()), [keep])

    def test_refuses_unknown_source_reference(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "not-created"
            with self.assertRaises(ValueError):
                module.package(out, "not-a-pin", "b" * 40)
            self.assertFalse(out.exists())


if __name__ == "__main__":
    unittest.main()
