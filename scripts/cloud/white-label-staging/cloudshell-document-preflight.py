#!/usr/bin/env python3
"""Bounded, read-only Google inventory. Never installs or activates the candidate."""
import argparse
import datetime as dt
import getpass
import json
import os
from pathlib import Path
import shlex
import signal
import subprocess
import tempfile

PROJECT = "white-label-platform-515500"
PROJECT_NUMBER = "696794685590"
VM = "gp-wl-staging-vm"
INSTANCE_ID = "7284363432981161994"
ZONE = "us-central1-a"
MAX_BYTES = 256 * 1024
HOST_READ = r"""
set -uo pipefail
export LC_ALL=C
printf 'HOST_OBSERVATIONS_BEGIN\n'
uname -sm
if test -r /etc/os-release; then grep -E '^(ID|VERSION_ID)=' /etc/os-release; fi
printf '\nMEMORY\n'; free -m || printf 'HOST_OBSERVATION_FAILED\n'
printf '\nFILESYSTEM_CAPACITY\n'; df -Pm / /opt /var/lib || printf 'HOST_OBSERVATION_FAILED\n'
printf '\nSERVICE_STATES\n'
for unit in gp-wl-staging-closed.service gp-wl-staging-nginx.service gp-wl-staging-postgres.service postgresql.service; do
  printf '%s\n' "$unit"
  systemctl show "$unit" --property=LoadState,ActiveState,SubState,UnitFileState,Transient || printf 'HOST_OBSERVATION_FAILED\n'
done
printf '\nLISTENER_COUNTS\n'
for port in 22 443 18444 18449; do
  count=$(ss -H -ltn "sport = :$port" | wc -l) || printf 'HOST_OBSERVATION_FAILED\n'
  printf '%s %s\n' "$port" "$count"
done
printf '\nRUNTIME\n'
if test -x /opt/gp-wl-staging/pilot/bin/node; then /opt/gp-wl-staging/pilot/bin/node --version; fi
if command -v psql >/dev/null; then psql --version; fi
printf '\nSCANNER_PACKAGES\n'
dpkg-query -W -f='${Package} ${Version} ${db:Status-Status}\n' clamav clamav-freshclam 2>/dev/null
printf '\nSCANNER_DEFINITIONS\n'
for definition in /var/lib/clamav/daily.cvd /var/lib/clamav/daily.cld; do
  if test -r "$definition"; then stat -c '%n %s %Y' "$definition"; fi
done
printf '\nHOST_OBSERVATIONS_END\n'
"""


def now():
    return dt.datetime.now(dt.timezone.utc).isoformat()


def atomic_json(path, value):
    """Private output, replaced atomically; reject reuse of existing output dirs."""
    fd, temporary = tempfile.mkstemp(dir=path.parent, prefix=".report-")
    try:
        with os.fdopen(fd, "w") as stream:
            json.dump(value, stream, indent=2)
            stream.write("\n")
        os.replace(temporary, path)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)


def execute(argv, timeout=35):
    """No shell, no persistent raw errors; timeout kills the SSH/proxy group."""
    with tempfile.TemporaryFile() as stdout, tempfile.TemporaryFile() as stderr:
        try:
            process = subprocess.Popen(
                argv, stdin=subprocess.DEVNULL, stdout=stdout, stderr=stderr,
                start_new_session=True,
                env={**os.environ, "CLOUDSDK_CORE_DISABLE_PROMPTS": "1",
                     "CLOUDSDK_CORE_LOG_HTTP": "false"},
            )
        except FileNotFoundError:
            return {"status": "blocked", "reason": "required_executable_missing"}
        try:
            process.wait(timeout=timeout)
        except subprocess.TimeoutExpired:
            os.killpg(process.pid, signal.SIGKILL)
            process.wait()
            return {"status": "blocked", "reason": "timeout"}
        if process.returncode:
            # Provider errors may echo identities, URLs or sensitive context.
            return {"status": "blocked", "reason": "command_failed",
                    "exit_code": process.returncode}
        stdout.seek(0)
        data = stdout.read(MAX_BYTES + 1)
        if len(data) > MAX_BYTES:
            return {"status": "blocked", "reason": "output_limit"}
        return {"status": "observed", "text": data.decode("utf-8", errors="replace")}


def google(arguments, projection):
    result = execute(["gcloud", *arguments, f"--project={PROJECT}",
                      "--quiet", f"--format=json({projection})"])
    if result["status"] == "observed":
        try:
            result["data"] = json.loads(result.pop("text"))
        except (ValueError, TypeError):
            return {"status": "blocked", "reason": "invalid_json"}
    return {**result, "collected_at": now()}


def valid_project(result):
    value = result.get("data", {})
    return (result["status"] == "observed" and isinstance(value, dict)
            and value.get("projectId") == PROJECT
            and str(value.get("projectNumber")) == PROJECT_NUMBER
            and value.get("lifecycleState") == "ACTIVE")


def valid_vm(result):
    value = result.get("data", {})
    return (result["status"] == "observed" and isinstance(value, dict)
            and str(value.get("id")) == INSTANCE_ID and value.get("name") == VM
            and value.get("status") == "RUNNING"
            and str(value.get("zone", "")).endswith("/" + ZONE))


