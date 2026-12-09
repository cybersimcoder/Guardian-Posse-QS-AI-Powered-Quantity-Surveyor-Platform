#!/usr/bin/env python3
"""Builder shell integration with fake Mac tools and disposable Python workers."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

HERE = Path(__file__).resolve().parent
PIN = "a" * 40
VALID = {
    "schema": "gp.rtos.mac.host-service.v1", "readiness": "NOT_READY",
    "mode": "idle-host-candidate", "codecSelfTest": "passed",
    "hubAdapter": "not_connected", "governedActions": False, "targetRtosReady": False,
}
TOOLS = r"""
import hashlib,io,json,os,shutil,sys,tarfile
from pathlib import Path
root=Path(ROOT_LITERAL)
name=Path(sys.argv[0]).name
args=sys.argv[1:]
if name == "uname":
    print("Darwin" if args == ["-s"] else "arm64")
elif name == "xcrun":
    print(root/"sdk")
elif name == "lipo":
    print("arm64")
elif name == "make":
    (root/"make-called").write_text("yes")
    build=Path(next(a[6:] for a in args if a.startswith("BUILD=")))
    build.mkdir(parents=True)
    shutil.copyfile(root/"worker.py",build/"gp_rtos_service")
    (build/"gp_rtos_service").chmod(0o700)
elif name == "git":
    if args[:1] == ["-C"]: args=args[2:]
    if args[0] == "rev-parse":
        if args[-1] == "HEAD": print("a"*40)
        else:
            data=(root/"source/scripts/offline/gp-rtos-build-self-test.py").read_bytes()
            digest=hashlib.sha1(b"blob "+str(len(data)).encode()+b"\0"+data).hexdigest()
            print("0"*40 if (root/"mismatch").exists() else digest)
    elif args[0] == "status":
        if (root/"dirty").exists(): print(" M scripts/offline/gp-rtos-build-self-test.py")
    elif args[0] == "hash-object":
        data=Path(args[-1]).read_bytes()
        print(hashlib.sha1(b"blob "+str(len(data)).encode()+b"\0"+data).hexdigest())
    elif args[0] == "archive":
        with tarfile.open(fileobj=sys.stdout.buffer,mode="w|") as archive:
            item=tarfile.TarInfo("native/gp-rtos-harness")
            item.type=tarfile.DIRTYPE
            item.mode=0o700
            archive.addfile(item)
    else: sys.exit(91)
