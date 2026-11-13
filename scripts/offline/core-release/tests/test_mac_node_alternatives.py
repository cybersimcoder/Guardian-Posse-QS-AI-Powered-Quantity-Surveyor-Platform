"""Fixture-only locator coverage; no discovered Node or Mac binaries execute."""
from contextlib import ExitStack
import hashlib
import html
import json
import os
from pathlib import Path
import re
import stat
import subprocess
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import locate_mac_node_alternatives as locator
import render_mac_node_alternatives as renderer
from test_mac_node_prerequisites import SyntheticFiles, NODE

HOME = Path("/Users/operator")
NVM = HOME / ".nvm/versions/node"


class Entries:
    def __init__(self, names):
        self.names, self.consumed = names, 0

    def __enter__(self):
        return self

    def __exit__(self, *_):
        return False

    def __iter__(self):
        for name in self.names:
            self.consumed += 1
            yield SimpleNamespace(name=name)


class LocatorFiles(SyntheticFiles):
    def __init__(self):
        super().__init__()
        self.listings, self.listed, self.samples = {}, [], []
        for path in reversed((HOME, *HOME.parents)):
            if str(path) not in self.rows:
                self.add(str(path), stat.S_IFDIR | 0o755)

    def directory(self, path):
        for parent in reversed((path, *path.parents)):
            if str(parent) not in self.rows:
                self.add(str(parent), stat.S_IFDIR | 0o755)

    def version(self, root, version, suffix="bin/node"):
        path = root / version / suffix
        self.directory(path.parent)
        self.add(str(path), stat.S_IFREG | 0o755)

    def scandir(self, path):
        self.listed.append(str(path))
        sample = Entries(self.listings[str(path)])
        self.samples.append(sample)
        return sample

    def inspect(self):
        with ExitStack() as stack:
            stack.enter_context(patch.object(locator.platform, "system", return_value="Darwin"))
            stack.enter_context(patch.object(locator.platform, "machine", return_value="arm64"))
            stack.enter_context(patch.object(os, "getuid", return_value=1234))
            stack.enter_context(patch.object(Path, "home", return_value=HOME))
            stack.enter_context(patch.object(Path, "lstat", lambda path: self.lstat(path)))
            stack.enter_context(patch.object(os, "readlink", lambda path: self.links[str(path)]))
            stack.enter_context(patch.object(os, "scandir", self.scandir))
            for name in ("open", "read", "system"):
                mock = stack.enter_context(patch.object(os, name, side_effect=AssertionError("FORBIDDEN")))
                self.add_forbidden_check(mock)
            popen = stack.enter_context(patch.object(subprocess, "Popen", side_effect=AssertionError("NO_EXEC")))
            result = locator.inspect()
            popen.assert_not_called()
            for mock in self.forbidden:
                mock.assert_not_called()
            return result

    def add_forbidden_check(self, mock):
        if not hasattr(self, "forbidden"):
            self.forbidden = []
        self.forbidden.append(mock)


