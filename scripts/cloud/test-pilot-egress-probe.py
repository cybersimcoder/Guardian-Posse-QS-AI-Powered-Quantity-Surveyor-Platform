#!/usr/bin/env python3
"""Check exact operator probe logic without any real network access."""
import errno
import faulthandler
import io
from pathlib import Path
import socket
import unittest
from contextlib import redirect_stdout
from unittest.mock import MagicMock, patch

source = (Path(__file__).parent / "check-pilot-egress.sh").read_text()
body = source.split("/usr/bin/python3 -I -c '\n", 1)[1].rsplit("\n'", 1)[0]


class ProbeTests(unittest.TestCase):
    def run_probe(self, external, ipv6=None, loopback=None):
        database = MagicMock()
        database.__enter__.return_value = database
        database.connect.side_effect = loopback
        outgoing = MagicMock()
        outgoing.__enter__.return_value = outgoing
        outgoing.sendto.side_effect = external if isinstance(external, BaseException) else None
        family = MagicMock(side_effect=[database, outgoing, ipv6 or OSError(errno.EAFNOSUPPORT, "family denied")])
        with patch.object(socket, "socket", family), \
                patch.object(faulthandler, "enable"), \
                patch.object(faulthandler, "dump_traceback_later"), \
                patch.object(faulthandler, "cancel_dump_traceback_later"), \
                redirect_stdout(io.StringIO()) as output:
            exec(compile(body, "operator-network-probe", "exec"), {})
        return output.getvalue(), database, family, outgoing

    def test_requires_loopback_and_explicit_policy_denial(self):
        output, database, family, outgoing = self.run_probe(OSError(errno.EPERM, "policy denied"))
        self.assertIn("PILOT_TRANSIENT_EGRESS_PROBE_PASSED", output)
        database.settimeout.assert_called_once_with(3)
        database.connect.assert_called_once_with(("127.0.0.1", 5432))
        self.assertEqual(family.call_args_list[0].args, (socket.AF_INET, socket.SOCK_STREAM))
        self.assertEqual(family.call_args_list[1].args, (socket.AF_INET, socket.SOCK_DGRAM))
        self.assertEqual(family.call_args_list[2].args, (socket.AF_INET6, socket.SOCK_STREAM))
        outgoing.settimeout.assert_called_once_with(3)
        outgoing.sendto.assert_called_once_with(b"", ("203.0.113.1", 443))

    def test_accepts_eacces_as_explicit_policy_denial(self):
        self.assertIn("PROBE_PASSED", self.run_probe(OSError(errno.EACCES, "policy denied"))[0])

    def test_timeout_never_counts_as_enforcement(self):
        with self.assertRaisesRegex(SystemExit, "without proving policy denial"):
            self.run_probe(TimeoutError("timed out"))

    def test_network_unreachable_never_counts_as_enforcement(self):
        with self.assertRaisesRegex(SystemExit, "without proving policy denial"):
            self.run_probe(OSError(errno.ENETUNREACH, "no route"))

    def test_allowed_external_connection_is_failure(self):
        with self.assertRaisesRegex(SystemExit, "external IPv4 send was allowed"):
            self.run_probe(MagicMock())

    def test_loopback_failure_is_not_ignored(self):
        with self.assertRaises(ConnectionRefusedError):
            self.run_probe(OSError(errno.EPERM, "policy denied"),
                           loopback=ConnectionRefusedError("database unavailable"))

    def test_ipv6_availability_is_failure(self):
        with self.assertRaisesRegex(SystemExit, "IPv6 sockets remain available"):
            self.run_probe(OSError(errno.EPERM, "policy denied"), ipv6=MagicMock())

    def test_transient_unit_contains_required_isolation_and_cleanup(self):
        for token in ["--wait --collect --service-type=exec", "--property=DynamicUser=yes",
                      "--property=TimeoutStartSec=10s", "--property=StandardOutput=journal",
                      "--property=StandardError=journal",
                      "--property=RuntimeMaxSec=20s",
                      "--property=IPAddressDeny=any", "--property=IPAddressAllow=localhost",
                      "--property='RestrictAddressFamilies=AF_UNIX AF_INET'",
                      "--property=NoNewPrivileges=yes", "/usr/bin/python3 -I"]:
            self.assertIn(token, source)
        self.assertNotIn("--pipe", source)
        self.assertIn('journalctl --unit="$UNIT"', source)
        self.assertIn('exit "$RESULT"', source)
        for prohibited in ["systemctl start", "systemctl enable", "psql", "apt-get", "mkfs"]:
            self.assertNotIn(prohibited, source)

    def test_watchdog_and_step_markers_precede_socket_operations(self):
        self.assertLess(body.index('print("PROBE_PYTHON_STARTED"'), body.index("import socket"))
        self.assertLess(body.index("dump_traceback_later(8, exit=True)"), body.index("import socket"))
        self.assertLess(body.index('PROBE_STEP=loopback_connect'), body.index("database.connect"))
        self.assertLess(body.index('PROBE_STEP=external_send'), body.index("outgoing.sendto"))
        self.assertLess(body.index('PROBE_STEP=ipv6_socket'), body.index("socket.AF_INET6"))


if __name__ == "__main__":
    unittest.main()
