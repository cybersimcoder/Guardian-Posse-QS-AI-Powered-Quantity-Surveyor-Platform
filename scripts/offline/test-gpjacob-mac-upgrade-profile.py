#!/usr/bin/env python3
"""The web checklist and canonical manual share one preparation-only profile."""
import importlib.util
import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("operator_manual", ROOT / "scripts/offline/build-operator-manual.py")
manual = importlib.util.module_from_spec(spec)
spec.loader.exec_module(manual)


class ExistingMacProfileTests(unittest.TestCase):
    def test_profile_stays_preparation_only_and_covers_preserved_custody(self):
        profile = json.loads((ROOT / manual.GPJACOB_MAC_PROFILE).read_text())
        self.assertEqual(profile["status"], "PREPARATION_ONLY")
        self.assertEqual(len(profile["steps"]), 5)
        text = manual.mac_upgrade_preparation()
        for entry in profile["preserve"]:
            self.assertIn(entry, text)
        for step in profile["steps"]:
            self.assertIn(step["title"], text)
            self.assertIn(step["detail"], text)
        self.assertIn(profile["authority"], text)
        self.assertNotIn("--apply", text)
        self.assertNotIn("-----BEGIN", text)

    def test_assembled_manual_resolves_profile_and_preserves_historical_pins(self):
        text = manual.assemble()
        self.assertNotIn("{{GPJACOB_EXISTING_MAC_PROFILE}}", text)
        self.assertIn("GPJacob existing-Mac upgrade preparation", text)
        self.assertIn(manual.mac_upgrade_preparation(), text)
        self.assertIn("ccbab141b6e1101fefea2924ebe296e42d53d053", text)
        self.assertIn("a58a7ae59100f8903fd6ca1247e044149bd5a66f636b93acfd234701fed35075", text)
        body, _ = manual.render(text)
        profile = json.loads((ROOT / manual.GPJACOB_MAC_PROFILE).read_text())
        self.assertIn(f'id="{profile["manualAnchor"]}"', body)


if __name__ == "__main__":
    unittest.main()
