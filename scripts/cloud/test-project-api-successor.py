#!/usr/bin/env python3
"""Synthetic preparation tests; signature-verifier success is explicitly mocked."""
import contextlib
import hashlib
import importlib.util
import io
import json
from pathlib import Path
import subprocess
import tarfile
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location(
    "successor", Path(__file__).with_name("prepare-project-api-successor.py"))
builder = importlib.util.module_from_spec(spec)
spec.loader.exec_module(builder)


class SuccessorTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        root = Path(self.temp.name)
        generated = root / "generated-artifacts"
        prior = generated / "prior"
        source = generated / "source"
        prior.mkdir(parents=True)
        dist = source / "artifacts/api-server/dist"
        dist.mkdir(parents=True)
        self.output = generated / "new-candidate"
        runtime = root / "fixture-runtime"
        (runtime / "dist").mkdir(parents=True)
        (runtime / "dist/index.mjs").write_text("// old synthetic API")
        (runtime / "package.json").write_text('{"dependencies":{"unchanged":"1.0.0"}}')
        (dist.parent / "package.json").write_text((runtime / "package.json").read_text())
        (dist / "index.mjs").write_text("// new synthetic API")
        (dist / "build-inputs.sha256").write_text("synthetic-freshness-marker\n")
        (dist / "cloud-boot-policy.json").write_text(json.dumps({
            "cloudPilotBuild": True, "automaticStartupTasksAllowed": False,
            "governedTrainingWorkerAllowed": False, "mutableRuntimeRelayAllowed": False,
        }))
        (dist / "cloud-first-admin-policy.json").write_text(json.dumps({
            "publicSetupDenied": True, "runtimeOverride": False,
        }))
        (prior / "payloads").mkdir()
        with tarfile.open(prior / "payloads/api.tar.gz", "w:gz") as archive:
            archive.add(runtime, arcname=".")
        component = {"directory": "artifacts/api-server", "payload": "payloads/api.tar.gz", "regularFiles": 2}
        (prior / "payload-inventory.json").write_text(json.dumps({"components": [component]}))
        (prior / "build-provenance.json").write_text("{}")
        (prior / "unchanged-web.txt").write_text("synthetic unchanged browser bytes")
        manifest = {"components": [component], "files": [
            {"path": name, "size": (prior / name).stat().st_size, "sha256": builder.digest(prior / name)}
            for name in ["payloads/api.tar.gz", "payload-inventory.json", "build-provenance.json", "unchanged-web.txt"]
        ]}
        (prior / "release-manifest.json").write_text(json.dumps(manifest))
        (prior / "release-signature.json").write_text("synthetic prior signature, not valid")
        self.root, self.prior, self.source = root, prior, source
        self.addCleanup(patch.stopall)
        patch.multiple(builder, ROOT=root, PRIOR=prior, SOURCE=source,
                       PRIOR_SHA=builder.digest(prior / "release-manifest.json")).start()
        original_run = subprocess.run

        def synthetic_controls(args, **kwargs):
            if args[0] == "node":
                return subprocess.CompletedProcess(args, 0)
            return original_run(args, **kwargs)

        self.run = patch.object(builder.subprocess, "run", side_effect=synthetic_controls).start()
        patch.object(builder.subprocess, "check_output", side_effect=lambda args, **kwargs: (
            "synthetic-commit\n" if "rev-parse" in args else b" M synthetic-file\n")).start()

    def prepare(self):
        with contextlib.redirect_stdout(io.StringIO()):
            builder.prepare(self.output)

    def test_existing_candidate_is_not_replaced(self):
        self.output.mkdir()
        with self.assertRaisesRegex(AssertionError, "new owned candidate"):
            self.prepare()
        self.run.assert_not_called()

    def test_outside_candidate_is_denied(self):
        with self.assertRaisesRegex(AssertionError, "new owned candidate"):
            builder.prepare(self.root / "outside")
        self.run.assert_not_called()

    def test_prior_manifest_mismatch_is_denied(self):
        (self.prior / "release-manifest.json").write_text("{}")
        with self.assertRaisesRegex(AssertionError, "prior identity differs"):
            self.prepare()
        self.assertFalse(self.output.exists())
        self.run.assert_not_called()

    def test_changed_dependencies_require_independent_staging(self):
        (self.source / "artifacts/api-server/package.json").write_text('{"dependencies":{"changed":"2.0"}}')
        with self.assertRaisesRegex(AssertionError, "dependency changes"):
            self.prepare()
        self.assertFalse(self.output.exists())

    def test_verifier_failure_stops_before_publication(self):
        self.run.side_effect = RuntimeError("synthetic verifier rejection")
        with self.assertRaisesRegex(RuntimeError, "verifier rejection"):
            self.prepare()
        self.assertFalse(self.output.exists())

    def test_successor_remains_unsigned_and_preserves_browser_bytes(self):
        self.prepare()
        self.assertFalse((self.output / "release-signature.json").exists())
        self.assertEqual((self.output / "unchanged-web.txt").read_bytes(),
                         (self.prior / "unchanged-web.txt").read_bytes())
        manifest = json.loads((self.output / "release-manifest.json").read_text())
        for entry in manifest["files"]:
            target = self.output / entry["path"]
            self.assertEqual(entry["size"], target.stat().st_size)
            self.assertEqual(entry["sha256"], builder.digest(target))
        with tarfile.open(self.output / "payloads/api.tar.gz") as archive:
            self.assertEqual(archive.extractfile("./dist/index.mjs").read(), b"// new synthetic API")
        provenance = json.loads((self.output / "build-provenance.json").read_text())
        self.assertFalse(provenance["targetQualificationVerified"])
        self.assertEqual(provenance["apiBuildInputSha256"], "synthetic-freshness-marker")
        self.assertEqual(sum("api-build-input-digest.ts" in " ".join(call.args[0])
                             for call in self.run.call_args_list), 2)


if __name__ == "__main__":
    unittest.main(verbosity=2)
