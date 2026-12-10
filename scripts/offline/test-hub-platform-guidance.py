#!/usr/bin/env python3
"""Source/document contracts only. Never run installers or platform controls."""
import importlib.util
import json
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("manual", ROOT / "scripts/offline/build-operator-manual.py")
manual = importlib.util.module_from_spec(spec)
spec.loader.exec_module(manual)


class PlatformCopyTests(unittest.TestCase):
    def test_every_online_command_and_warning_is_in_assembled_manual(self):
        text = manual.assemble()
        for guide in json.loads((ROOT / manual.PLATFORM_GUIDANCE).read_text()).values():
            for field in ["title", "summary", "prerequisites", "limitations", "update"]:
                self.assertIn(guide[field], text)
            for step in guide["steps"]:
                for field in ["label", "command", "note"]:
                    self.assertIn(step[field], text)
        self.assertNotIn("{{HUB_PLATFORM_GUIDANCE}}", text)

    def test_public_download_matches_freshly_generated_manual(self):
        import hashlib
        import subprocess
        subprocess.run(["node", "scripts/offline/publish-hub-workflow.mjs"],
                       cwd=ROOT, check=True, capture_output=True, text=True)
        public = ROOT / "artifacts/guardianposse-grid/public/field-toolkit"
        actual = (public / "Guardian-Posse-Operator-Manual.html").read_bytes()
        self.assertEqual(actual, (manual.OUT / "Guardian-Posse-Operator-Manual.html").read_bytes())
        checksums = json.loads((public / "hub-workflow-checksums.json").read_text())
        self.assertEqual(checksums["files"]["Guardian-Posse-Operator-Manual.html"],
                         hashlib.sha256(actual).hexdigest())
        self.assertIn(b"Cross-platform installation and updates", actual)
        self.assertIn(b"prepare-windows-frontend.ps1", actual)


if __name__ == "__main__":
    unittest.main()