def host_command(key, known_hosts, user):
    # Direct SSH avoids gcloud compute ssh's automatic key/metadata setup.
    # IAP only transports bytes; existing key and host trust are mandatory.
    proxy = shlex.join([
        "gcloud", "compute", "start-iap-tunnel", VM, "22", "--listen-on-stdin",
        f"--project={PROJECT}", f"--zone={ZONE}", "--quiet", "--verbosity=error",
    ])
    return [
        "ssh", "-F", "/dev/null", "-T", "-i", str(key),
        "-oBatchMode=yes", "-oIdentitiesOnly=yes", "-oIdentityAgent=none",
        "-oStrictHostKeyChecking=yes", f"-oUserKnownHostsFile={known_hosts}",
        f"-oHostKeyAlias=compute.{INSTANCE_ID}", "-oConnectTimeout=15",
        "-oServerAliveInterval=10", "-oServerAliveCountMax=2",
        "-oClearAllForwardings=yes", "-oControlMaster=no",
        f"-oProxyCommand={proxy}", f"{user}@{VM}",
        "bash -c " + shlex.quote(HOST_READ),
    ]


def main(argv=None, reader=google, runner=execute):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True,
                        help="New private report directory; never overwrites old runs")
    parser.add_argument("--ssh-key", type=Path, default=Path.home() / ".ssh/google_compute_engine")
    parser.add_argument("--known-hosts", type=Path,
                        default=Path.home() / ".ssh/google_compute_known_hosts")
    parser.add_argument("--ssh-user", default=getpass.getuser())
    args = parser.parse_args(argv)
    if not args.ssh_user or any(c not in "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-" for c in args.ssh_user):
        parser.error("SSH username must be an existing simple Unix login")
    os.umask(0o077)
    args.output.mkdir(mode=0o700, parents=True, exist_ok=False)
    report = {
        "schema": "wl-document-preflight/1", "started_at": now(),
        "target": {"project": PROJECT, "project_number": PROJECT_NUMBER,
                   "vm": VM, "instance_id": INSTANCE_ID, "zone": ZONE},
        "status": "collecting", "observations": {},
        "release_status": "NOT_READY", "deployment_attempted": False,
        "remaining_gates": [
            "All-in incremental cost and exact target-change approval",
            "Independent candidate signature and verified release bytes",
            "Production owner/MFA, exact HTTPS origin and isolated resources",
            "Scanner, browser/GCS, backup/restore and governance acceptance",
        ],
    }
    path = args.output / "report.json"

    def save():
        atomic_json(path, report)

    def collect(name, arguments, projection):
        print(f"Collecting {name}", flush=True)
        report["observations"][name] = reader(arguments, projection)
        save()
        return report["observations"][name]

    save()
    project = collect("project", ["projects", "describe", PROJECT],
                      "projectId,projectNumber,lifecycleState")
    if not valid_project(project):
        report.update(status="blocked", stopped_at=now(), reason="project_not_verified")
        save()
        print("BLOCKED: project identity/state not verified. No VM connection.", flush=True)
        return 2
    vm = collect("instance", ["compute", "instances", "describe", VM, f"--zone={ZONE}"],
                 "id,name,status,zone,machineType,disks.diskSizeGb,disks.type,serviceAccounts.scopes")
    if not valid_vm(vm):
        report.update(status="blocked", stopped_at=now(), reason="instance_not_verified")
        save()
        print("BLOCKED: VM identity/state not verified. No VM connection.", flush=True)
        return 2
    for name, command, projection in [
        ("billing", ["billing", "projects", "describe", PROJECT], "projectId,billingEnabled"),
        ("buckets", ["storage", "buckets", "list", "--limit=101"],
         "name,location,storage_class,public_access_prevention,uniform_bucket_level_access"),
        ("disks", ["compute", "disks", "list", f"--zones={ZONE}", "--limit=101"],
         "name,sizeGb,type,status"),
        ("enabled_services", ["services", "list", "--enabled", "--limit=101"], "config.name"),
    ]:
        observation = collect(name, command, projection)
        if isinstance(observation.get("data"), list) and len(observation["data"]) >= 101:
            observation.update(status="blocked", reason="inventory_limit_reached")
            save()
    if args.ssh_key.is_file() and args.known_hosts.is_file():
        report["observations"]["host"] = {
            **runner(host_command(args.ssh_key.resolve(), args.known_hosts.resolve(),
                                  args.ssh_user), timeout=65), "collected_at": now()}
    else:
        report["observations"]["host"] = {
            "status": "blocked", "reason": "existing_ssh_key_or_host_trust_missing",
            "collected_at": now()}
    host = report["observations"]["host"]
    if host["status"] == "observed" and not (
        host.get("text", "").startswith("HOST_OBSERVATIONS_BEGIN\n")
        and host.get("text", "").rstrip().endswith("HOST_OBSERVATIONS_END")
        and "HOST_OBSERVATION_FAILED" not in host.get("text", "")
    ):
        host.update(status="blocked", reason="host_output_incomplete")
    blocked = [name for name, result in report["observations"].items()
               if result["status"] != "observed"]
    report.update(status="inventory_partial" if blocked else "inventory_collected",
                  finished_at=now(), blocked_observations=blocked)
    save()
    print(f"Saved {path}", flush=True)
    print("NOT_READY: inventory only; no installation or activation attempted.", flush=True)
    if blocked:
        print("Blocked observations: " + ", ".join(blocked), flush=True)
    return 2 if blocked else 0


if __name__ == "__main__":
    raise SystemExit(main())
