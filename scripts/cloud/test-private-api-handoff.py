#!/usr/bin/env python3
"""Exact handoff checks against retained archives. No cloud/application execution."""
import hashlib
import importlib.util
import json
from pathlib import Path
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]
GEN = ROOT / "generated-artifacts"
KIT = GEN / "gp-cloud-project-api-live-update"


def module(source, name):
    scope = {"__name__": name}
    exec(compile(source, name, "exec"), scope)
    return scope


class HandoffTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if not KIT.exists():
            raise unittest.SkipTest("Build the exact live handoff and retain its predecessor archives first")
        cls.packet = json.loads((KIT / "api-update-inputs.json").read_text())
        cls.old_packet = json.loads((GEN / "gp-cloud-private-browser-update-20261116/activation-inputs.json").read_text())
        cls.old = module(cls.old_packet["activation"]["controller"], "inert_old_activation")
        cls.controls = module(cls.old_packet["runtime"]["sources"]["connect-canonical-startup.py"], "inert_startup")
        cls.new = module(cls.packet["controller"], "inert_api_update")

    def test_exact_source_pins_and_original_environment_and_sandbox(self):
        for name, pin in self.new["SOURCE_PINS"].items():
            self.assertEqual(hashlib.sha256(self.packet["sources"][name].encode()).hexdigest(), pin)
        old = self.old["unit"](self.controls)
        runtime = Path("/srv/guardian-posse/cloud-runtimes") / self.new["MANIFEST"]
        actual = self.new["api_unit"](self.old, self.controls, runtime)
        expected = old.replace(str(self.controls["RUNTIME"] / "api-server").encode(),
                               str(runtime / "api-server").encode()).replace(
            (str(self.old["INSTALL"]) + " --verify-config").encode(),
            (str(self.new["INSTALL"]) + " --verify").encode())
        self.assertEqual(actual, expected)
        self.assertIn(("EnvironmentFile=" + str(self.old["CONFIG"] / "runtime.env")).encode(), actual)
        self.assertIn(("ReadWritePaths=" + str(self.old["STATE"])).encode(), actual)
        self.assertEqual(self.new["OLD_ACTIVATION_SHA"],
                         hashlib.sha256(self.old_packet["activation"]["controller"].encode()).hexdigest())

    def test_exact_delta_reconstructs_the_pinned_complete_archive(self):
        stager = module((KIT / "stage-api-release.py").read_text(), "inert_api_stager")
        gate = module(stager["STAGE_CONTROL_SOURCE"], "inert_stage_gate")
        self.assertEqual(stager["CHANGED_PAYLOADS"],
                         {"payloads/api-server.tar.gz", "build-provenance.json"})
        self.assertEqual(stager["MANIFEST"], self.new["MANIFEST"])
        self.assertEqual(stager["PREVIOUS"], self.new["WEB_MANIFEST"])
        delta = (KIT / "signed-api-delta.zip").read_bytes()
        pins = dict(gate["PINS"], deltaSha256=hashlib.sha256(delta).hexdigest())

        def read(path, owner, limit, capture):
            raw = path.read_bytes()
            self.assertLessEqual(len(raw), limit)
            return len(raw), hashlib.sha256(raw).hexdigest(), raw

        with tempfile.TemporaryDirectory(dir=GEN, prefix=".api-handoff-test-") as temporary:
            output = Path(temporary) / "full.zip"
            result = stager["reconstruct"](delta, GEN / "gp-cloud-application-auth-candidate",
                                           output, pins, read)
            self.assertTrue(result["unchangedArchivesReused"])
            self.assertEqual(output.stat().st_size, gate["PINS"]["zipSize"])

    def test_native_probe_is_syntax_valid_and_binds_the_new_runtime(self):
        native = module(self.packet["sources"]["native-probe-library.py"], "inert_native_library")
        adapted = dict(self.controls, MANIFEST=self.new["MANIFEST"],
                       RUNTIME=Path("/srv/guardian-posse/cloud-runtimes") / self.new["MANIFEST"])
        source = native["probe_script"](adapted)
        self.assertIn(self.new["MANIFEST"].encode(), source)
        self.assertIn(str(adapted["RUNTIME"] / "api-server").encode(), source)
        self.assertNotIn(b"runtime.env", source)
        self.assertNotIn(b"DATABASE_URL", source)
        subprocess.run(["node", "--check"], input=source, check=True, capture_output=True, timeout=30)

    def test_launcher_checks_all_inputs_without_contacting_google(self):
        result = subprocess.run(["python3", "-I", str(KIT / "run-api-update.py"), "--verify-only"],
                                check=True, capture_output=True, text=True, timeout=30)
        self.assertEqual(result.stdout.strip(), "API_UPDATE_HANDOFF_CHECKSUMS_VERIFIED")


if __name__ == "__main__":
    unittest.main(verbosity=2)