else: sys.exit(92)
"""


class BuilderIntegrationTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name).resolve()
        self.root.chmod(0o700)
        self.home = self.root / "home"
        self.builds = self.home / "Library/Application Support/GuardianPosse/GP_RTOS/builds"
        self.builds.mkdir(mode=0o700, parents=True)
        self.output = self.builds / "new-candidate"
        self.evidence = Path(str(self.output) + ".self-test")
        offline = self.root / "source/scripts/offline"
        offline.mkdir(parents=True)
        shutil.copyfile(HERE / "gp-rtos-build-self-test.py", offline / "gp-rtos-build-self-test.py")
        shutil.copyfile(HERE.parent / "release-content-gate.py", self.root / "source/scripts/release-content-gate.py")
        tools = self.root / "tools"
        tools.mkdir()
        builder = (HERE / "build-gp-rtos-mac-candidate.sh").read_text()
        for tool in ("uname", "git", "xcrun", "make", "lipo"):
            target = tools / tool
            target.write_text(
                "#!" + sys.executable + "\n" + TOOLS.replace("ROOT_LITERAL", repr(str(self.root))))
            target.chmod(0o700)
            builder = builder.replace("/usr/bin/" + tool, str(target))
        builder = builder.replace("/usr/bin/python3", sys.executable)
        self.builder = offline / "build-gp-rtos-mac-candidate.sh"
        self.builder.write_text(builder)
        header = self.root / "sdk/usr/include/string.h"
        header.parent.mkdir(parents=True)
        header.touch()

    def run_builder(self, worker):
        (self.root / "worker.py").write_text(
            "#!" + sys.executable + "\nimport json,sys\n" + worker + "\n")
        result = subprocess.run(
            ["/bin/bash", str(self.builder), "--expected-commit", PIN, "--output", str(self.output)],
            env={"HOME": str(self.home), "PATH": os.defpath, "TMPDIR": str(self.root) + "/"},
            capture_output=True, text=True, timeout=15,
        )
        self.assertEqual(list(self.root.glob("gp-rtos-mac-candidate.*")), [])
        return result

    def test_success_publishes_only_matching_tested_bytes_and_original_manifest(self):
        result = self.run_builder("print(" + repr(json.dumps(VALID)) + ")")
        self.assertEqual(result.returncode, 0, result.stderr)
        binary = (self.output / "gp_rtos_service").read_bytes()
        report = json.loads((self.evidence / "result.json").read_text())
        self.assertTrue(report["passed"])
        self.assertEqual(binary, (self.evidence / "worker.snapshot").read_bytes())
        digest = hashlib.sha256(binary).hexdigest()
        self.assertEqual(report["unsignedBinarySha256"], digest)
        self.assertEqual(
            (self.output / "candidate-manifest.txt").read_text(),
            f"source_commit={PIN}\nbinary_sha256={digest}\narchitecture=arm64\nreadiness=NOT_READY\n",
        )
        self.assertEqual(set(p.name for p in self.output.iterdir()),
                         {"gp_rtos_service", "candidate-manifest.txt"})
        self.assertEqual((self.output / "gp_rtos_service").stat().st_mode & 0o777, 0o700)
        self.assertEqual((self.output / "candidate-manifest.txt").stat().st_mode & 0o777, 0o600)
        self.assertNotIn("update its\nmanifest hash", result.stdout)

    def test_concurrent_candidate_destination_is_not_adopted_after_self_test(self):
        # Simulate a second actor occupying OUT after the early preflight but
        # before publication; the original evidence must still survive.
        result = self.run_builder(
            "from pathlib import Path\n"
            "p=Path(" + repr(str(self.output)) + ")\np.mkdir(mode=0o700)\n"
            "(p/'gp_rtos_service').write_bytes(b'concurrent candidate')\n"
            "print(" + repr(json.dumps(VALID)) + ")")
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual((self.output / "gp_rtos_service").read_bytes(), b"concurrent candidate")
        self.assertFalse((self.output / "candidate-manifest.txt").exists())
        self.assertTrue(json.loads((self.evidence / "result.json").read_text())["passed"])
        self.assertNotIn("Built unsigned", result.stdout)

    def test_failure_retains_original_output_without_publishing_candidate(self):
        result = self.run_builder("print('invalid self-test result')\nsys.exit(7)")
        self.assertNotEqual(result.returncode, 0)
        self.assertFalse(self.output.exists())
        report = json.loads((self.evidence / "result.json").read_text())
        self.assertFalse(report["passed"])
        self.assertTrue(report["terminationVerified"])
        self.assertEqual((self.evidence / "stdout.bin").read_text(), "invalid self-test result\n")
        self.assertTrue((self.evidence / "worker.snapshot").is_file())

    def test_occupied_evidence_refuses_before_compilation_and_preserves_it(self):
        self.evidence.mkdir(mode=0o700)
        marker = self.evidence / "preserved"
        marker.write_text("original")
        result = self.run_builder("raise RuntimeError('must never run')")
        self.assertNotEqual(result.returncode, 0)
        self.assertFalse((self.root / "make-called").exists())
        self.assertEqual(marker.read_text(), "original")

    def test_dirty_or_unpinned_supervisor_refuses_before_compilation(self):
        for marker in ("dirty", "mismatch"):
            with self.subTest(marker=marker):
                (self.root / marker).touch()
                result = self.run_builder("raise RuntimeError('must never run')")
                self.assertNotEqual(result.returncode, 0)
                self.assertFalse((self.root / "make-called").exists())
                self.assertFalse(self.output.exists())
                self.assertFalse(self.evidence.exists())
                (self.root / marker).unlink()


if __name__ == "__main__":
    unittest.main()
