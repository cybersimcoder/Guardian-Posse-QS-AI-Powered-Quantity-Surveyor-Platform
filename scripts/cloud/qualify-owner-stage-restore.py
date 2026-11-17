#!/usr/bin/env python3
"""Fresh private backup and disposable-DB restore; never restores over live data.

Operator-admitted diagnostic, not an application installer or off-host recovery.
All child processes use local peer authentication, not extracted credentials.
"""
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import socket
import stat
import subprocess
import sys
import uuid

DATABASE = "gp_pilot_synthetic"
BACKUPS = Path("/srv/guardian-posse/cloud-api-backups")
MANIFEST = "a7338909369d16d916b7cd9c286ba6bc81747646d0afa8de1bc461b3bf2a737a"
ENV = {"PATH": "/usr/sbin:/usr/bin:/sbin:/bin", "LANG": "C.UTF-8", "PGPASSFILE": "/dev/null"}
BASE = ["/usr/sbin/runuser", "-u", "postgres", "--"]
SNAPSHOT = """SELECT json_build_object(
'schema',(SELECT md5(string_agg(c.relname||':'||a.attname||':'||a.atttypid||':'||a.attnotnull,
'|' ORDER BY c.relname,a.attnum)) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
JOIN pg_attribute a ON a.attrelid=c.oid WHERE n.nspname='public' AND a.attnum>0 AND NOT a.attisdropped),
'accounts',(SELECT md5(COALESCE(string_agg(id::text||':'||role||':'||active::text,'|' ORDER BY id),'')) FROM public.platform_users),
'projects',(SELECT md5(COALESCE(string_agg(row_to_json(p)::text,'|' ORDER BY id),'')) FROM public.qs_projects p));"""


def require(condition, code):
    if not condition:
        raise RuntimeError(code)


def scratch_names(nonce):
    require(bool(re.fullmatch("[a-f0-9]{16}", nonce)), "invalid_scratch_nonce")
    return "gp_restore_qual_" + nonce, "gp_restore_owner_" + nonce


def checked(command, *, stdin=None, stdout=subprocess.PIPE, timeout=120):
    result = subprocess.run(command, stdin=stdin, stdout=stdout, stderr=subprocess.PIPE,
                            env=ENV, cwd="/", timeout=timeout, check=False)
    require(result.returncode == 0, "native_command_failed")
    return result.stdout


def sql(database, statement):
    # Only read-only snapshot/catalog queries may target the live database.
    if database == DATABASE:
        require(statement == SNAPSHOT, "unreviewed_live_database_query_refused")
    require(database == DATABASE or database == "postgres" or
            bool(re.fullmatch("gp_restore_qual_[a-f0-9]{16}", database)), "database_not_admitted")
    return checked(BASE + ["/usr/bin/psql", "-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1",
        "--host=/var/run/postgresql", "--dbname=" + database, "--command=" + statement]).decode().strip()


def secure_directory(path):
    for entry in [*reversed(path.parents), path]:
        info = entry.lstat()
        require(stat.S_ISDIR(info.st_mode) and info.st_uid == 0 and not info.st_mode & 0o022,
                "unsafe_backup_directory")


def cleanup_scratch(database, owner):
    expected_database, expected_owner = scratch_names(database.removeprefix("gp_restore_qual_"))
    require(database == expected_database and owner == expected_owner, "scratch_cleanup_identity_mismatch")
    actual_owner = sql("postgres", "SELECT pg_get_userbyid(datdba) FROM pg_database WHERE datname='" + database + "';")
    if actual_owner:
        require(actual_owner == owner, "scratch_cleanup_owner_mismatch")
        sql("postgres", "DROP DATABASE " + database + " WITH (FORCE);")
    sql("postgres", "DROP ROLE IF EXISTS " + owner + ";")


