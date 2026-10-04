import importlib.util
import json
import os
import pathlib
import plistlib
import subprocess
import tempfile
import unittest

spec = importlib.util.spec_from_file_location("boot_policy", pathlib.Path(__file__).with_name("configure-mac-mini-boot.py"))
boot = importlib.util.module_from_spec(spec)
spec.loader.exec_module(boot)


class BootPolicyTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = pathlib.Path(self.tmp.name)
        self.home = self.root / "home"
        self.agents = self.home / "Library/LaunchAgents"
        self.agents.mkdir(parents=True)
        self.edge = self.home / ".guardian-posse-edge"
        self.edge.mkdir()
        (self.edge / "heartbeat.js").write_text("// fixture only; never executed\n")
        self.uid = os.getuid() or 1000
        for label, program in zip(boot.LABELS, ("node", "nginx")):
            executable = self.root / program
            executable.write_text("fixture executable; never executed\n")
            executable.chmod(0o755)
            args = [str(executable)]
            if program == "node":
                args.append(str(self.edge / "heartbeat.js"))
            (self.agents / (label + ".plist")).write_bytes(plistlib.dumps({
                "Label": label, "ProgramArguments": args, "RunAtLoad": True,
                "EnvironmentVariables": {"HOME": str(self.home)},
            }))
        if os.getuid() == 0:
            for target in (self.home, *self.home.rglob("*")):
                os.chown(target, self.uid, self.uid)
        self.system = self.root / "LaunchDaemons"
        self.recovery = self.root / "recovery"
        self.system.mkdir()
        self.recovery.mkdir(mode=0o700)
        self.disabled = {label: False for label in boot.LABELS}
        self.system_disabled = {label: True for label in (*boot.LABELS, boot.DISCOVERY)}
        self.calls = []
        self.fail_disable = False

    def plan(self):
        return boot.make_plan(self.home, "fixture-owner", self.uid, 8080)

    def launchctl(self, argv):
        self.calls.append(argv)
        if argv[1] == "print":
            return subprocess.CompletedProcess(argv, 113, "", "Could not find service")
        if argv[1] == "print-disabled":
            states = self.system_disabled if argv[2] == "system" else self.disabled
            output = "disabled services = {\n" + "".join(f'"{k}" => {str(v).lower()}\n' for k, v in states.items()) + "}"
            return subprocess.CompletedProcess(argv, 0, output, "")
        label = argv[2].split("/")[-1]
        states = self.system_disabled if argv[2].startswith("system/") else self.disabled
        states[label] = argv[1] == "disable"
        failed = self.fail_disable and label == boot.LABELS[1] and argv[1] == "disable"
        return subprocess.CompletedProcess(argv, 1 if failed else 0, "", "")

    def test_read_only_review_and_nonroot_boot_jobs(self):
        p = self.plan()
        self.assertFalse(list(self.system.iterdir()))
        self.assertEqual(set(p["jobs"]), set(boot.LABELS) | {boot.DISCOVERY})
        for raw in p["jobs"].values():
            job = plistlib.loads(raw)
            self.assertEqual(job["UserName"], "fixture-owner")
            self.assertTrue(job["RunAtLoad"])
            self.assertTrue(job["KeepAlive"])
        discovery = plistlib.loads(p["jobs"][boot.DISCOVERY])
        self.assertIn("_gp-edge._tcp", discovery["ProgramArguments"])
        self.assertIn("8080", discovery["ProgramArguments"])
        self.assertNotIn("nodeId", str(discovery))

    def test_apply_preserves_originals_and_never_restarts(self):
        before = {f.name: f.read_bytes() for f in self.agents.iterdir()}
        p = self.plan()
        result = boot.apply_plan(p, p["reviewDigest"], self.system, self.recovery, self.launchctl)
        self.assertEqual(result["status"], "CONFIGURED_FOR_NEXT_OS_BOOT")
        self.assertEqual(result["nativeAcceptance"], "NOT_VERIFIED")
        self.assertEqual(before, {f.name: f.read_bytes() for f in self.agents.iterdir()})
        self.assertEqual(len(list(self.system.iterdir())), 3)
        self.assertFalse(any(a[1] in ("bootout", "bootstrap", "kickstart", "load", "unload") for a in self.calls))
        self.assertTrue(all(self.disabled.values()))
        self.assertFalse(any(self.system_disabled.values()))

    def test_failure_restores_flags_and_removes_only_created_jobs(self):
        p = self.plan()
        self.fail_disable = True
        with self.assertRaises(ValueError):
            boot.apply_plan(p, p["reviewDigest"], self.system, self.recovery, self.launchctl)
        self.assertFalse(any(self.disabled.values()))
        self.assertTrue(all(self.system_disabled.values()))
        self.assertFalse(list(self.system.iterdir()))
        record = json.loads((self.recovery / (p["reviewDigest"] + ".json")).read_text())
        self.assertEqual(record["state"], "recovery_verified")

    def test_changed_review_cannot_apply(self):
        p = self.plan()
        with self.assertRaises(ValueError):
            boot.apply_plan(p, "0" * 64, self.system, self.recovery, self.launchctl)
        self.assertFalse(list(self.system.iterdir()))

    def test_source_drift_and_system_collision_are_blocked(self):
        p = self.plan()
        (self.edge / "heartbeat.js").write_text("// drift\n")
        with self.assertRaises(ValueError):
            boot.apply_plan(p, p["reviewDigest"], self.system, self.recovery, self.launchctl)
        p = self.plan()
        foreign = self.system / (boot.LABELS[0] + ".plist")
        foreign.write_text("foreign")
        with self.assertRaises(ValueError):
            boot.apply_plan(p, p["reviewDigest"], self.system, self.recovery, self.launchctl)
        self.assertEqual(foreign.read_text(), "foreign")
        self.assertFalse(any(self.disabled.values()))

    def test_symlink_and_credential_environment_are_rejected(self):
        original = self.agents / (boot.LABELS[0] + ".plist")
        raw = original.read_bytes()
        original.unlink()
        outside = self.root / "other.plist"
        outside.write_bytes(raw)
        original.symlink_to(outside)
        with self.assertRaises(ValueError):
            self.plan()
        original.unlink()
        job = plistlib.loads(raw)
        job["EnvironmentVariables"]["API_KEY"] = "fixture-only"
        original.write_bytes(plistlib.dumps(job))
        with self.assertRaises(ValueError):
            self.plan()

    def test_concurrent_apply_is_blocked_without_changes(self):
        p = self.plan()
        with boot.exclusive_lock(self.recovery):
            with self.assertRaises(BlockingIOError):
                boot.apply_plan(p, p["reviewDigest"], self.system, self.recovery, self.launchctl)
        self.assertFalse(list(self.system.iterdir()))
        self.assertFalse(any(self.disabled.values()))

    def test_unclassified_system_probe_cannot_count_as_absence(self):
        p = self.plan()
        def unavailable(argv):
            return subprocess.CompletedProcess(argv, 1, "", "inspection unavailable")
        with self.assertRaises(ValueError):
            boot.apply_plan(p, p["reviewDigest"], self.system, self.recovery, unavailable)
        self.assertFalse(list(self.system.iterdir()))


if __name__ == "__main__":
    unittest.main()