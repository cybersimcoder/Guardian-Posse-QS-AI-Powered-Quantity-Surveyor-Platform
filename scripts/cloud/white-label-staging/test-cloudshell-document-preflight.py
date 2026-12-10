#!/usr/bin/env python3
"""Synthetic tests: no Google calls or VM connections."""
import importlib.util
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import time
import unittest

spec = importlib.util.spec_from_file_location(
    "preflight", Path(__file__).with_name("cloudshell-document-preflight.py"))
app = importlib.util.module_from_spec(spec)
spec.loader.exec_module(app)


class PreflightTests(unittest.TestCase):
    def inventory(self, args, projection):
        if args[:2] == ["projects", "describe"]:
            value = {"projectId": app.PROJECT, "projectNumber": app.PROJECT_NUMBER,
                     "lifecycleState": "ACTIVE"}
        elif args[:3] == ["compute", "instances", "describe"]:
            value = {"id": app.INSTANCE_ID, "name": app.VM,
                     "zone": "/zones/" + app.ZONE, "status": "RUNNING"}
        else:
            value = []
        return {"status": "observed", "data": value}

    def run_case(self, reader=None, ssh=False, host_result=None):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        root = Path(self.temp.name)
        key, known = root / "key", root / "known"
        if ssh:
            key.touch()
            known.touch()
        self.calls = []

        def runner(argv, timeout):
            self.calls.append(argv)
            return host_result or {"status": "observed",
                                   "text": "HOST_OBSERVATIONS_BEGIN\nHOST_OBSERVATIONS_END\n"}
        code = app.main(["--output", str(root / "result"), "--ssh-key", str(key),
                         "--known-hosts", str(known)], reader=reader or self.inventory,
                        runner=runner)
        return code, json.loads((root / "result/report.json").read_text())

    def test_wrong_project_stops_before_vm(self):
        seen = []
        def reader(args, projection):
            seen.append(args)
            return {"status": "observed", "data": {"projectId": "wrong"}}
        code, report = self.run_case(reader, ssh=True)
        self.assertEqual(code, 2)
        self.assertEqual(len(seen), 1)
        self.assertFalse(self.calls)
        self.assertEqual(report["reason"], "project_not_verified")

    def test_wrong_instance_stops_before_ssh(self):
        def reader(args, projection):
            result = self.inventory(args, projection)
            if args[:3] == ["compute", "instances", "describe"]:
                result["data"]["id"] = "wrong"
            return result
        code, report = self.run_case(reader, ssh=True)
        self.assertEqual(code, 2)
        self.assertFalse(self.calls)
        self.assertEqual(report["reason"], "instance_not_verified")

    def test_missing_key_preserves_partial_inventory(self):
        code, report = self.run_case()
        self.assertEqual(code, 2)
        self.assertEqual(report["status"], "inventory_partial")
        self.assertFalse(self.calls)

    def test_success_never_becomes_release_readiness(self):
        code, report = self.run_case(ssh=True)
        self.assertEqual(code, 0)
        self.assertFalse(report["deployment_attempted"])
        self.assertEqual(report["release_status"], "NOT_READY")
        command = self.calls[0]
        for flag in ["-oStrictHostKeyChecking=yes", "-oBatchMode=yes",
                     "-oClearAllForwardings=yes", "-oIdentityAgent=none"]:
            self.assertIn(flag, command)
        self.assertEqual(command[0], "ssh")
        self.assertTrue(any("start-iap-tunnel" in arg for arg in command))
        self.assertTrue(all("sudo" not in part for part in command))

    def test_remote_failure_does_not_discard_provider_inventory(self):
        code, report = self.run_case(ssh=True, host_result={
            "status": "blocked", "reason": "timeout"})
        self.assertEqual(code, 2)
        self.assertIn("instance", report["observations"])
        self.assertEqual(report["blocked_observations"], ["host"])

    def test_truncated_host_output_is_blocked(self):
        code, report = self.run_case(ssh=True, host_result={
            "status": "observed", "text": "partial"})
        self.assertEqual(code, 2)
        self.assertEqual(report["observations"]["host"]["reason"], "host_output_incomplete")

    def test_large_list_never_claims_complete_inventory(self):
        def reader(args, projection):
            result = self.inventory(args, projection)
            if args[:3] == ["storage", "buckets", "list"]:
                result["data"] = [{}] * 101
            return result
        code, report = self.run_case(reader, ssh=True)
        self.assertEqual(code, 2)
        self.assertIn("buckets", report["blocked_observations"])

    def test_raw_command_error_is_not_retained(self):
        result = app.execute(["sh", "-c", "echo private-detail >&2; exit 9"])
        self.assertEqual(result["reason"], "command_failed")
        self.assertNotIn("private-detail", json.dumps(result))

    def test_command_timeout(self):
        result = app.execute(["sleep", "10"], timeout=0.02)
        self.assertEqual(result["reason"], "timeout")

    def test_host_observation_failure_is_not_complete(self):
        code, report = self.run_case(ssh=True, host_result={
            "status": "observed",
            "text": "HOST_OBSERVATIONS_BEGIN\nHOST_OBSERVATION_FAILED\nHOST_OBSERVATIONS_END\n"})
        self.assertEqual(code, 2)
        self.assertEqual(report["observations"]["host"]["status"], "blocked")

    def test_exact_detached_launcher_retains_terminal_result(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            source = Path(__file__).parent
            for name in ["cloudshell-document-preflight.py", "run-document-preflight.sh"]:
                shutil.copyfile(source / name, root / name)
            (root / "SHA256SUMS").write_text("\n".join(
                f"{hashlib.sha256((root / name).read_bytes()).hexdigest()}  {name}"
                for name in ["cloudshell-document-preflight.py", "run-document-preflight.sh"]
            ) + "\n")
            mock = root / "gcloud"
            mock.write_text("""#!/usr/bin/env python3
import json, sys
if sys.argv[1:3] == ['projects', 'describe']:
    print(json.dumps({'projectId':'white-label-platform-515500',
      'projectNumber':'696794685590', 'lifecycleState':'ACTIVE'}))
elif sys.argv[1:4] == ['compute', 'instances', 'describe']:
    print(json.dumps({'id':'7284363432981161994','name':'gp-wl-staging-vm',
      'status':'RUNNING', 'zone':'/zones/us-central1-a'}))
else:
    print('[]')
""")
            mock.chmod(0o700)
            env = {**os.environ, "HOME": str(root), "PATH": str(root) + ":" + os.environ["PATH"]}
            result = subprocess.run(["bash", str(root / "run-document-preflight.sh")],
                                    env=env, capture_output=True, text=True, timeout=5)
            self.assertEqual(result.returncode, 0, result.stderr)
            runs = list(root.glob("wl-document-inventory.*"))
            self.assertEqual(len(runs), 1)
            marker = runs[0] / "exit-code"
            deadline = time.monotonic() + 5
            while not marker.exists() and time.monotonic() < deadline:
                time.sleep(0.02)
            self.assertTrue(marker.exists())
            self.assertEqual(marker.read_text().strip(), "2")
            self.assertTrue((runs[0] / "report/report.json").exists())
            # Tampered helper must not launch or create another run.
            with (root / "cloudshell-document-preflight.py").open("a") as stream:
                stream.write("\n# tampered\n")
            result = subprocess.run(["bash", str(root / "run-document-preflight.sh")],
                                    env=env, capture_output=True, text=True, timeout=5)
            self.assertNotEqual(result.returncode, 0)
            self.assertEqual(len(list(root.glob("wl-document-inventory.*"))), 1)


if __name__ == "__main__":
    unittest.main()
