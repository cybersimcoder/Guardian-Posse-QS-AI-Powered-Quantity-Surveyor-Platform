#!/usr/bin/env python3
"""Run the exact diagnostic shell with service commands replaced by local fixtures."""
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

source = (Path(__file__).parent / "diagnose-pilot-service-startup.sh").read_text()
MOCKS = r'''
id() { printf '0\n'; }
hostname() { printf 'gp-cloud-pilot-1\n'; }
systemd() { printf 'systemd fixture\n'; }
grep() { printf 'passwd: files systemd\ngroup: files systemd\n'; }
awk() { return "${LOCAL_ACCOUNT_RESULT:-0}"; }
sleep() { :; }
systemctl() { printf '0\n'; }
journalctl() { printf 'fixture journal\n'; }
systemd-run() {
  printf 'START' >> "$DIAG_LOG"
  printf '\t%s' "$@" >> "$DIAG_LOG"
  printf '\n' >> "$DIAG_LOG"
  case "$1" in
    --unit=gp-cloud-startup-dynamic-sandbox-*) return "${SANDBOX_RESULT:-0}" ;;
  esac
  return 0
}
'''


class StartupTests(unittest.TestCase):
    def run_diagnostics(self, sandbox="0", account="0", mode="baseline"):
        with tempfile.TemporaryDirectory() as directory:
            log = Path(directory) / "commands"
            result = subprocess.run(
                ["bash", "-s", "--", mode], input=MOCKS + "\n" + source, text=True,
                capture_output=True, timeout=10,
                env={"PATH": os.defpath, "DIAG_LOG": str(log),
                     "SANDBOX_RESULT": sandbox, "LOCAL_ACCOUNT_RESULT": account})
            return result, [line.split("\t")[1:] for line in log.read_text().splitlines()]

    def test_four_controls_run_only_true_with_expected_differences(self):
        result, commands = self.run_diagnostics()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(len(commands), 4)
        self.assertTrue(all(c[-1] == "/usr/bin/true" for c in commands))
        self.assertNotIn("--property=DynamicUser=yes", commands[0])
        self.assertIn("--property=DynamicUser=yes", commands[1])
        self.assertNotIn("--property=IPAddressDeny=any", commands[1])
        for command in commands[2:]:
            for token in ["--property=IPAddressDeny=any", "--property=IPAddressAllow=localhost",
                          "--property=RestrictAddressFamilies=AF_UNIX AF_INET",
                          "--property=NoNewPrivileges=yes", "--property=ProtectSystem=strict"]:
                self.assertIn(token, command)
        self.assertIn("--property=User=65534", commands[3])
        self.assertNotIn("--property=DynamicUser=yes", commands[3])
        self.assertIn("no network-enforcement verdict", result.stdout)

    def test_failed_control_is_reported_and_does_not_hide_remaining_controls(self):
        result, commands = self.run_diagnostics(sandbox="124")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(len(commands), 4)
        self.assertIn("CONTROL_EXIT_CODE[dynamic-sandbox]=124", result.stdout)
        self.assertIn("CONTROL_EXIT_CODE[local-user-sandbox]=0", result.stdout)
        self.assertNotIn("PROBE_PASSED", result.stdout)

    def test_missing_local_account_is_skipped_without_creation(self):
        result, commands = self.run_diagnostics(account="1")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(len(commands), 3)
        self.assertIn("SKIPPED local-user-sandbox", result.stdout)
        for forbidden in ["useradd", "systemctl start", "systemctl enable", "psql", "mkfs", "apt-get"]:
            self.assertNotIn(forbidden, source)

    def test_split_controls_separate_ip_policy_from_other_restrictions(self):
        result, commands = self.run_diagnostics(mode="split")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(len(commands), 2)
        for command in commands:
            self.assertEqual(command[-1], "/usr/bin/true")
            self.assertIn("--property=DynamicUser=yes", command)
        self.assertIn("--property=IPAddressDeny=any", commands[0])
        self.assertIn("--property=IPAddressAllow=localhost", commands[0])
        self.assertNotIn("--property=PrivateTmp=yes", commands[0])
        self.assertNotIn("--property=IPAddressDeny=any", commands[1])
        for token in ["--property=PrivateTmp=yes", "--property=ProtectSystem=strict",
                      "--property=ProtectHome=yes", "--property=NoNewPrivileges=yes",
                      "--property=RestrictAddressFamilies=AF_UNIX AF_INET"]:
            self.assertIn(token, commands[1])
        self.assertIn("no network-enforcement verdict", result.stdout)


if __name__ == "__main__":
    unittest.main()