class AlternativeLocatorTests(unittest.TestCase):
    def test_nvm_candidates_are_metadata_only_and_home_identity_is_not_returned(self):
        fs = LocatorFiles()
        fs.version(NVM, "v26.10.0")
        fs.listings[str(NVM)] = ["v26.10.0", "PRIVATE_UNRELATED_NAME"]
        result = fs.inspect()
        found = [r for r in result["candidates"] if r["regularFileObserved"]]
        self.assertEqual(len(found), 1)
        self.assertEqual(found[0]["location"], "~/.nvm/versions/node/v26.10.0/bin/node")
        self.assertNotIn(str(HOME), json.dumps(result))
        self.assertNotIn("PRIVATE_UNRELATED_NAME", json.dumps(result))
        self.assertFalse(result["candidateSelected"])
        self.assertFalse(result["nodeExecuted"])
        self.assertFalse(result["retainedBuildRead"])
        self.assertEqual(result["executableBytesRead"], 0)
        self.assertFalse(result["releaseReady"])

    def test_homebrew_alias_reports_shared_cellar_problem_without_repair_or_selection(self):
        fs = LocatorFiles()
        fs.directory(Path("/opt/homebrew/opt"))
        alias = "/opt/homebrew/opt/node@26"
        fs.add(alias, stat.S_IFLNK | 0o777)
        fs.links[alias] = "/opt/homebrew/Cellar/node/26.10.0"
        fs.rows["/opt/homebrew/Cellar"].st_mode |= 0o020
        result = fs.inspect()
        found = next(r for r in result["candidates"] if r["location"] == alias + "/bin/node")
        self.assertEqual(found["resolvedTarget"], NODE)
        self.assertTrue(found["unsafeOwnerModeOrChangedPathObservations"])
        self.assertFalse(found["runtimeQualified"])
        self.assertFalse(result["permissionsChanged"])

    def test_name_sampling_is_capped_and_explicitly_incomplete(self):
        fs = LocatorFiles()
        names = ["v26.0." + str(i) for i in range(2000)]
        for name in names[:24]:
            fs.version(NVM, name)
        fs.listings[str(NVM)] = names
        result = fs.inspect()
        root = result["managerRoots"][0]
        self.assertTrue(root["entryLimitReached"])
        self.assertFalse(root["enumerationComplete"])
        self.assertEqual(root["entriesExamined"], 25)
        self.assertEqual(fs.samples[0].consumed, 25)
        self.assertEqual(len(result["candidates"]), 32)
        self.assertFalse(result["exhaustiveSearch"])

    def test_unsafe_or_aliased_manager_root_is_never_listed(self):
        for case in ("unsafe", "alias"):
            fs = LocatorFiles()
            fs.directory(NVM)
            if case == "unsafe":
                fs.rows[str(NVM)].st_mode |= 0o020
            else:
                fs.rows[str(NVM)].st_mode = stat.S_IFLNK | 0o777
                fs.links[str(NVM)] = "/opt/homebrew/Cellar"
            result = fs.inspect()
            self.assertEqual(fs.listed, [])
            self.assertIn(result["managerRoots"][0]["reason"],
                          ("UNSAFE_ENUMERATION_ANCESTRY_NOT_LISTED", "ALIASED_ENUMERATION_ROOT_NOT_LISTED"))

    def test_outside_candidate_target_is_withheld_without_outside_metadata(self):
        fs = LocatorFiles()
        fs.version(NVM, "v26.10.0")
        leaf = str(NVM / "v26.10.0/bin/node")
        fs.rows[leaf].st_mode = stat.S_IFLNK | 0o777
        fs.links[leaf] = "/PRIVATE_LOCATION/SENSITIVE_FILENAME"
        fs.listings[str(NVM)] = ["v26.10.0"]
        result = fs.inspect()
        self.assertNotIn("SENSITIVE_FILENAME", json.dumps(result))
        self.assertNotIn("/PRIVATE_LOCATION", fs.lookups)
        found = result["candidates"][-1]
        self.assertIsNone(found["regularFileObserved"])
        self.assertEqual(found["reason"], "OUTSIDE_LOCATOR_SCOPE_NOT_INSPECTED")

    def test_fnm_and_volta_suffixes_and_all_root_bounds(self):
        fs = LocatorFiles()
        roots = locator.Scope(HOME).managers
        for root, suffix in roots:
            fs.version(root, "v24.0.0", suffix)
            fs.listings[str(root)] = ["v24.0.0"]
        result = fs.inspect()
        self.assertEqual(result["regularFileCandidateCount"], 4)
        self.assertTrue(all(row["enumerationComplete"] for row in result["managerRoots"]))
        self.assertLessEqual(len(result["candidates"]), 104)

    def test_missing_folders_are_not_an_exhaustive_no_node_claim(self):
        result = LocatorFiles().inspect()
        self.assertEqual(result["regularFileCandidateCount"], 0)
        self.assertEqual(len(result["managerRoots"]), 4)
        self.assertFalse(result["exhaustiveSearch"])
        self.assertTrue(all(row["reason"] for row in result["managerRoots"]))

    def test_handoff_has_one_exact_command_short_lines_and_host_refusal(self):
        command, pin = renderer.build()
        document = renderer.render()
        encoded = re.search(r'<textarea id="command"[^>]*>(.*?)</textarea>', document, re.S)[1]
        self.assertEqual(html.unescape(encoded), command)
        self.assertEqual(document.count("<button "), 1)
        self.assertIn(pin, document)
        self.assertIn(hashlib.sha256(command.encode()).hexdigest(), document)
        self.assertLess(max(map(len, command.splitlines())), 512)
        compile(command.split("\n", 1)[1].rsplit(renderer.MARKER + "\n", 1)[0], "<locator>", "exec")
        if sys.platform != "darwin":
            result = subprocess.run(["/bin/bash"], input=command, capture_output=True, text=True, timeout=10)
            self.assertEqual(result.returncode, 1)
            self.assertIn("STOPPED_NODE_ALTERNATIVE_OBSERVATION", result.stdout)
            self.assertIn(renderer.MARKER + "_END", result.stdout)

    def test_embedded_modules_complete_with_synthetic_native_missing_locations(self):
        command, _ = renderer.build()
        program = command.split("\n", 1)[1].rsplit(renderer.MARKER + "\n", 1)[0]
        wrapper = (
            "import platform,os\nfrom pathlib import Path\n"
            "platform.system=lambda:'Darwin'\nplatform.machine=lambda:'arm64'\nos.getuid=lambda:1234\n"
            "Path.home=lambda:Path('/Users/operator')\n"
            "def absent(path):\n    raise FileNotFoundError(2,'PRIVATE_ERROR')\n"
            "Path.lstat=absent\nexec(compile(" + repr(program) + ",'<synthetic-locator>','exec'))")
        result = subprocess.run([sys.executable, "-I", "-B", "-"], input=wrapper,
                                capture_output=True, text=True, timeout=10)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        report = json.loads(next(line for line in result.stdout.splitlines() if line.startswith("{")))
        self.assertEqual(report["status"], "ALTERNATIVE_NODE_METADATA_OBSERVED_NOT_QUALIFIED")
        self.assertFalse(report["nodeExecuted"])
        self.assertNotIn("PRIVATE_ERROR", result.stdout)


if __name__ == "__main__":
    unittest.main()