def qualify():
    require(os.geteuid() == 0 and socket.gethostname() == "gp-cloud-pilot-1"
            and os.path.ismount("/srv/guardian-posse"), "wrong_target_or_privilege")
    secure_directory(BACKUPS)
    require(shutil.disk_usage(BACKUPS).free >= 1024 * 1024 * 1024, "insufficient_restore_space")
    before = json.loads(sql(DATABASE, SNAPSHOT))
    nonce = uuid.uuid4().hex[:16]
    database, owner = scratch_names(nonce)
    directory = BACKUPS / ("owner-stage-" + nonce)
    directory.mkdir(mode=0o700)
    archive = directory / "post-fix.dump"
    report = {"status": "OWNER_STAGE_RESTORE_INCOMPLETE", "liveDatabase": DATABASE,
              "scratchDatabase": database, "backupPath": str(archive),
              "databaseRestoreRehearsed": False, "scratchCleaned": False,
              "offHostRecoveryQualified": False, "productionQualified": False}
    role_created = False
    try:
        fd = os.open(archive, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
        with os.fdopen(fd, "wb") as output:
            checked(BASE + ["/usr/bin/pg_dump", "--format=custom", "--no-owner", "--no-acl",
                "--host=/var/run/postgresql", "--dbname=" + DATABASE], stdout=output, timeout=300)
            output.flush()
            os.fsync(output.fileno())
        require(0 < archive.stat().st_size <= 512 * 1024 * 1024, "backup_size_out_of_bounds")
        with archive.open("rb") as source:
            report["backupSha256"] = hashlib.file_digest(source, "sha256").hexdigest()
        report["backupBytes"] = archive.stat().st_size
        report["scratchRoleCreationAttempted"] = True
        sql("postgres", "CREATE ROLE " + owner +
            " NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;")
        role_created = True
        sql("postgres", "CREATE DATABASE " + database + " OWNER " + owner + ";")
        # Root opens the private archive. The native restore runs as OS postgres
        # with the dedicated non-superuser SQL role, reading only inherited stdin.
        with archive.open("rb") as source:
            checked(BASE + ["/usr/bin/pg_restore", "--host=/var/run/postgresql",
                "--dbname=" + database, "--role=" + owner, "--no-owner", "--no-acl",
                "--no-security-labels", "--no-publications", "--no-subscriptions",
                "--exit-on-error", "--single-transaction"], stdin=source, timeout=300)
        restored = json.loads(sql(database,
            "SELECT json_build_object('users',(SELECT count(*) FROM public.platform_users),"
            "'projects',(SELECT count(*) FROM public.qs_projects),"
            "'partners',(SELECT count(*) FROM gp_pilot_app.white_label_partners),"
            "'kev',(SELECT count(*) FROM gp_pilot_app.kev_catalog),"
            "'controlMap',(SELECT count(*) FROM gp_pilot_app.kev_control_map));"))
        require(restored["users"] > 0, "restored_accounts_missing")
        report["restoredRowCounts"] = restored
        report["databaseRestoreRehearsed"] = True
        report["status"] = "OWNER_STAGE_PRIVATE_BACKUP_AND_DISPOSABLE_RESTORE_PASSED"
    except Exception:
        # Never echo exception/stderr text, archive data, passwords or SQL params.
        report["executionFailed"] = True
    finally:
        if role_created:
            try:
                cleanup_scratch(database, owner)
                report["scratchCleaned"] = True
            except Exception:
                report["scratchCleanupFailed"] = True
                report["status"] = "OWNER_STAGE_RESTORE_CLEANUP_REQUIRES_ATTENTION"
        try:
            report["liveIdentityProjectsAndPublicSchemaUnchanged"] = (
                before == json.loads(sql(DATABASE, SNAPSHOT)))
            if not report["liveIdentityProjectsAndPublicSchemaUnchanged"]:
                report["status"] = "OWNER_STAGE_LIVE_READBACK_CHANGED"
        except Exception:
            report["liveReadbackFailed"] = True
            report["status"] = "OWNER_STAGE_LIVE_READBACK_INCOMPLETE"
        destination = directory / "restore-report.json"
        with os.fdopen(os.open(destination, os.O_WRONLY | os.O_CREAT | os.O_EXCL |
                              os.O_NOFOLLOW, 0o600), "w") as output:
            json.dump(report, output, indent=2, sort_keys=True)
            output.write("\n")
            output.flush()
            os.fsync(output.fileno())
    print(json.dumps(report, indent=2, sort_keys=True))
    return 0 if (report["databaseRestoreRehearsed"] and report["scratchCleaned"] and
                 report.get("liveIdentityProjectsAndPublicSchemaUnchanged")) else 1


if __name__ == "__main__":
    if sys.argv[1:] != ["--run-approved-owner-stage-restore"]:
        raise SystemExit("Explicit --run-approved-owner-stage-restore required")
    raise SystemExit(qualify())
