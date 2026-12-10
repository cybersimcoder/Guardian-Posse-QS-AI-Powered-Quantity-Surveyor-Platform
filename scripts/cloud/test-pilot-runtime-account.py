#!/usr/bin/env python3
"""Account preflight fixtures only; never modify host accounts or access a network."""
from pathlib import Path
import io
import subprocess
import unittest
from contextlib import redirect_stdout, redirect_stderr
from unittest.mock import patch

source = (Path(__file__).parent / "check-pilot-egress.sh").read_text()
account = source.split("<<'PYACCOUNT'\n", 1)[1].split("\nPYACCOUNT", 1)[0]
USER = "gp-cloud-runtime:x:991:991:Guardian Posse cloud pilot runtime:/nonexistent:/usr/sbin/nologin\n"
GROUP = "gp-cloud-runtime:x:991:\n"
SHADOW = "gp-cloud-runtime:!:20000:0:99999:7:::\n"


class AccountTests(unittest.TestCase):
    def run_account(self, user=USER, group=GROUP, shadow=SHADOW, missing=False):
        files = {"/etc/passwd": "root:x:0:0:root:/root:/bin/bash\n" + user,
                 "/etc/group": "root:x:0:\n" + group, "/etc/shadow": shadow}
        if missing:
            files["/etc/passwd"] = "root:x:0:0:root:/root:/bin/bash\n"
            files["/etc/group"] = "root:x:0:\n"
        def create(*args, **kwargs):
            files["/etc/passwd"] += USER
            files["/etc/group"] += GROUP
            files["/etc/shadow"] = SHADOW
            return subprocess.CompletedProcess(args[0], 0)
        with patch.object(Path, "read_text", lambda path: files[str(path)]), \
                patch.object(Path, "is_file", return_value=True), \
                patch.object(Path, "exists", return_value=False), \
                patch.object(subprocess, "run", side_effect=create) as command, \
                redirect_stdout(io.StringIO()) as output, redirect_stderr(io.StringIO()):
            exec(compile(account, "account-fixture", "exec"), {})
            return output.getvalue(), command

    def test_existing_exact_account_is_checked_without_modification(self):
        output, command = self.run_account()
        self.assertEqual(output, "991 991\n")
        command.assert_not_called()

    def test_creation_is_only_locked_system_identity_without_home(self):
        output, command = self.run_account(missing=True)
        self.assertEqual(output, "991 991\n")
        args = command.call_args.args[0]
        for token in ["--system", "--user-group", "--no-create-home", "/usr/sbin/nologin"]:
            self.assertIn(token, args)
        self.assertNotIn("--password", args)
        self.assertTrue(command.call_args.kwargs["check"])

    def test_group_collision_is_not_adopted(self):
        with self.assertRaisesRegex(SystemExit, "group name already exists"):
            self.run_account(user="")

    def test_differently_configured_account_is_not_modified(self):
        with self.assertRaisesRegex(SystemExit, "configuration differs"):
            self.run_account(user=USER.replace("/usr/sbin/nologin", "/bin/bash"))

    def test_root_and_shared_ids_are_rejected(self):
        with self.assertRaisesRegex(SystemExit, "non-root"):
            self.run_account(user=USER.replace(":991:991:", ":0:0:"))
        with self.assertRaisesRegex(SystemExit, "UID is shared"):
            self.run_account(user=USER + "another:x:991:992:other:/nonexistent:/usr/sbin/nologin\n")

    def test_supplementary_membership_is_rejected(self):
        with self.assertRaisesRegex(SystemExit, "group memberships"):
            self.run_account(group=GROUP + "sudo:x:27:gp-cloud-runtime\n")

    def test_unlocked_password_is_rejected_without_outputting_it(self):
        with self.assertRaisesRegex(SystemExit, "password must be locked"):
            self.run_account(shadow=SHADOW.replace(":!:", "::"))

    def test_dedicated_mode_retains_explicit_identity_and_all_network_restrictions(self):
        for token in ['--property="User=$RUNTIME_UID"', '--property="Group=$RUNTIME_GID"',
                      "--property=SupplementaryGroups=", "--property=IPAddressDeny=any",
                      "--property=IPAddressAllow=localhost", "flock -n 9"]:
            self.assertIn(token, source)
        for token in ["usermod", "userdel", "groupdel"]:
            self.assertNotIn(token, source)


if __name__ == "__main__":
    unittest.main()
